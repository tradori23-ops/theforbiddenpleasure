// Edge Function: radio-now  (v280, la Radio)
// Dice che cosa sta suonando adesso una radio: «In onda: Artista — Canzone»,
// con la copertina del disco quando si trova. La usa il sito solo mentre
// qualcuno ascolta quella radio (v280: «in diretta», vedi sotto).
//
// Come lo sa: molte radio, insieme alla musica, mandano ogni tanto una riga di
// testo con il titolo del brano (i «metadati ICY»). Il browser non sa leggerla;
// questa funzione si collega un attimo alla radio, legge quella riga e si
// stacca subito (pochi KB). Alcune radio non la mandano: allora il sito
// mostra solo il nome della radio.
//
// v273 · la copertina: con artista e canzone, la funzione cerca la copertina
// del disco nei cataloghi pubblici di iTunes (Apple) e, se lì non c'è, di
// Deezer. La usa solo se artista e titolo corrispondono davvero (meglio
// nessuna copertina che quella sbagliata). Il sito la mostra nella Radio,
// nella Home e sullo schermo bloccato del telefono.
// v273 · il logo: con «&logo=1» risponde con il logo della radio (preso dal
// suo sito, come dice l'elenco Radio Browser): così il sito può disegnarlo
// sulla copertina della radio, quando la canzone non ha la sua.
// v277 · il logo anche dal sito della radio: quando l'elenco Radio Browser non
// ha il logo, o ha solo un'iconcina minuscola, la funzione lo cerca nella
// pagina principale del sito della radio (l'icona per l'iPhone, quella delle
// app, l'immagine del sito) e sceglie la più grande e quadrata.
// v279 · più loghi, e più grandi: prima di aprire il sito della radio la
// funzione chiede l'icona più grande che conosce il servizio delle icone di
// Google (gli manda solo l'indirizzo del sito della radio, niente di chi
// ascolta); ai siti delle radio si presenta come un browser (alcuni rifiutano
// i programmi sconosciuti); apre il sito della radio anche quando il logo
// trovato è solo medio (sulla copertina grande verrebbe sfocato); tiene anche
// i loghi piccoli (il sito li mette al centro della copertina). Le risposte
// dicono la versione («v»: 279): così il sito può avvisare chi amministra se
// la funzione su Supabase è vecchia.
// v280 · in diretta: con «&live=1» la funzione resta collegata alla radio
// mentre la si ascolta e manda al sito la canzone nuova appena la radio la
// annuncia (un flusso di eventi, «text/event-stream»): così canzone e copertina
// cambiano subito, e il sito la chiama molte meno volte (una ogni 100 secondi,
// prima una ogni 30). Se iTunes è lento, la copertina si chiede intanto anche a
// Deezer. Il logo: tutte le strade insieme (prima una dopo l'altra), i loghi
// di TuneIn nella versione grande, e anche il sito che la radio indica nella
// sua diretta («icy-url»), quando quello dell'elenco è vecchio.
// v277 · i titoli più puliti: certe radio mandano anche la canzone dopo
// («Artista - Canzone - seguirà: Altro - Altra») o una scritta davanti
// («In onda: …», «Now playing: …»): resta solo la canzone di adesso, e così
// si trova anche la sua copertina.
//
// Sicurezza: non riceve indirizzi dal sito, solo il codice della radio
// nell'elenco pubblico Radio Browser (radio-browser.info): l'indirizzo lo
// prende da lì. Non si collega mai a indirizzi interni o privati; risponde
// solo con il titolo e la copertina (niente audio) e, per il logo, solo con
// un'immagine vera (PNG, JPEG, GIF, WebP, ICO, AVIF; al massimo 2 MB): non si
// può usare per altro. Dal sito della radio legge solo l'inizio della pagina
// principale (al massimo 400 KB) e il suo elenco delle icone (64 KB).
//
// Da creare su Supabase con questo stesso nome: radio-now
// (Edge Functions → Deploy a new function → Via Editor), poi nelle sue
// impostazioni spegni «Enforce JWT verification» (Verify JWT): la usano
// anche i visitatori senza account. Nessun secret da aggiungere.

const UA = 'LuxComicsRadio/1.1 (+https://noxmorningstar.com)';
const VERSION = 280; // v279: nelle risposte («v»), per sapere se su Supabase c'è questa versione
// v279: per i siti delle radio e le icone, come un browser (alcuni siti rifiutano i programmi che non conoscono)
const WEB_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36 LuxComicsRadio/1.2';
const RB_SERVERS = ['de2', 'fi1', 'all', 'nl1', 'at1', 'de1']; // i primi due sono quelli attivi oggi; poi le riserve

const CORS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Max-Age': '86400',
};

type Now = {
  ok: boolean; title: string; artist: string; song: string; station: string;
  art?: string; artSize?: number; album?: string;
};
type Station = { url: string; name: string; favicon: string; home: string; cc: string; t: number };
// v280: il sito che la radio indica nella sua diretta («icy-url»), per cercare il logo anche lì
const icyCache = new Map<string, { url: string; t: number }>();

