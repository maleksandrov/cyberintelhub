// Cyber Intelligence Hub — zero-dependency Node server.
// Collects RSS feeds + CISA KEV, enriches items, serves a dashboard and JSON API.
import http from 'node:http';
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FEEDS, KEV_URL, NVD_URL, OSV_URL } from './lib/sources.js';
import { parseFeed } from './lib/parse.js';
import { enrich } from './lib/enrich.js';
import { loadGhsa, loadRecentPocs, searchPocs, loadEpss } from './lib/intel.js';
import { sendWatchlistAlerts } from './lib/alerts.js';
import { clusterItems } from './lib/cluster.js';
import { setAllowedImages, handleImage, handleFavicon } from './lib/media.js';
import { loadAds, SLOTS } from './lib/ads.js';
import { Archive, slugify } from './lib/archive.js';
import { renderStory, renderCve, renderNotFound, renderSitemap } from './lib/render.js';
import { getMarkets } from './lib/markets.js';
import { navHtml } from './lib/nav.js';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(ROOT, 'public');
const CACHE_FILE = path.join(ROOT, 'data', 'cache.json');
const PORT = Number(process.env.PORT) || 1234;
const REFRESH_MIN = Number(process.env.REFRESH_MINUTES) || 30;
const MAX_PER_FEED = 40;
const UA = 'Mozilla/5.0 (compatible; CyberIntelHub/1.0)';
// PUBLIC_MODE=1: shorter snippets, no publisher images, no manual refresh endpoint.
const PUBLIC_MODE = ['1', 'true', 'yes'].includes(String(process.env.PUBLIC_MODE).toLowerCase());
const CONTACT_EMAIL = process.env.CONTACT_EMAIL || '';
const ALERTS_FILE = path.join(ROOT, 'data', 'alerted.json');
const ADS_FILE = path.join(ROOT, 'ads.json');
const archive = new Archive(path.join(ROOT, 'data', 'archive.jsonl'));
// Absolute URL used in canonical links and the sitemap. Set BASE_URL in production (e.g. https://cyberintelhub.example).
const baseUrl = (req) => (process.env.BASE_URL || `http://${req.headers.host}`).replace(/\/$/, '');

// Privacy: every response carries these. No cookies are ever set, no analytics, no request logging.
const PRIVACY_HEADERS = {
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  // Opt out of browser ad-targeting APIs and deny device features we never use
  'Permissions-Policy': 'browsing-topics=(), interest-cohort=(), attribution-reporting=(), join-ad-interest-group=(), run-ad-auction=(), camera=(), microphone=(), geolocation=(), payment=(), usb=()',
};
const SOURCE_HOMES = new Map([...FEEDS.map((f) => [f.name, f.home || new URL(f.url).origin]), ['GitHub Advisories', 'https://github.com']]);

let state = { updatedAt: null, items: [], kev: [], feedStatus: {}, pocs: [], epss: {} };
let refreshing = null;

async function fetchText(url, ms = 20000) {
  const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: '*/*' }, signal: AbortSignal.timeout(ms) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

function normUrl(u) {
  try {
    const x = new URL(u);
    [...x.searchParams.keys()].filter((k) => k.startsWith('utm_')).forEach((k) => x.searchParams.delete(k));
    x.hash = '';
    return x.href.replace(/\/$/, '');
  } catch { return u; }
}

function normTitle(t) {
  return t.toLowerCase().replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim();
}

async function loadKev() {
  const data = JSON.parse(await fetchText(KEV_URL, 30000));
  return data.vulnerabilities
    .map((v) => ({
      cve: v.cveID,
      vendor: v.vendorProject,
      product: v.product,
      name: v.vulnerabilityName,
      added: v.dateAdded,
      due: v.dueDate,
      ransomware: v.knownRansomwareCampaignUse === 'Known',
      description: v.shortDescription,
      action: v.requiredAction,
      cwes: v.cwes || [],
    }))
    .sort((a, b) => b.added.localeCompare(a.added));
}

