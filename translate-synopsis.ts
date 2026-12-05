// Edge Function: translate-synopsis  (versione v282)
// Traduce un testo (sinossi dei titoli, eventi, novità, biografie) nelle
// lingue del sito e risponde { it, en, es, fr, de, pt, ro, ru, zh, ja, hi, bn,
// ar, pnb, _meta }.
// v282: anche il rumeno (ro). Il sito chiede il rumeno solo a questa versione:
// quella di prima non lo conosce.
// Rispetto alla v227:
//  - "targets": il sito chiede solo le lingue che mancano, così la quota
//    mensile di DeepL non si consuma per rifare traduzioni che ci sono già;
//  - la lingua in cui il testo è scritto non si traduce: torna com'è, senza
//    consumare quota. Una sinossi scritta in italiano resta identica per chi
//    legge in italiano, e arriva anche in inglese per chi legge in inglese;
//  - al massimo 4 richieste per volta a DeepL, e se DeepL risponde "troppe
//    richieste" (429) o è occupato (5xx) si aspetta un attimo e si riprova:
//    prima partivano 13 richieste tutte insieme e alcune lingue si perdevano;
//  - panjabi del Pakistan: DeepL lo scrive con l'alfabeto indiano (gurmukhi);
//    allora si usa l'urdu, che in Pakistan si legge con la stessa scrittura,
//    e lo si ricorda: niente più due traduzioni pagate ogni volta;
//  - dice cosa non è andato, lingua per lingua, in "_meta.failed"
//    (456 = quota del mese finita, 403 = chiave DeepL non valida, ...);
//  - con { "check": true } non traduce niente: risponde quanti caratteri
//    DeepL sono stati usati questo mese e quanti ne prevede il piano.
// Risponde solo a chi ha fatto l'accesso al sito (come prima).
// Secret necessario (già presente): DEEPL_API_KEY

const DEEPL_API_KEY = (Deno.env.get("DEEPL_API_KEY") ?? "").trim();
const SUPABASE_URL = (Deno.env.get("SUPABASE_URL") ?? "").replace(/\/+$/, "");
// l'indirizzo DeepL giusto: le chiavi del piano gratuito finiscono con ":fx"
const DEEPL_URL = (Deno.env.get("DEEPL_API_URL") ?? "").replace(/\/+$/, "") ||
  (DEEPL_API_KEY.endsWith(":fx") ? "https://api-free.deepl.com" : "https://api.deepl.com");
const VERSION = 282;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

// lingua del sito -> codice DeepL
const TARGETS: Record<string, string> = {
  it: "IT", en: "EN-GB", es: "ES", fr: "FR", de: "DE", pt: "PT-BR", ru: "RU", zh: "ZH-HANS",
  ja: "JA", hi: "HI", bn: "BN", ar: "AR", pnb: "PA", ro: "RO",
};
// lingua riconosciuta da DeepL -> lingua del sito (in quella lingua il testo torna com'è)
const SOURCE: Record<string, string> = {
  IT: "it", EN: "en", ES: "es", FR: "fr", DE: "de", PT: "pt", RU: "ru", ZH: "zh",
  JA: "ja", HI: "hi", BN: "bn", AR: "ar", UR: "pnb", RO: "ro",
};
// La prima traduzione dice anche in che lingua è scritto il testo: si comincia
// da lingue in cui difficilmente si scrive una sinossi, così non si paga mai
// una "traduzione" nella stessa lingua.
const ORDER = ["ja", "zh", "ru", "ar", "hi", "bn", "pnb", "ro", "pt", "de", "fr", "es", "en", "it"];
const MAX_CHARS = 6000;
const PARALLEL = 4;

