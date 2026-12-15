/*
 * JioSaavn addon for the BitChord extension, as a Cloudflare Worker (free plan is enough).
 * Stateless: everything needed to play a song travels inside the song id, so it does not matter
 * which Worker instance answers which request.
 *
 *   GET /manifest.json | /search?q=artist title | /stream/<id>
 *
 * Optional variables (Worker > Settings > Variables):
 *   SAAVN_API_BASE  your own jiosaavn-api deployment, tried before the public wrappers
 *   FORWARD_IP      Indian-looking IP sent as X-Forwarded-For (default below)
 */

// ---------- single DES (ECB, decrypt only), no dependencies ----------
const IP = [58,50,42,34,26,18,10,2,60,52,44,36,28,20,12,4,62,54,46,38,30,22,14,6,64,56,48,40,32,24,16,8,57,49,41,33,25,17,9,1,59,51,43,35,27,19,11,3,61,53,45,37,29,21,13,5,63,55,47,39,31,23,15,7];
const FP = [40,8,48,16,56,24,64,32,39,7,47,15,55,23,63,31,38,6,46,14,54,22,62,30,37,5,45,13,53,21,61,29,36,4,44,12,52,20,60,28,35,3,43,11,51,19,59,27,34,2,42,10,50,18,58,26,33,1,41,9,49,17,57,25];
const E = [32,1,2,3,4,5,4,5,6,7,8,9,8,9,10,11,12,13,12,13,14,15,16,17,16,17,18,19,20,21,20,21,22,23,24,25,24,25,26,27,28,29,28,29,30,31,32,1];
const P = [16,7,20,21,29,12,28,17,1,15,23,26,5,18,31,10,2,8,24,14,32,27,3,9,19,13,30,6,22,11,4,25];
const PC1 = [57,49,41,33,25,17,9,1,58,50,42,34,26,18,10,2,59,51,43,35,27,19,11,3,60,52,44,36,63,55,47,39,31,23,15,7,62,54,46,38,30,22,14,6,61,53,45,37,29,21,13,5,28,20,12,4];
const PC2 = [14,17,11,24,1,5,3,28,15,6,21,10,23,19,12,4,26,8,16,7,27,20,13,2,41,52,31,37,47,55,30,40,51,45,33,48,44,49,39,56,34,53,46,42,50,36,29,32];
const SHIFTS = [1,1,2,2,2,2,2,2,1,2,2,2,2,2,2,1];
const S = [
  [14,4,13,1,2,15,11,8,3,10,6,12,5,9,0,7,0,15,7,4,14,2,13,1,10,6,12,11,9,5,3,8,4,1,14,8,13,6,2,11,15,12,9,7,3,10,5,0,15,12,8,2,4,9,1,7,5,11,3,14,10,0,6,13],
  [15,1,8,14,6,11,3,4,9,7,2,13,12,0,5,10,3,13,4,7,15,2,8,14,12,0,1,10,6,9,11,5,0,14,7,11,10,4,13,1,5,8,12,6,9,3,2,15,13,8,10,1,3,15,4,2,11,6,7,12,0,5,14,9],
  [10,0,9,14,6,3,15,5,1,13,12,7,11,4,2,8,13,7,0,9,3,4,6,10,2,8,5,14,12,11,15,1,13,6,4,9,8,15,3,0,11,1,2,12,5,10,14,7,1,10,13,0,6,9,8,7,4,15,14,3,11,5,2,12],
  [7,13,14,3,0,6,9,10,1,2,8,5,11,12,4,15,13,8,11,5,6,15,0,3,4,7,2,12,1,10,14,9,10,6,9,0,12,11,7,13,15,1,3,14,5,2,8,4,3,15,0,6,10,1,13,8,9,4,5,11,12,7,2,14],
  [2,12,4,1,7,10,11,6,8,5,3,15,13,0,14,9,14,11,2,12,4,7,13,1,5,0,15,10,3,9,8,6,4,2,1,11,10,13,7,8,15,9,12,5,6,3,0,14,11,8,12,7,1,14,2,13,6,15,0,9,10,4,5,3],
  [12,1,10,15,9,2,6,8,0,13,3,4,14,7,5,11,10,15,4,2,7,12,9,5,6,1,13,14,0,11,3,8,9,14,15,5,2,8,12,3,7,0,4,10,1,13,11,6,4,3,2,12,9,5,15,10,11,14,1,7,6,0,8,13],
  [4,11,2,14,15,0,8,13,3,12,9,7,5,10,6,1,13,0,11,7,4,9,1,10,14,3,5,12,2,15,8,6,1,4,11,13,12,3,7,14,10,15,6,8,0,5,9,2,6,11,13,8,1,4,10,7,9,5,0,15,14,2,3,12],
  [13,2,8,4,6,15,11,1,10,9,3,14,5,0,12,7,1,15,13,8,10,3,7,4,12,5,6,11,0,14,9,2,7,11,4,1,9,12,14,2,0,6,10,13,15,3,5,8,2,1,14,7,4,10,8,13,15,12,9,0,3,5,6,11],
];