async function refresh() {
  if (refreshing) return refreshing;
  refreshing = (async () => {
    const started = Date.now();
    let kev = state.kev;
    try { kev = await loadKev(); } catch (e) { console.warn('KEV failed:', e.message); }
    const kevSet = new Set(kev.map((k) => k.cve));

    // GitHub PoC repos (new in the last 14 days)
    let pocs = state.pocs || [];
    try { pocs = await loadRecentPocs(14); } catch (e) { console.warn('GitHub PoC search failed:', e.message); }
    const pocSet = new Set(pocs.map((p) => p.cve));

    const feedStatus = {};
    const results = await Promise.allSettled([
      ...FEEDS.map(async (f) => {
        const items = parseFeed(await fetchText(f.url)).slice(0, MAX_PER_FEED);
        feedStatus[f.name] = { ok: true, count: items.length };
        return items.map((i) => ({
          ...i, source: f.name, layer: f.layer,
          // Strip raw URLs and trailing "(Fri, Nov 20th)" date stamps from titles (e.g. SANS ISC)
          title: i.title.replace(/\s*https?:\/\/\S+/g, '').replace(/,?\s*\((Mon|Tue|Wed|Thu|Fri|Sat|Sun)[^)]*\)\s*$/i, '').trim(),
          summary: i.summary.replace(/^CVE ID\s*:.*?Description\s*:\s*/i, '').replace(/\s*Severity:\s*[\d.]+\s*\|.*$/i, ''),
        }));
      }),
      loadGhsa().then((items) => { feedStatus['GitHub Advisories'] = { ok: true, count: items.length }; return items; }),
    ]);
    results.forEach((r, idx) => {
      if (r.status === 'rejected') feedStatus[FEEDS[idx]?.name || 'GitHub Advisories'] = { ok: false, error: r.reason?.message };
    });

    // Drop "images" a source reuses on 3+ stories: those are logos/placeholders, not article art.
    for (const r of results) {
      if (r.status !== 'fulfilled') continue;
      const count = {};
      r.value.forEach((i) => i.image && (count[i.image] = (count[i.image] || 0) + 1));
      r.value.forEach((i) => { if (i.image && count[i.image] >= 3) i.image = ''; });
    }

    // Deduplicate by URL and by near-identical title across sources.
    const seenUrl = new Set();
    const seenTitle = new Map();
    const items = [];
    for (const raw of results.flatMap((r) => (r.status === 'fulfilled' ? r.value : []))) {
      const u = normUrl(raw.link);
      const t = normTitle(raw.title);
      if (seenUrl.has(u)) continue;
      seenUrl.add(u);
      if (t.length > 25 && seenTitle.has(t)) {
        const dup = seenTitle.get(t);
        if (!dup.alsoIn.includes(raw.source)) dup.alsoIn.push(raw.source);
        continue;
      }
      const item = { id: createHash('sha1').update(u).digest('hex').slice(0, 16), ...enrich(raw, { kevSet, pocSet }), alsoIn: [] };
      seenTitle.set(t, item);
      items.push(item);
    }
    items.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    const clusters = clusterItems(items);

    // EPSS for every CVE we display (news, KEV table, PoC repos)
    const epssCves = [...items.flatMap((i) => i.cves), ...kev.slice(0, 300).map((k) => k.cve), ...pocs.map((p) => p.cve)];
    const epss = { ...state.epss, ...(await loadEpss(epssCves)) };

    state = { updatedAt: new Date().toISOString(), items, kev, feedStatus, pocs, epss, clusters };
    const archived = await archive.ingest(items, clusters).catch((e) => { console.warn('Archive:', e.message); return 0; });
    await refreshImageAllowlist();
    await fs.mkdir(path.dirname(CACHE_FILE), { recursive: true });
    await fs.writeFile(CACHE_FILE, JSON.stringify(state));
    await sendWatchlistAlerts(state, ALERTS_FILE).catch((e) => console.warn('Alerts:', e.message));
    const ok = Object.values(feedStatus).filter((s) => s.ok).length;
    console.log(`Refreshed: ${items.length} items from ${ok}/${FEEDS.length + 1} sources, ${kev.length} KEV, ${pocs.length} GitHub PoCs, ${Object.keys(epss).length} EPSS, ${Object.keys(clusters).length} story clusters, ${archived} archived (${archive.items.size} total) (${Date.now() - started} ms)`);
  })().finally(() => { refreshing = null; });
  return refreshing;
}

// ---------- API helpers (NVD / OSV proxies, cached) ----------
const apiCache = new Map();
async function cached(key, ttlMs, fn) {
  const hit = apiCache.get(key);
  if (hit && Date.now() - hit.at < ttlMs) return hit.value;
  const value = await fn();
  apiCache.set(key, { at: Date.now(), value });
  return value;
}

