// Edge Function: radio-now  (v271, la Radio)
// Dice che cosa sta suonando adesso una radio: «In onda: Artista — Canzone».
// La chiama il sito ogni mezzo minuto, solo mentre qualcuno ascolta quella radio.
//
// Come lo sa: molte radio, insieme alla musica, mandano ogni tanto una riga di
// testo con il titolo del brano (i «metadati ICY»). Il browser non sa leggerla;
// questa funzione si collega un attimo alla radio, legge quella riga e si
// stacca subito (pochi KB). Alcune radio non la mandano: allora il sito
// mostra solo il nome della radio.
//
// Sicurezza: non riceve indirizzi dal sito, solo il codice della radio
// nell'elenco pubblico Radio Browser (radio-browser.info): l'indirizzo lo
// prende da lì. Non si collega mai a indirizzi interni o privati e risponde
// solo con il titolo (niente audio): non si può usare per altro.
//
// Da creare su Supabase con questo stesso nome: radio-now
// (Edge Functions → Deploy a new function → Via Editor), poi nelle sue
// impostazioni spegni «Enforce JWT verification» (Verify JWT): la usano
// anche i visitatori senza account. Nessun secret da aggiungere.

const UA = 'LuxComicsRadio/1.0 (+https://noxmorningstar.com)';
const RB_SERVERS = ['de2', 'fi1', 'all', 'nl1', 'at1', 'de1']; // i primi due sono quelli attivi oggi; poi le riserve

const CORS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Max-Age': '86400',
};

type Now = { ok: boolean; title: string; artist: string; song: string; station: string };

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

// ---------- l'elenco Radio Browser: da codice a indirizzo (si ricorda per 6 ore) ----------
const urlCache = new Map<string, { url: string; name: string; t: number }>();
const nowCache = new Map<string, { data: Now; t: number }>();

function shuffled<T>(a: T[]): T[] {
  const b = a.slice();
  for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; }
  return b;
}

async function rbStation(uuid: string): Promise<{ url: string; name: string } | null> {
  const hit = urlCache.get(uuid);
  if (hit && Date.now() - hit.t < 6 * 3600e3) return hit;
  const base = Deno.env.get('RADIO_BROWSER_BASE'); // solo per le prove
  const hosts = base ? [base] : shuffled(RB_SERVERS.slice(0, 2)).concat(RB_SERVERS.slice(2)).map((s) => `https://${s}.api.radio-browser.info`);
  for (const host of hosts) {
    try {
      const r = await fetch(`${host}/json/stations/byuuid/${uuid}`, {
        headers: { 'User-Agent': UA, Accept: 'application/json' },
        signal: AbortSignal.timeout(5000),
      });
      if (!r.ok) continue;
      const list = await r.json();
      const st = Array.isArray(list) ? list[0] : null;
      if (!st) return null;
      const url = String(st.url_resolved || st.url || '').trim();
      if (!/^https?:\/\//i.test(url)) return null;
      const v = { url, name: String(st.name || '').trim(), t: Date.now() };
      urlCache.set(uuid, v);
      if (urlCache.size > 2000) urlCache.delete(urlCache.keys().next().value as string);
      return v;
    } catch (_) { /* il prossimo server */ }
  }
  throw new Error('radio-browser non risponde');
}

// ---------- niente indirizzi interni o privati ----------
function privateIp(ip: string): boolean {
  const v4 = ip.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (v4) {
    const [a, b] = [Number(v4[1]), Number(v4[2])];
    return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || (a === 192 && b === 0) || (a === 198 && (b === 18 || b === 19));
  }
  const x = ip.toLowerCase().replace(/^\[|\]$/g, '');
  if (x.includes(':')) {
    if (x === '::' || x === '::1') return true;
    const m = x.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (m) return privateIp(m[1]);
    return /^(fc|fd|fe8|fe9|fea|feb|ff)/.test(x);
  }
  return false;
}
async function hostAllowed(host: string): Promise<boolean> {
  const h = host.toLowerCase().replace(/\.$/, '');
  if (Deno.env.get('RADIO_ALLOW_PRIVATE') === '1') return true; // solo per le prove
  if (!h || h === 'localhost' || /\.(local|localhost|internal|intranet|lan|home|corp)$/.test(h)) return false;
  if (/^[\d.]+$/.test(h) || h.includes(':')) return !privateIp(h);
  try {
    const res = (typeof Deno.resolveDns === 'function')
      ? await Promise.allSettled([Deno.resolveDns(h, 'A'), Deno.resolveDns(h, 'AAAA')])
      : [];
    for (const r of res) if (r.status === 'fulfilled' && r.value.some((ip: string) => privateIp(ip))) return false;
  } catch (_) { /* senza DNS qui: decide la connessione */ }
  return true;
}

// ---------- la riga dei metadati ----------
function decodeMeta(bytes: Uint8Array): string {
  let end = bytes.length;
  while (end > 0 && bytes[end - 1] === 0) end--;
  const b = bytes.subarray(0, end);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(b); } catch (_) { return new TextDecoder('windows-1252').decode(b); }
}

