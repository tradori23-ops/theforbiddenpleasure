// Edge Function: generate-preview-page  (versione v219; v289: i fumetti 18+; v373: regni e terre nobili)
// Quando nasce un titolo, un annuncio o una canzone, crea la paginetta con
// l'anteprima social (t/<id>.html, a/<id>.html, s/<id>.html) e la carica su
// GitHub, così GitHub Pages la serve subito.
// Sicurezza: dal messaggio prende solo tabella e id e rilegge i dati veri dal
// database: se la riga non esiste non pubblica niente. Se la pagina su GitHub
// è già identica, non crea un commit inutile.
// Secret: GITHUB_TOKEN (già presente).
// v289: per i fumetti 18+ l'anteprima non mostra la copertina vera: la stessa
// copertina molto sfocata e scurita, con il bollino «18+» al centro (1200×630),
// e un testo neutro al posto della trama. L'immagine si salva su Supabase
// Storage (comic-pages/og18/) e si riusa finché la copertina non cambia; se
// qualcosa va storto si usa l'immagine del sito (og-image.jpg). Per tutti gli
// altri fumetti, gli annunci e le canzoni non cambia niente.
// v310: niente og:url né refresh verso il sito: Instagram, Facebook e Messenger
// li seguivano fino alla Home e mostravano l'anteprima del sito invece di quella
// del fumetto. Al sito si passa con lo script (come per la Radio, v285).
// v310: con { "table": "og18-selftest" } controlla il bollino 18+ senza scrivere niente.

const SITE_URL = 'https://noxmorningstar.com';
const GITHUB_OWNER = 'tradori23-ops';
const GITHUB_REPO = 'theforbiddenpleasure';
const TABLES = ['catalog', 'announcements', 'songs', 'realm_works', 'realm_posts', 'realms'];
// dove sta la chiave della riga: i regni e le terre nobili usano «key», non «id»
const PK: Record<string, string> = { realms: 'key' };
const BUCKET = 'comic-pages'; // v289: dove stanno le copertine (pubblico)
const OG18 = 'og18'; // v289: la cartella delle immagini 18+
const REALM_BUCKET = 'realm-files'; // v373: dove stanno copertine e immagini dei regni
const OG18_TEXT = 'Fumetto 18+ (adults only) di LUX COMICS & MEDUSA COMICS: apri il link e conferma di avere almeno 18 anni.';

