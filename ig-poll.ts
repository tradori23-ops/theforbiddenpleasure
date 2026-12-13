// deno-lint-ignore-file no-explicit-any
// ig-poll · v301 · il controllo dei post nuovi (lo chiama il database ogni 20 minuti, con la sua chiave «x-lux-cron»)
// Per ogni account collegato: rinnova la chiave quando serve (dura 60 giorni), legge gli ultimi 24 post e li
// salva nella bacheca (i nuovi avvisano chi segue quella persona). Se Instagram dice che la chiave non vale più,
// l'account diventa «scaduto» e chi l'aveva collegato lo trova nella campanella.
// Da installare con «Verify JWT» spento (la chiave la controlla la funzione stessa).
const SB = (Deno.env.get('SUPABASE_URL') || '').replace(/\/+$/, '');
const KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
const VER = (Deno.env.get('IG_API_VERSION') || 'v24.0').trim();
const GRAPH = 'https://graph.instagram.com';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DAY = 86400000;
const BUDGET = Number(Deno.env.get('IG_POLL_MS') || 22000); // il database aspetta al massimo 30 secondi
const json = (o: unknown, status = 200) =>
  new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

type Res = { ok: boolean; status: number; text: string; json: any; code: number };
async function ig(url: string): Promise<Res> {
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(9000) });
    const text = (await r.text()).slice(0, 300000);
    let j: any = null;
    try { j = JSON.parse(text); } catch (_) { /* non è JSON */ }
    const code = Number(j?.error?.code ?? j?.code ?? 0) || 0;
    return { ok: r.ok && !j?.error && !j?.error_type, status: r.status, text, json: j, code };
  } catch (_) {
    return { ok: false, status: 0, text: '', json: null, code: 0 };
  }
}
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
function tokenOf(r: Res): string {
  const t = typeof r.json?.access_token === 'string' ? r.json.access_token.trim() : '';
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
  const thumb = type === 'VIDEO' ? url(m.thumbnail_url) : (url(m.media_url) || url(m.thumbnail_url));
  return { id, media_type: type, permalink: link, caption: text600(m.caption), thumb, timestamp: when(m.timestamp) };
}
async function media(token: string): Promise<{ items: unknown[] } | { err: number }> {
  const ask = (fields: string) =>
    ig(GRAPH + '/' + VER + '/me/media?' + new URLSearchParams({ fields, limit: '24', access_token: token }));
  let r = await ask('id,media_type,media_url,thumbnail_url,permalink,caption,timestamp');
  if (!r.ok && r.code === 100) r = await ask('id,media_type,media_url,thumbnail_url,permalink,timestamp');
  if (!r.ok) return { err: r.code || r.status || -1 };
  const list = Array.isArray(r.json?.data) ? r.json.data : [];
  return { items: list.map(post).filter(Boolean) };
}

type Tot = { checked: number; new: number; refreshed: number; expired: number; errors: number };
async function one(a: any, tot: Tot) {
  const user = String(a?.user_id || '');
  let token = typeof a?.access_token === 'string' ? a.access_token : '';
  if (!UUID.test(user) || !token) return;
  const now = Date.now();
  const exp = Date.parse(a.expires_at) || 0, ref = Date.parse(a.refreshed_at) || 0;
  // la chiave si rinnova ogni 5 giorni (Instagram lo permette dopo 24 ore): così non arriva mai alla fine dei 60 giorni
  if (now - ref > 5 * DAY || (exp - now < 10 * DAY && now - ref > DAY)) {
    const r = await ig(GRAPH + '/refresh_access_token?' + new URLSearchParams({ grant_type: 'ig_refresh_token', access_token: token }));
    const t = r.ok ? tokenOf(r) : '';
    if (t) {
      const secs = Math.min(Math.max(Number(r.json?.expires_in) || 5184000, 3600), 90 * 86400);
      const s = await rpc('lux_ig_nuova_chiave', { p_user: user, p_token: t, p_expires: new Date(now + secs * 1000).toISOString() });
      if (s.ok) { token = t; tot.refreshed++; }
    } else if (r.code === 190) {
      tot.expired++;
      await rpc('lux_ig_scaduto', { p_user: user });
      return;
    }
  }
  const m = await media(token);
  if ('err' in m) {
    if (m.err === 190) { tot.expired++; await rpc('lux_ig_scaduto', { p_user: user }); }
    else tot.errors++;
    return;
  }
  const s = await rpc('lux_ig_salva_post', { p_user: user, p_items: m.items });
  tot.checked++;
  if (s.ok && typeof s.data === 'number') tot.new += s.data;
  else tot.errors++;
}

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') return json({ error: 'not_found' }, 404);
  const key = req.headers.get('x-lux-cron') || '';
  if (key.length < 40 || key.length > 200 || !SB || !KEY) return json({ error: 'forbidden' }, 403);
  const k = await rpc('lux_ig_cron_ok', { p_key: key });
  if (!k.ok || k.data !== true) return json({ error: 'forbidden' }, 403);
  const t0 = Date.now();
  const list = await rpc('lux_ig_da_controllare', { p_max: 40 });
  if (!list.ok || !Array.isArray(list.data)) return json({ error: 'db' }, 502);
  const tot: Tot = { checked: 0, new: 0, refreshed: 0, expired: 0, errors: 0 };
  const queue = list.data.slice();
  const worker = async () => {
    while (queue.length && Date.now() - t0 < BUDGET) {
      try { await one(queue.shift(), tot); } catch (_) { tot.errors++; }
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
  const out = { ...tot, waiting: queue.length, ms: Date.now() - t0 };
  console.log('ig-poll', JSON.stringify(out));
  return json(out);
});