async function nvdLookup(cve) {
  return cached(`nvd:${cve}`, 6 * 3600e3, async () => {
    const headers = { 'User-Agent': UA };
    if (process.env.NVD_API_KEY) headers.apiKey = process.env.NVD_API_KEY;
    const res = await fetch(`${NVD_URL}?cveId=${encodeURIComponent(cve)}`, { headers, signal: AbortSignal.timeout(20000) });
    if (!res.ok) throw new Error(`NVD HTTP ${res.status}`);
    const v = (await res.json()).vulnerabilities?.[0]?.cve;
    if (!v) return null;
    const m = v.metrics || {};
    const cvss = (m.cvssMetricV40 || m.cvssMetricV31 || m.cvssMetricV30 || m.cvssMetricV2 || [])[0]?.cvssData;
    return {
      id: v.id,
      published: v.published,
      status: v.vulnStatus,
      description: v.descriptions?.find((d) => d.lang === 'en')?.value,
      cvss: cvss ? { score: cvss.baseScore, severity: cvss.baseSeverity, vector: cvss.vectorString, version: cvss.version } : null,
      cwes: [...new Set((v.weaknesses || []).flatMap((w) => w.description.map((d) => d.value)))],
      references: (v.references || []).slice(0, 15).map((r) => ({ url: r.url, tags: r.tags || [] })),
    };
  });
}

async function osvQuery(name, ecosystem, version) {
  return cached(`osv:${ecosystem}:${name}:${version || ''}`, 3600e3, async () => {
    const body = { package: { name, ecosystem } };
    if (version) body.version = version;
    const res = await fetch(OSV_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(20000) });
    if (!res.ok) throw new Error(`OSV HTTP ${res.status}`);
    const vulns = (await res.json()).vulns || [];
    return vulns
      .map((v) => ({
        id: v.id,
        aliases: v.aliases || [],
        summary: v.summary || v.details?.slice(0, 200) || '',
        published: v.published,
        modified: v.modified,
        severity: v.database_specific?.severity || null,
      }))
      .sort((a, b) => (b.published || '').localeCompare(a.published || ''));
  });
}

// Disclosure → coverage → PoC → exploitation, from every source we have.
function buildTimeline({ nvd, kev, related, pocs }) {
  const ev = [];
  if (nvd && !nvd.error && nvd.published) ev.push({ date: nvd.published, type: 'disclosed', label: 'Published in NVD' });
  const byDate = [...related].filter((i) => i.date).sort((a, b) => a.date.localeCompare(b.date));
  if (byDate[0]) ev.push({ date: byDate[0].date, type: 'news', label: `First coverage: ${byDate[0].source}`, link: byDate[0].link });
  const firstPocNews = byDate.find((i) => i.exploit === 'poc' && !i.pocCves?.length);
  if (firstPocNews) ev.push({ date: firstPocNews.date, type: 'poc', label: `PoC reported: ${firstPocNews.source}`, link: firstPocNews.link });
  const firstRepo = [...pocs].sort((a, b) => a.created.localeCompare(b.created))[0];
  if (firstRepo) ev.push({ date: firstRepo.created, type: 'poc', label: `First GitHub PoC repo: ${firstRepo.repo}`, link: firstRepo.url });
  const firstActive = byDate.find((i) => i.exploit === 'active');
  if (firstActive && !kev) ev.push({ date: firstActive.date, type: 'active', label: `Exploitation reported: ${firstActive.source}`, link: firstActive.link });
  if (kev) ev.push({ date: kev.added, type: 'active', label: 'Added to CISA KEV (confirmed exploited)' });
  if (kev) ev.push({ date: kev.due, type: 'due', label: 'CISA remediation due date (US federal agencies)' });
  return ev.sort((a, b) => a.date.localeCompare(b.date));
}

async function refreshImageAllowlist() {
  const ads = await loadAds(ADS_FILE);
  const adImages = Object.values(ads.slots || {}).flat().map((a) => a.image).filter((u) => u?.startsWith('https://'));
  setAllowedImages([...(state.items || []).map((i) => i.image), ...[...archive.items.values()].map((i) => i.image), ...adImages]);
}

// ---------- HTTP ----------
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.woff': 'font/woff', '.map': 'application/json',
};
const VENDOR = {
  '/vendor/bootstrap/': path.join(ROOT, 'node_modules', 'bootstrap', 'dist'),
  '/vendor/icons/': path.join(ROOT, 'node_modules', 'bootstrap-icons', 'font'),
};

const PAGE_CSP = "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; font-src 'self'; connect-src 'self'; frame-src 'none'; frame-ancestors 'none'; form-action 'self'; base-uri 'none'";
function sendHtml(res, code, html) {
  res.writeHead(code, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': code === 200 ? 'public, max-age=300' : 'no-store', 'Content-Security-Policy': PAGE_CSP, ...PRIVACY_HEADERS });
  res.end(html);
}

function sendJson(res, code, obj) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...PRIVACY_HEADERS });
  res.end(JSON.stringify(obj));
}