function json(body: unknown, status = 200): Response {
  const b = body && typeof body === 'object' && !Array.isArray(body) ? { ...(body as Record<string, unknown>), v: VERSION } : body; // (v279)
  return new Response(JSON.stringify(b), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

// ---------- l'elenco Radio Browser: da codice a indirizzo (si ricorda per 6 ore) ----------
const urlCache = new Map<string, Station>();
const nowCache = new Map<string, { data: Now; t: number }>(); // (v280: per 5 secondi, prima 12)

function shuffled<T>(a: T[]): T[] {
  const b = a.slice();
  for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; }
  return b;
}

function trimMap<K, V>(m: Map<K, V>, max: number) {
  while (m.size > max) m.delete(m.keys().next().value as K);
}

async function rbStation(uuid: string): Promise<Station | null> {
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
      const fav = String(st.favicon || '').trim();
      const home = String(st.homepage || '').trim(); // v277: il sito della radio (per il logo)
      const v: Station = {
        url,
        name: String(st.name || '').trim(),
        favicon: /^https?:\/\/[^\s"'<>]+$/i.test(fav) ? fav : '',
        home: /^https?:\/\/[^\s"'<>]+$/i.test(home) ? home : '',
        cc: String(st.countrycode || '').trim().toUpperCase(),
        t: Date.now(),
      };
      urlCache.set(uuid, v);
      trimMap(urlCache, 2000);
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

// v277: «Artista - Canzone - seguirà: Altro - Altra», «Now playing: Artista - Canzone», «In onda: …»: resta solo la
// canzone di adesso (se dopo la scritta non resta niente, il titolo resta com'era)
const NOW_WORDS = String.raw`now\s*playing|np|on\s*air|onair|in\s*onda(?:\s*ora)?|ora\s*in\s*onda|adesso\s*in\s*onda|stai\s*ascoltando|state\s*ascoltando|` +
  String.raw`you(?:'re|\s+are)\s*listening(?:\s+to)?|currently\s*playing|current\s*track|playing\s*now|ahora\s*suena|sonando\s*ahora|en\s*ce\s*moment|` +
  String.raw`actuellement|jetzt\s*l[aä]uft|nu\s*speelt|tocando\s*agora|agora\s*tocando`;
const NEXT_WORDS = String.raw`seguir[aà]|a\s*seguire|segue|subito\s*dopo|dopo|poi|next(?:\s*up)?|up\s*next|coming\s*(?:up|next)|then|later|danach|` +
  String.raw`als\s*n[aä]chstes|n[aä]chster?\s*(?:titel|song)?|ensuite|[aà]\s*suivre|puis|despu[eé]s|a\s*continuaci[oó]n|siguiente|em\s*seguida|depois|` +
  String.raw`a\s*seguir|daarna|volgende|prossim[oa](?:\s*brano|\s*canzone)?`;
const NOW_RE = new RegExp('^\\s*(?:' + NOW_WORDS + ')\\s*[:：»|]\\s*', 'i'); // (solo con «:», non con il trattino: «On Air - Canzone» può essere un artista)
const NEXT_RE = new RegExp('(?:^|\\s*[-–—|•·\\/(\\[]\\s*|\\s+)(?:' + NEXT_WORDS + ')\\s*[:：»>]\\s*.*$', 'i'); // (la parola da sola: «Napoli:» no)
function dropExtras(t: string): string {
  let x = String(t || '');
  const a = x.replace(NOW_RE, '').trim();
  if (a) x = a;
  const b = x.replace(NEXT_RE, '').replace(/[\s\-–—|•·\/>»]+$/, '').trim();
  if (b) x = b;
  return x;
}

function cleanTitle(raw: string, station: string): { title: string; artist: string; song: string } {
  const none = { title: '', artist: '', song: '' };
  // deno-lint-ignore no-control-regex
  let t = String(raw || '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim();
  // certi gruppi di radio aggiungono dati tecnici: Artista - text="Canzone" song_spot="M" MediaBaseId="…"
  const ih = t.match(/^(.*?)\s*-\s*text="([^"]*)"/);
  if (ih) t = (ih[1] ? ih[1] + ' - ' : '') + ih[2];
  t = t.replace(/\s+\w+="[^"]*".*$/, '').trim();
  t = dropExtras(t); // v277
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
    close: () => { try { (reader ? reader.cancel() : r.body?.cancel())?.catch(() => {}); } catch (_) { /* già chiusa */ } }, // (v280: anche se già interrotta)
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

type Conn = { head: Head; next: () => Promise<Uint8Array | null>; close: () => void };
// v280: il sito indicato dalla radio nella sua diretta («icy-url»): solo un sito vero, non quello del server della diretta
// né quello dei servizi che trasmettono per tante radio (avrebbe il loro logo)
const ICY_SKIP = /(^|\.)(shoutcast\.com|icecast\.org|radionomy\.com|streamtheworld\.com|zeno\.fm|radio\.co|radiojar\.com|radioking\.com|caster\.fm|listen2myradio\.com|spacial\.com|tunein\.com|winamp\.com|live365\.com|securenetsystems\.net|streema\.com|radio\.net|radio-browser\.info|example\.(com|org|net))$/i;
function noteIcy(id: string, raw: string | null, stream: URL) {
  if (!id || !raw) return;
  let u: URL;
  try { u = new URL(/^https?:\/\//i.test(raw.trim()) ? raw.trim() : 'http://' + raw.trim()); } catch (_) { return; }
  if ((u.protocol !== 'http:' && u.protocol !== 'https:') || u.username || u.password) return;
  if (!/\./.test(u.hostname) && Deno.env.get('RADIO_ALLOW_PRIVATE') !== '1') return; // (un nome senza punto non è un sito; nelle prove «localhost» sì)
  if (u.hostname.toLowerCase() === stream.hostname.toLowerCase() || ICY_SKIP.test(u.hostname)) return;
  u.hash = '';
  icyCache.set(id, { url: u.href.slice(0, 300), t: Date.now() });
  trimMap(icyCache, 2000);
}
// collegarsi alla radio, seguendo i rimandi (ognuno ricontrollato)
async function openStream(startUrl: string, signal: AbortSignal, id = ''): Promise<Conn> {
  let url = new URL(startUrl);
  for (let hop = 0; hop < 5; hop++) {
    if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error('indirizzo non valido');
    if (!(await hostAllowed(url.hostname))) throw new Error('indirizzo non permesso');
    let conn: Conn;
    try { conn = await viaFetch(url, signal); } catch (e) {
      if (signal.aborted) throw e;
      conn = await viaSocket(url, signal); // per esempio «ICY 200 OK»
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
    noteIcy(id, head.headers.get('icy-url'), url); // v280
    return conn;
  }
  throw new Error('troppi rimandi');
}

async function nowPlaying(startUrl: string, stationName: string, id = ''): Promise<Now> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const conn = await openStream(startUrl, ctrl.signal, id);
    const { head } = conn;
    const station = (head.headers.get('icy-name') || stationName || '').trim();
    const metaint = Number(head.headers.get('icy-metaint') || 0);
    if (!(metaint > 0 && metaint <= 262144)) { conn.close(); return { ok: true, title: '', artist: '', song: '', station }; }
    let raw: string | null = null;
    try { raw = await readMeta(conn.next, metaint); } finally { conn.close(); }
    const c = cleanTitle(raw || '', station);
    return { ok: true, title: c.title, artist: c.artist, song: c.song, station };
  } finally {
    clearTimeout(timer);
  }
}

// v280: legge la diretta di continuo: a ogni riga di metadati chiama onMeta (l'audio si salta, senza tenerlo)
async function metaLoop(next: () => Promise<Uint8Array | null>, metaint: number, onMeta: (meta: string) => void, signal: AbortSignal): Promise<void> {
  let audio = metaint, need = -1, meta: Uint8Array | null = null, got = 0; // need: -1 audio, 0 il byte della misura, >0 i byte del testo
  while (!signal.aborted) {
    const c = await next();
    if (!c) return; // la radio ha chiuso
    let i = 0;
    while (i < c.length) {
      if (need < 0) {
        const k = Math.min(audio, c.length - i);
        i += k; audio -= k;
        if (audio === 0) need = 0;
      } else if (need === 0) {
        const len = c[i++] * 16;
        if (len === 0) { audio = metaint; need = -1; } else { meta = new Uint8Array(len); got = 0; need = len; }
      } else {
        const k = Math.min(need - got, c.length - i);
        meta!.set(c.subarray(i, i + k), got);
        got += k; i += k;
        if (got === need) { onMeta(decodeMeta(meta!)); meta = null; audio = metaint; need = -1; }
      }
    }
  }
}

// ---------- v273 · la copertina del disco (iTunes, poi Deezer) ----------
type Art = { art: string; size: number; album: string; artist: string; song: string };
const artCache = new Map<string, { v: Art | null; t: number; ttl: number }>();

// per confrontare: minuscole, senza accenti, senza «(feat. …)», «[Radio Edit]», punteggiatura
function fold(s: string): string {
  return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[\(\[][^\)\]]*[\)\]]/g, ' ')
    .replace(/\s(?:feat|ft|featuring)\b.*$/, ' ')
    .replace(/&/g, ' and ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/\s+/g, ' ').trim();
}
// il primo artista: «Mahmood & Blanco», «Elodie feat. Marracash», «Coez, Frah Quintale» → il primo
function mainArtist(a: string): string {
  const first = String(a || '').split(/\s*(?:,|;|\/|&|\+|\bfeat\.?|\bft\.?|\bfeaturing\b|\bvs\.?|\bx\b|\bwith\b|\bcon\b|\band\b|\be\b|\by\b)\s*/i)[0];
  return fold(first);
}
function dice(a: string, b: string): number {
  const A = new Set(a.split(' ').filter(Boolean)), B = new Set(b.split(' ').filter(Boolean));
  if (!A.size || !B.size) return 0;
  let n = 0;
  for (const x of A) if (B.has(x)) n++;
  return 2 * n / (A.size + B.size);
}
function songMatch(radio: string, cat: string): boolean {
  const a = fold(radio), b = fold(cat);
  if (!a || !b) return false;
  if (a === b || a.startsWith(b + ' ') || b.startsWith(a + ' ')) return true;
  return dice(a, b) >= 0.67;
}
function artistMatch(radio: string, cat: string): boolean {
  const m = mainArtist(radio), c = fold(cat);
  if (m.length < 2 || !c) return false;
  if (c === m || dice(m, c) >= 0.67) return true;
  return (' ' + c + ' ').includes(' ' + m + ' ') || (' ' + m + ' ').includes(' ' + c + ' ');
}
// «VASCO ROSSI» o «vasco rossi»: meglio il nome come lo scrive il catalogo
function flatCase(s: string): boolean {
  const letters = String(s || '').replace(/[^\p{L}]/gu, '');
  return letters.length > 1 && (letters === letters.toUpperCase() || letters === letters.toLowerCase());
}
function tidyTrack(s: string): string {
  return String(s || '')
    .replace(/\s*[\(\[]\s*(?:\d{4}\s*)?remaster(?:ed)?[^\)\]]*[\)\]]/gi, '')
    .replace(/\s+-\s+(?:\d{4}\s+)?remaster(?:ed)?.*$/i, '')
    .trim();
}
// non sono canzoni: pubblicità, notiziari, jingle, la radio stessa
function notMusic(artist: string, song: string, station: string): boolean {
  const all = fold(artist + ' ' + song), st = fold(station);
  if (st && (fold(artist) === st || fold(song) === st)) return true;
  return /\b(pubblicita|spot|jingle|promo|notiziario|giornale radio|meteo|traffico|viabilita|oroscopo|intervista|advert|advertisement|commercial|news|station id|in diretta|live on air)\b/.test(all);
}

// deno-lint-ignore no-explicit-any
async function getJson(url: string): Promise<any> {
  const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: AbortSignal.timeout(3500) });
  if (!r.ok) { try { await r.body?.cancel(); } catch (_) { /* niente */ } throw new Error('catalogo ' + r.status); }
  return await r.json();
}