Deno.serve(async (req: Request) => {
  try {
    const payload = await req.json().catch(() => ({}));
    const table = String(payload?.table ?? '');
    const pk = PK[table] ?? 'id';
    const id = payload?.record?.[pk];
    // v310: controllo del bollino 18+ senza scrivere niente: { "table": "og18-selftest" } → «bollino <byte> <somma>»
    if (table === 'og18-selftest') {
      const z = Uint8Array.from(atob(MASKS18_Z), (c) => c.charCodeAt(0));
      const m = new Uint8Array(await new Response(new Blob([z]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
      let h = 0;
      for (let k = 0; k < m.length; k++) h = (Math.imul(h, 31) + m[k]) >>> 0;
      return new Response(`bollino ${m.length} ${h}`, { status: 200 });
    }
    if (!TABLES.includes(table) || id === undefined || id === null) {
      return new Response('Tabella ignorata', { status: 200 });
    }

    const GITHUB_TOKEN = Deno.env.get('GITHUB_TOKEN');
    const SUPABASE_URL = Deno.env.get('SUPABASE_URL');
    const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if (!GITHUB_TOKEN || !SUPABASE_URL || !SERVICE_KEY) {
      console.error('Config mancante: GITHUB_TOKEN / SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY');
      return new Response('Config mancante', { status: 500 });
    }

    // i dati veri, dal database — mai quelli del messaggio
    const res = await fetch(`${SUPABASE_URL}/rest/v1/${table}?${pk}=eq.${encodeURIComponent(String(id))}&select=*&limit=1`, {
      headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}` },
    });
    const rows = res.ok ? await res.json() : [];
    const record = rows[0];
    if (!record) return new Response('Riga inesistente: niente da pubblicare', { status: 200 });

    const safeId = String(record[pk]).replace(/[^a-zA-Z0-9_-]/g, '');
    if (!safeId) return new Response('Id non valido', { status: 200 });
    let filePath: string, ogTitle: string, ogDescription: string, ogImage: string, redirectUrl: string;
    let size: [number, number] | null = null; // v289: le misure dell'immagine, quando le sappiamo

    if (table === 'catalog') {
      filePath = `t/${safeId}.html`;
      ogTitle = record.title || 'LUX COMICS & MEDUSA COMICS';
      ogDescription = String(record.synopsis || '').slice(0, 200);
      ogImage = record.cover_url || `${SITE_URL}/og-image.jpg`;
      redirectUrl = `${SITE_URL}/?title=${encodeURIComponent(record.id)}`;
      // v289: i fumetti 18+: la copertina sfocata con il bollino e un testo neutro
      if (record.mature) {
        ogDescription = OG18_TEXT;
        ogImage = await image18(record, safeId, SUPABASE_URL, SERVICE_KEY);
        if (ogImage.indexOf(`/${OG18}/`) !== -1) size = [1200, 630];
      }
    } else if (table === 'announcements') {
      filePath = `a/${safeId}.html`;
      ogTitle = record.title || 'LUX COMICS & MEDUSA COMICS';
      ogDescription = String(record.body || '').slice(0, 200);
      ogImage = record.image_url || `${SITE_URL}/og-image.jpg`;
      redirectUrl = `${SITE_URL}/?announcement=${encodeURIComponent(record.id)}`;
    } else if (table === 'realm_works' || table === 'realm_posts') {
      // v373: le opere e gli avvisi dentro un regno o una terra nobile, cosi' anche
      // chi tiene un regno ha l'anteprima vera quando condivide il proprio lavoro.
      if (String(record.status ?? '') !== 'pubblicato') {
        return new Response('Non ancora pubblicato: niente anteprima', { status: 200 });
      }
      const opera = table === 'realm_works';
      filePath = `${opera ? 'w' : 'p'}/${safeId}.html`;
      ogTitle = record.title || 'LUX COMICS & MEDUSA COMICS';
      ogDescription = String((opera ? record.synopsis : record.body) ?? '').slice(0, 200);
      ogImage = realmFile(String((opera ? record.cover : record.image) ?? ''), SUPABASE_URL) || `${SITE_URL}/og-image.jpg`;
      redirectUrl = `${SITE_URL}/regno.html?r=${encodeURIComponent(String(record.realm_key ?? ''))}#${opera ? 'w' : 'p'}-${safeId}`;
      if (record.mature) {
        ogDescription = OG18_TEXT;
        ogImage = await image18({ ...record, cover_url: ogImage }, safeId, SUPABASE_URL, SERVICE_KEY);
        if (ogImage.indexOf(`/${OG18}/`) !== -1) size = [1200, 630];
      }
    } else if (table === 'realms') {
      // v373: la pagina del regno o della terra nobile
      filePath = `rg/${safeId}.html`;
      ogTitle = record.name || 'LUX COMICS & MEDUSA COMICS';
      ogDescription = String(record.motto || record.about || '').slice(0, 200);
      ogImage = realmFile(String(record.cover || record.crest || ''), SUPABASE_URL) || `${SITE_URL}/og-image.jpg`;
      redirectUrl = `${SITE_URL}/regno.html?r=${encodeURIComponent(safeId)}`;
    } else {
      filePath = `s/${safeId}.html`;
      ogTitle = record.title || 'LUX COMICS & MEDUSA COMICS';
      ogDescription = record.artist ? `Musica — ${record.artist}` : 'Musica da LUX COMICS & MEDUSA COMICS';
      ogImage = record.cover_url || `${SITE_URL}/og-image.jpg`;
      redirectUrl = record.catalog_id
        ? `${SITE_URL}/schedario.html?title=${encodeURIComponent(record.catalog_id)}#library`
        : `${SITE_URL}/schedario.html#library`;
    }
    // l'immagine dell'anteprima deve essere un indirizzo web vero
    if (!/^https:\/\//i.test(ogImage)) ogImage = `${SITE_URL}/og-image.jpg`;

    const html = buildPreviewHtml(ogTitle, ogDescription, ogImage, redirectUrl, size);
    const changed = await commitToGitHub(filePath, html, GITHUB_TOKEN);
    return new Response(changed ? 'OK' : 'Già aggiornata', { status: 200 });
  } catch (e) {
    console.error(e);
    return new Response('Errore interno', { status: 500 });
  }
});

/* v373: nei regni le copertine sono salvate come percorso dentro il secchio
   «realm-files», non come indirizzo intero: qui diventa un indirizzo vero,
   che è quello che serve alle anteprime (e al bollino 18+). */
function realmFile(path: string, supabaseUrl: string): string {
  if (!path) return '';
  if (/^https?:\/\//i.test(path)) return path;
  const safe = path.split('/').map(encodeURIComponent).join('/');
  return `${supabaseUrl}/storage/v1/object/public/${REALM_BUCKET}/${safe}`;
}
function esc(s: string): string {
  return String(s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' } as Record<string, string>
  )[c]);
}

function buildPreviewHtml(title: string, description: string, image: string, redirectUrl: string, size: [number, number] | null = null): string {
  return `<!DOCTYPE html>
<html lang="it">
<head>
<meta charset="UTF-8">
<title>${esc(title)}</title>
<meta property="og:type" content="website">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:image" content="${esc(image)}">
${size ? `<meta property="og:image:width" content="${size[0]}">\n<meta property="og:image:height" content="${size[1]}">\n` : ''}<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(description)}">
<meta name="twitter:image" content="${esc(image)}">
<script>window.location.replace(${JSON.stringify(redirectUrl).replace(/</g, '\\u003c')});</script>
</head>
<body>
<p>Reindirizzamento a <a href="${esc(redirectUrl)}">${esc(title)}</a>…</p>
</body>
</html>`;
}

function toBase64(content: string): string {
  return btoa(unescape(encodeURIComponent(content)));
}

// true se ha scritto, false se la pagina era già identica
// v373: se due anteprime nascono nello stesso istante, GitHub rifiuta la seconda
// con un 409 («il ramo è andato avanti»). Prima quella pagina andava persa in
// silenzio; ora si rilegge lo stato e si riprova, con una pausa che cresce.
async function commitToGitHub(path: string, content: string, token: string): Promise<boolean> {
  const apiUrl = `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/contents/${path}`;
  const encoded = toBase64(content);
  const TRY = 5;
  for (let attempt = 1; attempt <= TRY; attempt++) {
    let sha: string | undefined;
    const existing = await fetch(apiUrl, { headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json' } });
    if (existing.ok) {
      const data = await existing.json();
      sha = data.sha;
      if (typeof data.content === 'string' && data.content.replace(/\s/g, '') === encoded) return false;
    }
    const res = await fetch(apiUrl, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: `Anteprima automatica: ${path}`, content: encoded, sha }),
    });
    if (res.ok) return true;
    const errText = await res.text();
    const busy = res.status === 409 || res.status === 422 || res.status === 429 || res.status >= 500;
    if (!busy || attempt === TRY) {
      throw new Error(`GitHub ha rifiutato la scrittura (HTTP ${res.status}): ${errText}`);
    }
    // aspetta un po' (sempre di più, con un pizzico di casualità) e riprova
    await new Promise((ok) => setTimeout(ok, attempt * 900 + Math.floor(Math.random() * 700)));
  }
  return false;
}

// ===================== v289: l'immagine delle anteprime 18+ =====================
import jpeg from 'npm:jpeg-js@0.4.4';

// Il nome dipende dalla copertina: se la copertina cambia, si rifà; se no si riusa (un controllo, niente calcoli).
async function image18(record: Record<string, unknown>, safeId: string, url: string, key: string): Promise<string> {
  const fallback = `${SITE_URL}/og-image.jpg`;
  try {
    const cover = String(record.cover_url || '');
    if (!/^https?:\/\//i.test(cover)) return fallback;
    const name = `${OG18}/${safeId}-${await sha12('v1|' + cover)}.jpg`;
    const pub = `${url}/storage/v1/object/public/${BUCKET}/${name}`;
    const head = await fetch(pub, { method: 'HEAD' });
    if (head.ok) return pub;
    // la miniatura da 480 px se c'è (più leggera), se no la copertina intera
    const small = cover.replace(/-lx\.jpg(?=$|[?#])/i, '-lx-sm.jpg');
    let got = small !== cover ? await fetch(small) : null;
    if (!got || !got.ok) got = await fetch(cover);
    if (!got.ok) return fallback;
    const jpg = await blurred18(new Uint8Array(await got.arrayBuffer()));
    const up = await fetch(`${url}/storage/v1/object/${BUCKET}/${name}`, {
      method: 'POST',
      headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'image/jpeg', 'x-upsert': 'true', 'cache-control': 'max-age=31536000' },
      body: jpg,
    });
    if (!up.ok) {
      console.error('og18: caricamento non riuscito', up.status, (await up.text()).slice(0, 200));
      return fallback;
    }
    return pub;
  } catch (e) {
    console.error('og18', e);
    return fallback;
  }
}

async function sha12(s: string): Promise<string> {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
  return Array.from(d.slice(0, 6), (b) => b.toString(16).padStart(2, '0')).join('');
}

// 1200×630: la copertina ridotta a 30×16 colori, poi ingrandita in modo morbido (bicubica) — non si riconosce
// nessun dettaglio, restano i colori —, scurita ai bordi, un filo d'oro intorno e il bollino «18+» al centro.
async function blurred18(src: Uint8Array): Promise<Uint8Array<ArrayBuffer>> {
  const img = jpeg.decode(src, { useTArray: true, formatAsRGBA: true, maxMemoryUsageInMB: 256, maxResolutionInMP: 40 });
  const W = 1200, H = 630, GW = 30, GH = 16, iw = img.width, ih = img.height, px = img.data;
  // ritaglio «a riempire» (come una foto di copertina): centrato in larghezza, un po' verso l'alto in altezza
  let cw = iw, ch = ih, cx = 0, cy = 0;
  if (iw / ih > W / H) { cw = Math.max(1, Math.round(ih * W / H)); cx = Math.round((iw - cw) / 2); }
  else { ch = Math.max(1, Math.round(iw * H / W)); cy = Math.round((ih - ch) * 0.3); }
  const grid = new Float32Array(GW * GH * 3);
  for (let gy = 0; gy < GH; gy++) {
    const y0 = cy + Math.floor(gy * ch / GH), y1 = Math.max(y0 + 1, cy + Math.floor((gy + 1) * ch / GH));
    for (let gx = 0; gx < GW; gx++) {
      const x0 = cx + Math.floor(gx * cw / GW), x1 = Math.max(x0 + 1, cx + Math.floor((gx + 1) * cw / GW));
      const st = Math.max(1, Math.floor(Math.min(x1 - x0, y1 - y0) / 6));
      let r = 0, g = 0, b = 0, n = 0;
      for (let y = y0; y < y1; y += st) for (let x = x0; x < x1; x += st) {
        const i = (Math.min(y, ih - 1) * iw + Math.min(x, iw - 1)) * 4;
        r += px[i]; g += px[i + 1]; b += px[i + 2]; n++;
      }
      const k = (gy * GW + gx) * 3;
      grid[k] = r / n; grid[k + 1] = g / n; grid[k + 2] = b / n;
    }
  }
  // bicubica (Catmull-Rom) separabile: prima in larghezza, poi in altezza
  const cub = (p0: number, p1: number, p2: number, p3: number, t: number) =>
    p1 + 0.5 * t * (p2 - p0 + t * (2 * p0 - 5 * p1 + 4 * p2 - p3 + t * (3 * (p1 - p2) + p3 - p0)));
  const rows = new Float32Array(GH * W * 3);
  for (let gy = 0; gy < GH; gy++) for (let x = 0; x < W; x++) {
    const f = (x + 0.5) * GW / W - 0.5, i = Math.floor(f), t = f - i;
    for (let c = 0; c < 3; c++) {
      const at = (j: number) => grid[(gy * GW + Math.min(GW - 1, Math.max(0, j))) * 3 + c];
      rows[(gy * W + x) * 3 + c] = cub(at(i - 1), at(i), at(i + 1), at(i + 2), t);
    }
  }
  const out = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++) {
    const f = (y + 0.5) * GH / H - 0.5, i = Math.floor(f), t = f - i, vy = y / H - 0.5;
    for (let x = 0; x < W; x++) {
      const vx = x / W - 0.5, dark = 0.6 * Math.max(0.35, 1 - 1.15 * (vx * vx + vy * vy * 1.6)), o = (y * W + x) * 4;
      for (let c = 0; c < 3; c++) {
        const at = (j: number) => rows[(Math.min(GH - 1, Math.max(0, j)) * W + x) * 3 + c];
        const v = cub(at(i - 1), at(i), at(i + 1), at(i + 2), t) * dark;
        out[o + c] = v < 0 ? 0 : v > 255 ? 255 : v;
      }
      out[o + 3] = 255;
    }
  }
  // il filo d'oro intorno, a 22 px dal bordo
  const gold = [227, 194, 115], m = 22;
  const line = (x: number, y: number) => { const o = (y * W + x) * 4; for (let c = 0; c < 3; c++) out[o + c] = Math.round(out[o + c] * 0.55 + gold[c] * 0.45); };
  for (let x = m; x < W - m; x++) { line(x, m); line(x, m + 1); line(x, H - m - 1); line(x, H - m - 2); }
  for (let y = m + 2; y < H - m - 2; y++) { line(m, y); line(m + 1, y); line(W - m - 1, y); line(W - m - 2, y); }
  // il bollino «18+» (320×320, con la trasparenza) al centro
  const b = await badge(), bw = 320, ox = (W - bw) >> 1, oy = (H - bw) >> 1;
  for (let y = 0; y < bw; y++) for (let x = 0; x < bw; x++) {
    const s = (y * bw + x) * 4, a = b[s + 3] / 255;
    if (!a) continue;
    const o = ((oy + y) * W + ox + x) * 4;
    for (let c = 0; c < 3; c++) out[o + c] = Math.round(b[s + c] * a + out[o + c] * (1 - a));
  }
  return new Uint8Array(jpeg.encode({ data: out, width: W, height: H }, 84).data);
}

let BADGE: Uint8Array | null = null;
// il bollino 320×320 con la trasparenza: ombra morbida, disco cremisi con la luce in alto a sinistra, l'ombra di «18+»,
// poi l'oro (anelli, rombi, «LUX COMICS») e «18+» in oro chiaro. Le due parti d'oro sono maschere qui sotto.
async function badge(): Promise<Uint8Array> {
  if (BADGE) return BADGE;
  const z = Uint8Array.from(atob(MASKS18_Z), (c) => c.charCodeAt(0));
  const m = new Uint8Array(await new Response(new Blob([z]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
  const S = 320, C = 160, HALF = (S * S) >> 1, A = new Uint8Array(S * S), B = new Uint8Array(S * S);
  for (let k = 0; k < HALF; k++) { // 4 bit per punto, due punti per byte
    A[2 * k] = (m[k] >> 4) * 17; A[2 * k + 1] = (m[k] & 15) * 17;
    B[2 * k] = (m[HALF + k] >> 4) * 17; B[2 * k + 1] = (m[HALF + k] & 15) * 17;
  }
  const out = new Uint8Array(S * S * 4);
  const over = (o: number, r: number, g: number, b: number, a: number) => {
    const da = out[o + 3] / 255, na = a + da * (1 - a);
    if (na <= 0) return;
    out[o] = (r * a + out[o] * da * (1 - a)) / na;
    out[o + 1] = (g * a + out[o + 1] * da * (1 - a)) / na;
    out[o + 2] = (b * a + out[o + 2] * da * (1 - a)) / na;
    out[o + 3] = na * 255;
  };
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const o = (y * S + x) * 4, i = y * S + x, dx = x + 0.5 - C, dy = y + 0.5 - C, d = Math.hypot(dx, dy);
    const sh = Math.max(0, Math.min(1, (172 - Math.hypot(dx, dy - 4)) / 44));
    if (sh > 0) over(o, 0, 0, 0, 0.59 * sh * sh);
    const cov = Math.max(0, Math.min(1, 134.5 - d));
    if (cov > 0) {
      const t = Math.min(1, Math.hypot(x + 0.5 - (C - 40), y + 0.5 - (C - 50)) / (134 * 1.5));
      over(o, 150 * (1 - t) + 62 * t, 30 * (1 - t) + 10 * t, 48 * (1 - t) + 20 * t, cov);
    }
    if (x >= 3 && y >= 4 && B[(y - 4) * S + x - 3]) over(o, 20, 4, 8, 0.45 * B[(y - 4) * S + x - 3] / 255);
    if (A[i]) over(o, 227, 194, 115, A[i] / 255);
    if (B[i]) over(o, 240, 214, 144, B[i] / 255);
  }
  BADGE = out;
  return out;
}
// le due maschere d'oro del bollino (320×320 ciascuna, 16 livelli, una dopo l'altra), compresse (zlib) e in base64
// (le lunghe ripetizioni scritte con .repeat(): si ricopiano senza sbagliare a contarle)
const MASKS18_Z =
  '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' +
  'HBwc'.repeat(26) +
  'GjwRS0vC1Pnlc31QP06f7dVV6/pWhHZk2+sY0zx7G7UG53gTNRa/vwWhuyEa3otuqLBovg6nmMmwum7rLq2TTAXWX6HCUHhkse1rzfxC/QmVS9+mz67qatfgN9u5Ke2YVTrPf8B11k+QJXb2Is3kgXPjfwu0q9+OkfWTvguoqli3nGzufx0Y1KDPaV9QRT358m+aW42mP/AfznwW6hfPI4ap2uooTnAl9vyE6BxlOJm8LQFCLQ2jpb8CmH7B6JxuoEwoFWZ2JpfrX7tFNk3khxwOhBt+InQYI8Boh28CrqVoHus+SG57oZXkAKOUJ1E2qz5zYbX6pI1YRmgXZs9mV9tEr9gIkmkDPn1JPELoLcdY89PTL7mR5e+ZM8PD+aRZH6n2PMLJwsLj+9X7PkVomsDySL1AL/RuMlMKdF13jPjOwlfhN1oC9CVE+z5TcYXh/TpYlSyyUBccvvtt0dY8Uv8zjzkdVb3iDHjp4f0+FLUqpFwjJX+waalKH45A9jLb7Qhrv6zYUY+4QF+hcaFyR75Ujf8R8wD/MJGfnJ3RgEGrF8DD/ALmlsyLQs6LIDp8xPNiY2ha/W/vAy8wA/02PS2+hR4g992a3r/iHqE32xLeq9HgUf4jbJgZ9tjlQE/0Up8b0c8w89aAd/2Dr9Jlgr4qmf4+awN+KBX+BkzWxhbvMKvwJqfVZtpJvxwQs0Ii/RVbR6zgvb8bASYeBamhzc8oEMJvX6l/33btgglfuAum/aSpY4K6rIkHfiFbAh87MwvSonfeLsYRl+yM+Y3ode2u+lxD/AL2NNLDLHnJ7Q5tYetYs7vCv3SbZZiPMHafv36am3EWg1VH31WGYTiydehf9HwfxWYyASLTsCmRwzU5w/0dEbJnp5vQTDGdv4dbUilWRCsY8uv1njlgiR+zzDlh3IZmiMhnk5b54ho8ytI0rMfmvh9yZTfmCRfJpiWS6eY8qtIngv8xmDhK6b8kHnEsZ8r9hC/Ngt+xumMLb8eK37+fs/oX68VP0IrGdsvdn+GWCmYFKGy52eY9bs9Mn8Q/AzJ5kVemX97rXmM8Ur80mM9jvihQzzClF+zdRyAp+UzbPMv2BV/bc3vS7bPB2ebVpJJOWlTomHclClTaD7/LbRejI2xUT9A+/l5wNrRVSTsH8HRfb7fY5nt67F9gE6b3yIrT4fMYxCw5kdMtV8nbxnbTZMfmcXdbcV6izlAHaBJD5Dpi2NWqcnhVeqVGfCN8Sqa9AJkVExszf1XIpmxd/GUeZv62ewgn2WRGFUzHHb5tVep0vMbs1N/I0+rWNJ7jSI5sewqM4n2ssXwVd+vLTLPj9IUXiieiPcZkYhjhyysNKf+3riO6uAKRRYgp1bfHcTphpMdy4HnIEz9lwdbJKnrP++/Pgo' +
  '4ODg'.repeat(24) +
  '42OH/AEd0vh0=';