const bitsOf = (bytes) => { const b = []; for (const x of bytes) for (let i = 7; i >= 0; i--) b.push((x >> i) & 1); return b; };
const bytesOf = (bits) => { const o = new Uint8Array(bits.length / 8); for (let i = 0; i < bits.length; i++) o[i >> 3] |= bits[i] << (7 - (i & 7)); return o; };
const permute = (bits, table) => table.map((n) => bits[n - 1]);

function desSubkeys(keyBytes) {
  const k = permute(bitsOf(keyBytes), PC1);
  let c = k.slice(0, 28), d = k.slice(28);
  const keys = [];
  for (const s of SHIFTS) {
    c = c.slice(s).concat(c.slice(0, s));
    d = d.slice(s).concat(d.slice(0, s));
    keys.push(permute(c.concat(d), PC2));
  }
  return keys;
}

function desBlock(block, keys) {
  const t = permute(bitsOf(block), IP);
  let l = t.slice(0, 32), r = t.slice(32);
  for (const k of keys) {
    const x = permute(r, E).map((v, i) => v ^ k[i]);
    const f = [];
    for (let i = 0; i < 8; i++) {
      const g = x.slice(i * 6, i * 6 + 6);
      const row = (g[0] << 1) | g[5];
      const col = (g[1] << 3) | (g[2] << 2) | (g[3] << 1) | g[4];
      const v = S[i][row * 16 + col];
      f.push((v >> 3) & 1, (v >> 2) & 1, (v >> 1) & 1, v & 1);
    }
    const p = permute(f, P);
    const nr = l.map((v, i) => v ^ p[i]);
    l = r; r = nr;
  }
  return bytesOf(permute(r.concat(l), FP));
}

export function desEcbDecrypt(data, keyBytes) {
  const keys = desSubkeys(keyBytes).reverse();
  const out = new Uint8Array(data.length);
  for (let i = 0; i + 8 <= data.length; i += 8) out.set(desBlock(data.subarray(i, i + 8), keys), i);
  const pad = out[out.length - 1];
  return pad >= 1 && pad <= 8 ? out.subarray(0, out.length - pad) : out; // PKCS#5
}

const b64ToBytes = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
export function decryptMediaUrl(enc) {
  const plain = desEcbDecrypt(b64ToBytes(enc), new TextEncoder().encode('38346591'));
  return new TextDecoder().decode(plain).trim();
}