async function fromItunes(artist: string, song: string, cc: string): Promise<Art | null> {
  const base = Deno.env.get('RADIO_ITUNES_BASE') || 'https://itunes.apple.com'; // (l'altro indirizzo solo per le prove)
  const term = (artist + ' ' + song).replace(/\s+/g, ' ').trim().slice(0, 120);
  const country = /^[A-Z]{2}$/.test(cc) ? cc : 'US';
  const j = await getJson(`${base}/search?term=${encodeURIComponent(term)}&media=music&entity=song&limit=10&country=${country}`);
  const list = Array.isArray(j?.results) ? j.results : [];
  for (const x of list) {
    const a = String(x?.artistName || ''), s = String(x?.trackName || ''), pic = String(x?.artworkUrl100 || '');
    const straight = artistMatch(artist, a) && songMatch(song, s);
    const swapped = !straight && artistMatch(song, a) && songMatch(artist, s); // certe radio mandano «Canzone - Artista»
    if (!straight && !swapped) continue;
    if (!/^https:\/\/[a-z0-9.-]+\.mzstatic\.com\/[^\s"'<>]+\/\d+x\d+bb\.(?:jpg|png|webp)$/i.test(pic)) continue;
    return {
      art: pic.replace(/\/\d+x\d+bb\.(?:jpg|png|webp)$/i, '/600x600bb.jpg'), size: 600,
      album: tidyTrack(String(x?.collectionName || '')).slice(0, 100),
      artist: swapped || flatCase(artist) ? a.slice(0, 100) : '',
      song: swapped || flatCase(song) ? tidyTrack(s).slice(0, 120) : '',
    };
  }
  return null;
}

async function fromDeezer(artist: string, song: string): Promise<Art | null> {
  const base = Deno.env.get('RADIO_DEEZER_BASE') || 'https://api.deezer.com'; // (l'altro indirizzo solo per le prove)
  const q = `artist:"${mainArtist(artist) || artist.replace(/"/g, '')}" track:"${song.replace(/"/g, '')}"`;
  const j = await getJson(`${base}/search?q=${encodeURIComponent(q)}&limit=10`);
  if (j?.error) throw new Error('deezer: ' + String(j.error.message || j.error.type || 'errore'));
  const list = Array.isArray(j?.data) ? j.data : [];
  for (const x of list) {
    const a = String(x?.artist?.name || ''), s = String(x?.title_short || x?.title || ''), pic = String(x?.album?.cover_big || '');
    if (!(artistMatch(artist, a) && songMatch(song, s))) continue;
    if (!/^https:\/\/[a-z0-9.-]+\.dzcdn\.net\/images\/cover\/[0-9a-f]{20,}\/[^\s"'<>]+\.jpg$/i.test(pic)) continue; // (senza copertina: niente)
    return {
      art: pic, size: 500,
      album: String(x?.album?.title || '').slice(0, 100),
      artist: flatCase(artist) ? a.slice(0, 100) : '',
      song: flatCase(song) ? tidyTrack(s).slice(0, 120) : '',
    };
  }
  return null;
}

async function findArt(artist: string, song: string, cc: string, station: string): Promise<Art | null> {
  if (!artist || !song || notMusic(artist, song, station)) return null;
  const key = fold(artist) + '|' + fold(song);
  const hit = artCache.get(key);
  if (hit && Date.now() - hit.t < hit.ttl) return hit.v;
  let failed = false;
  // v280: iTunes per primo; se non ha risposto in 600 ms si chiede intanto anche a Deezer (prima: uno dopo l'altro)
  const itP = fromItunes(artist, song, cc).catch(() => { failed = true; return null; });
  let dzP: Promise<Art | null> | null = null;
  const deezer = () => dzP || (dzP = fromDeezer(artist, song).catch(() => { failed = true; return null; }));
  const hedge = setTimeout(deezer, 600);
  let v: Art | null = await itP;
  clearTimeout(hedge);
  if (!v) v = await deezer();
  // trovata: una settimana; non c'è: 12 ore; i cataloghi non rispondevano: si riprova fra 10 minuti
  artCache.set(key, { v, t: Date.now(), ttl: v ? 7 * 86400e3 : failed ? 600e3 : 12 * 3600e3 });
  trimMap(artCache, 4000);
  return v;
}

// ---------- il logo della radio (solo immagini vere, al massimo 1 MB) ----------
// v273: il logo indicato dall'elenco Radio Browser. v277: se manca, non si apre o è un'iconcina minuscola, si cerca
// nella pagina principale del sito della radio: l'icona per l'iPhone («apple-touch-icon»), quelle delle app (il
// «manifest»), la tessera di Windows, l'immagine del sito; si prova al massimo una manciata di immagini e si tiene la
// migliore (grande e quadrata). Il sito della radio non vede chi ascolta: lo legge questa funzione.
const LOGO_MAX = 2_000_000; // (v280: 2 MB, prima 1)
const PAGE_MAX = 400_000;     // della pagina del sito basta l'inizio (le icone sono in testa)
const MANIFEST_MAX = 65_536;
const LOGO_PORTS = (Deno.env.get('RADIO_LOGO_PORTS') || '80,443,8000,8080,8443').split(','); // (altre porte solo per le prove)
type Img = { body: Uint8Array; type: string; w: number; h: number };
const logoCache = new Map<string, { body: Uint8Array | null; type: string; t: number }>();
const logoBusy = new Map<string, Promise<Img | null>>(); // la stessa radio chiesta da più persone insieme: si cerca una volta
let logoBytes = 0;

function sniff(b: Uint8Array): string | null {
  if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png';
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.length >= 6 && b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x38) return 'image/gif';
  if (b.length >= 12 && b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return 'image/webp';
  if (b.length >= 6 && b[0] === 0 && b[1] === 0 && b[2] === 1 && b[3] === 0 && (b[4] | b[5]) !== 0) return 'image/x-icon';
  if (b.length >= 12 && b[4] === 0x66 && b[5] === 0x74 && b[6] === 0x79 && b[7] === 0x70) {
    const brand = String.fromCharCode(b[8], b[9], b[10], b[11]);
    if (brand === 'avif' || brand === 'avis') return 'image/avif';
  }
  return null; // anche SVG e HTML: no
}

// v277: quanto è grande (larghezza e altezza), letto dall'inizio del file
function u32be(b: Uint8Array, i: number): number { return ((b[i] << 24) >>> 0) + (b[i + 1] << 16) + (b[i + 2] << 8) + b[i + 3]; }
function u32le(b: Uint8Array, i: number): number { return (b[i] | (b[i + 1] << 8) | (b[i + 2] << 16)) + ((b[i + 3] << 24) >>> 0); }
function imgSize(b: Uint8Array, type: string): { w: number; h: number } | null {
  try {
    if (type === 'image/png') return b.length >= 24 ? { w: u32be(b, 16), h: u32be(b, 20) } : null;
    if (type === 'image/gif') return b.length >= 10 ? { w: b[6] | (b[7] << 8), h: b[8] | (b[9] << 8) } : null;
    if (type === 'image/jpeg') {
      let i = 2;
      while (i + 9 < b.length) {
        if (b[i] !== 0xff) { i++; continue; }
        const m = b[i + 1];
        if (m === 0xff) { i++; continue; }
        if (m === 0xd8 || m === 0x01 || (m >= 0xd0 && m <= 0xd7)) { i += 2; continue; }
        if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { h: (b[i + 5] << 8) | b[i + 6], w: (b[i + 7] << 8) | b[i + 8] };
        const len = (b[i + 2] << 8) | b[i + 3];
        if (len < 2) return null;
        i += 2 + len;
      }
      return null;
    }
    if (type === 'image/webp') {
      if (b.length < 30) return null;
      const kind = String.fromCharCode(b[12], b[13], b[14], b[15]);
      if (kind === 'VP8 ') return { w: (b[26] | (b[27] << 8)) & 0x3fff, h: (b[28] | (b[29] << 8)) & 0x3fff };
      if (kind === 'VP8L') return { w: 1 + (b[21] | ((b[22] & 0x3f) << 8)), h: 1 + (((b[22] & 0xc0) >> 6) | (b[23] << 2) | ((b[24] & 0x0f) << 10)) };
      if (kind === 'VP8X') return { w: 1 + (b[24] | (b[25] << 8) | (b[26] << 16)), h: 1 + (b[27] | (b[28] << 8) | (b[29] << 16)) };
      return null;
    }
    if (type === 'image/x-icon') {
      const n = b[4] | (b[5] << 8);
      let w = 0, h = 0;
      for (let k = 0; k < n && 6 + 16 * k + 16 <= b.length; k++) {
        const e = 6 + 16 * k, ew = b[e] || 256, eh = b[e + 1] || 256;
        if (ew * eh > w * h) { w = ew; h = eh; }
      }
      return w ? { w, h } : null;
    }
    if (type === 'image/avif') {
      for (let i = 4; i + 16 <= Math.min(b.length, 8192); i++) {
        if (b[i] === 0x69 && b[i + 1] === 0x73 && b[i + 2] === 0x70 && b[i + 3] === 0x65) return { w: u32be(b, i + 8), h: u32be(b, i + 12) }; // «ispe»
      }
      return null;
    }
  } catch (_) { /* un file strano */ }
  return null;
}
// v277: da un .ico si tiene l'immagine più grande, se è un PNG (i telefoni la disegnano meglio)
function icoBest(b: Uint8Array): Img | null {
  const n = b[4] | (b[5] << 8);
  let best: Img | null = null;
  for (let k = 0; k < n && 6 + 16 * k + 16 <= b.length; k++) {
    const e = 6 + 16 * k, size = u32le(b, e + 8), off = u32le(b, e + 12); // (la misura vera si legge dal PNG)
    if (size < 24 || off + size > b.length) continue;
    if (!(b[off] === 0x89 && b[off + 1] === 0x50 && b[off + 2] === 0x4e && b[off + 3] === 0x47)) continue;
    const body = b.slice(off, off + size), d = imgSize(body, 'image/png');
    if (d && (!best || d.w * d.h > best.w * best.h)) best = { body, type: 'image/png', w: d.w, h: d.h };
  }
  return best;
}

// un file dalla rete, con tutti i controlli: solo http e https, niente indirizzi privati, porte normali, al massimo 4
// rimandi (ognuno ricontrollato), al massimo «max» byte (la pagina del sito: si tiene solo l'inizio)
async function fetchCapped(startUrl: string, max: number, accept: string, ms: number, cut = false): Promise<{ body: Uint8Array; url: URL; ctype: string } | null> {
  if (ms < 300) return null;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  let url: URL;
  try { url = new URL(startUrl); } catch (_) { clearTimeout(timer); return null; }
  try {
    for (let hop = 0; hop < 5; hop++) {
      if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
      if (url.username || url.password) return null;
      if (url.port && !LOGO_PORTS.includes(url.port)) return null;
      if (!(await hostAllowed(url.hostname))) return null;
      const r = await fetch(url, { headers: { 'User-Agent': WEB_UA, Accept: accept, 'Accept-Language': 'it-IT,it;q=0.9,en;q=0.8' }, redirect: 'manual', signal: ctrl.signal });
      if (r.status >= 300 && r.status < 400) {
        const loc = r.headers.get('location');
        try { await r.body?.cancel(); } catch (_) { /* niente */ }
        if (!loc || hop === 4) return null;
        url = new URL(loc, url);
        continue;
      }
      if (r.status !== 200 || !r.body) { try { await r.body?.cancel(); } catch (_) { /* niente */ } return null; }
      if (!cut && Number(r.headers.get('content-length') || 0) > max) { try { await r.body.cancel(); } catch (_) { /* niente */ } return null; }
      const reader = r.body.getReader();
      const parts: Uint8Array[] = [];
      let n = 0;
      for (;;) {
        const x = await reader.read();
        if (x.done) break;
        if (n + x.value.length > max) {
          try { await reader.cancel(); } catch (_) { /* niente */ }
          if (!cut) return null;
          parts.push(x.value.subarray(0, max - n)); n = max;
          break;
        }
        n += x.value.length;
        parts.push(x.value);
      }
      const body = new Uint8Array(n);
      let o = 0;
      for (const p of parts) { body.set(p, o); o += p.length; }
      return { body, url, ctype: (r.headers.get('content-type') || '').toLowerCase() };
    }
    return null;
  } catch (_) {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
async function fetchImage(u: string, ms: number): Promise<Img | null> {
  const got = await fetchCapped(u, LOGO_MAX, 'image/avif,image/webp,image/png,image/jpeg,image/*;q=0.8', Math.min(ms, 6000));
  if (!got) return null;
  const type = sniff(got.body);
  if (!type) return null;
  if (type === 'image/x-icon') { const p = icoBest(got.body); if (p) return p; }
  const d = imgSize(got.body, type);
  return d && d.w > 0 && d.h > 0 && d.w <= 20000 && d.h <= 20000 ? { body: got.body, type, w: d.w, h: d.h } : null;
}

// la pagina principale del sito: dove sono le icone
function htmlAttrs(tag: string): Record<string, string> {
  const out: Record<string, string> = {};
  const re = /([^\s"'<>\/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  const body = tag.replace(/^<\s*[a-z]+/i, '').replace(/\/?>$/, '');
  let m;
  while ((m = re.exec(body))) {
    const k = m[1].toLowerCase();
    if (!(k in out)) out[k] = (m[2] ?? m[3] ?? m[4] ?? '').trim();
  }
  return out;
}
function unescapeHtml(s: string): string {
  return s.replace(/&amp;|&#0*38;|&#x0*26;/gi, '&').replace(/&quot;|&#0*34;/gi, '"').replace(/&#0*39;|&apos;/gi, "'").replace(/&#x0*2f;|&#0*47;/gi, '/');
}
function biggestSize(sizes: string): number {
  let best = 0;
  for (const x of String(sizes || '').toLowerCase().split(/\s+/)) {
    const m = x.match(/^(\d{1,4})x(\d{1,4})$/);
    if (m) best = Math.max(best, Math.min(Number(m[1]), Number(m[2])));
    else if (x === 'any') best = Math.max(best, 512);
  }
  return best;
}
type Cand = { url: string; score: number };
function pageCandidates(html: string, page: URL): { cands: Cand[]; manifest: string } {
  const cands: Cand[] = [];
  let manifest = '', base = page, logos = 0;
  const bm = html.match(/<base\s[^>]*href\s*=\s*["']?([^"'\s>]+)/i);
  if (bm) { try { base = new URL(unescapeHtml(bm[1]), page); } catch (_) { /* resta la pagina */ } }
  const abs = (u: string): string => {
    try {
      const x = new URL(unescapeHtml(u.trim()), base);
      return (x.protocol === 'http:' || x.protocol === 'https:') && !/\.svgz?$/i.test(x.pathname) ? x.href : '';
    } catch (_) { return ''; }
  };
  const add = (u: string, score: number) => {
    const a = abs(u);
    if (!a) return;
    const had = cands.find((c) => c.url === a);
    if (had) had.score = Math.max(had.score, score); else cands.push({ url: a, score });
  };
  for (const m of html.matchAll(/<(link|meta|img)\b[^>]*>/gi)) {
    const tag = m[1].toLowerCase(), a = htmlAttrs(m[0]);
    if (tag === 'link') {
      const rel = (a.rel || '').toLowerCase().split(/\s+/), href = a.href || '';
      if (!href) continue;
      if (rel.includes('manifest')) { if (!manifest) manifest = abs(href); continue; }
      if ((a.type || '').toLowerCase().includes('svg') || rel.includes('mask-icon')) continue;
      const sz = biggestSize(a.sizes || '');
      if (rel.includes('apple-touch-icon') || rel.includes('apple-touch-icon-precomposed')) add(href, 86 + Math.min(sz || 180, 512) / 64);
      else if (rel.includes('icon')) add(href, sz >= 96 ? 72 + Math.min(sz, 512) / 64 : sz ? 10 + sz / 8 : 30); // (32×32: 14; senza misura: 30)
      else if (rel.includes('image_src')) add(href, 42);
    } else if (tag === 'meta') {
      const key = (a.property || a.name || a.itemprop || '').toLowerCase(), c = a.content || '';
      if (!c) continue;
      if (key === 'msapplication-tileimage' || key === 'msapplication-square310x310logo') add(c, 80);
      else if (key === 'msapplication-square150x150logo') add(c, 74);
      else if (key === 'og:image' || key === 'og:image:url' || key === 'og:image:secure_url') add(c, 50);
      else if (key === 'twitter:image' || key === 'twitter:image:src') add(c, 48);
    } else if (logos < 3) {
      const src = a.src || a['data-src'] || a['data-lazy-src'] || '';
      const hint = [a.class, a.id, a.alt, src].join(' ').toLowerCase();
      if (src && !/^data:/i.test(src) && /logo/.test(hint)) { add(src, 56 - logos); logos++; } // il logo in cima alla pagina (spesso largo)
    }
  }
  return { cands, manifest };
}
async function manifestCandidates(u: string, ms: number): Promise<Cand[]> {
  const got = await fetchCapped(u, MANIFEST_MAX, 'application/manifest+json,application/json;q=0.9,*/*;q=0.5', Math.min(ms, 4000));
  if (!got) return [];
  try {
    const j = JSON.parse(new TextDecoder('utf-8').decode(got.body));
    const out: Cand[] = [];
    for (const ic of (Array.isArray(j?.icons) ? j.icons.slice(0, 30) : [])) {
      const src = String(ic?.src || ''), purpose = String(ic?.purpose || 'any').toLowerCase(), type = String(ic?.type || '').toLowerCase();
      if (!src || type.includes('svg') || /\.svgz?(?:$|[?#])/i.test(src) || (purpose.includes('monochrome') && !purpose.includes('any'))) continue;
      let x: URL;
      try { x = new URL(src, got.url); } catch (_) { continue; }
      if (x.protocol !== 'http:' && x.protocol !== 'https:') continue;
      const sz = biggestSize(String(ic?.sizes || ''));
      out.push({ url: x.href, score: (purpose.includes('maskable') && !purpose.includes('any') ? 76 : 88) + Math.min(sz || 192, 512) / 64 });
    }
    return out;
  } catch (_) { return []; }
}

// quale tenere: prima le immagini quadrate (o quasi) di almeno 96 px, le più grandi; poi le immagini larghe ma grandi
// (meglio di un'iconcina sfocata); le iconcine (meno di 64 px) per ultime. Buona = quadrata e almeno 120 px: ci si ferma.
function aspect(im: Img): number { return Math.max(im.w, im.h) / Math.max(1, Math.min(im.w, im.h)); }
function rank(im: Img): number {
  const s = Math.min(im.w, im.h, 1024), a = aspect(im);
  if (Math.max(im.w, im.h) < 64) return s / 100;
  if (a <= 1.35) return s >= 96 ? 2000 + s : 500 + s;
  return a <= 2.4 ? s : s / 2;
}
function goodLogo(im: Img): boolean { return Math.min(im.w, im.h) >= 120 && aspect(im) <= 1.35; }
function greatLogo(im: Img): boolean { return Math.min(im.w, im.h) >= 250 && aspect(im) <= 1.35; } // (v279: abbastanza grande per una copertina)
// v279: il servizio delle icone di Google: l'icona più grande che conosce di quel sito (fino a 256 px); gli si manda solo
// l'indirizzo del sito della radio
function googleIcon(site: string): string {
  try {
    const u = new URL(site);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return '';
    const base = Deno.env.get('RADIO_ICON_BASE') || 'https://www.google.com'; // (l'altro indirizzo solo per le prove)
    return base + '/s2/favicons?sz=256&domain_url=' + encodeURIComponent(u.protocol + '//' + u.host + '/');
  } catch (_) { return ''; }
}

// v280: i loghi di TuneIn (molte radio dell'elenco hanno quelli) esistono anche in una versione grande: «…g.png»
function biggerLogos(u: string): string[] {
  let x: URL;
  try { x = new URL(u); } catch (_) { return []; }
  const h = x.hostname.toLowerCase(), test = Deno.env.get('RADIO_TUNEIN_HOST') || ''; // (l'altro indirizzo solo per le prove)
  if (!(h === 'cdn-radiotime-logos.tunein.com' || h === 'cdn-profiles.tunein.com' || (test && x.host === test))) return [];
  const m = x.pathname.match(/^(.*\/[sp]\d+)([qdtg]?)\.(png|jpe?g)$/i) || x.pathname.match(/^(.*\/images\/logo)([qdtg]?)\.(png|jpe?g)$/i);
  if (!m || m[2].toLowerCase() === 'g') return [];
  const y = new URL(x.href);
  y.pathname = m[1] + 'g.' + m[3];
  return [y.href];
}
// v280: il sito indicato dalla radio nella sua diretta: se non si sa ancora, ci si collega un attimo (solo l'intestazione)
async function icyOf(st: Station, id: string, ms: number): Promise<string> {
  const hit = icyCache.get(id);
  if (hit && Date.now() - hit.t < 6 * 3600e3) return hit.url;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try { (await openStream(st.url, ctrl.signal, id)).close(); } catch (_) { /* niente */ } finally { clearTimeout(timer); }
  return icyCache.get(id)?.url || '';
}
function sameSite(a: string, b: string): boolean {
  try { return new URL(a).hostname.replace(/^www\./, '') === new URL(b).hostname.replace(/^www\./, ''); } catch (_) { return false; }
}

async function findLogo(st: Station, id = ''): Promise<Img | null> {
  // v280: tutte le strade insieme (prima una dopo l'altra); appena c'è un logo grande si aspetta ancora poco (se ne arriva
  // uno ancora più grande) e si risponde; in tutto al massimo 9 secondi (poi resta il migliore trovato)
  const end = Date.now() + 9000;
  const left = () => end - Date.now();
  let best: Img | null = null;
  const take = (im: Img | null): boolean => {
    if (im && (!best || rank(im) > rank(best))) best = im;
    return !!(im && goodLogo(im));
  };
  const great = () => !!(best && greatLogo(best as Img));
  const tried = new Set<string>();
  const image = async (u: string, ms: number): Promise<Img | null> => {
    if (!u || tried.has(u)) return null;
    tried.add(u);
    return await fetchImage(u, ms);
  };
  // 1) il logo dell'elenco Radio Browser (di TuneIn: prima la versione grande)
  const fav = (async () => {
    for (const u of st.favicon ? biggerLogos(st.favicon).concat([st.favicon]) : []) {
      const im = await image(u, left());
      take(im);
      if (im && greatLogo(im)) return;
    }
  })();
  // 2) l'icona più grande che conosce Google del sito della radio; 3) il sito della radio; 4) il sito indicato dalla
  //    radio nella sua diretta, se è un altro (quello dell'elenco a volte è vecchio)
  const sites = (async () => {
    const home = st.home || '';
    const jobs: Promise<unknown>[] = [];
    const google = (site: string) => { const gi = site ? googleIcon(site) : ''; if (gi) jobs.push(image(gi, Math.min(left(), 4000)).then(take)); };
    google(home || st.favicon);
    if (home) jobs.push(siteLogos(home));
    const icy = await icyOf(st, id, Math.min(3000, left()));
    if (icy && !(home && sameSite(icy, home))) { google(icy); jobs.push(siteLogos(icy)); }
    await Promise.allSettled(jobs);
  })();
  async function siteLogos(home: string) {
    const page = await fetchCapped(home, PAGE_MAX, 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.5', Math.min(left() - 1500, 6000), true);
    let cands: Cand[] = [];
    let origin: URL | null = null;
    try { origin = new URL(home); } catch (_) { /* niente */ }
    if (page) {
      origin = page.url;
      const head = page.body.subarray(0, 4);
      const html = /html|xml/.test(page.ctype) || (head[0] === 0x3c || head[0] === 0xef || head[0] === 0x20 || head[0] === 0x0a || head[0] === 0x0d || head[0] === 0x09)
        ? new TextDecoder('utf-8').decode(page.body) : '';
      if (html) {
        const pc = pageCandidates(html, page.url);
        cands = pc.cands;
        if (pc.manifest && left() > 2500) cands = cands.concat(await manifestCandidates(pc.manifest, left() - 2000));
      }
    }
    if (origin) {
      for (const [path, score] of [['/apple-touch-icon.png', 60], ['/apple-touch-icon-precomposed.png', 58], ['/favicon.ico', 12]] as const) {
        const u = new URL(path, origin).href;
        if (!cands.some((c) => c.url === u)) cands.push({ url: u, score });
      }
    }
    cands.sort((a, b) => b.score - a.score);
    // prima si aspetta un attimo il logo dell'elenco (di solito arriva per primo): se basta, le immagini del sito non si scaricano
    await Promise.race([fav, new Promise((r) => setTimeout(r, 1500))]);
    let tries = 0;
    for (const c of cands) {
      if (tries >= 6 || left() < 600) break;
      if (great()) break;
      if (best && goodLogo(best) && c.score < 70) break; // (v279: un logo buono c'è già; le immagini «da condividere» possono essere foto)
      if (c.url === st.favicon || tried.has(c.url)) continue;
      tries++;
      take(await image(c.url, left()));
    }
  }
  // si aspetta: tutte le strade finite, o un logo grande (e ancora 700 ms), o la fine del tempo
  await new Promise<void>((resolve) => {
    let grace = 0, done = false;
    const finish = () => { if (done) return; done = true; clearInterval(tick); clearTimeout(grace); clearTimeout(stop); resolve(); };
    const tick = setInterval(() => { if (great() && !grace) grace = setTimeout(finish, 700); }, 100);
    const stop = setTimeout(finish, Math.max(0, left()));
    Promise.allSettled([fav, sites]).then(finish);
  });
  const b = best as Img | null;
  return b && Math.max(b.w, b.h) >= 16 ? b : null; // v279: anche un logo piccolo (il sito lo mette al centro della copertina)
}

async function logoResponse(id: string): Promise<Response> {
  // niente logo: il telefono non lo richiede per un'ora; Radio Browser non risponde: si riprova la prossima volta
  const none = (keep = true) => new Response(null, { status: 404, headers: { ...CORS, 'Cache-Control': keep ? 'public, max-age=3600' : 'no-store' } });
  let hit = logoCache.get(id);
  if (!hit || Date.now() - hit.t > (hit.body ? 86400e3 : 6 * 3600e3)) {
    let st: Station | null = null;
    try { st = await rbStation(id); } catch (_) { return none(false); }
    let job = logoBusy.get(id);
    if (!job) {
      job = st ? findLogo(st, id).catch(() => null) : Promise.resolve(null);
      logoBusy.set(id, job);
      job.finally(() => logoBusy.delete(id));
    }
    const got = await job;
    const old = logoCache.get(id);
    if (old && old.body) logoBytes -= old.body.length;
    hit = { body: got ? got.body : null, type: got ? got.type : '', t: Date.now() };
    logoCache.delete(id);
    logoCache.set(id, hit);
    if (hit.body) logoBytes += hit.body.length;
    // al massimo 16 MB di loghi in memoria: si tolgono i più vecchi
    while ((logoBytes > 16_000_000 || logoCache.size > 600) && logoCache.size > 1) {
      const k = logoCache.keys().next().value as string;
      const gone = logoCache.get(k);
      if (gone && gone.body) logoBytes -= gone.body.length;
      logoCache.delete(k);
    }
  }
  if (!hit.body) return none();
  return new Response(hit.body as unknown as BodyInit, {
    headers: {
      ...CORS,
      'Content-Type': hit.type,
      'Cache-Control': 'public, max-age=86400',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; sandbox",
      'Cross-Origin-Resource-Policy': 'cross-origin',
      'X-Radio-Now': String(VERSION), // (v279)
      'Access-Control-Expose-Headers': 'X-Radio-Now',
    },
  });
}

// ---------- v280 · in diretta: la canzone appena cambia ----------
// Un flusso di eventi («text/event-stream»): «hi» appena collegati, «now» con la canzone (subito quella di adesso, poi ogni volta che cambia;
// «lag»: i millisecondi passati da quando la radio l'ha annunciata), «ping» ogni 15 secondi, «end» prima di chiudere
// (dopo 100 secondi, prima del limite di Supabase: «again» = ricollegati). Se la radio non manda i titoli: «now» vuoto e
// «end» senza «again». La funzione resta collegata alla radio solo finché il sito ascolta.
const LIVE_MS = Number(Deno.env.get('RADIO_LIVE_MS') || 100000);
const LIVE_PING = Number(Deno.env.get('RADIO_LIVE_PING_MS') || 15000);
function withArt(d: Now, a: Art | null): Now {
  if (!a) return d;
  const x: Now = { ...d, art: a.art, artSize: a.size };
  if (a.album) x.album = a.album;
  if (a.artist) x.artist = a.artist;
  if (a.song) x.song = a.song;
  return x;
}
async function runLive(id: string, st: Station, signal: AbortSignal, send: (o: Record<string, unknown>) => void): Promise<string> {
  const conn = await openStream(st.url, signal, id);
  try {
    const { head } = conn;
    const station = (head.headers.get('icy-name') || st.name || '').trim();
    const metaint = Number(head.headers.get('icy-metaint') || 0);
    if (!(metaint > 0 && metaint <= 262144)) { send({ t: 'now', ok: true, title: '', artist: '', song: '', station, lag: 0 }); return 'nometa'; }
    let last: string | null = null, gen = 0;
    const onTitle = (raw: string) => {
      if (raw === last) return;
      last = raw;
      const my = ++gen, at = Date.now();
      const c = cleanTitle(raw, station);
      const data: Now = { ok: true, title: c.title, artist: c.artist, song: c.song, station };
      const emit = (d: Now) => { if (my === gen) send({ t: 'now', ...d, lag: Date.now() - at }); };
      if (!(data.artist && data.song) || notMusic(data.artist, data.song, station)) {
        emit(data);
        nowCache.set(id, { data, t: Date.now() });
        return;
      }
      // la copertina: se arriva entro 1,5 secondi insieme alla canzone; se no prima la canzone e poi la copertina
      let sent = false;
      const quick = setTimeout(() => { sent = true; emit(data); }, 1500);
      findArt(data.artist, data.song, st.cc, station).catch(() => null).then((a) => {
        clearTimeout(quick);
        const d2 = withArt(data, a);
        if (!sent || a) emit(d2);
        if (my === gen) nowCache.set(id, { data: d2, t: Date.now() });
      });
    };
    await metaLoop(conn.next, metaint, (meta) => { const t = streamTitle(meta); if (t !== null) onTitle(t); }, signal);
    return 'closed';
  } finally {
    conn.close();
  }
}
function liveResponse(id: string, st: Station, reqSignal: AbortSignal): Response {
  const enc = new TextEncoder(), ctrl = new AbortController();
  let closed = false, ping = 0, stopT = 0;
  const off = () => { closed = true; clearInterval(ping); clearTimeout(stopT); ctrl.abort(); };
  reqSignal.addEventListener('abort', off, { once: true }); // il sito se n'è andato: ci si stacca anche dalla radio
  const body = new ReadableStream<Uint8Array>({
    start(c) {
      const send = (o: Record<string, unknown>) => {
        if (closed) return;
        try { c.enqueue(enc.encode('data: ' + JSON.stringify({ ...o, v: VERSION }) + '\n\n')); } catch (_) { off(); }
      };
      const stop = () => { if (closed) return; off(); try { c.close(); } catch (_) { /* già chiuso */ } };
      send({ t: 'hi' }); // (subito: il sito capisce che la diretta gli arriva davvero un pezzo alla volta)
      ping = setInterval(() => send({ t: 'ping' }), LIVE_PING);
      stopT = setTimeout(() => { send({ t: 'end', again: true }); stop(); }, LIVE_MS);
      runLive(id, st, ctrl.signal, send).then(
        (why) => { send({ t: 'end', again: why === 'closed', why }); stop(); },
        (e) => { send({ t: 'end', again: false, why: String((e as Error)?.message || e).slice(0, 120) }); stop(); },
      );
    },
    cancel() { off(); },
  });
  return new Response(body, {
    headers: {
      ...CORS, 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache, no-transform', 'X-Accel-Buffering': 'no',
      'X-Radio-Now': String(VERSION), 'Access-Control-Expose-Headers': 'X-Radio-Now',
    },
  });
}
// v280: nessun errore «in sospeso» deve fermare la funzione (per esempio chiudendo una diretta già interrotta)
globalThis.addEventListener('unhandledrejection', (e) => { e.preventDefault(); });

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'GET' && req.method !== 'POST') return json({ ok: false, error: 'usa GET' }, 405);
  const sp = new URL(req.url).searchParams;
  let id = sp.get('id') || '';
  if (!id && req.method === 'POST') { try { id = String((await req.json()).id || ''); } catch (_) { /* niente corpo */ } }
  id = id.trim().toLowerCase();
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id)) return json({ ok: false, error: 'codice della radio non valido' }, 400);
  if (sp.get('logo') === '1') return await logoResponse(id); // v273: il logo della radio

  if (sp.get('live') === '1') { // v280: in diretta
    try {
      const st = await rbStation(id);
      if (!st) return json({ ok: false, error: 'radio non trovata', title: '' });
      return liveResponse(id, st, req.signal);
    } catch (e) {
      return json({ ok: true, title: '', artist: '', song: '', station: '', note: String((e as Error)?.message || e).slice(0, 120) });
    }
  }
  const hit = nowCache.get(id);
  if (hit && Date.now() - hit.t < 5000) return json(hit.data);
  try {
    const st = await rbStation(id);
    if (!st) return json({ ok: false, error: 'radio non trovata', title: '' }); // 200: il sito smette solo con questa radio
    const data = await nowPlaying(st.url, st.name, id);
    if (data.artist && data.song) {
      const a = await findArt(data.artist, data.song, st.cc, data.station || st.name).catch(() => null); // v273: la copertina
      if (a) {
        data.art = a.art; data.artSize = a.size;
        if (a.album) data.album = a.album;
        if (a.artist) data.artist = a.artist;
        if (a.song) data.song = a.song;
      }
    }
    nowCache.set(id, { data, t: Date.now() });
    trimMap(nowCache, 2000);
    return json(data);
  } catch (e) {
    // la radio non risponde o non manda titoli: il sito mostra solo il nome
    return json({ ok: true, title: '', artist: '', song: '', station: '', note: String((e as Error)?.message || e).slice(0, 120) });
  }
});