// ---------------------------------------------------------------------------
// Chi chiede la traduzione deve aver fatto l'accesso (come translate-message).
function projectKeys(): string[] {
  const out: string[] = [];
  const add = (v: unknown) => { const s = typeof v === "string" ? v.trim() : ""; if (s && !out.includes(s)) out.push(s); };
  const addList = (name: string) => {
    const raw = Deno.env.get(name);
    if (!raw) return;
    try { const o = JSON.parse(raw); if (o && typeof o === "object") Object.values(o).forEach(add); else add(typeof o === "string" ? o : raw); }
    catch (_e) { add(raw); }
  };
  add(Deno.env.get("SUPABASE_ANON_KEY"));
  addList("SUPABASE_PUBLISHABLE_KEYS");
  add(Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"));
  addList("SUPABASE_SECRET_KEYS");
  return out;
}
async function keyAccepted(key: string): Promise<boolean | null> {
  try {
    const r = await fetch(`${SUPABASE_URL}/auth/v1/settings`, { headers: { apikey: key } });
    await r.text().catch(() => "");
    if (r.ok) return true;
    if (r.status === 401 || r.status === 403) return false;
    return null;
  } catch (_e) { return null; }
}
let workingKey = "";
let lastSearch = 0;
async function keyForAuth(): Promise<string> {
  if (workingKey) return workingKey;
  if (!SUPABASE_URL || Date.now() - lastSearch < 60_000) return "";
  lastSearch = Date.now();
  for (const k of projectKeys()) {
    const ok = await keyAccepted(k);
    if (ok === true) return (workingKey = k);
    if (ok === null) { lastSearch = 0; return ""; }
  }
  return "";
}
function readToken(req: Request): { token: string; claims: Record<string, unknown> } | null {
  const m = /^Bearer\s+(\S+)$/i.exec(req.headers.get("Authorization") ?? "");
  if (!m) return null;
  const parts = m[1].split(".");
  if (parts.length !== 3) return null;
  try {
    const b64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const bin = atob(b64 + "===".slice((b64.length + 3) % 4));
    const claims = JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))));
    return claims && typeof claims === "object" ? { token: m[1], claims } : null;
  } catch (_e) { return null; }
}
async function isSignedInUser(req: Request): Promise<boolean | null> {
  const t = readToken(req);
  if (!t) return false;
  const c = t.claims as { sub?: unknown; role?: unknown; exp?: unknown };
  if (c.role !== "authenticated" || typeof c.sub !== "string" || !c.sub) return false;
  if (typeof c.exp === "number" && c.exp * 1000 < Date.now() - 30_000) return false;
  for (let attempt = 0; attempt < 2; attempt++) {
    const key = await keyForAuth();
    if (!key) return null;
    let r: Response;
    try { r = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { Authorization: `Bearer ${t.token}`, apikey: key } }); }
    catch (_e) { return null; }
    if (r.ok) { const u = await r.json().catch(() => null); return !!(u && u.id); }
    await r.text().catch(() => "");
    if (r.status !== 401 && r.status !== 403) return null;
    if ((await keyAccepted(key)) !== false) return false;
    workingKey = ""; lastSearch = 0;
  }
  return null;
}

