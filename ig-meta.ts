// deno-lint-ignore-file no-explicit-any
// ig-meta · v301 · i due avvisi di Meta (Instagram)
// - ?tipo=revoca   → qualcuno ha tolto l'app dal suo Instagram («Deauthorize callback URL»)
// - ?tipo=cancella → qualcuno chiede di cancellare i suoi dati («Data deletion request URL»)
// In tutti e due i casi si cancella tutto quello che il sito sa del suo Instagram: account, chiave e post.
// Meta firma l'avviso con la chiave segreta dell'app: se la firma non torna, non si cancella niente.
// Da installare con «Verify JWT» spento (Meta non ha la chiave del sito).
const SB = (Deno.env.get('SUPABASE_URL') || '').replace(/\/+$/, '');
const KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
const SECRETS = [Deno.env.get('IG_APP_SECRET'), Deno.env.get('META_APP_SECRET')].map((s) => (s || '').trim()).filter(Boolean);
const SITE = (Deno.env.get('SITE_URL') || 'https://noxmorningstar.com').trim().replace(/\/+$/, '');
const enc = new TextEncoder();
const json = (o: unknown, status = 200) =>
  new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

function b64u(s: string) {
  const b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
}
// la firma: HMAC-SHA256 della seconda parte, con la chiave segreta dell'app (il confronto lo fa WebCrypto)
async function verify(sr: string): Promise<{ text: string; data: any } | null> {
  const parts = sr.split('.');
  if (parts.length !== 2 || !/^[A-Za-z0-9_-]{20,200}$/.test(parts[0]) || !/^[A-Za-z0-9_-]{10,8000}$/.test(parts[1])) return null;
  let sig = new Uint8Array(0);
  try { sig = b64u(parts[0]); } catch (_) { return null; }
  let ok = false;
  for (const s of SECRETS) {
    const k = await crypto.subtle.importKey('raw', enc.encode(s), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
    if (await crypto.subtle.verify('HMAC', k, sig, enc.encode(parts[1]))) { ok = true; break; }
  }
  if (!ok) return null;
  try {
    const text = new TextDecoder().decode(b64u(parts[1]));
    const data = JSON.parse(text);
    if (String(data?.algorithm || '').toUpperCase() !== 'HMAC-SHA256') return null;
    return { text, data };
  } catch (_) {
    return null;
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

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') return json({ error: 'not_found' }, 404);
  if (!SECRETS.length || !SB || !KEY) return json({ error: 'not_configured' }, 503);
  const tipo = new URL(req.url).searchParams.get('tipo') === 'cancella' ? 'cancella' : 'revoca';
  const raw = await req.text();
  if (raw.length > 20000) return json({ error: 'bad_request' }, 400);
  let sr = '';
  if (/json/i.test(req.headers.get('content-type') || '')) {
    try { sr = String(JSON.parse(raw)?.signed_request || ''); } catch (_) { /* niente */ }
  } else {
    sr = new URLSearchParams(raw).get('signed_request') || '';
  }
  const p = await verify(sr.trim());
  if (!p) return json({ error: 'bad_signature' }, 400);
  // il numero dell'account (dal testo: può essere più lungo di quelli che JavaScript tiene precisi)
  const m = /"user_id"\s*:\s*"?([0-9]{3,40})"?/.exec(p.text);
  if (!m) return json({ error: 'bad_request' }, 400);
  const r = await rpc('lux_ig_scollega_ig', { p_ig_user_id: m[1] });
  if (!r.ok) return json({ error: 'db' }, 502);
  console.log('ig-meta', tipo, 'account tolti:', typeof r.data === 'number' ? r.data : '?');
  if (tipo === 'cancella') {
    const code = Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, '0')).join('');
    return json({ url: SITE + '/privacy.html?ig_cancellato=' + code + '#instagram', confirmation_code: code });
  }
  return json({ ok: true });
});