const server = http.createServer(async (req, res) => {
  // Note: nothing about the request (IP, user agent, URL) is logged or stored.
  const url = new URL(req.url, `http://${req.headers.host}`);
  for (const [k, v] of Object.entries(PRIVACY_HEADERS)) res.setHeader(k, v);
  try {
    if (url.pathname === '/api/img') return await handleImage(url, res);
    if (url.pathname === '/api/favicon') return await handleFavicon(url, res, SOURCE_HOMES);
    // ---------- Server-rendered, shareable pages ----------
    let pm;
    if ((pm = url.pathname.match(/^\/story\/([0-9a-f]{16})(?:\/([^/]*))?\/?$/))) {
      const item = archive.get(pm[1]) || state.items.find((i) => i.id === pm[1]);
      if (!item) return sendHtml(res, 404, renderNotFound({ base: baseUrl(req), what: 'story' }));
      const slug = slugify(item.title);
      if (pm[2] !== slug) { res.writeHead(301, { Location: `/story/${item.id}/${slug}` }); return res.end(); }
      const kevSet = new Set(state.kev.map((k) => k.cve));
      return sendHtml(res, 200, renderStory({ item, related: archive.related(item), kevSet, epss: state.epss || {}, ads: await loadAds(ADS_FILE), base: baseUrl(req), publicMode: PUBLIC_MODE }));
    }
    if ((pm = url.pathname.match(/^\/cve\/(cve-\d{4}-\d{4,7})\/?$/i))) {
      const cve = pm[1].toUpperCase();
      if (pm[1] !== cve) { res.writeHead(301, { Location: `/cve/${cve}` }); return res.end(); }
      const nvd = await nvdLookup(cve).catch((e) => ({ error: e.message }));
      const kev = state.kev.find((k) => k.cve === cve) || null;
      const mentions = archive.forCve(cve);
      if (!kev && !mentions.length && (!nvd || nvd.error)) return sendHtml(res, 404, renderNotFound({ base: baseUrl(req), what: 'CVE' }));
      const pocs = await cached(`gh:${cve}`, 6 * 3600e3, () => searchPocs(cve)).catch(() => (state.pocs || []).filter((p) => p.cve === cve));
      const epss = state.epss?.[cve] || (await loadEpss([cve]))[cve] || null;
      return sendHtml(res, 200, renderCve({ cve, nvd, kev, epss, pocs, mentions, timeline: buildTimeline({ nvd, kev, related: mentions, pocs }), ads: await loadAds(ADS_FILE), base: baseUrl(req) }));
    }
    if (url.pathname === '/sitemap.xml') {
      const stories = archive.recent(20000);
      const cveDates = new Map();
      for (const s of stories) for (const c of s.cves || []) if (!cveDates.has(c)) cveDates.set(c, s.date);
      for (const k of state.kev.slice(0, 1000)) if (!cveDates.has(k.cve)) cveDates.set(k.cve, k.added);
      res.writeHead(200, { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=1800' });
      return res.end(renderSitemap({ base: baseUrl(req), stories, cves: [...cveDates] }));
    }
    if (url.pathname === '/robots.txt') {
      res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end(`User-agent: *\nAllow: /\nDisallow: /api/\nSitemap: ${baseUrl(req)}/sitemap.xml\n`);
    }

    if (url.pathname === '/api/markets') {
      try { return sendJson(res, 200, await getMarkets()); } catch (e) { return sendJson(res, 502, { error: `Market data unavailable: ${e.message}` }); }
    }
    if (url.pathname === '/api/state') {
      const items = PUBLIC_MODE
        ? state.items.map((i) => ({ ...i, image: '', summary: i.summary.length > 200 ? `${i.summary.slice(0, 200).replace(/\s+\S*$/, '')}…` : i.summary }))
        : state.items;
      return sendJson(res, 200, {
        updatedAt: state.updatedAt, items, kev: state.kev.slice(0, 300), kevTotal: state.kev.length, feedStatus: state.feedStatus, refreshing: !!refreshing,
        pocs: (state.pocs || []).slice(0, 60), epss: state.epss || {}, clusters: state.clusters || {}, publicMode: PUBLIC_MODE, contact: CONTACT_EMAIL,
        sources: FEEDS.map((f) => ({ name: f.name, layer: f.layer, home: f.home || new URL(f.url).origin })),
        ads: { ...(await loadAds(ADS_FILE)), slotInfo: SLOTS } });
    }
    if (url.pathname === '/healthz') return sendJson(res, 200, { ok: true, updatedAt: state.updatedAt, items: state.items.length });
    if (url.pathname === '/api/refresh' && req.method === 'POST') {
      if (PUBLIC_MODE) return sendJson(res, 403, { error: 'Manual refresh is disabled in public mode' });
      // Cooldown so a public deployment can't be used to hammer the upstream feeds
      if (state.updatedAt && Date.now() - Date.parse(state.updatedAt) < 5 * 60e3) return sendJson(res, 200, { ok: true, updatedAt: state.updatedAt, cached: true });
      await refresh();
      return sendJson(res, 200, { ok: true, updatedAt: state.updatedAt });
    }
    let m;
    if ((m = url.pathname.match(/^\/api\/cve\/(CVE-\d{4}-\d{4,7})$/i))) {
      const cve = m[1].toUpperCase();
      const nvd = await nvdLookup(cve).catch((e) => ({ error: e.message }));
      const kev = state.kev.find((k) => k.cve === cve) || null;
      const related = state.items.filter((i) => i.cves.includes(cve));
      const mentions = related.map(({ id, title, link, source, date, exploit }) => ({ id, title, link, source, date, exploit }));
      const pocs = await cached(`gh:${cve}`, 6 * 3600e3, () => searchPocs(cve)).catch(() => (state.pocs || []).filter((p) => p.cve === cve));
      let epss = state.epss?.[cve];
      if (!epss) epss = (await loadEpss([cve]))[cve] || null;
      return sendJson(res, 200, { cve, nvd, kev, mentions, pocs, epss, timeline: buildTimeline({ nvd, kev, related, pocs }) });
    }
    if (url.pathname === '/api/osv') {
      const name = url.searchParams.get('name');
      const eco = url.searchParams.get('ecosystem') || 'npm';
      if (!name) return sendJson(res, 400, { error: 'name required' });
      const vulns = await osvQuery(name, eco, url.searchParams.get('version') || undefined);
      const kevSet = new Set(state.kev.map((k) => k.cve));
      return sendJson(res, 200, { vulns: vulns.map((v) => ({ ...v, inKev: v.aliases.some((a) => kevSet.has(a)) })) });
    }

    // Static files
    // Static files: /vendor/* is served from installed npm packages, everything else from public/
    const vendor = Object.entries(VENDOR).find(([prefix]) => url.pathname.startsWith(prefix));
    const base = vendor ? vendor[1] : PUBLIC;
    const rel = vendor ? url.pathname.slice(vendor[0].length) : url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
    const file = path.normalize(path.join(base, decodeURIComponent(rel)));
    if (!file.startsWith(base + path.sep)) return sendJson(res, 403, { error: 'forbidden' });
    let data = await fs.readFile(file).catch(() => null);
    if (!data) return sendJson(res, 404, { error: 'not found' });
    if (file === path.join(PUBLIC, 'index.html')) data = Buffer.from(data.toString().replace('<!--NAV-->', navHtml({ base: '' })));
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(file)] || 'application/octet-stream',
      'Cache-Control': vendor ? 'public, max-age=86400' : 'no-cache',
      // Everything — scripts, styles, fonts AND images — loads from this server only.
      // The browser is not allowed to contact any third party (images go through /api/img).
      'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; font-src 'self'; connect-src 'self'; frame-src 'none'; frame-ancestors 'none'; form-action 'self'; base-uri 'none'",
    });
    res.end(data);
  } catch (e) {
    console.error(`${req.method} ${url.pathname}: ${e.message}`); // path only; no IP, no query string, no headers
    sendJson(res, 500, { error: e.message });
  }
});

// Boot: serve cached data immediately, then refresh in the background.
try {
  state = JSON.parse(await fs.readFile(CACHE_FILE, 'utf8'));
  console.log(`Loaded cache from ${state.updatedAt}`);
} catch { /* first run */ }
console.log(`Archive: ${await archive.load()} stories`);
await archive.ingest(state.items || [], state.clusters || {}); // seed archive from the cache on first run
await refreshImageAllowlist();

server.listen(PORT, () => console.log(`Cyber Intelligence Hub → http://localhost:${PORT}`));
refresh().catch((e) => console.error('Initial refresh failed:', e));
setInterval(() => refresh().catch((e) => console.error('Refresh failed:', e)), REFRESH_MIN * 60e3);
