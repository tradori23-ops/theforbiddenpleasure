// Edge Function: descrivi-pagine  (v308, «Crea il PDF» in Amministra)
// Fa descrivere a Claude (Anthropic) le pagine di un fumetto, una immagine per volta: chi compare, cosa succede,
// dove, e il testo dei fumetti parola per parola. Le descrizioni servono a chi usa un lettore di schermo, alle
// pagine per Google e al testo invisibile dentro il PDF.
// Si chiama con POST e un JSON:
//   { "modo": "controlla" }                     → { ok, versione, modello, chiave }  (il permesso e la chiave ci sono?)
//   { "modo": "pagina", "immagine": base64, … } → { ok, pagina: {…} }             (una pagina)
//   { "modo": "sinossi", "pagine": […], … }     → { ok, sinossi, sinossi_en, titolo, personaggio, generi, adulti }
//   { "modo": "traduci", "testi": […], … }      → { ok, en: […] }                   (le correzioni, in inglese)
// Se Claude non vuole descrivere un'immagine risponde { ok: true, rifiutata: true }: la pagina si scrive a mano.
//
// La usano solo chi amministra e chi ha il permesso di «Crea il PDF»: lo chiede al database (lux_puo_creare_pdf)
// con l'accesso di chi la chiama. Serve il file SQL pdf_v308.sql.
//
// Variabili d'ambiente (Supabase → Edge Functions → Secrets):
// - ANTHROPIC_API_KEY  la chiave di Claude, creata nella console di Anthropic (non va mai scritta nel sito)
// - ANTHROPIC_MODEL    facoltativa: il modello (di base claude-opus-5-5; più economico: claude-sonnet-5-5)
// SUPABASE_URL e le chiavi del progetto le mette Supabase da solo.
// «Verify JWT» (verifica JWT): spento, come per translate-synopsis (il controllo lo fa la funzione).

const VERSION = 308;
const KEY = (Deno.env.get("ANTHROPIC_API_KEY") ?? "").trim();
const MODEL = (Deno.env.get("ANTHROPIC_MODEL") ?? "").trim() || "claude-opus-5-5";
const API = ((Deno.env.get("ANTHROPIC_API_URL") ?? "").trim() || "https://api.anthropic.com").replace(/\/+$/, "") + "/v1/messages";
const API_VERSION = "2023-06-01";
const SUPABASE_URL = (Deno.env.get("SUPABASE_URL") ?? "").replace(/\/+$/, "");

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// le lingue del sito: in quale scrivere la descrizione principale (l'inglese c'è sempre)
const LANG_NAME: Record<string, string> = {
  it: "Italian", en: "English", es: "Spanish", fr: "French", de: "German", pt: "Brazilian Portuguese", ro: "Romanian",
  ru: "Russian", zh: "Simplified Chinese", ja: "Japanese", hi: "Hindi", bn: "Bengali", ar: "Arabic",
  pnb: "Punjabi (Shahmukhi script)",
};
const ROLES: Record<string, string> = {
  copertina: "the front cover",
  tavola: "a page of the story",
  dediche: "the closing page (conclusions, acknowledgements or dedications)",
  retro: "the back cover",
};

