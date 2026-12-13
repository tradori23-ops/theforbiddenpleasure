// deno-lint-ignore-file no-explicit-any
// ig-auth · v301 · «Collega Instagram» (Instagram API con l'accesso di Instagram)
// - POST {"action":"start"} con la chiave di chi è entrato nel sito → {"url": la pagina di Instagram dove dire sì}
// - GET ?code=…&state=… (Instagram rimanda qui) → collega l'account, prende i primi post e torna sul sito:
//   index.html?bacheca=1&ig=collegato | annullato | scaduto | errore
// Da installare con «Verify JWT» spento: Instagram torna qui senza la chiave del sito (la funzione controlla da sé chi è).
// Servono i segreti IG_APP_ID e IG_APP_SECRET (l'ID e la chiave segreta dell'app Instagram, da Meta).
const SB = (Deno.env.get('SUPABASE_URL') || '').replace(/\/+$/, '');
const KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
const APP_ID = (Deno.env.get('IG_APP_ID') || '').trim();
const APP_SECRET = (Deno.env.get('IG_APP_SECRET') || '').trim();
const REDIRECT = (Deno.env.get('IG_REDIRECT') || SB + '/functions/v1/ig-auth').trim();
const SITE = (Deno.env.get('SITE_URL') || 'https://noxmorningstar.com').trim().replace(/\/+$/, '');
const VER = (Deno.env.get('IG_API_VERSION') || 'v24.0').trim();
const GRAPH = 'https://graph.instagram.com';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const STATE = /^[0-9a-f]{48}$/;
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Max-Age': '86400',
};
const json = (o: unknown, status = 200) =>
  new Response(JSON.stringify(o), { status, headers: { ...CORS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
const go = (esito: string) =>
  new Response(null, { status: 302, headers: { Location: SITE + '/index.html?bacheca=1&ig=' + esito, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } });

type Res = { ok: boolean; status: number; text: string; json: any; code: number };
// una chiamata a Instagram: mai più di 10 secondi; l'errore di Instagram in «code» (190 = la chiave non vale più)
async function ig(url: string, init: RequestInit = {}): Promise<Res> {
  try {
    const r = await fetch(url, { ...init, signal: AbortSignal.timeout(10000) });
    const text = (await r.text()).slice(0, 300000);
    let j: any = null;
    try { j = JSON.parse(text); } catch (_) { /* non è JSON */ }
    const code = Number(j?.error?.code ?? j?.code ?? 0) || 0;
    return { ok: r.ok && !j?.error && !j?.error_type, status: r.status, text, json: j, code };
  } catch (_) {
    return { ok: false, status: 0, text: '', json: null, code: 0 };
  }
}
// le funzioni del database (solo il server le può usare)
async function rpc(fn: string, args: Record<string, unknown>): Promise<{ ok: boolean; data: any }> {
  try {
    const r = await fetch(SB + '/rest/v1/rpc/' + fn, {
      method: 'POST',
      headers: { apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify(args),
      signal: AbortSignal.timeout(10000),
    });
    const t = await r.text();
    let data: any = null;
    try { data = t ? JSON.parse(t) : null; } catch (_) { /* niente */ }
    return { ok: r.ok, data };
  } catch (_) {
    return { ok: false, data: null };
  }
}
// i numeri degli account possono essere più lunghi di quelli che JavaScript tiene precisi: si leggono dal testo
function idOf(text: string, field: string): string {
  const m = new RegExp('"' + field + '"\\s*:\\s*"?([0-9]{3,40})"?').exec(text || '');
  return m ? m[1] : '';
}
function tokenOf(r: Res): string {
  const j = Array.isArray(r.json?.data) ? r.json.data[0] : r.json;
  const t = typeof j?.access_token === 'string' ? j.access_token.trim() : '';
  return /^[A-Za-z0-9._|%-]{20,1000}$/.test(t) ? t : '';
}
function url(u: unknown, max = 2000): string | null {
  const s = typeof u === 'string' ? u.trim() : '';
  return /^https:\/\/[^\s"<>]+$/.test(s) && s.length <= max ? s : null;
}
function when(t: unknown): string | null {
  const s = typeof t === 'string' ? t.trim().replace(/([+-]\d\d)(\d\d)$/, '$1:$2') : '';
  const d = Date.parse(s);
  return Number.isFinite(d) ? new Date(d).toISOString() : null;
}
function text600(s: unknown): string {
  let t = typeof s === 'string' ? s.split('\u0000').join('') : '';
  t = Array.from(t).slice(0, 600).join('');
  return typeof (t as any).toWellFormed === 'function' ? (t as any).toWellFormed() : t;
}
const PERMALINK = /^https:\/\/(www\.)?instagram\.com\/[A-Za-z0-9_./?=&%-]+$/;
function post(m: any) {
  const id = typeof m?.id === 'string' || typeof m?.id === 'number' ? String(m.id) : '';
  if (!/^[0-9]{3,40}$/.test(id)) return null;
  const type = ['IMAGE', 'VIDEO', 'CAROUSEL_ALBUM'].includes(m.media_type) ? m.media_type : 'IMAGE';
  const link = typeof m.permalink === 'string' ? m.permalink.trim() : '';
  if (!PERMALINK.test(link) || link.length > 300) return null;
  // la foto: per i video l'anteprima (media_url è il video), per gli altri la foto (o l'anteprima)
  const thumb = type === 'VIDEO' ? url(m.thumbnail_url) : (url(m.media_url) || url(m.thumbnail_url));
  return { id, media_type: type, permalink: link, caption: text600(m.caption), thumb, timestamp: when(m.timestamp) };
}
// gli ultimi post (24): se Instagram non dà la didascalia a questa app, si chiedono senza
async function media(token: string): Promise<{ items: unknown[] } | { err: number }> {
  const ask = (fields: string) =>
    ig(GRAPH + '/' + VER + '/me/media?' + new URLSearchParams({ fields, limit: '24', access_token: token }));
  let r = await ask('id,media_type,media_url,thumbnail_url,permalink,caption,timestamp');
  if (!r.ok && r.code === 100) r = await ask('id,media_type,media_url,thumbnail_url,permalink,timestamp');
  if (!r.ok) return { err: r.code || r.status || -1 };
  const list = Array.isArray(r.json?.data) ? r.json.data : [];
  return { items: list.map(post).filter(Boolean) };
}

// 1. il sito chiede di collegare: chi è? → il biglietto → la pagina di Instagram
async function start(req: Request): Promise<Response> {
  if (!APP_ID || !APP_SECRET || !SB || !KEY) return json({ error: 'not_configured' }, 503);
  const jwt = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '').trim();
  if (!jwt || jwt.length > 4000) return json({ error: 'login' }, 401);
  let body: any = null;
  try { body = await req.json(); } catch (_) { /* niente */ }
  if (body?.action !== 'start') return json({ error: 'bad_request' }, 400);
  let id = '';
  try {
    const r = await fetch(SB + '/auth/v1/user', { headers: { apikey: KEY, Authorization: 'Bearer ' + jwt }, signal: AbortSignal.timeout(8000) });
    if (r.ok) id = String((await r.json())?.id || '');
  } catch (_) { /* niente */ }
  if (!UUID.test(id)) return json({ error: 'login' }, 401);
  const s = await rpc('lux_ig_stato', { p_user: id });
  if (!s.ok || typeof s.data !== 'string' || !STATE.test(s.data)) return json({ error: 'profile' }, 409);
  const q = new URLSearchParams({ client_id: APP_ID, redirect_uri: REDIRECT, response_type: 'code', scope: 'instagram_business_basic', state: s.data });
  return json({ url: 'https://www.instagram.com/oauth/authorize?' + q.toString() });
}

// 2. Instagram rimanda qui
async function back(u: URL): Promise<Response> {
  const state = u.searchParams.get('state') || '';
  const okState = STATE.test(state);
  if (u.searchParams.get('error')) {
    if (okState) await rpc('lux_ig_usa_stato', { p_state: state });
    return go('annullato');
  }
  if (!okState) return go('scaduto');
  const s = await rpc('lux_ig_usa_stato', { p_state: state });
  const user = s.ok && typeof s.data === 'string' && UUID.test(s.data) ? s.data : '';
  if (!user) return go('scaduto');
  const code = (u.searchParams.get('code') || '').replace(/#_$/, '').trim();
  if (!code || code.length > 2000 || !APP_ID || !APP_SECRET) return go('errore');
  // il codice → la chiave breve (vale 1 ora)
  const t1 = await ig('https://api.instagram.com/oauth/access_token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: APP_ID, client_secret: APP_SECRET, grant_type: 'authorization_code', redirect_uri: REDIRECT, code }),
  });
  const short = t1.ok ? tokenOf(t1) : '';
  if (!short) { console.log('ig-auth: codice non accettato', t1.status, t1.code); return go('errore'); }
  // la chiave breve → la chiave lunga (60 giorni)
  const t2 = await ig(GRAPH + '/access_token?' + new URLSearchParams({ grant_type: 'ig_exchange_token', client_secret: APP_SECRET, access_token: short }));
  const long = t2.ok ? tokenOf(t2) : '';
  if (!long) { console.log('ig-auth: chiave lunga non data', t2.status, t2.code); return go('errore'); }
  const secs = Math.min(Math.max(Number(t2.json?.expires_in) || 5184000, 3600), 90 * 86400);
  // chi è
  const me = await ig(GRAPH + '/' + VER + '/me?' + new URLSearchParams({ fields: 'user_id,username,account_type,profile_picture_url', access_token: long }));
  const appId = idOf(me.text, 'id') || idOf(t1.text, 'user_id');
  const proId = idOf(me.text, 'user_id');
  const name = typeof me.json?.username === 'string' ? me.json.username : '';
  if (!me.ok || !appId || !/^[A-Za-z0-9._]{1,30}$/.test(name)) { console.log('ig-auth: profilo non letto', me.status, me.code); return go('errore'); }
  const c = await rpc('lux_ig_collega', {
    p_user: user, p_ig_user_id: appId, p_pro_id: proId && proId !== appId ? proId : '', p_username: name,
    p_type: String(me.json?.account_type || '').slice(0, 30), p_avatar: url(me.json?.profile_picture_url) || '',
    p_token: long, p_expires: new Date(Date.now() + secs * 1000).toISOString(),
  });
  if (!c.ok || c.data !== true) { console.log('ig-auth: collegamento non salvato'); return go('errore'); }
  // i primi post (quelli vecchi entrano nella bacheca senza avvisare nessuno)
  const m = await media(long);
  if ('items' in m) await rpc('lux_ig_salva_post', { p_user: user, p_items: m.items });
  return go('collegato');
}

Deno.serve(async (req: Request) => {
  const u = new URL(req.url);
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (req.method === 'POST') return await start(req);
  if (req.method === 'GET' && (u.searchParams.has('code') || u.searchParams.has('error') || u.searchParams.has('state'))) {
    try { return await back(u); } catch (_) { return go('errore'); }
  }
  return json({ error: 'not_found' }, 404);
});
