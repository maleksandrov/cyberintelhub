// Privacy image proxy: visitors' browsers never contact publishers directly.
// The server fetches article images and favicons on their behalf, so publishers
// only ever see this server — not the visitor's IP, browser, or the page they're on.
//
// Not an open proxy: only URLs that the server itself put on the page are allowed.

const UA = 'Mozilla/5.0 (compatible; CyberIntelHub/1.0)';
const MAX_BYTES = 4 * 1024 * 1024;
const MAX_ENTRIES = 600;
const TTL = 24 * 3600e3;

const cache = new Map(); // key -> { at, type, body } | { at, missing: true }
let allowed = new Set();

export function setAllowedImages(urls) {
  allowed = new Set(urls.filter(Boolean));
}

function remember(key, value) {
  cache.delete(key);
  cache.set(key, { at: Date.now(), ...value });
  while (cache.size > MAX_ENTRIES) cache.delete(cache.keys().next().value);
}

async function fetchImage(url) {
  const res = await fetch(url, {
    headers: { 'User-Agent': UA, Accept: 'image/avif,image/webp,image/png,image/jpeg,image/gif,image/x-icon,*/*;q=0.5' },
    redirect: 'follow',
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const type = (res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  // SVG can carry scripts: never serve it from our origin. Only raster formats.
  if (!/^image\/(png|jpe?g|gif|webp|avif|x-icon|vnd\.microsoft\.icon)$/.test(type)) throw new Error(`blocked type ${type}`);
  const len = Number(res.headers.get('content-length') || 0);
  if (len > MAX_BYTES) throw new Error('too large');
  const body = Buffer.from(await res.arrayBuffer());
  if (body.length > MAX_BYTES) throw new Error('too large');
  return { type, body };
}

async function getCached(key, loader) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit;
  try {
    const v = await loader();
    remember(key, v);
    return cache.get(key);
  } catch {
    remember(key, { missing: true });
    return cache.get(key);
  }
}

function send(res, entry) {
  if (!entry || entry.missing) { res.writeHead(404, { 'Cache-Control': 'public, max-age=3600' }); return res.end(); }
  res.writeHead(200, {
    'Content-Type': entry.type,
    'Content-Length': entry.body.length,
    'Cache-Control': 'public, max-age=86400',
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'none'; sandbox",
  });
  res.end(entry.body);
}

// GET /api/img?u=<url>
export async function handleImage(url, res) {
  const target = url.searchParams.get('u') || '';
  if (!allowed.has(target) || !/^https:\/\//.test(target)) { res.writeHead(403); return res.end(); }
  send(res, await getCached(`img:${target}`, () => fetchImage(target)));
}

// GET /api/favicon?s=<source name>   (homes: Map name -> https origin)
export async function handleFavicon(url, res, homes) {
  const home = homes.get(url.searchParams.get('s') || '');
  if (!home) { res.writeHead(404); return res.end(); }
  send(res, await getCached(`fav:${home}`, async () => {
    try { return await fetchImage(`${home}/favicon.ico`); } catch { /* try the <link rel=icon> on the home page */ }
    const html = await (await fetch(home, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(10000) })).text();
    const tag = html.match(/<link[^>]+rel=["'][^"']*icon[^"']*["'][^>]*>/i)?.[0] || '';
    const href = tag.match(/href=["']([^"']+)["']/i)?.[1];
    if (!href) throw new Error('no icon');
    return fetchImage(new URL(href, home).href);
  }));
}