// ---------------------------------------------------------------------------
// Chi chiama: deve aver fatto l'accesso e avere il permesso (lo dice il database, con il suo accesso)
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
  if (!SUPABASE_URL || Date.now() - lastSearch < 30_000) return "";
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
type Fail = { status: number; code: string; error: string };
async function checkPermission(req: Request): Promise<Fail | null> {
  const t = readToken(req);
  const c = (t?.claims ?? {}) as { sub?: unknown; role?: unknown; exp?: unknown };
  if (!t || c.role !== "authenticated" || typeof c.sub !== "string" || !c.sub) return { status: 401, code: "auth", error: "Accesso richiesto" };
  if (typeof c.exp === "number" && c.exp * 1000 < Date.now() - 30_000) return { status: 401, code: "auth", error: "Accesso scaduto" };
  for (let attempt = 0; attempt < 2; attempt++) {
    const key = await keyForAuth();
    if (!key) return { status: 503, code: "supabase", error: "Non riesco a controllare il permesso adesso" };
    let r: Response;
    try {
      r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/lux_puo_creare_pdf`, {
        method: "POST", headers: { apikey: key, Authorization: `Bearer ${t.token}`, "Content-Type": "application/json" }, body: "{}",
      });
    } catch (_e) { return { status: 503, code: "supabase", error: "Supabase non raggiungibile" }; }
    if (r.ok) {
      const v = await r.json().catch(() => null);
      return v === true ? null : { status: 403, code: "permesso", error: "Serve il permesso di usare «Crea il PDF»" };
    }
    const body = await r.text().catch(() => "");
    if (r.status === 404 || /PGRST202|lux_puo_creare_pdf/.test(body)) return { status: 500, code: "sql", error: "Manca il file SQL pdf_v308.sql su Supabase" };
    if (r.status === 401 || r.status === 403) {
      if ((await keyAccepted(key)) === false) { workingKey = ""; lastSearch = 0; continue; }
      return { status: 401, code: "auth", error: "Accesso non valido: rientra nel sito" };
    }
    return { status: 503, code: "supabase", error: `Supabase ${r.status}` };
  }
  return { status: 503, code: "supabase", error: "Non riesco a controllare il permesso adesso" };
}

// ---------------------------------------------------------------------------
// Claude: risposta in JSON con lo schema dato (se il formato non è accettato, con uno strumento obbligato)
type Usage = Record<string, unknown> | null;
type Reply =
  | { ok: true; data: Record<string, unknown>; usage: Usage }
  | { ok: true; refused: true; category: string | null; usage: Usage }
  | { ok: false; status: number; code: string; error: string; claude_status?: number };
let useTool = false;
async function claude(system: unknown[], content: unknown[], schema: Record<string, unknown>, name: string, maxTokens: number): Promise<Reply> {
  let max = maxTokens;
  for (let attempt = 0; attempt < 5; attempt++) {
    const body: Record<string, unknown> = { model: MODEL, max_tokens: max, system, messages: [{ role: "user", content }] };
    if (useTool) {
      body.tools = [{ name, description: "Return the result.", input_schema: schema }];
      body.tool_choice = { type: "tool", name };
    } else {
      body.output_config = { format: { type: "json_schema", schema } };
    }
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 150_000);
    let r: Response;
    try {
      r = await fetch(API, {
        method: "POST", signal: ctl.signal,
        headers: { "x-api-key": KEY, "anthropic-version": API_VERSION, "content-type": "application/json" },
        body: JSON.stringify(body),
      });
    } catch (_e) {
      clearTimeout(timer);
      if (attempt < 2) { await sleep(1500 * (attempt + 1)); continue; }
      return { ok: false, status: 502, code: "rete", error: "Claude non raggiungibile" };
    }
    const text = await r.text().catch(() => "");
    clearTimeout(timer);
    // deno-lint-ignore no-explicit-any
    let j: any = null;
    try { j = JSON.parse(text); } catch (_e) { j = null; }
    if (r.ok && j) {
      if (j.stop_reason === "refusal") return { ok: true, refused: true, category: j.stop_details?.category ?? null, usage: j.usage ?? null };
      let data: unknown = null;
      // deno-lint-ignore no-explicit-any
      const blocks: any[] = Array.isArray(j.content) ? j.content : [];
      if (useTool) data = blocks.find((b) => b && b.type === "tool_use")?.input ?? null;
      else {
        const t = blocks.find((b) => b && b.type === "text");
        try { data = t ? JSON.parse(String(t.text)) : null; } catch (_e) { data = null; }
      }
      if (data && typeof data === "object" && !Array.isArray(data)) return { ok: true, data: data as Record<string, unknown>, usage: j.usage ?? null };
      if (j.stop_reason === "max_tokens" && attempt < 3) { max = Math.min(max * 2, 16000); continue; }
      if (attempt < 1) continue;
      return { ok: false, status: 502, code: "formato", error: "Risposta di Claude non leggibile" };
    }
    const status = r.status;
    const type = String(j?.error?.type ?? "");
    const msg = String(j?.error?.message ?? text ?? "").slice(0, 300);
    if (status === 400 && !useTool && /output_config|json_schema|output_format/i.test(msg)) { useTool = true; continue; }
    if (status === 401 || type === "authentication_error") return { ok: false, status: 502, code: "chiave_non_valida", claude_status: status, error: msg };
    if (/credit balance|billing|purchase credits/i.test(msg)) return { ok: false, status: 502, code: "credito", claude_status: status, error: msg };
    if (status === 404 && /model/i.test(msg)) return { ok: false, status: 502, code: "modello", claude_status: status, error: msg };
    if (status === 413 || /too large|exceeds/i.test(msg) && status === 400) return { ok: false, status: 413, code: "troppo_grande", claude_status: status, error: msg };
    if ((status === 429 || status === 529 || status >= 500) && attempt < 4) {
      const wait = Number(r.headers.get("retry-after"));
      await sleep(wait > 0 && wait <= 20 ? wait * 1000 : 1200 * 2 ** attempt + Math.random() * 500);
      continue;
    }
    if (status === 429 || status === 529) return { ok: false, status: 503, code: "occupato", claude_status: status, error: msg };
    return { ok: false, status: 502, code: "claude", claude_status: status, error: msg };
  }
  return { ok: false, status: 503, code: "occupato", error: "Claude è occupato: riprova tra poco" };
}

// ---------------------------------------------------------------------------
// i dati che arrivano dal sito: solo quello che serve, con dei limiti
// deno-lint-ignore no-explicit-any
type Any = any;
const str = (v: unknown, max: number) => (typeof v === "string" ? v : v == null ? "" : String(v)).replace(/\u0000/g, "").trim().slice(0, max);
const int = (v: unknown, min: number, max: number, dflt: number) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n >= min && n <= max ? n : dflt;
};
const lang = (v: unknown) => { const l = str(v, 4).toLowerCase(); return LANG_NAME[l] ? l : "it"; };
function base64Of(v: unknown, max: number): string | null {
  let s = typeof v === "string" ? v.trim() : "";
  const m = /^data:[^;,]+;base64,/i.exec(s);
  if (m) s = s.slice(m[0].length);
  if (!s || s.length > max || !/^[A-Za-z0-9+/=\s]+$/.test(s)) return null;
  return s.replace(/\s+/g, "");
}
const mediaType = (v: unknown) => { const t = str(v, 20).toLowerCase(); return ["image/jpeg", "image/png", "image/webp"].includes(t) ? t : "image/jpeg"; };
function castOf(v: unknown): { name: string; role: string; note: string }[] {
  return (Array.isArray(v) ? v : []).slice(0, 24).map((c: Any) => ({ name: str(c?.nome, 60), role: str(c?.ruolo, 120), note: str(c?.note, 300) })).filter((c) => c.name);
}
function seriesOf(v: Any): string {
  if (!v || typeof v !== "object") return "";
  const name = str(v.nome, 120), ch = int(v.capitolo, 1, 9999, 0);
  const prev = v.precedente && typeof v.precedente === "object" ? v.precedente : null;
  let s = name ? `Series: ${name}${ch ? `, chapter ${ch}` : ""}.` : "";
  if (prev) {
    const pt = str(prev.titolo, 200), ps = str(prev.sinossi, 1500);
    if (pt || ps) s += `\nPrevious chapter${pt ? ` «${pt}»` : ""}${ps ? `: ${ps}` : ""}`;
  }
  return s;
}
const strings = (v: unknown, n: number, max: number) => (Array.isArray(v) ? v : []).map((x) => str(x, max)).filter(Boolean).slice(0, n);
function canonical(names: string[], cast: { name: string }[]): string[] {
  const out: string[] = [];
  names.forEach((n) => {
    const hit = cast.find((c) => c.name.toLowerCase() === n.toLowerCase());
    if (hit && !out.includes(hit.name)) out.push(hit.name);
  });
  return out;
}

// ---------------------------------------------------------------------------
const PAGE_SCHEMA = {
  type: "object",
  properties: {
    descrizione: { type: "string" },
    descrizione_en: { type: "string" },
    scritte: { type: "string" },
    lingua_scritte: { type: "string" },
    personaggi: { type: "array", items: { type: "string" } },
    sconosciuti: { type: "array", items: { type: "string" } },
    adulti: { type: "boolean" },
    titolo_letto: { type: "string" },
    dubbi: { type: "string" },
  },
  required: ["descrizione", "descrizione_en", "scritte", "lingua_scritte", "personaggi", "sconosciuti", "adulti", "titolo_letto", "dubbi"],
  additionalProperties: false,
};
function pageSystem(main: string, cast: { name: string; role: string; note: string }[], hasSheet: boolean): string {
  const L = LANG_NAME[main];
  const castText = cast.length
    ? cast.map((c) => `- ${c.name}${c.role ? ` — ${c.role}` : ""}${c.note ? `: ${c.note}` : ""}`).join("\n")
    : "(no list was given)";
  return `You write page-by-page descriptions of comics published by LUX COMICS & MEDUSA COMICS, a gothic comics house. Your descriptions are read aloud by screen readers to blind and low-vision readers, shown to search engines, and stored as a hidden text layer inside the comic's PDF. Someone who cannot see the page must be able to follow the story from them.

How to describe a page:
- Describe only what is visible. Never invent events, names, places or dialogue. If something is ambiguous or unreadable, say so briefly instead of guessing.
- Follow the reading order of the panels (left to right, top to bottom, unless the layout clearly says otherwise). Describe the panels in order in a compact way; do not number them.
- Say who is there, what they do, where it happens, and the mood (light, weather, expressions) when it matters for the story. You may quote a short key line of dialogue.
- Covers: describe the image and mention the title and any other text printed on it.
- Length: about 40 to 90 words for a page of the story, 25 to 60 words for a cover or a text page. Plain sentences: no lists, no markdown, no preamble such as "This page shows".
- Write the description in ${L} ("descrizione") and in English ("descrizione_en"). The two must say the same thing. If the main language is English, write the same text in both.

Lettering ("scritte"):
- Transcribe every piece of text on the page exactly as written, in its original language and spelling: speech and thought balloons, captions, signs, sound effects, titles. Keep the reading order, one balloon or caption per line. When the speaker is clear, start the line with the name and a colon (for example: "Lucio: You're late."). Put sound effects in square brackets, like [CRASH].
- Do not translate the lettering. If there is no text, use "". "lingua_scritte" is the ISO 639-1 code of the lettering's language (for example "en" or "it"), or "" if there is no text.

Characters:
- These are the site's characters${hasSheet ? " (the first image is a reference sheet with their portraits, each with the name written under it)" : ""}:
${castText}
- Use one of these names only when you are confident: the drawn character clearly matches the portrait, the name appears in the lettering, or the earlier pages already established who it is. Otherwise describe the person (for example "a man in a dark coat", in ${L}) and add a short label for them to "sconosciuti", in ${L}.
- "personaggi" lists the site characters who appear on this page, with the exact names from the list above.

Adult content: if the page contains nudity, sexual content or graphic gore, set "adulti" to true and describe it in neutral, non-graphic words, as in a museum caption. Otherwise "adulti" is false.

"titolo_letto": on a cover, the title exactly as printed; on any other page, "".
"dubbi": in ${L}, a short note on anything you could not read or identify with certainty (for example a balloon too small to read); "" if none.`;
}

async function modePage(b: Any): Promise<Response> {
  const img = base64Of(b.immagine, 9_500_000);
  if (!img) return json({ error: "immagine mancante o troppo grande", code: "immagine", versione: VERSION }, 400);
  const main = lang(b.lingua);
  const cast = castOf(b.personaggi);
  const sheet = base64Of(b.cast, 3_500_000);
  const role = ROLES[str(b.ruolo, 12)] ? str(b.ruolo, 12) : "tavola";
  const n = int(b.numero, 1, 500, 1), tot = int(b.totale, 1, 500, n);
  const title = str(b.titolo, 200);
  const series = seriesOf(b.serie);
  const before = (Array.isArray(b.prima) ? b.prima : []).slice(-40).map((p: Any) => {
    const pn = int(p?.n, 1, 500, 0), r = ROLES[str(p?.ruolo, 12)] ? str(p?.ruolo, 12) : "tavola", tx = str(p?.testo, 700);
    return pn && tx ? `- p. ${pn} (${r}): ${tx}` : "";
  }).filter(Boolean).join("\n");

  const sys = [{ type: "text", text: pageSystem(main, cast, !!sheet), ...(sheet ? {} : { cache_control: { type: "ephemeral" } }) }];
  const content: Any[] = [];
  if (sheet) content.push({ type: "image", source: { type: "base64", media_type: "image/jpeg", data: sheet }, cache_control: { type: "ephemeral" } });
  content.push({ type: "image", source: { type: "base64", media_type: mediaType(b.tipo), data: img } });
  const ctx = [
    `Describe this image: page ${n} of ${tot} of the PDF, ${ROLES[role]}.`,
    title ? `Title of the comic: «${title}».` : "The title is not known yet: if this is the cover, read it.",
    series,
    before ? `Pages already described (for continuity: keep the same names for the same people; do not repeat these descriptions):\n${before}` : "",
  ].filter(Boolean).join("\n\n");
  content.push({ type: "text", text: ctx });

  const r = await claude(sys, content, PAGE_SCHEMA, "descrivi_pagina", 2000);
  if (!r.ok) return json({ error: r.error, code: r.code, claude_status: r.claude_status ?? null, versione: VERSION }, r.status);
  if ("refused" in r) return json({ ok: true, versione: VERSION, modello: MODEL, rifiutata: true, categoria: r.category, uso: r.usage });
  const d = r.data;
  const it = str(d.descrizione, 2000), en = str(d.descrizione_en, 2000) || (main === "en" ? it : "");
  const pagina = {
    descrizione: it || en,
    descrizione_en: main === "en" ? (it || en) : en,
    scritte: str(d.scritte, 6000),
    lingua_scritte: /^[a-z]{2,3}$/.test(str(d.lingua_scritte, 3).toLowerCase()) ? str(d.lingua_scritte, 3).toLowerCase() : "",
    personaggi: canonical(strings(d.personaggi, 20, 60), cast),
    sconosciuti: strings(d.sconosciuti, 12, 80),
    adulti: d.adulti === true,
    titolo_letto: role === "copertina" || role === "retro" ? str(d.titolo_letto, 200) : "",
    dubbi: str(d.dubbi, 400),
  };
  return json({ ok: true, versione: VERSION, modello: MODEL, pagina, uso: r.usage });
}

// ---------------------------------------------------------------------------
const SYN_SCHEMA = {
  type: "object",
  properties: {
    sinossi: { type: "string" },
    sinossi_en: { type: "string" },
    titolo: { type: "string" },
    personaggio: { type: "string" },
    generi: { type: "array", items: { type: "string" } },
    adulti: { type: "boolean" },
  },
  required: ["sinossi", "sinossi_en", "titolo", "personaggio", "generi", "adulti"],
  additionalProperties: false,
};
async function modeSynopsis(b: Any): Promise<Response> {
  const main = lang(b.lingua), L = LANG_NAME[main];
  const pages = (Array.isArray(b.pagine) ? b.pagine : []).slice(0, 400).map((p: Any) => ({
    n: int(p?.n, 1, 500, 0), r: ROLES[str(p?.ruolo, 12)] ? str(p?.ruolo, 12) : "tavola", t: str(p?.testo, 1500), s: str(p?.scritte, 2500), a: p?.adulti === true,
  })).filter((p: Any) => p.n && (p.t || p.s));
  if (!pages.length) return json({ error: "descrizioni mancanti", code: "pagine", versione: VERSION }, 400);
  const ids = (Array.isArray(b.personaggi) ? b.personaggi : []).slice(0, 24).map((c: Any) => ({ id: str(c?.id, 60), name: str(c?.nome, 60) })).filter((c: Any) => c.id);
  const genres = strings(b.generi, 60, 60);
  const title = str(b.titolo, 200);
  const series = seriesOf(b.serie);
  const sys = [{ type: "text", text: `You write the synopsis of a comic chapter for the catalog of LUX COMICS & MEDUSA COMICS, using the page-by-page descriptions of the chapter (they were written by looking at each page) and its lettering.
- "sinossi": 2 to 4 sentences in ${L}, like the text on the back of a book: who, where, what is at stake. Present tense. Do not reveal how the chapter ends. Do not invent anything that is not in the descriptions. No title, no hashtags, no quotes longer than a few words.
- "sinossi_en": the same synopsis in English, with the same meaning. If the main language is English, the same text.
- "titolo": the title as printed on the cover, if the descriptions say it; otherwise "" (do not make one up).
- "personaggio": the main character, chosen among these ids (write the id exactly): ${ids.map((c: Any) => `${c.id}${c.name && c.name !== c.id ? ` (${c.name})` : ""}`).join(", ") || "(none)"}; "" if none of them is clearly the protagonist.
- "generi": 0 to 3 genres that fit the chapter, chosen only from this list and spelled exactly as written: ${genres.join(", ") || "(none)"}.
- "adulti": true if any page was marked as adult content or the story is clearly for adults; otherwise false.`, cache_control: { type: "ephemeral" } }];
  const text = [
    title ? `Title: «${title}».` : "",
    series,
    "Pages:",
    pages.map((p: Any) => `p. ${p.n} (${ROLES[p.r]})${p.a ? " [adult content]" : ""}: ${p.t}${p.s ? `\nLettering: ${p.s.replace(/\n+/g, " / ")}` : ""}`).join("\n\n"),
  ].filter(Boolean).join("\n\n").slice(0, 160_000);
  const r = await claude(sys, [{ type: "text", text }], SYN_SCHEMA, "scrivi_sinossi", 1500);
  if (!r.ok) return json({ error: r.error, code: r.code, claude_status: r.claude_status ?? null, versione: VERSION }, r.status);
  if ("refused" in r) return json({ ok: true, versione: VERSION, modello: MODEL, rifiutata: true, categoria: r.category, uso: r.usage });
  const d = r.data;
  const pid = str(d.personaggio, 60);
  const okId = ids.find((c: Any) => c.id.toLowerCase() === pid.toLowerCase());
  const gl = strings(d.generi, 3, 60).map((g) => genres.find((x) => x.toLowerCase() === g.toLowerCase())).filter((g): g is string => !!g);
  const syn = str(d.sinossi, 1500), synEn = str(d.sinossi_en, 1500) || (main === "en" ? syn : "");
  return json({
    ok: true, versione: VERSION, modello: MODEL,
    sinossi: syn || synEn, sinossi_en: main === "en" ? (syn || synEn) : synEn,
    titolo: str(d.titolo, 200), personaggio: okId ? okId.id : "", generi: Array.from(new Set(gl)), adulti: d.adulti === true, uso: r.usage,
  });
}

// ---------------------------------------------------------------------------
const TR_SCHEMA = {
  type: "object",
  properties: { traduzioni: { type: "array", items: { type: "string" } } },
  required: ["traduzioni"],
  additionalProperties: false,
};
async function modeTranslate(b: Any): Promise<Response> {
  const from = lang(b.lingua);
  const texts = (Array.isArray(b.testi) ? b.testi : []).slice(0, 400).map((x: unknown) => str(x, 2500));
  if (!texts.length) return json({ ok: true, versione: VERSION, en: [] });
  if (from === "en") return json({ ok: true, versione: VERSION, en: texts });
  const sys = [{ type: "text", text: `Translate each text from ${LANG_NAME[from]} into English. They are descriptions of comic pages for screen readers (alt text) or the synopsis of a comic. Keep the meaning, the tone and every name unchanged. Text between «» or quotation marks that comes from the comic's balloons must stay exactly as it is. Return "traduzioni" with one English text for each input text, in the same order (an empty input gives an empty output).` }];
  const text = texts.map((t: string, i: number) => `[${i + 1}]\n${t}`).join("\n\n");
  const r = await claude(sys, [{ type: "text", text: `There are ${texts.length} texts.\n\n${text}` }], TR_SCHEMA, "traduci", Math.min(16000, 400 + Math.ceil(text.length / 2)));
  if (!r.ok) return json({ error: r.error, code: r.code, claude_status: r.claude_status ?? null, versione: VERSION }, r.status);
  if ("refused" in r) return json({ ok: true, versione: VERSION, rifiutata: true, categoria: r.category });
  const out = Array.isArray(r.data.traduzioni) ? (r.data.traduzioni as unknown[]).map((x) => str(x, 3000)) : [];
  if (out.length !== texts.length) return json({ error: "traduzioni incomplete", code: "formato", versione: VERSION }, 502);
  return json({ ok: true, versione: VERSION, modello: MODEL, en: out, uso: r.usage });
}

// ---------------------------------------------------------------------------
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Solo POST", versione: VERSION }, 405);
  try {
    const no = await checkPermission(req);
    if (no) return json({ error: no.error, code: no.code, versione: VERSION }, no.status);
    const raw = await req.text();
    if (raw.length > 14_000_000) return json({ error: "Richiesta troppo grande", code: "troppo_grande", versione: VERSION }, 413);
    let b: Any = {};
    try { b = JSON.parse(raw || "{}"); } catch (_e) { return json({ error: "JSON non valido", versione: VERSION }, 400); }
    const mode = str(b?.modo, 20);
    if (mode === "controlla") return json({ ok: true, versione: VERSION, modello: MODEL, chiave: !!KEY });
    if (!KEY) return json({ error: "Manca ANTHROPIC_API_KEY tra i secret di Supabase", code: "no_key", versione: VERSION }, 500);
    if (mode === "pagina") return await modePage(b);
    if (mode === "sinossi") return await modeSynopsis(b);
    if (mode === "traduci") return await modeTranslate(b);
    return json({ error: "modo sconosciuto", versione: VERSION }, 400);
  } catch (err) {
    console.error("descrivi-pagine:", err);
    return json({ error: String(err), versione: VERSION }, 500);
  }
});