function cleanTitle(raw: string, station: string): { title: string; artist: string; song: string } {
  const none = { title: '', artist: '', song: '' };
  let t = String(raw || '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim();
  // certi gruppi di radio aggiungono dati tecnici: Artista - text="Canzone" song_spot="M" MediaBaseId="…"
  const ih = t.match(/^(.*?)\s*-\s*text="([^"]*)"/);
  if (ih) t = (ih[1] ? ih[1] + ' - ' : '') + ih[2];
  t = t.replace(/\s+\w+="[^"]*".*$/, '').trim();
  if (!t || /^[-–—_.|:*\s]+$/.test(t)) return none;
  if (/^(unknown|untitled|n\/?a|null|undefined|none|no title|-)(\s*-\s*(unknown|untitled|n\/?a))?$/i.test(t)) return none;
  if (station && t.toLowerCase() === station.toLowerCase()) return none;
  if (/^https?:\/\//i.test(t) || /adw_ad=|adContext=|insertionType=/i.test(t)) return none;
  if (t.length > 160) t = t.slice(0, 157) + '…';
  const k = t.indexOf(' - ');
  const artist = k > 0 ? t.slice(0, k).trim() : '';
  const song = k > 0 ? t.slice(k + 3).trim() : '';
  return { title: t, artist: artist && song ? artist : '', song: artist && song ? song : '' };
}

function streamTitle(meta: string): string | null {
  const i = meta.indexOf("StreamTitle='");
  if (i === -1) return null;
  const rest = meta.slice(i + 13);
  // finisce con «';» prima del campo successivo (StreamUrl=…) o in fondo: così gli apostrofi nei titoli restano
  const m = rest.match(/^([\s\S]*?)';(?=\s*(?:Stream\w*=|[A-Za-z_]+=|$))/);
  return m ? m[1] : rest.replace(/';?\s*$/, '');
}

// legge i byte della radio finché arriva la prima riga di metadati (al massimo 3 blocchi)
async function readMeta(next: () => Promise<Uint8Array | null>, metaint: number): Promise<string | null> {
  let buf = new Uint8Array(0);
  const need = async (n: number): Promise<boolean> => {
    while (buf.length < n) {
      const c = await next();
      if (!c) return false;
      const b = new Uint8Array(buf.length + c.length);
      b.set(buf); b.set(c, buf.length); buf = b;
      if (buf.length > 400_000) return false;
    }
    return true;
  };
  let pos = 0;
  for (let block = 0; block < 3; block++) {
    if (!(await need(pos + metaint + 1))) return null;
    const len = buf[pos + metaint] * 16;
    if (!(await need(pos + metaint + 1 + len))) return null;
    if (len > 0) {
      const title = streamTitle(decodeMeta(buf.subarray(pos + metaint + 1, pos + metaint + 1 + len)));
      if (title !== null) return title;
    }
    pos += metaint + 1 + len;
    // non serve tenere l'audio già letto
    buf = buf.subarray(pos); pos = 0;
  }
  return null;
}

type Head = { status: number; headers: Headers };

// via fetch (la strada normale, anche https)
async function viaFetch(url: URL, signal: AbortSignal): Promise<{ head: Head; next: () => Promise<Uint8Array | null>; close: () => void }> {
  const r = await fetch(url, { headers: { 'Icy-MetaData': '1', 'User-Agent': UA, Accept: '*/*' }, redirect: 'manual', signal });
  const reader = r.body ? r.body.getReader() : null;
  return {
    head: { status: r.status, headers: r.headers },
    next: async () => { if (!reader) return null; const x = await reader.read(); return x.done ? null : x.value; },
    close: () => { try { reader ? reader.cancel() : r.body?.cancel(); } catch (_) { /* già chiusa */ } },
  };
}

// via una connessione semplice (per le vecchie radio che rispondono «ICY 200 OK», che fetch non capisce)
async function viaSocket(url: URL, signal: AbortSignal): Promise<{ head: Head; next: () => Promise<Uint8Array | null>; close: () => void }> {
  const https = url.protocol === 'https:';
  const port = Number(url.port || (https ? 443 : 80));
  const conn: Deno.Conn = https
    ? await Deno.connectTls({ hostname: url.hostname, port })
    : await Deno.connect({ hostname: url.hostname, port });
  const close = () => { try { conn.close(); } catch (_) { /* già chiusa */ } };
  signal.addEventListener('abort', close, { once: true });
  const req = `GET ${url.pathname || '/'}${url.search} HTTP/1.0\r\nHost: ${url.host}\r\nIcy-MetaData: 1\r\nUser-Agent: ${UA}\r\nAccept: */*\r\nConnection: close\r\n\r\n`;
  await conn.write(new TextEncoder().encode(req));
  const chunk = new Uint8Array(16384);
  const read = async (): Promise<Uint8Array | null> => { const n = await conn.read(chunk); return n === null ? null : chunk.slice(0, n); };
  // l'intestazione, fino alla riga vuota
  let head = new Uint8Array(0), cut = -1;
  while (cut === -1) {
    const c = await read();
    if (!c) throw new Error('la radio ha chiuso');
    const b = new Uint8Array(head.length + c.length); b.set(head); b.set(c, head.length); head = b;
    for (let i = 3; i < head.length; i++) if (head[i - 3] === 13 && head[i - 2] === 10 && head[i - 1] === 13 && head[i] === 10) { cut = i + 1; break; }
    if (cut === -1 && head.length > 32768) throw new Error('intestazione troppo lunga');
  }
  const lines = new TextDecoder('latin1').decode(head.subarray(0, cut)).split('\r\n');
  const status = Number((lines[0].match(/^(?:ICY|HTTP\/\d(?:\.\d)?)\s+(\d{3})/) || [])[1] || 0);
  const headers = new Headers();
  for (const l of lines.slice(1)) { const k = l.indexOf(':'); if (k > 0) { try { headers.append(l.slice(0, k).trim(), l.slice(k + 1).trim()); } catch (_) { /* riga strana */ } } }
  let first: Uint8Array | null = head.slice(cut);
  return {
    head: { status, headers },
    next: async () => { if (first && first.length) { const f = first; first = null; return f; } first = null; return await read(); },
    close,
  };
}

async function nowPlaying(startUrl: string, stationName: string): Promise<Now> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  let url = new URL(startUrl);
  try {
    for (let hop = 0; hop < 5; hop++) {
      if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error('indirizzo non valido');
      if (!(await hostAllowed(url.hostname))) throw new Error('indirizzo non permesso');
      let conn;
      try { conn = await viaFetch(url, ctrl.signal); } catch (e) {
        if (ctrl.signal.aborted) throw e;
        conn = await viaSocket(url, ctrl.signal); // per esempio «ICY 200 OK»
      }
      const { head } = conn;
      if (head.status >= 300 && head.status < 400) {
        const loc = head.headers.get('location');
        conn.close();
        if (!loc) throw new Error('rimando senza indirizzo');
        url = new URL(loc, url);
        continue;
      }
      if (head.status !== 200) { conn.close(); throw new Error('la radio risponde ' + head.status); }
      const station = (head.headers.get('icy-name') || stationName || '').trim();
      const metaint = Number(head.headers.get('icy-metaint') || 0);
      if (!(metaint > 0 && metaint <= 262144)) { conn.close(); return { ok: true, title: '', artist: '', song: '', station }; }
      let raw: string | null = null;
      try { raw = await readMeta(conn.next, metaint); } finally { conn.close(); }
      const c = cleanTitle(raw || '', station);
      return { ok: true, title: c.title, artist: c.artist, song: c.song, station };
    }
    throw new Error('troppi rimandi');
  } finally {
    clearTimeout(timer);
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'GET' && req.method !== 'POST') return json({ ok: false, error: 'usa GET' }, 405);
  let id = new URL(req.url).searchParams.get('id') || '';
  if (!id && req.method === 'POST') { try { id = String((await req.json()).id || ''); } catch (_) { /* niente corpo */ } }
  id = id.trim().toLowerCase();
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id)) return json({ ok: false, error: 'codice della radio non valido' }, 400);

  const hit = nowCache.get(id);
  if (hit && Date.now() - hit.t < 12000) return json(hit.data);
  try {
    const st = await rbStation(id);
    if (!st) return json({ ok: false, error: 'radio non trovata', title: '' }); // 200: il sito smette solo con questa radio
    const data = await nowPlaying(st.url, st.name);
    nowCache.set(id, { data, t: Date.now() });
    if (nowCache.size > 2000) nowCache.delete(nowCache.keys().next().value as string);
    return json(data);
  } catch (e) {
    // la radio non risponde o non manda titoli: il sito mostra solo il nome
    return json({ ok: true, title: '', artist: '', song: '', station: '', note: String((e as Error)?.message || e).slice(0, 120) });
  }
});