// ---------------------------------------------------------------------------
type Tr = { text?: string; detected?: string; status: number };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function deepl(text: string, target: string): Promise<Tr> {
  for (let attempt = 0; ; attempt++) {
    let r: Response;
    try {
      r = await fetch(`${DEEPL_URL}/v2/translate`, {
        method: "POST",
        headers: { "Authorization": `DeepL-Auth-Key ${DEEPL_API_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({ text: [text], target_lang: target }),
      });
    } catch (e) {
      if (attempt < 2) { await sleep(700 * (attempt + 1)); continue; }
      console.error(`DeepL ${target}: non raggiungibile`, e);
      return { status: 503 };
    }
    if (r.ok) {
      const data = await r.json().catch(() => null);
      const tr = data?.translations?.[0];
      if (tr && typeof tr.text === "string" && tr.text) return { text: tr.text, detected: tr.detected_source_language, status: 200 };
      return { status: 502 };
    }
    const msg = await r.text().catch(() => "");
    // 429 = troppe richieste, 5xx = DeepL occupato: si aspetta e si riprova
    // (non per 456 = quota finita, né per 403 = chiave non valida)
    if ((r.status === 429 || r.status >= 500) && attempt < 3) {
      const wait = Number(r.headers.get("Retry-After"));
      await sleep(wait > 0 && wait <= 8 ? wait * 1000 : 900 * 2 ** attempt + Math.random() * 400);
      continue;
    }
    console.error(`DeepL ${target} ${r.status}: ${msg.slice(0, 300)}`);
    return { status: r.status };
  }
}

// panjabi del Pakistan: serve la scrittura arabo-persiana (shahmukhi), non quella indiana (gurmukhi)
let paIsGurmukhi = false;
async function toPnb(text: string): Promise<Tr> {
  if (!paIsGurmukhi) {
    const pa = await deepl(text, "PA");
    if (pa.text && !/[਀-੿]/.test(pa.text)) return pa;
    if (pa.text) paIsGurmukhi = true; // la prossima volta direttamente l'urdu
    else if (pa.status === 456 || pa.status === 403) return pa;
  }
  return await deepl(text, "UR");
}

function codeFor(statuses: number[]): string {
  if (statuses.includes(456)) return "quota";
  if (statuses.includes(403)) return "key";
  if (statuses.some((s) => s === 429 || s >= 500)) return "busy";
  if (statuses.includes(400)) return "lang";
  return "deepl";
}

async function usage(): Promise<Response> {
  let r: Response;
  try { r = await fetch(`${DEEPL_URL}/v2/usage`, { headers: { "Authorization": `DeepL-Auth-Key ${DEEPL_API_KEY}` } }); }
  catch (_e) { return json({ error: "DeepL non raggiungibile", code: "busy", version: VERSION }, 502); }
  if (!r.ok) {
    await r.text().catch(() => "");
    return json({ error: `DeepL ${r.status}`, code: codeFor([r.status]), deepl_status: r.status, version: VERSION }, 502);
  }
  const u = await r.json().catch(() => ({})) as { character_count?: number; character_limit?: number };
  return json({
    ok: true, version: VERSION, free: DEEPL_API_KEY.endsWith(":fx"),
    character_count: typeof u.character_count === "number" ? u.character_count : null,
    character_limit: typeof u.character_limit === "number" ? u.character_limit : null,
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    if ((await isSignedInUser(req)) === false) return json({ error: "Accesso richiesto", code: "auth", version: VERSION }, 401);
    const body = await req.json().catch(() => ({})) as { text?: unknown; targets?: unknown; check?: unknown };
    if (!DEEPL_API_KEY) return json({ error: "DEEPL_API_KEY mancante", code: "no_key", version: VERSION }, 500);
    if (body && body.check === true) return await usage();
    const text = body?.text;
    if (!text || typeof text !== "string") return json({ error: "text richiesto", version: VERSION }, 400);
    if (text.length > MAX_CHARS) return json({ error: "Testo troppo lungo", code: "too_long", version: VERSION }, 413);

    const asked = Array.isArray(body.targets) ? body.targets.filter((l) => typeof l === "string" && l in TARGETS) as string[] : [];
    const queue = ORDER.filter((l) => !asked.length || asked.includes(l));

    const out: Record<string, unknown> = {};
    const failed: Record<string, number> = {};
    let source = "";  // lingua del testo ("-" = una lingua che il sito non ha)
    let stop = 0;     // 456 o 403: inutile continuare con le altre lingue
    const one = async (lang: string) => {
      if (stop) { failed[lang] = stop; return; }
      if (lang === source) { out[lang] = text; return; }
      const r = lang === "pnb" ? await toPnb(text) : await deepl(text, TARGETS[lang]);
      if (!source && r.detected) source = SOURCE[String(r.detected).toUpperCase()] ?? "-";
      if (r.text) out[lang] = lang === source ? text : r.text;
      else {
        failed[lang] = r.status;
        if (r.status === 456 || r.status === 403) stop = r.status;
      }
    };
    // prima una lingua alla volta, finché si sa in che lingua è scritto il testo; poi le altre, 4 alla volta
    while (queue.length && !source && !stop) await one(queue.shift()!);
    await Promise.all(Array.from({ length: Math.min(PARALLEL, queue.length) }, async () => {
      while (queue.length) await one(queue.shift()!);
    }));

    const meta = { version: VERSION, source: source && source !== "-" ? source : null, failed };
    if (!Object.keys(out).length) {
      const st = Object.values(failed);
      return json({ error: "DeepL non ha tradotto il testo", code: codeFor(st), deepl_status: st[0] ?? null, _meta: meta }, 502);
    }
    out._meta = meta;
    return json(out);
  } catch (err) {
    console.error("translate-synopsis error:", err);
    return json({ error: String(err), version: VERSION }, 500);
  }
});