// ---------- helpers ----------
const API = 'https://www.jiosaavn.com/api.php';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';
const ENT = { '&quot;': '"', '&amp;': '&', '&#039;': "'", '&apos;': "'", '&lt;': '<', '&gt;': '>' };
const decode = (s) => String(s ?? '').replace(/&(quot|amp|#039|apos|lt|gt);/g, (m) => ENT[m]).trim();

const toId = (o) => 'j.' + btoa(JSON.stringify(o)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromId = (id) => {
  const s = id.slice(2).replace(/-/g, '+').replace(/_/g, '/');
  return JSON.parse(atob(s + '='.repeat((4 - (s.length % 4)) % 4)));
};

const withBitrate = (url, br) =>
  url.replace(/^http:\/\//i, 'https://').replace('//h.saavncdn.com', '//aac.saavncdn.com')
    .replace(/_\d+(\.[a-z0-9]+)(\?.*)?$/i, (_m, ext, qs) => `_${br}${ext}${qs || ''}`);

const tfetch = (url, opts = {}, ms = 10000) => fetch(url, { redirect: 'follow', ...opts, signal: AbortSignal.timeout(ms) });

async function saavn(env, call, params = {}) {
  const u = new URL(API);
  const q = { __call: call, _format: 'json', _marker: '0', api_version: '4', ctx: 'web6dot0', ...params };
  for (const k of Object.keys(q)) u.searchParams.set(k, q[k]);
  const r = await tfetch(u.href, {
    headers: {
      'User-Agent': UA,
      'Accept': 'application/json, text/plain, */*',
      'X-Forwarded-For': env.FORWARD_IP || '49.205.0.1',
      'Cookie': 'L=hindi%2Cenglish; gdpr_acceptance=true; explicit_content=1',
    },
  });
  const text = await r.text();
  if (!r.ok) throw new Error('jiosaavn HTTP ' + r.status);
  const a = text.indexOf('{'), b = text.lastIndexOf('}');
  return JSON.parse(text.slice(a, b + 1));
}

const wrappers = (env) => [env.SAAVN_API_BASE, 'https://saavn.dev', 'https://jiosaavn-api.vercel.app']
  .filter(Boolean).map((s) => s.replace(/\/+$/, ''));

// true = reachable, false = missing, null = could not tell
async function probe(url) {
  try {
    let r = await tfetch(url, { method: 'HEAD', headers: { 'User-Agent': UA } }, 7000);
    if (r.status === 405 || r.status === 403) {
      r = await tfetch(url, { headers: { 'User-Agent': UA, Range: 'bytes=0-1' } }, 7000);
      try { r.body && r.body.cancel(); } catch {}
    }
    if (r.ok) return true;
    return r.status === 404 || r.status === 403 ? false : null;
  } catch { return null; }
}

// ---------- search ----------
function mapDirect(r) {
  const mi = r.more_info || {};
  const am = mi.artistMap || {};
  const names = [...(am.primary_artists || []), ...(am.featured_artists || [])].map((a) => decode(a.name)).filter(Boolean);
  const artist = [...new Set(names)].join(', ') || decode(mi.music || '') || decode(String(r.subtitle || '').split(' - ')[0]);
  const has320 = String(mi['320kbps']) === 'true';
  return {
    id: mi.encrypted_media_url ? toId({ i: String(r.id), e: mi.encrypted_media_url, h: has320 ? 1 : 0 }) : String(r.id),
    title: decode(r.title || r.song),
    artist,
    album: decode(mi.album || ''),
    duration: Number(mi.duration) || 0,
    year: r.year || '',
    format: 'm4a',
    audioQuality: has320 ? '320kbps' : '160kbps',
    cover: String(r.image || '').replace(/\d+x\d+/, '500x500'),
    source: 'jiosaavn',
  };
}

function mapWrapper(r) {
  const dl = (r.downloadUrl || []).filter((d) => d && d.url)
    .map((d) => [String(d.quality || ''), String(d.url).replace(/^http:/, 'https:')])
    .sort((a, b) => parseInt(b[0]) - parseInt(a[0]));
  const prim = (r.artists && r.artists.primary) || [];
  return {
    id: dl.length ? toId({ i: String(r.id), w: dl.slice(0, 3) }) : String(r.id),
    title: decode(r.name || r.title),
    artist: prim.map((a) => decode(a.name)).join(', ') || decode(r.primaryArtists || ''),
    album: decode((r.album && r.album.name) || r.album || ''),
    duration: Number(r.duration) || 0,
    format: 'm4a',
    audioQuality: dl.some((d) => /320/.test(d[0])) ? '320kbps' : '160kbps',
    source: 'jiosaavn',
  };
}

async function search(env, q) {
  let results = [];
  try {
    const j = await saavn(env, 'search.getResults', { q, n: '15', p: '1' });
    results = (j.results || (j.data && j.data.results) || []).map(mapDirect).filter((x) => x.id && x.title);
  } catch {}
  if (!results.length) {
    for (const base of wrappers(env)) {
      try {
        const r = await tfetch(`${base}/api/search/songs?query=${encodeURIComponent(q)}&limit=15`, { headers: { 'User-Agent': UA } });
        if (!r.ok) continue;
        const j = await r.json();
        results = ((j.data && j.data.results) || []).map(mapWrapper).filter((x) => x.id && x.title);
        if (results.length) break;
      } catch {}
    }
  }
  return results;
}

// ---------- streams ----------
async function fromEncrypted(enc, has320) {
  const base = decryptMediaUrl(enc);
  const wanted = has320 ? [320, 160, 96] : [160, 96];
  const checks = await Promise.all(wanted.map(async (br) => [br, await probe(withBitrate(base, br))]));
  let out = checks.filter(([, ok]) => ok === true).map(([br]) => ({ url: withBitrate(base, br), quality: br + 'kbps', format: 'm4a' }));
  if (!out.length && checks.some(([, ok]) => ok === null)) out = [{ url: withBitrate(base, wanted[0]), quality: wanted[0] + 'kbps', format: 'm4a' }];
  return out;
}

async function streams(env, id) {
  if (id.startsWith('j.')) {
    let t; try { t = fromId(id); } catch { return []; }
    if (t.e) return fromEncrypted(t.e, !!t.h);
    if (t.w) return t.w.map(([quality, url]) => ({ url, quality, format: 'm4a' }));
    id = t.i;
  }
  // plain JioSaavn id: look the song up first
  try {
    const j = await saavn(env, 'song.getDetails', { pids: id });
    const row = (j.songs && j.songs[0]) || j[id] || Object.values(j).find((v) => v && typeof v === 'object' && (v.more_info || v.encrypted_media_url));
    const mi = row && (row.more_info || row);
    if (mi && mi.encrypted_media_url) return fromEncrypted(mi.encrypted_media_url, String(mi['320kbps']) === 'true');
  } catch {}
  for (const base of wrappers(env)) {
    try {
      const r = await tfetch(`${base}/api/songs/${encodeURIComponent(id)}`, { headers: { 'User-Agent': UA } });
      if (!r.ok) continue;
      const row = ((await r.json()).data || [])[0];
      const m = row && mapWrapper(row);
      if (m && m.id.startsWith('j.')) return streams(env, m.id);
    } catch {}
  }
  return [];
}

// ---------- http ----------
const MANIFEST = {
  id: 'org.bitchord.jiosaavn',
  version: '1.0.0',
  name: 'JioSaavn',
  description: 'JioSaavn songs (up to 320 kbps AAC) for the BitChord HQ upgrade.',
  resources: ['search', 'stream'],
  types: ['track'],
};

const json = (body, status = 200) => new Response(typeof body === 'string' ? body : JSON.stringify(body), {
  status,
  headers: {
    'Content-Type': typeof body === 'string' ? 'text/plain; charset=utf-8' : 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': '*',
    'Cache-Control': 'no-store',
  },
});

export default {
  async fetch(req, env) {
    try {
      if (req.method === 'OPTIONS') return json('', 204);
      const u = new URL(req.url);
      const p = decodeURIComponent(u.pathname).replace(/\/+$/, '') || '/';
      if (p === '/') return json(`JioSaavn addon for BitChord.\nAdd ${u.origin}/manifest.json in the extension's HQ addons settings.\n`);
      if (p === '/manifest.json') return json(MANIFEST);
      if (p === '/search' || p.startsWith('/search/')) {
        const q = (u.searchParams.get('q') || p.replace(/^\/search\/?/, '').replace(/\.json$/, '')).trim();
        return json({ results: q ? await search(env, q) : [] });
      }
      if (p === '/stream' || p.startsWith('/stream/')) {
        const id = (u.searchParams.get('id') || p.replace(/^\/stream\/?/, '').replace(/\.json$/, '')).trim();
        const list = id ? await streams(env, id) : [];
        return list.length ? json({ streams: list }) : json({ error: 'no stream', streams: [] }, 404);
      }
      return json({ error: 'not found' }, 404);
    } catch (e) {
      return json({ error: String((e && e.message) || e) }, 500);
    }
  },
};