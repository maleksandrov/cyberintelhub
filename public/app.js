// Cyber Intel Hub: news-site frontend (Bootstrap 5).
// All feed-derived text is set via textContent / DOM nodes, never innerHTML.

const $ = (s) => document.querySelector(s);
import { TEMPLATES, ROLES, BEST_PRACTICES, PROMPT_SOURCES } from './prompts.js';
import { parseTerms, makeMatcher, itemText, kevText } from './watch.js';

const store = {
  get: (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch {} },
};
const state = {
  data: null, route: '', filters: { exploit: '', category: '', source: '', range: '7', cve: false }, page: 1,
  watch: parseTerms(store.get('watch.terms', '')),
  prompt: { kind: 'story', storyId: null, cve: '', cveData: null, text: '', template: 'explain', role: store.get('prompt.role', 'soc'), stack: store.get('prompt.stack', '') },
};
const PAGE = 30;

// ---------- Watchlist ----------
let matcher = makeMatcher(state.watch);
const watchHits = (i) => matcher(itemText(i));
const kevHits = (k) => matcher(kevText(k));
function setWatch(terms) {
  state.watch = parseTerms(terms);
  store.set('watch.terms', state.watch.join(','));
  matcher = makeMatcher(state.watch);
  updateWatchCount();
}
function updateWatchCount() {
  const el = $('#watchCount');
  if (!el || !state.data) return;
  const n = state.data.items.filter((i) => daysOld(i.date) <= 7 && watchHits(i).length).length;
  el.textContent = n || '';
  el.hidden = !n;
}

// ---------- EPSS ----------
const epssOf = (cve) => state.data?.epss?.[cve];
const pctStr = (x) => (x >= 0.1 ? `${Math.round(x * 100)}%` : x >= 0.01 ? `${(x * 100).toFixed(1)}%` : `${(x * 100).toFixed(2)}%`);
function epssBadge(cve, e = epssOf(cve)) {
  if (!e) return null;
  const cls = e.score >= 0.5 ? 'tag-active' : e.score >= 0.1 ? 'tag-poc' : 'text-bg-light border';
  return h('span', { class: `badge tag ${cls}`, title: `EPSS: ${pctStr(e.score)} probability of exploitation in the next 30 days (higher than ${Math.round(e.pct * 100)}% of all CVEs)` }, `EPSS ${pctStr(e.score)}`);
}

function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, v);
  }
  for (const kid of kids.flat(Infinity)) if (kid != null && kid !== false) el.append(kid instanceof Node ? kid : String(kid));
  return el;
}
const ext = (href, text, cls) => h('a', { href, target: '_blank', rel: 'noopener noreferrer', class: cls, onclick: (e) => e.stopPropagation() }, text ?? href);
const icon = (name, cls = '') => h('i', { class: `bi bi-${name} ${cls}` });

const EXPLOIT = { active: ['Actively exploited', 'tag-active'], poc: ['PoC', 'tag-poc'], disclosed: ['Disclosed', 'text-bg-secondary'] };
const LAYER = {
  news: { label: 'News', icon: 'newspaper' },
  threat: { label: 'Threat Intel', icon: 'crosshair' },
  exploit: { label: 'Exploits', icon: 'bug' },
  ai: { label: 'AI Security', icon: 'cpu' },
  appsec: { label: 'AppSec & Tools', icon: 'code-slash' },
};

const SECTIONS = {
  exploited: { title: 'Actively Exploited', desc: 'Vulnerabilities in CISA KEV or reported as exploited in the wild.', filter: (i) => i.exploit === 'active' },
  ai: { title: 'AI Security', desc: 'Prompt injection, agent abuse, model attacks and AI-assisted offense.', filter: (i) => i.isAi },
  threat: { title: 'Threat Intelligence', desc: 'Threat actor research, malware analysis and incident reports.', filter: (i) => i.layer === 'threat' },
  research: { title: 'Research & PoCs', desc: 'Exploit write-ups, proof-of-concepts, vulnerability research and tooling.', filter: (i) => i.layer === 'exploit' || i.layer === 'appsec' || i.exploit === 'poc' },
  news: { title: 'Security News', desc: 'Breaches, cybercrime and industry headlines.', filter: (i) => i.layer === 'news' },
  search: { title: 'Search', desc: '', filter: () => true },
};

function ago(iso) {
  if (!iso) return 'undated';
  const s = (Date.now() - new Date(iso)) / 1000;
  if (s < 3600) return `${Math.max(1, Math.round(s / 60))} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} hr ago`;
  if (s < 86400 * 30) return `${Math.round(s / 86400)}d ago`;
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}
const daysOld = (iso) => (iso ? (Date.now() - new Date(iso)) / 86400e3 : Infinity);

// ---------- Building blocks ----------
// ---------- Sources: favicon + home page ----------
const srcHome = (name) => (state.data?.sources || []).find((s) => s.name === name)?.home || (name === 'GitHub Advisories' ? 'https://github.com' : '');
const domainOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
// All images go through our server (/api/img, /api/favicon) so publishers never see the visitor.
const imgSrc = (u) => (!u ? '' : u.startsWith('/') ? u : `/api/img?u=${encodeURIComponent(u)}`);
function favicon(name, size = 16) {
  const home = srcHome(name);
  const fallback = () => h('span', { class: 'fav-fallback', style: `width:${size}px;height:${size}px;font-size:${Math.round(size * 0.6)}px` }, name[0]);
  if (!home) return fallback();
  return h('img', { class: 'fav', src: `/api/favicon?s=${encodeURIComponent(name)}`, width: size, height: size, alt: '', loading: 'lazy',
    onerror: (e) => e.target.replaceWith(fallback()) });
}

// Small "credit" banner for the original publisher, used when a story has no image
function sourceBanner(i, { compact = false } = {}) {
  return h('a', { class: `source-banner ${compact ? 'compact' : ''}`, href: i.link, target: '_blank', rel: 'noopener noreferrer', title: `Read the original on ${i.source}`, onclick: (e) => e.stopPropagation() },
    favicon(i.source, compact ? 18 : 28),
    h('span', { class: 'sb-text' }, h('span', { class: 'sb-name' }, i.source), h('span', { class: 'sb-domain' }, domainOf(i.link))),
    !compact && h('span', { class: 'sb-cta' }, 'Original source ', icon('arrow-up-right')));
}

function thumb(i, { sq = false, badge = true } = {}) {
  if (!i.image) return sourceBanner(i);
  const box = h('div', { class: `thumb ${sq ? 'sq' : ''}` });
  {
    box.append(h('img', {
      src: imgSrc(i.image), alt: '', loading: 'lazy', decoding: 'async',
      onerror: () => box.replaceWith(sourceBanner(i)),
    }));
  }
  if (badge && i.exploit === 'active') box.append(h('span', { class: 'badge text-bg-danger badge-over rounded-0' }, icon('fire'), ' Exploited'));
  return box;
}

function kicker(i) {
  const label = i.exploit === 'active' ? 'Actively exploited'
    : i.categories[0] || (i.isAi ? 'AI Security' : (LAYER[i.layer] || LAYER.news).label);
  return h('div', { class: 'kicker mb-1' }, label);
}

function byline(i) {
  return h('div', { class: 'byline mt-1' },
    h('span', { class: 'fw-semibold d-inline-flex align-items-center gap-1 align-bottom' }, favicon(i.source, 13), i.source),
    ' · ', h('time', { datetime: i.date || '' }, ago(i.date)),
    coverageBadge(i),
    watchHits(i).length > 0 && h('span', { class: 'watch-hit ms-1', title: `Watchlist: ${watchHits(i).join(', ')}` }, ' ', icon('star-fill'), ` ${watchHits(i).join(', ')}`));
}

function tags(i, max = 3) {
  const out = [];
  if (EXPLOIT[i.exploit] && i.exploit !== 'active') out.push(h('span', { class: `badge tag ${EXPLOIT[i.exploit][1]}` }, EXPLOIT[i.exploit][0]));
  if (i.isAi) out.push(h('span', { class: 'badge tag tag-ai' }, 'AI'));
  if (i.advisory) out.push(h('span', { class: `badge tag ${i.advisory.severity === 'critical' ? 'tag-active' : 'tag-poc'}` }, i.advisory.severity.toUpperCase()), h('span', { class: 'badge tag text-bg-light border mono' }, i.advisory.pkg));
  if (i.pocCves?.length) out.push(h('span', { class: 'badge tag tag-poc', title: 'Public PoC repository found on GitHub' }, icon('github'), ' PoC repo'));
  i.cves.slice(0, max).forEach((c) => out.push(cveTag(c, i.kevCves.includes(c))));
  if (i.cves.length > max) out.push(h('span', { class: 'byline' }, `+${i.cves.length - max}`));
  return out.length ? h('div', { class: 'd-flex flex-wrap gap-1 mt-2' }, out) : null;
}

function cveTag(cve, inKev) {
  return h('span', {
    class: `badge tag cve-tag ${inKev ? 'tag-active' : 'text-bg-light border'}`,
    title: [inKev ? 'In CISA KEV' : 'Not in CISA KEV', epssOf(cve) && `EPSS ${pctStr(epssOf(cve).score)}`, 'click for details'].filter(Boolean).join(' · '),
    onclick: (e) => { e.stopPropagation(); openCve(cve); },
  }, cve, epssOf(cve) && epssOf(cve).score >= 0.1 && h('span', { class: 'ms-1 opacity-75' }, pctStr(epssOf(cve).score)));
}

const open = (i) => (e) => { e.preventDefault(); openItem(i); };

// Story variants
const leadStory = (i) => h('article', { class: 'story lead-story', onclick: open(i) },
  thumb(i), h('div', { class: 'pt-3' }, kicker(i), h('h1', { class: 'headline' }, i.title), i.summary && h('p', { class: 'dek mt-2 mb-1' }, i.summary), byline(i), tags(i)));

const mdStory = (i, withImg = true) => h('article', { class: 'story story-md', onclick: open(i), 'data-nav': '', 'data-href': i.link },
  withImg && thumb(i), h('div', { class: withImg ? 'pt-2' : '' }, kicker(i), h('h3', { class: 'headline' }, i.title), i.summary && h('p', { class: 'dek small mt-1 mb-0' }, i.summary), byline(i)));

const smStory = (i) => h('article', { class: 'story story-sm py-2', onclick: open(i), 'data-nav': '', 'data-href': i.link },
  h('h4', { class: 'headline' }, i.title), byline(i));

const riverStory = (i) => i.image
  ? h('article', { class: 'story row g-3 py-3', onclick: open(i), 'data-nav': '', 'data-href': i.link },
    h('div', { class: 'col-4 col-md-3' }, thumb(i, { sq: true })),
    h('div', { class: 'col-8 col-md-9' }, kicker(i), h('h3', { class: 'headline fs-5' }, i.title),
      i.summary && h('p', { class: 'dek small mt-1 mb-0 d-none d-sm-block' }, i.summary), byline(i), tags(i, 4)))
  : h('article', { class: 'story py-3', onclick: open(i), 'data-nav': '', 'data-href': i.link },
    h('div', { class: 'd-flex justify-content-between align-items-start gap-3' }, kicker(i), sourceBanner(i, { compact: true })),
    h('h3', { class: 'headline fs-5' }, i.title),
    i.summary && h('p', { class: 'dek small mt-1 mb-0' }, i.summary), byline(i), tags(i, 4));

// ---------- Permanent links ----------
const slugify = (t) => t.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80).replace(/-+$/, '') || 'story';
const storyUrl = (i) => `/story/${i.id}/${slugify(i.title)}`;
function copyLinkBtn(url, size = '') {
  const b = h('button', { type: 'button', class: `btn btn-outline-secondary ${size}`, title: 'Copy link', onclick: async () => {
    try { await navigator.clipboard.writeText(url); b.replaceChildren(icon('check2'), ' Copied'); } catch { prompt('Copy this link:', url); }
    setTimeout(() => b.replaceChildren(icon('clipboard'), ' Copy link'), 1500);
  } }, icon('clipboard'), ' Copy link');
  return b;
}

// ---------- Story clusters (same event, many sources), like time.mk ----------
const clusterOf = (i) => (i.clusterId && state.data.clusters?.[i.clusterId]) || null;
const itemById = (id) => state.data.items.find((x) => x.id === id);

// Collapse a list so each cluster appears once (its lead if present, else the first member in the list)
function collapse(list) {
  const ids = new Set(list.map((i) => i.id));
  const seen = new Set();
  const out = [];
  for (const i of list) {
    const c = clusterOf(i);
    if (!c) { out.push(i); continue; }
    if (seen.has(c.id)) continue;
    seen.add(c.id);
    out.push(ids.has(c.lead) ? itemById(c.lead) : i);
  }
  return out;
}

function coverageBadge(i) {
  const c = clusterOf(i);
  const extra = i.alsoIn || [];
  const sources = c ? c.sources : [i.source, ...extra];
  const n = c ? c.members.length + extra.length : 1 + extra.length;
  if (n < 2) return null;
  return h('button', {
    type: 'button', class: 'coverage-badge ms-2', title: `Covered by ${sources.join(', ')}. Click for full coverage.`,
    onclick: (e) => { e.stopPropagation(); openCoverage(i); },
  }, h('span', { class: 'fav-stack' }, sources.slice(0, 4).map((s) => favicon(s, 14))), ` ${n} articles · ${sources.length} source${sources.length > 1 ? 's' : ''}`);
}

function coverageList(i, { limit = 0 } = {}) {
  const c = clusterOf(i);
  if (!c) return null;
  const members = c.members.map(itemById).filter(Boolean);
  const row = (m) => h('li', { class: `cov-row ${m.id === i.id ? 'is-current' : ''}` },
    favicon(m.source, 18),
    h('div', { class: 'flex-grow-1 min-w-0' },
      ext(m.link, m.title, 'fw-semibold text-decoration-none cov-title'),
      h('div', { class: 'byline' }, m.source, ' · ', ago(m.date), m.id === i.id ? ' · this article' : '',
        EXPLOIT[m.exploit] && m.exploit === 'active' ? h('span', { class: 'badge tag tag-active ms-2' }, 'Exploited') : null)));
  const list = h('ol', { class: 'list-unstyled mb-0 cov-list' }, (limit ? members.slice(0, limit) : members).map(row));
  const rest = limit && members.length > limit ? h('button', { type: 'button', class: 'btn btn-link btn-sm px-0', onclick: (e) => { list.replaceChildren(...members.map(row)); e.target.remove(); } }, `Show all ${members.length} articles`) : null;
  return h('div', { class: 'coverage' }, list, rest);
}

function openCoverage(i) {
  const c = clusterOf(i);
  showModal(h('div', { class: 'm-wrap' },
    mHead({
      kicker: 'Story cluster', title: itemById(c?.lead)?.title || i.title,
      badges: c && EXPLOIT[c.exploit] && c.exploit !== 'none' ? [h('span', { class: `badge tag ${EXPLOIT[c.exploit][1]}` }, EXPLOIT[c.exploit][0])] : [],
      meta: c ? [`${c.members.length} articles`, `${c.sources.length} sources`, c.first && `first reported ${ago(c.first)}`] : [],
    }),
    h('div', { class: 'm-body' },
      c?.cves.length > 0 && h('div', { class: 'd-flex flex-wrap gap-1 mb-3' }, c.cves.map((cv) => cveTag(cv, state.data.kev.some((k) => k.cve === cv)))),
      c ? coverageList(i) : h('p', {}, `Also covered by ${i.alsoIn.join(', ')}`))));
}

// ---------- Analyst view: dense, sortable, keyboard-friendly ----------
const VIEW_DEFAULT = { research: 'analyst', exploited: 'analyst' };
const viewFor = (key) => store.get(`view.${key}`, VIEW_DEFAULT[key] || 'paper');
const maxEpss = (i) => Math.max(0, ...i.cves.map((c) => epssOf(c)?.score || 0));
const sevRank = { active: 3, poc: 2, disclosed: 1, none: 0 };

function analystTable(items) {
  const sort = state.sort || { by: 'time', dir: -1 };
  const val = { time: (i) => i.date || '', epss: maxEpss, status: (i) => sevRank[clusterOf(i)?.exploit || i.exploit], source: (i) => i.source };
  const rows = [...items].sort((a, b) => { const x = val[sort.by](a), y = val[sort.by](b); return (x > y ? 1 : x < y ? -1 : 0) * sort.dir; });
  const th = (label, by, cls = '') => h('th', { class: `${cls} ${by ? 'sortable' : ''}`, onclick: by ? () => { state.sort = { by, dir: sort.by === by ? -sort.dir : -1 }; render(false); } : null },
    label, by && sort.by === by ? h('span', { class: 'ms-1' }, sort.dir < 0 ? '▾' : '▴') : '');
  return h('div', { class: 'table-responsive analyst' }, h('table', { class: 'table table-sm table-hover table-news align-middle mb-0' },
    h('thead', {}, h('tr', {}, th('Time', 'time'), th('Source', 'source'), th('Story'), th('CVEs'), th('EPSS', 'epss', 'text-end'), th('Status', 'status'), th(''))),
    h('tbody', {}, rows.map((i) => {
      const c = clusterOf(i);
      const ex = c?.exploit && sevRank[c.exploit] > sevRank[i.exploit] ? c.exploit : i.exploit;
      const e = maxEpss(i);
      const w = watchHits(i);
      return h('tr', { 'data-nav': '', 'data-href': i.link, class: w.length ? 'watch-row' : '', onclick: () => openItem(i) },
        h('td', { class: 'mono text-nowrap byline', title: i.date || '' }, ago(i.date)),
        h('td', { class: 'text-nowrap' }, h('span', { class: 'd-inline-flex align-items-center gap-1 small' }, favicon(i.source, 14), i.source)),
        h('td', { class: 'a-title' },
          h('div', { class: 'fw-semibold' }, i.title.replace(/^CVE-\d{4}-\d{4,7}\s*[-–:]\s*/i, '')),
          h('div', { class: 'byline' }, [...i.categories.slice(0, 2), ...(i.advisory ? [i.advisory.pkg] : [])].join(' · '), coverageBadge(i),
            w.length > 0 && h('span', { class: 'watch-hit ms-2' }, icon('star-fill'), ` ${w.join(', ')}`))),
        h('td', { class: 'a-cves' }, h('div', { class: 'd-flex flex-column align-items-start gap-1' }, i.cves.slice(0, 2).map((cv) => cveTag(cv, i.kevCves.includes(cv))), i.cves.length > 2 && h('span', { class: 'byline' }, `+${i.cves.length - 2} more`))),
        h('td', { class: 'text-end mono small' }, e ? h('span', { class: e >= 0.5 ? 'sev-CRITICAL' : e >= 0.1 ? 'sev-HIGH' : '' }, pctStr(e)) : h('span', { class: 'text-body-tertiary' }, '–')),
        h('td', { class: 'text-nowrap' }, EXPLOIT[ex] ? h('span', { class: `badge tag ${EXPLOIT[ex][1]}` }, ex === 'active' ? 'Exploited' : EXPLOIT[ex][0]) : h('span', { class: 'text-body-tertiary small' }, '–'),
          i.kevCves.length > 0 && h('span', { class: 'badge tag tag-active ms-1' }, 'KEV'), i.pocCves?.length > 0 && h('span', { class: 'badge tag tag-poc ms-1', title: 'PoC repo on GitHub' }, icon('github'))),
        h('td', { class: 'text-end pe-1' }, ext(i.link, icon('box-arrow-up-right'), 'text-body-secondary', )));
    }))));
}

const sectionHead = (title, href) => h('div', { class: 'section-head' }, h('h2', {}, title), href && h('a', { href }, 'More ', icon('chevron-right')));

const STRUCTURED = new Set(['CVEfeed', 'GitHub Advisories', 'Exploit-DB', 'Zero Day Initiative', 'CERT/CC VU Notes']);

// Small story with a thumbnail (or the publisher's icon when there's no image)
const compactStory = (i) => h('article', { class: 'story compact-story d-flex gap-3', onclick: open(i), 'data-nav': '', 'data-href': i.link },
  i.image
    ? h('div', { class: 'cs-thumb' }, h('img', { src: imgSrc(i.image), alt: '', loading: 'lazy', onerror: (e) => e.target.parentElement.replaceWith(h('div', { class: 'cs-thumb cs-fav' }, favicon(i.source, 28))) }))
    : h('div', { class: 'cs-thumb cs-fav' }, favicon(i.source, 28)),
  h('div', { class: 'min-w-0' }, kicker(i), h('h4', { class: 'headline cs-title' }, i.title), byline(i)));

// One-line CVE / advisory row for the front page
const cveRow = (i) => {
  const id = i.advisory?.id || i.cves[0] || '';
  const title = i.title.replace(/^CVE-\d{4}-\d{4,7}\s*[-–:]\s*/i, '').replace(/^ZDI-\d+-\d+:\s*/i, '');
  const e = maxEpss(i);
  return h('div', { class: 'story cve-row py-2', onclick: open(i), 'data-nav': '', 'data-href': i.link },
    h('div', { class: 'd-flex align-items-center gap-2 mb-1' },
      favicon(i.source, 14), h('span', { class: 'mono small fw-semibold' }, id),
      i.advisory && h('span', { class: `badge tag ${i.advisory.severity === 'critical' ? 'tag-active' : 'tag-poc'}` }, i.advisory.severity),
      EXPLOIT[i.exploit] && i.exploit !== 'disclosed' && h('span', { class: `badge tag ${EXPLOIT[i.exploit][1]}` }, i.exploit === 'active' ? 'Exploited' : EXPLOIT[i.exploit][0]),
      h('span', { class: 'ms-auto d-flex gap-2 align-items-center' }, e ? h('span', { class: `mono small ${e >= 0.5 ? 'sev-CRITICAL' : e >= 0.1 ? 'sev-HIGH' : 'text-body-secondary'}`, title: 'EPSS' }, pctStr(e)) : null, h('span', { class: 'byline' }, ago(i.date)))),
    h('div', { class: 'small cve-row-title' }, title));
};

// ---------- Sponsorships (self-served; no ad network, no tracking) ----------
const AD_PREVIEW = new URLSearchParams(location.search).has('adpreview');
const adRotation = {};
function pickAd(slot) {
  const list = state.data?.ads?.enabled ? state.data.ads.slots?.[slot] || [] : [];
  if (!list.length) return null;
  adRotation[slot] = ((adRotation[slot] ?? Math.floor(Math.random() * list.length)) + 1) % list.length; // rotate, nothing stored
  return list[adRotation[slot]];
}
function adSlot(slot, extraClass = '') {
  const info = state.data?.ads?.slotInfo?.[slot];
  if (AD_PREVIEW) {
    return h('div', { class: `ad ad-${slot} ad-preview ${extraClass}` },
      h('div', { class: 'ad-label' }, 'Ad slot'),
      h('div', { class: 'fw-bold' }, info?.label || slot),
      h('div', { class: 'small' }, info?.where), h('div', { class: 'small mono' }, info?.size));
  }
  const ad = pickAd(slot);
  if (!ad) return null;
  const img = ad.image && h('img', { src: imgSrc(ad.image), alt: ad.title || ad.sponsor, loading: 'lazy', onerror: (e) => e.target.remove() });
  return h('aside', { class: `ad ad-${slot} ${extraClass}`, 'aria-label': `Sponsored by ${ad.sponsor}` },
    h('div', { class: 'ad-label' }, 'Sponsored', h('span', { class: 'ad-sponsor' }, ` · ${ad.sponsor}`)),
    h('a', { href: ad.url, target: '_blank', rel: 'sponsored noopener noreferrer', class: 'ad-link' },
      img && h('div', { class: 'ad-img' }, img),
      (ad.title || ad.text) && h('div', { class: 'ad-body' },
        ad.title && h('div', { class: 'ad-title' }, ad.title),
        ad.text && h('div', { class: 'ad-text' }, ad.text),
        h('span', { class: 'ad-cta' }, ad.cta || 'Learn more', ' ', icon('arrow-up-right')))));
}
const AD_FREE_ROUTES = ['privacy', 'advertise'];
function renderChromeAds() {
  const off = AD_FREE_ROUTES.includes(state.route);
  $('#adTop').replaceChildren(...[!off && adSlot('leaderboard')].filter(Boolean));
  $('#adFooter').replaceChildren(...[!off && adSlot('footer')].filter(Boolean));
}

// ---------- Front page ----------
function scoreLead(i) {
  const age = daysOld(i.date);
  if (age > 2) return -1;
  const c = clusterOf(i);
  const coverage = c ? c.sources.length : 1 + i.alsoIn.length; // more outlets = bigger story (time.mk-style)
  return ((c?.exploit || i.exploit) === 'active' ? 4 : 0) + (coverage - 1) * 2.5 + (i.image ? 3 : 0) + (i.layer === 'news' ? 1 : 0) + (2 - age);
}

function frontPage() {
  const { items, kev } = state.data;
  const used = new Set();
  const take = (list, n, pred = () => true) => {
    const out = [];
    for (const i of list) { if (out.length >= n) break; if (!used.has(i.id) && pred(i)) { used.add(i.id); out.push(i); } }
    return out;
  };

  const recent = collapse(items.filter((i) => daysOld(i.date) <= 7));
  const lead = take([...recent].sort((a, b) => scoreLead(b) - scoreLead(a)), 1)[0];
  const secondary = take(recent.filter((i) => i.image), 4, (i) => i.layer !== 'exploit' || i.source !== 'CVEfeed');
  const exploited = take(recent, 6, (i) => i.exploit === 'active');

  // Trending CVEs = most mentioned across recent articles
  const cveCount = {};
  items.filter((i) => daysOld(i.date) <= 7).forEach((i) => i.cves.forEach((c) => (cveCount[c] = (cveCount[c] || 0) + 1 + i.alsoIn.length)));
  const kevSet = new Set(kev.map((k) => k.cve));
  const trending = Object.entries(cveCount).sort((a, b) => b[1] - a[1]).slice(0, 8);

  // Category blocks: editorial stories first; per-CVE feeds only fill gaps (max 1 per block)
  const editorial = (i) => !STRUCTURED.has(i.source);
  const blocks = [
    ['AI Security', '#/ai', SECTIONS.ai.filter],
    ['Threat Intelligence', '#/threat', SECTIONS.threat.filter],
    ['Research & PoCs', '#/research', SECTIONS.research.filter],
    ['Security News', '#/news', SECTIONS.news.filter],
  ].map(([title, href, f]) => {
    const pool = recent.filter((i) => f(i) && !used.has(i.id));
    const ed = pool.filter(editorial);
    const feat = take(ed, 1, (i) => !!i.image)[0] || take(ed, 1)[0] || take(pool, 1)[0];
    if (!feat) return null;
    const mids = take(ed, 2, (i) => !!i.image);
    if (mids.length < 2) mids.push(...take(ed, 2 - mids.length));
    const list = take(ed, 4);
    if (list.length < 4) list.push(...take(pool.filter((i) => !editorial(i)), Math.min(1, 4 - list.length)));
    return h('section', { class: 'mb-5 cat-block' }, sectionHead(title, href),
      h('div', { class: 'row g-4' },
        h('div', { class: 'col-lg-5' }, mdStory(feat)),
        h('div', { class: 'col-md-6 col-lg-4 col-rule ps-lg-4 d-flex flex-column gap-3' }, mids.map(compactStory)),
        h('div', { class: 'col-md-6 col-lg-3 col-rule ps-lg-4 rule-list' }, list.map(smStory))));
  });

  const latest = collapse(items).filter((i) => !used.has(i.id) && editorial(i)).slice(0, 10);
  const latestCves = collapse(items).filter((i) => STRUCTURED.has(i.source) && daysOld(i.date) <= 3)
    .sort((a, b) => maxEpss(b) - maxEpss(a) || sevRank[b.exploit] - sevRank[a.exploit] || (b.date || '').localeCompare(a.date || '')).slice(0, 10);

  return h('div', {},
    h('div', { class: 'row g-4 mb-5' },
      // Lead + secondary
      h('div', { class: 'col-lg-8' },
        lead ? leadStory(lead) : h('p', { class: 'text-body-secondary' }, 'No stories yet.'),
        h('div', { class: 'row g-4 mt-1' }, secondary.map((i) => h('div', { class: 'col-sm-6' }, mdStory(i))))),
      // Sidebar
      h('aside', { class: 'col-lg-4 col-rule ps-lg-4' },
        watchSidebox(),
        adSlot('sidebar', 'mb-4'),
        marketsSidebox(),
        h('div', { class: 'sidebox mb-4' },
          h('h3', {}, icon('fire', 'text-danger'), ' Actively Exploited'),
          exploited.length
            ? h('ol', { class: 'numbered' }, exploited.map((i) => h('li', { onclick: open(i) }, h('div', {}, h('div', { class: 'headline story-sm', style: 'font-size:.95rem' }, i.title), byline(i)))))
            : h('p', { class: 'small text-body-secondary' }, 'Nothing flagged this week.'),
          h('a', { href: '#/exploited', class: 'small fw-semibold text-decoration-none' }, 'All exploited stories ', icon('chevron-right'))),
        h('div', { class: 'sidebox mb-4' },
          h('h3', {}, icon('graph-up-arrow'), ' Trending CVEs'),
          trending.length
            ? h('div', { class: 'list-group list-group-flush' }, trending.map(([c, n]) => h('button', {
              type: 'button', class: 'list-group-item list-group-item-action bg-transparent d-flex justify-content-between align-items-center px-0', onclick: () => openCve(c),
            }, h('span', { class: 'mono' }, c, kevSet.has(c) && h('span', { class: 'badge tag tag-active ms-2' }, 'KEV')), h('span', { class: 'd-flex gap-1 align-items-center' }, epssBadge(c), h('span', { class: 'badge text-bg-dark rounded-pill', title: 'Mentions' }, n)))))
            : h('p', { class: 'small text-body-secondary' }, 'No CVEs mentioned this week.')),
        h('div', { class: 'sidebox' },
          h('h3', {}, icon('shield-exclamation'), ' New in CISA KEV'),
          h('div', { class: 'rule-list' }, kev.slice(0, 6).map((k) => h('div', { class: 'story py-2', onclick: () => openCve(k.cve) },
            h('div', { class: 'd-flex justify-content-between' }, h('span', { class: 'mono fw-semibold' }, k.cve), h('span', { class: 'byline' }, k.added)),
            h('div', { class: 'small headline', style: 'font-weight:600' }, `${k.vendor} ${k.product}`),
            h('div', { class: 'byline' }, k.name, k.ransomware ? ' · ransomware' : '')))),
          h('a', { href: '#/vulns', class: 'small fw-semibold text-decoration-none d-inline-block mt-2' }, 'Vulnerability tracker ', icon('chevron-right'))))),
    blocks.slice(0, 2), adSlot('infeed', 'mb-5'), blocks.slice(2),
    h('div', { class: 'row g-4' },
      latest.length > 0 && h('section', { class: 'col-lg-7' }, sectionHead('Latest headlines', '#/news'),
        h('div', { class: 'row g-3' }, latest.map((i) => h('div', { class: 'col-md-6' }, compactStory(i))))),
      latestCves.length > 0 && h('section', { class: 'col-lg-5 col-rule ps-lg-4' }, sectionHead('Latest CVEs & advisories', '#/research'),
        h('div', { class: 'byline mb-2' }, 'Last 72 hours, ranked by EPSS and exploit status'),
        h('div', { class: 'rule-list' }, latestCves.map(cveRow)))),
  );
}

// ---------- Section pages ----------
function sectionPage(key) {
  const sec = SECTIONS[key];
  const f = state.filters;
  const q = $('#q').value.trim().toLowerCase();
  const range = Number(f.range);

  let items = state.data.items.filter(sec.filter).filter((i) =>
    (!range || daysOld(i.date) <= range) && (!f.exploit || i.exploit === f.exploit) && (!f.category || i.categories.includes(f.category)) &&
    (!f.source || i.source === f.source) && (!f.cve || i.cves.length) &&
    (!q || `${i.title} ${i.summary} ${i.cves.join(' ')} ${i.source}`.toLowerCase().includes(q)));
  items = collapse(items);
  const mode = viewFor(key);

  const all = state.data.items.filter(sec.filter);
  const cats = {}; all.forEach((i) => i.categories.forEach((c) => (cats[c] = (cats[c] || 0) + 1)));
  const sources = [...new Set(all.map((i) => i.source))].sort();

  const sel = (key, opts, label) => h('select', {
    class: 'form-select form-select-sm w-auto', 'aria-label': label,
    oninput: (e) => { state.filters[key] = e.target.value; state.page = 1; render(); },
  }, opts.map(([v, t]) => { const o = h('option', { value: v }, t); if (state.filters[key] === v) o.selected = true; return o; }));

  const shown = items.slice(0, state.page * (mode === 'analyst' ? PAGE * 3 : PAGE));
  const toggle = h('div', { class: 'btn-group btn-group-sm view-toggle', role: 'group', 'aria-label': 'Layout' },
    [['paper', 'newspaper', 'Newspaper'], ['analyst', 'table', 'Analyst']].map(([m, ic, label]) => h('button', {
      type: 'button', class: `btn btn-outline-secondary ${mode === m ? 'active' : ''}`, title: `${label} view`,
      onclick: () => { store.set(`view.${key}`, m); render(false); },
    }, icon(ic), h('span', { class: 'd-none d-sm-inline' }, ` ${label}`))));
  return h('div', { class: 'row g-4' },
    h('div', { class: mode === 'analyst' ? 'col-xl-9' : 'col-lg-8' },
      h('header', { class: 'mb-3 d-flex flex-wrap justify-content-between align-items-end gap-2' },
        h('div', {},
          h('h1', { class: 'serif fw-bold display-6 mb-1' }, key === 'search' && q ? `Results for “${$('#q').value.trim()}”` : sec.title),
          sec.desc && h('p', { class: 'text-body-secondary mb-0' }, sec.desc)),
        h('div', { class: 'd-flex align-items-center gap-2' }, mode === 'analyst' && h('span', { class: 'byline d-none d-md-inline kbd-hint' }, h('kbd', {}, 'j'), h('kbd', {}, 'k'), ' move · ', h('kbd', {}, '↵'), ' open · ', h('kbd', {}, 'o'), ' original'), toggle)),
      h('div', { class: 'd-flex flex-wrap gap-2 align-items-center py-2 border-top border-bottom mb-2' },
        sel('range', [['1', 'Last 24 hours'], ['3', 'Last 3 days'], ['7', 'Last 7 days'], ['30', 'Last 30 days'], ['0', 'All time']], 'Time range'),
        key !== 'exploited' && sel('exploit', [['', 'Any exploit status'], ['active', 'Actively exploited'], ['poc', 'PoC available'], ['disclosed', 'Disclosed (CVE)']], 'Exploit status'),
        sel('category', [['', 'All attack types'], ...Object.keys(cats).sort((a, b) => cats[b] - cats[a]).map((c) => [c, c])], 'Attack type'),
        sel('source', [['', 'All sources'], ...sources.map((s) => [s, s])], 'Source'),
        h('div', { class: 'form-check form-switch mb-0 ms-1' },
          h('input', { class: 'form-check-input', type: 'checkbox', id: 'fCve', checked: f.cve, oninput: (e) => { state.filters.cve = e.target.checked; render(); } }),
          h('label', { class: 'form-check-label small', for: 'fCve' }, 'Has CVE')),
        h('span', { class: 'ms-auto byline' }, `${items.length} stories`)),
      items.length
        ? (mode === 'analyst' ? analystTable(shown) : h('div', { class: 'rule-list' }, shown.flatMap((i, n) => (n > 0 && n % 12 === 0 ? [adSlot('infeed', 'my-3'), riverStory(i)] : [riverStory(i)])).filter(Boolean)))
        : h('div', { class: 'text-center text-body-secondary py-5' }, icon('inbox', 'fs-2 d-block mb-2'), 'No stories match these filters.'),
      items.length > shown.length && h('div', { class: 'text-center mt-3' },
        h('button', { class: 'btn btn-outline-secondary', onclick: () => { state.page++; render(false); } }, `Load more (${items.length - shown.length})`))),
    h('aside', { class: `${mode === 'analyst' ? 'col-xl-3' : 'col-lg-4'} col-rule ps-lg-4` }, sectionSidebar(items, key)));
}

function sectionSidebar(items, key) {
  const extra = [adSlot('sidebar', 'mb-4'), ['research', 'exploited'].includes(key) ? pocSidebox(8) : null].filter(Boolean);
  if (!extra.length) extra.push(null);
  const bySource = {}; items.forEach((i) => (bySource[i.source] = (bySource[i.source] || 0) + 1));
  const top = Object.entries(bySource).sort((a, b) => b[1] - a[1]).slice(0, 8);
  const max = top[0]?.[1] || 1;
  const exploitCounts = ['active', 'poc', 'disclosed'].map((k) => [k, items.filter((i) => i.exploit === k).length]);
  return h('div', extra ? {} : { class: 'sticky-lg-top', style: 'top:4rem' },
    extra,
    h('div', { class: 'sidebox mb-4' }, h('h3', {}, 'At a glance'),
      h('div', { class: 'row g-2 text-center' }, exploitCounts.map(([k, n]) => h('div', { class: 'col-4' },
        h('div', { class: 'border rounded py-2' }, h('div', { class: 'fs-4 fw-bold serif' }, n), h('div', { class: 'byline' }, EXPLOIT[k][0])))))),
    top.length > 0 && h('div', { class: 'sidebox' }, h('h3', {}, 'Top sources'),
      top.map(([s, n]) => h('div', { class: 'mb-2' },
        h('div', { class: 'd-flex justify-content-between small' }, h('span', {}, s), h('span', { class: 'text-body-secondary' }, n)),
        h('div', { class: 'progress', style: 'height:4px' }, h('div', { class: 'progress-bar bg-danger', style: `width:${(n / max) * 100}%` }))))));
}

// ---------- Vulnerabilities ----------
function vulnPage() {
  const { kev, kevTotal } = state.data;
  const kevQ = h('input', { class: 'form-control form-control-sm', type: 'search', placeholder: 'Filter by vendor, product, CVE…', 'aria-label': 'Filter KEV' });
  const ransom = h('input', { class: 'form-check-input', type: 'checkbox', id: 'kevRansom' });
  const body = h('tbody');
  const draw = () => {
    const q = kevQ.value.trim().toLowerCase();
    body.replaceChildren(...kev.filter((k) => (!ransom.checked || k.ransomware) && (!q || `${k.cve} ${k.vendor} ${k.product} ${k.name}`.toLowerCase().includes(q)))
      .map((k) => h('tr', { role: 'button', class: kevHits(k).length ? 'watch-row' : '', onclick: () => openCve(k.cve) },
        h('td', { class: 'mono' }, k.added), h('td', { class: 'mono fw-semibold' }, k.cve),
        h('td', {}, h('div', { class: 'fw-semibold' }, k.vendor), h('div', { class: 'byline' }, k.product)),
        h('td', {}, k.name, k.ransomware && h('span', { class: 'badge tag tag-active ms-2' }, 'Ransomware')),
        h('td', {}, epssBadge(k.cve)),
        h('td', { class: 'mono' }, k.due))));
  };
  kevQ.addEventListener('input', draw); ransom.addEventListener('input', draw); draw();

  const cveOut = h('div');
  const cveIn = h('input', { class: 'form-control', placeholder: 'CVE-2024-3400', pattern: '[Cc][Vv][Ee]-\\d{4}-\\d{4,7}', required: true, 'aria-label': 'CVE ID' });
  const cveForm = h('form', { class: 'input-group mb-3', onsubmit: async (e) => {
    e.preventDefault(); cveOut.replaceChildren(spinner('Looking up…')); cveOut.replaceChildren(await cveDetail(cveIn.value.trim().toUpperCase(), false));
  } }, cveIn, h('button', { class: 'btn btn-dark' }, icon('search'), ' Look up'));

  const osvOut = h('div');
  const eco = h('select', { class: 'form-select', style: 'max-width:9rem', 'aria-label': 'Ecosystem' }, ['npm', 'PyPI', 'Go', 'Maven', 'crates.io', 'RubyGems', 'NuGet', 'Packagist'].map((e) => h('option', {}, e)));
  const pkg = h('input', { class: 'form-control', placeholder: 'package, e.g. next', required: true, 'aria-label': 'Package' });
  const ver = h('input', { class: 'form-control', placeholder: 'version', style: 'max-width:8rem', 'aria-label': 'Version' });
  const osvForm = h('form', { class: 'input-group mb-3', onsubmit: async (e) => {
    e.preventDefault(); osvOut.replaceChildren(spinner('Querying OSV…'));
    const p = new URLSearchParams({ ecosystem: eco.value, name: pkg.value.trim() });
    if (ver.value.trim()) p.set('version', ver.value.trim());
    const r = await fetch(`/api/osv?${p}`).then((x) => x.json()).catch((err) => ({ error: err.message }));
    if (r.error) return osvOut.replaceChildren(h('div', { class: 'alert alert-danger py-2' }, r.error));
    if (!r.vulns.length) return osvOut.replaceChildren(h('div', { class: 'alert alert-success py-2' }, icon('check-circle'), ' No known vulnerabilities for this package/version.'));
    osvOut.replaceChildren(h('div', { class: 'byline mb-1' }, `${r.vulns.length} advisories${r.vulns.some((v) => v.inKev) ? ', some in CISA KEV' : ''}`),
      h('div', { class: 'table-responsive', style: 'max-height:360px' }, h('table', { class: 'table table-sm table-news mb-0' }, h('tbody', {}, r.vulns.slice(0, 50).map((v) => {
        const cve = v.aliases.find((a) => a.startsWith('CVE-'));
        return h('tr', {}, h('td', { class: 'mono' }, ext(`https://osv.dev/vulnerability/${v.id}`, v.id)), h('td', {}, cve && cveTag(cve, v.inKev)),
          h('td', {}, v.severity && h('span', { class: `sev-${v.severity} small` }, v.severity)), h('td', { class: 'small' }, v.summary));
      })))));
  } }, eco, pkg, ver, h('button', { class: 'btn btn-dark' }, 'Check'));

  return h('div', {},
    h('header', { class: 'mb-4' }, h('h1', { class: 'serif fw-bold display-6 mb-1' }, 'Vulnerability Tracker'),
      h('p', { class: 'text-body-secondary mb-0' }, 'Disclosed (NVD) vs. known exploited (CISA KEV) vs. in your dependencies (OSV).')),
    h('div', { class: 'row g-4 mb-5' },
      h('div', { class: 'col-lg-6' }, sectionHead('CVE Lookup'), cveForm, cveOut),
      h('div', { class: 'col-lg-6' }, sectionHead('Dependency Check'), osvForm, osvOut)),
    sectionHead(`CISA Known Exploited Vulnerabilities · ${kevTotal} total`),
    h('div', { class: 'd-flex flex-wrap gap-3 align-items-center mb-2' }, h('div', { style: 'flex:1 1 280px' }, kevQ),
      h('div', { class: 'form-check form-switch mb-0' }, ransom, h('label', { class: 'form-check-label small', for: 'kevRansom' }, 'Ransomware use only'))),
    h('div', { class: 'table-responsive' }, h('table', { class: 'table table-hover table-news align-middle' },
      h('thead', {}, h('tr', {}, ['Added', 'CVE', 'Vendor / Product', 'Vulnerability', 'EPSS', 'Due'].map((t) => h('th', {}, t)))), body)));
}

// ---------- Prompts ----------
function promptsPage() {
  const P = state.prompt;
  const items = state.data.items;
  if (!P.storyId && items.length) P.storyId = items[0].id;

  const output = h('textarea', { class: 'form-control mono prompt-out', rows: 22, readonly: true, 'aria-label': 'Generated prompt' });
  const meta = h('span', { class: 'byline' });
  const copyBtn = h('button', { type: 'button', class: 'btn btn-dark btn-sm', onclick: async () => {
    try { await navigator.clipboard.writeText(output.value); } catch { output.select(); document.execCommand('copy'); }
    copyBtn.replaceChildren(icon('check2'), ' Copied');
    setTimeout(() => copyBtn.replaceChildren(icon('clipboard'), ' Copy prompt'), 1500);
  } }, icon('clipboard'), ' Copy prompt');
  const dlBtn = h('button', { type: 'button', class: 'btn btn-outline-secondary btn-sm', onclick: () => {
    const a = h('a', { href: URL.createObjectURL(new Blob([output.value], { type: 'text/markdown' })), download: `prompt-${P.template}.md` });
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  } }, icon('download'), ' .md');

  const story = () => items.find((i) => i.id === P.storyId);
  const digestStories = () => {
    const recent = items.filter((i) => daysOld(i.date) <= 1);
    return [...(recent.length >= 5 ? recent : items.slice(0, 25))]
      .sort((a, b) => (b.exploit === 'active') - (a.exploit === 'active') || b.alsoIn.length - a.alsoIn.length).slice(0, 20);
  };
  const available = () => TEMPLATES.filter((t) => {
    const kind = P.kind === 'text' ? 'text' : P.kind;
    if (!t.contexts.includes(kind)) return false;
    if (t.aiOnly && P.kind === 'story') return !!story()?.isAi;
    if (t.aiOnly && P.kind === 'cve') return false;
    return true;
  });

  // Recompute output only (keeps focus in inputs)
  const update = () => {
    let ctx;
    if (P.kind === 'story') ctx = story() ? { kind: 'story', story: story() } : { kind: 'text', text: '' };
    else if (P.kind === 'cve') ctx = { kind: 'cve', cve: P.cve || 'CVE-XXXX-XXXX', nvd: P.cveData?.nvd && !P.cveData.nvd.error ? P.cveData.nvd : null, kev: P.cveData?.kev, epss: P.cveData?.epss, pocs: P.cveData?.pocs };
    else if (P.kind === 'digest') ctx = { kind: 'digest', stories: digestStories() };
    else ctx = { kind: 'text', text: P.text };
    const avail = available();
    if (!avail.some((t) => t.id === P.template)) P.template = avail[0]?.id;
    const tpl = TEMPLATES.find((t) => t.id === P.template);
    output.value = tpl ? tpl.make({ role: P.role, ctx, stack: P.stack }) : '';
    meta.textContent = `${output.value.length.toLocaleString()} chars · ~${Math.ceil(output.value.length / 4).toLocaleString()} tokens`;
    templateBox.querySelectorAll('[data-tpl]').forEach((b) => {
      const ok = avail.some((t) => t.id === b.dataset.tpl);
      b.disabled = !ok;
      b.classList.toggle('active', b.dataset.tpl === P.template);
    });
  };

  // Context picker
  const ctxBox = h('div');
  const drawCtx = () => {
    let body;
    if (P.kind === 'story') {
      body = h('select', { class: 'form-select', 'aria-label': 'Story', oninput: (e) => { P.storyId = e.target.value; update(); } },
        items.slice(0, 200).map((i) => { const o = h('option', { value: i.id }, `${i.exploit === 'active' ? '🔥 ' : ''}${i.title.slice(0, 110)}  ·  ${i.source}`); if (i.id === P.storyId) o.selected = true; return o; }));
    } else if (P.kind === 'cve') {
      const inp = h('input', { class: 'form-control mono', value: P.cve, placeholder: 'CVE-2024-3400', pattern: '[Cc][Vv][Ee]-\\d{4}-\\d{4,7}', required: true, 'aria-label': 'CVE' });
      const status = h('div', { class: 'byline mt-1' }, P.cveData ? `Loaded NVD + KEV data for ${P.cve}${P.cveData.kev ? ' (in CISA KEV)' : ''}` : 'Fetch NVD + CISA KEV details to enrich the prompt.');
      body = h('form', { onsubmit: async (e) => {
        e.preventDefault();
        P.cve = inp.value.trim().toUpperCase(); status.textContent = 'Fetching…';
        P.cveData = await fetch(`/api/cve/${encodeURIComponent(P.cve)}`).then((r) => r.json()).catch(() => null);
        drawCtx(); update();
      } }, h('div', { class: 'input-group' }, inp, h('button', { class: 'btn btn-outline-secondary' }, 'Fetch')), status);
    } else if (P.kind === 'digest') {
      const n = digestStories();
      body = h('div', { class: 'byline' }, `${n.length} top stories (last 24h, exploited and widely covered first) will be included.`);
    } else {
      body = h('textarea', { class: 'form-control', rows: 5, placeholder: 'Paste an advisory, article, log excerpt or your own notes…', oninput: (e) => { P.text = e.target.value; update(); } }, P.text);
    }
    ctxBox.replaceChildren(body);
  };

  const kindTabs = h('div', { class: 'btn-group btn-group-sm mb-2 flex-wrap', role: 'group' },
    [['story', 'newspaper', 'A story'], ['cve', 'bug', 'A CVE'], ['digest', 'collection', "Today's top stories"], ['text', 'textarea-t', 'My own text']].map(([k, ic, label]) =>
      h('button', { type: 'button', class: `btn btn-outline-dark ${P.kind === k ? 'active' : ''}`, onclick: (e) => {
        P.kind = k;
        e.currentTarget.parentElement.querySelectorAll('button').forEach((b) => b.classList.remove('active'));
        e.currentTarget.classList.add('active');
        drawCtx(); update();
      } }, icon(ic), ' ', label)));

  const templateBox = h('div', { class: 'row g-2' }, TEMPLATES.map((t) => h('div', { class: 'col-6 col-md-4' },
    h('button', { type: 'button', 'data-tpl': t.id, title: t.desc, class: 'btn btn-outline-secondary tpl-btn w-100 text-start h-100',
      onclick: () => { P.template = t.id; update(); } },
    h('div', { class: 'fw-semibold small' }, icon(t.icon), ' ', t.title), h('div', { class: 'tpl-desc' }, t.desc)))));

  const roleSel = h('select', { class: 'form-select form-select-sm', 'aria-label': 'Role', oninput: (e) => { P.role = e.target.value; store.set('prompt.role', P.role); update(); } },
    Object.entries(ROLES).map(([k, v]) => { const o = h('option', { value: k }, v); if (k === P.role) o.selected = true; return o; }));
  const stackIn = h('textarea', { class: 'form-control form-control-sm', rows: 3, placeholder: 'e.g. Next.js 14 on Vercel, Node 20, Postgres, AWS (EKS), Okta SSO, Windows endpoints with Defender, Sentinel SIEM',
    oninput: (e) => { P.stack = e.target.value; store.set('prompt.stack', P.stack); update(); } }, P.stack);

  drawCtx();
  queueMicrotask(update);

  const step = (n, title, ...body) => h('div', { class: 'mb-4' }, h('div', { class: 'kicker mb-2' }, `${n}. ${title}`), body);

  return h('div', {},
    h('header', { class: 'mb-4' },
      h('h1', { class: 'serif fw-bold display-6 mb-1' }, 'Prompt Builder'),
      h('p', { class: 'text-body-secondary mb-0' }, 'Turn any story or CVE into a well-structured prompt for Claude, ChatGPT or Gemini. Prompts are generated locally. Nothing is sent to an AI provider.')),
    h('div', { class: 'row g-4' },
      h('div', { class: 'col-lg-7' },
        sectionHead('Build a prompt'),
        step(1, 'Pick the context', kindTabs, ctxBox),
        step(2, 'Pick a use case', templateBox),
        step(3, 'Tailor it (saved in your browser)',
          h('div', { class: 'row g-2' },
            h('div', { class: 'col-md-5' }, h('label', { class: 'form-label small mb-1' }, 'I am a…'), roleSel),
            h('div', { class: 'col-md-7' }, h('label', { class: 'form-label small mb-1' }, 'My environment / stack'), stackIn))),
        step(4, 'Copy & paste into your AI assistant',
          h('div', { class: 'd-flex align-items-center gap-2 mb-2' }, copyBtn, dlBtn, h('span', { class: 'ms-auto' }, meta)),
          output,
          h('div', { class: 'alert alert-secondary small mt-2 mb-0' }, icon('shield-exclamation'),
            ' Review before sending: don’t paste credentials, customer data or internal hostnames into third-party AI tools unless your organization allows it.'))),
      h('aside', { class: 'col-lg-5 col-rule ps-lg-4' },
        h('div', { class: 'sidebox mb-4' }, h('h3', {}, icon('lightbulb'), ' Prompting best practices'),
          h('ol', { class: 'numbered' }, BEST_PRACTICES.map(([t, d]) => h('li', { style: 'cursor:default' }, h('div', {}, h('div', { class: 'fw-semibold' }, t), h('div', { class: 'small text-body-secondary' }, d)))))),
        PROMPT_SOURCES.map((g) => h('div', { class: 'sidebox mb-4' }, h('h3', {}, g.group),
          h('ul', { class: 'list-unstyled mb-0 rule-list' }, g.items.map(([t, u]) => h('li', { class: 'py-2' }, ext(u, [t, ' ', icon('box-arrow-up-right', 'small text-body-secondary')], 'text-decoration-none')))))))));
}

// ---------- Markets (listed AI & cybersecurity companies) ----------
let marketsCache = { at: 0, data: null, pending: null };
async function getMarkets() {
  if (marketsCache.data && Date.now() - marketsCache.at < 5 * 60e3) return marketsCache.data;
  marketsCache.pending ??= fetch('/api/markets').then((r) => r.json()).then((d) => {
    marketsCache = { at: Date.now(), data: d.error ? null : d, pending: null, error: d.error };
    return marketsCache.data;
  }).catch((e) => { marketsCache.pending = null; marketsCache.error = e.message; return null; });
  return marketsCache.pending;
}
const money = (x, cur = 'USD') => (x == null ? '–' : new Intl.NumberFormat('en-US', { style: 'currency', currency: cur || 'USD', maximumFractionDigits: x < 10 ? 2 : 2 }).format(x));
const chg = (x) => (x == null ? '–' : `${x > 0 ? '+' : ''}${x.toFixed(2)}%`);
const chgClass = (x) => (x == null ? 'text-body-secondary' : x > 0 ? 'mk-up' : x < 0 ? 'mk-down' : 'text-body-secondary');
const periodChange = (q, days) => { const h = q?.history || []; if (h.length < 2) return null; const a = h[Math.max(0, h.length - 1 - days)][1]; return ((h.at(-1)[1] - a) / a) * 100; };

// Inline SVG sparkline / chart (no external libraries)
function sparkline(history, { w = 120, h = 36, axis = false } = {}) {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${w} ${h}`); svg.setAttribute('class', `spark ${axis ? 'spark-lg' : ''}`); svg.setAttribute('preserveAspectRatio', 'none');
  svg.setAttribute('role', 'img');
  const pts = (history || []).map(([, v]) => v);
  if (pts.length < 2) return svg;
  const min = Math.min(...pts), max = Math.max(...pts), pad = axis ? 4 : 2;
  const x = (i) => (i / (pts.length - 1)) * w, y = (v) => pad + (1 - (v - min) / (max - min || 1)) * (h - pad * 2);
  const up = pts.at(-1) >= pts[0];
  svg.setAttribute('aria-label', `Price trend ${up ? 'up' : 'down'} over the period`);
  const d = pts.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  const area = document.createElementNS(NS, 'path');
  area.setAttribute('d', `${d} L${w},${h} L0,${h} Z`); area.setAttribute('class', up ? 'spark-area up' : 'spark-area down');
  const line = document.createElementNS(NS, 'path');
  line.setAttribute('d', d); line.setAttribute('class', up ? 'spark-line up' : 'spark-line down'); line.setAttribute('vector-effect', 'non-scaling-stroke');
  svg.append(area, line);
  return svg;
}

// Stories naming the company in the headline come first, then summary-only mentions
// ---------- Market watchlist & alerts (stored on this device only) ----------
const readJson = (k, d) => { try { return JSON.parse(store.get(k, '')) ?? d; } catch { return d; } };
const mk = {
  watch: new Set(readJson('markets.watch', [])),     // followed symbols
  rules: readJson('markets.alerts', {}),             // { SYM: { move: 3, above: null, below: null } }
  defaultMove: Number(store.get('markets.defaultMove', '3')) || 3,
};
const saveMk = () => {
  store.set('markets.watch', JSON.stringify([...mk.watch]));
  store.set('markets.alerts', JSON.stringify(mk.rules));
  store.set('markets.defaultMove', String(mk.defaultMove));
};
const isFollowed = (sym) => mk.watch.has(sym);
const ruleFor = (sym) => ({ move: mk.defaultMove, above: null, below: null, ...(mk.rules[sym] || {}) });
function toggleFollow(c) {
  if (mk.watch.has(c.symbol)) mk.watch.delete(c.symbol); else mk.watch.add(c.symbol);
  saveMk();
  toast(mk.watch.has(c.symbol) ? `Following ${c.symbol}` : `Unfollowed ${c.symbol}`,
    mk.watch.has(c.symbol) ? `You'll get an alert when ${c.name} moves ${ruleFor(c.symbol).move}% or more in a day.` : '', { kind: 'info' });
  if (mk.watch.has(c.symbol)) { markCompanyNewsSeen(); setTimeout(pollMarkets, 600); } // check the new rule right away
}
function followBtn(c, { size = 'sm', label = false } = {}) {
  const on = isFollowed(c.symbol);
  return h('button', {
    type: 'button', class: `btn btn-${size} follow-btn ${on ? 'on' : ''}`, 'aria-pressed': String(on), title: on ? `Unfollow ${c.symbol}` : `Follow ${c.symbol} and get alerts`,
    onclick: (e) => { e.stopPropagation(); toggleFollow(c); render(false); if ($('#drawer').open) openStock(c); },
  }, icon(on ? 'star-fill' : 'star'), label ? (on ? ' Following' : ' Follow') : null);
}

// In-page pop-up ("toast"), plus a desktop notification when enabled
function toast(title, body = '', { kind = 'alert', onClick = null } = {}) {
  let box = $('#toasts');
  if (!box) { box = h('div', { id: 'toasts', class: 'toasts', 'aria-live': 'polite' }); document.body.append(box); }
  const t = h('div', { class: `toast-pop toast-${kind}`, role: 'status' },
    h('div', { class: 'd-flex gap-2 align-items-start' },
      icon(kind === 'up' ? 'graph-up-arrow' : kind === 'down' ? 'graph-down-arrow' : kind === 'news' ? 'newspaper' : kind === 'info' ? 'check-circle' : 'bell', 'toast-icon'),
      h('div', { class: 'flex-grow-1', role: onClick ? 'button' : null, onclick: onClick ? () => { onClick(); t.remove(); } : null },
        h('div', { class: 'fw-bold small' }, title), body && h('div', { class: 'small text-body-secondary' }, body)),
      h('button', { type: 'button', class: 'btn-close btn-sm', 'aria-label': 'Dismiss', onclick: () => t.remove() })));
  box.append(t);
  setTimeout(() => t.classList.add('fade-out'), kind === 'info' ? 3500 : 12000);
  setTimeout(() => t.remove(), kind === 'info' ? 4000 : 12600);
}
const desktopOn = () => store.get('watch.notify', '0') === '1' && 'Notification' in window && Notification.permission === 'granted';
function alertUser(title, body, { kind = 'alert', tag, onClick } = {}) {
  toast(title, body, { kind, onClick });
  if (desktopOn()) {
    const n = new Notification(title, { body, tag });
    if (onClick) n.onclick = () => { window.focus(); onClick(); };
  }
}

// Check followed stocks against their rules; each alert fires once per trading day
function checkMarketAlerts(m) {
  if (!m || !mk.watch.size) return;
  const fired = readJson('markets.fired', {});
  const fire = (key, ...args) => { if (fired[key]) return; fired[key] = Date.now(); alertUser(...args); };
  for (const c of m.companies.filter((x) => mk.watch.has(x.symbol) && x.quote)) {
    const q = c.quote, r = ruleFor(c.symbol), day = q.asOf.slice(0, 10), open = () => openStock(c);
    if (r.move && q.changePct != null && Math.abs(q.changePct) >= r.move) {
      const up = q.changePct > 0;
      fire(`${c.symbol}:move:${up ? 'up' : 'down'}:${day}`, `${c.symbol} ${chg(q.changePct)} today`, `${c.name} is ${up ? 'up' : 'down'} ${Math.abs(q.changePct).toFixed(1)}% at ${money(q.price, q.currency)} (your alert: ±${r.move}%).`, { kind: up ? 'up' : 'down', tag: `mk-${c.symbol}`, onClick: open });
    }
    if (r.above != null && q.price >= r.above) fire(`${c.symbol}:above:${r.above}:${day}`, `${c.symbol} above ${money(r.above, q.currency)}`, `${c.name} is trading at ${money(q.price, q.currency)}.`, { kind: 'up', tag: `mk-${c.symbol}-a`, onClick: open });
    if (r.below != null && q.price <= r.below) fire(`${c.symbol}:below:${r.below}:${day}`, `${c.symbol} below ${money(r.below, q.currency)}`, `${c.name} is trading at ${money(q.price, q.currency)}.`, { kind: 'down', tag: `mk-${c.symbol}-b`, onClick: open });
  }
  const weekAgo = Date.now() - 7 * 86400e3;
  for (const k of Object.keys(fired)) if (fired[k] < weekAgo) delete fired[k];
  store.set('markets.fired', JSON.stringify(fired));
  checkCompanyNews(m);
}

// New stories about followed companies (headline mentions only, to avoid noise)
function markCompanyNewsSeen() {
  const m = marketsCache.data; if (!m || !state.data) return;
  const ids = m.companies.filter((c) => mk.watch.has(c.symbol)).flatMap((c) => companyNews(c, { titleOnly: true }).map((i) => i.id));
  store.set('markets.seenNews', JSON.stringify([...new Set([...readJson('markets.seenNews', []), ...ids])].slice(-2000)));
}
function checkCompanyNews(m) {
  if (!state.data) return;
  const seenList = readJson('markets.seenNews', null);
  if (!seenList) return markCompanyNewsSeen(); // first run: don't flood
  const seen = new Set(seenList);
  for (const c of m.companies.filter((x) => mk.watch.has(x.symbol))) {
    const fresh = companyNews(c, { titleOnly: true }).filter((i) => !seen.has(i.id) && daysOld(i.date) <= 2);
    fresh.slice(0, 2).forEach((i) => alertUser(`${c.symbol} in the news`, i.title, { kind: 'news', tag: `news-${i.id}`, onClick: () => openItem(i) }));
    fresh.forEach((i) => seen.add(i.id));
  }
  store.set('markets.seenNews', JSON.stringify([...seen].slice(-2000)));
}
async function pollMarkets() { if (mk.watch.size) checkMarketAlerts(await getMarkets()); }

function companyNews(c, { titleOnly = false } = {}) {
  if (titleOnly) { const m = makeMatcher(c.keywords); return collapse(state.data.items.filter((i) => m(i.title).length)); }
  const m = makeMatcher(c.keywords);
  const inTitle = [], inBody = [];
  for (const i of state.data.items) {
    if (m(i.title).length) inTitle.push(i);
    else if (m(i.summary).length) inBody.push(i);
  }
  return collapse([...inTitle, ...inBody]);
}

function stockCard(c) {
  const q = c.quote;
  const news = companyNews(c);
  const week = news.filter((i) => daysOld(i.date) <= 7);
  return h('div', { class: 'col-sm-6 col-lg-4 col-xl-3' },
    h('div', { class: `stock-card h-100 ${isFollowed(c.symbol) ? 'followed' : ''}`, role: 'button', tabindex: '0', 'data-nav': '', onclick: () => openStock(c), onkeydown: (e) => e.key === 'Enter' && openStock(c) },
      h('div', { class: 'd-flex justify-content-between align-items-start' },
        h('div', {}, h('div', { class: 'mono fw-bold d-flex align-items-center gap-1' }, followBtn(c), c.symbol), h('div', { class: 'small text-body-secondary text-truncate', style: 'max-width:150px' }, c.name)),
        h('div', { class: 'text-end' }, h('div', { class: 'fw-semibold mono' }, q ? money(q.price, q.currency) : '–'),
          h('div', { class: `small mono ${chgClass(q?.changePct)}` }, q ? chg(q.changePct) : 'no data'))),
      q && h('div', { class: 'my-2' }, sparkline(q.history.slice(-22))),
      h('div', { class: 'd-flex justify-content-between byline' },
        h('span', {}, '1M ', h('span', { class: chgClass(periodChange(q, 21)) }, chg(periodChange(q, 21)))),
        h('span', { title: 'Stories in your feed this week' }, icon('newspaper'), ` ${week.length} this week`)),
      week[0] && h('div', { class: 'small mt-2 stock-headline' }, week[0].title)));
}

function openStock(c) {
  const q = c.quote;
  const news = companyNews(c);
  const row = (k, v) => [h('dt', { class: 'col-6 col-sm-3 fw-normal text-body-secondary' }, k), h('dd', { class: 'col-6 col-sm-3 mono mb-2' }, v)];
  showModal(h('div', {},
    h('div', { class: 'kicker mb-1' }, c.group === 'ai' ? 'AI company' : 'Cybersecurity company', q?.exchange ? ` · ${q.exchange}` : ''),
    h('div', { class: 'd-flex justify-content-between align-items-start gap-2' },
      h('h2', {}, `${c.name} `, h('span', { class: 'mono text-body-secondary fs-5' }, c.symbol)), followBtn(c, { size: 'sm', label: true })),
    q ? [
      h('div', { class: 'd-flex align-items-baseline gap-3 mb-2' }, h('span', { class: 'fs-2 fw-bold mono' }, money(q.price, q.currency)),
        h('span', { class: `fs-5 mono ${chgClass(q.changePct)}` }, chg(q.changePct)), h('span', { class: 'byline' }, `as of ${new Date(q.asOf).toLocaleString()}`)),
      h('div', { class: 'mb-1' }, sparkline(q.history, { w: 700, h: 180, axis: true })),
      h('div', { class: 'd-flex justify-content-between byline mb-3' }, h('span', {}, q.history[0]?.[0]), h('span', {}, '3 months'), h('span', {}, q.history.at(-1)?.[0])),
      h('dl', { class: 'row small' },
        row('Previous close', money(q.prevClose, q.currency)), row('Day range', q.dayLow != null ? `${money(q.dayLow, q.currency)} – ${money(q.dayHigh, q.currency)}` : '–'),
        row('1 month', h('span', { class: chgClass(periodChange(q, 21)) }, chg(periodChange(q, 21)))), row('3 months', h('span', { class: chgClass(periodChange(q, q.history.length - 1)) }, chg(periodChange(q, q.history.length - 1)))),
        row('52-week range', q.low52 != null ? `${money(q.low52, q.currency)} – ${money(q.high52, q.currency)}` : '–'), row('Volume', q.volume ? q.volume.toLocaleString() : '–')),
    ] : h('p', { class: 'text-body-secondary' }, 'No market data available right now.'),
    isFollowed(c.symbol) && alertForm(c),
    h('div', { class: 'kicker mt-3 mb-2' }, icon('newspaper'), ` In your feed · ${news.length}`),
    news.length ? h('div', { class: 'rule-list' }, news.slice(0, 10).map((i) => h('div', { class: 'story py-2', onclick: () => openItem(i) }, h('div', { class: 'fw-semibold' }, i.title), byline(i))))
      : h('p', { class: 'small text-body-secondary' }, 'No stories about this company in the current feed.'),
    h('p', { class: 'byline mt-3 mb-0' }, `Delayed market data from ${marketsCache.data?.provider || 'provider'}. For information only, not investment advice.`)));
}

function alertForm(c) {
  const r = ruleFor(c.symbol);
  const num = (v, ph) => h('input', { type: 'number', step: 'any', min: '0', class: 'form-control form-control-sm', value: v ?? '', placeholder: ph });
  const move = num(r.move, 'e.g. 3'), above = num(r.above, 'price'), below = num(r.below, 'price');
  const status = h('span', { class: 'byline ms-2' });
  return h('form', { class: 'alert-form border rounded p-3 mt-3', onsubmit: (e) => {
    e.preventDefault();
    const val = (el) => (el.value === '' ? null : Math.max(0, Number(el.value)));
    mk.rules[c.symbol] = { move: val(move), above: val(above), below: val(below) };
    saveMk(); status.textContent = 'Saved ✓'; pollMarkets();
  } },
    h('div', { class: 'kicker mb-2' }, icon('bell'), ' Alerts for ', c.symbol),
    h('div', { class: 'row g-2 align-items-end' },
      h('div', { class: 'col-sm-4' }, h('label', { class: 'form-label small mb-1' }, 'Day move ≥ (%)'), move),
      h('div', { class: 'col-sm-4' }, h('label', { class: 'form-label small mb-1' }, 'Price above'), above),
      h('div', { class: 'col-sm-4' }, h('label', { class: 'form-label small mb-1' }, 'Price below'), below)),
    h('div', { class: 'mt-2 d-flex align-items-center' }, h('button', { class: 'btn btn-sm btn-dark' }, 'Save alerts'), status),
    h('div', { class: 'byline mt-2' }, 'You’ll also get a pop-up when a new headline mentions this company. Alerts fire once per trading day and run in this browser tab. Leave a field empty to turn that alert off.'));
}

function notifySwitch(id) {
  const supported = 'Notification' in window;
  return h('div', { class: 'form-check form-switch mb-0' },
    h('input', { class: 'form-check-input', type: 'checkbox', id, disabled: !supported, checked: desktopOn(), onchange: async (e) => {
      if (e.target.checked && Notification.permission !== 'granted') {
        if ((await Notification.requestPermission()) !== 'granted') { e.target.checked = false; return; }
      }
      store.set('watch.notify', e.target.checked ? '1' : '0');
      if (e.target.checked) new Notification('Cyber Intel Hub', { body: 'Desktop notifications are on for your watchlists.' });
    } }),
    h('label', { class: 'form-check-label small', for: id }, supported ? 'Desktop notifications (pop-ups also appear in the page)' : 'Desktop notifications aren’t supported in this browser. In-page pop-ups still work.'));
}

function marketsPage() {
  const view = h('div', {}, spinner('Loading market data…'));
  getMarkets().then((m) => {
    if (!m) return view.replaceChildren(h('div', { class: 'alert alert-warning' }, `Market data is unavailable right now. ${marketsCache.error || ''}`));
    const group = (g) => m.companies.filter((c) => c.group === g);
    const all = m.companies.filter((c) => c.quote?.changePct != null);
    const avg = (g) => { const l = group(g).filter((c) => c.quote?.changePct != null); return l.length ? l.reduce((s, c) => s + c.quote.changePct, 0) / l.length : null; };
    const movers = [...all].sort((a, b) => Math.abs(b.quote.changePct) - Math.abs(a.quote.changePct)).slice(0, 5);
    const labs = m.privateLabs.map((l) => ({ ...l, news: companyNews(l) }));
    const asOf = all[0]?.quote.asOf;
    view.replaceChildren(
      h('div', { class: 'row g-3 mb-4' },
        [['AI companies', avg('ai')], ['Cybersecurity companies', avg('security')]].map(([label, v]) => h('div', { class: 'col-sm-6 col-lg-3' },
          h('div', { class: 'border rounded p-3 h-100' }, h('div', { class: 'byline' }, `${label}, avg. day change`), h('div', { class: `fs-3 fw-bold mono ${chgClass(v)}` }, chg(v))))),
        h('div', { class: 'col-lg-6' }, h('div', { class: 'border rounded p-3 h-100' }, h('div', { class: 'byline mb-1' }, 'Biggest moves'),
          h('div', { class: 'd-flex flex-wrap gap-2' }, movers.map((c) => h('button', { type: 'button', class: 'btn btn-sm btn-outline-secondary mono', onclick: () => openStock(c) }, `${c.symbol} `, h('span', { class: chgClass(c.quote.changePct) }, chg(c.quote.changePct)))))))),
      h('section', { class: 'mb-5 following-box' },
        sectionHead(`Following · ${mk.watch.size}`),
        h('div', { class: 'd-flex flex-wrap gap-3 align-items-center mb-3 small' },
          notifySwitch('mkNotify'),
          h('label', { class: 'd-flex align-items-center gap-2' }, 'Default alert: day move ≥',
            h('select', { class: 'form-select form-select-sm w-auto', onchange: (e) => { mk.defaultMove = Number(e.target.value); saveMk(); render(false); } },
              [2, 3, 5, 7, 10].map((v) => { const o = h('option', { value: v }, `${v}%`); if (v === mk.defaultMove) o.selected = true; return o; })))),
        mk.watch.size
          ? h('div', { class: 'row g-3' }, m.companies.filter((c) => mk.watch.has(c.symbol)).map(stockCard))
          : h('p', { class: 'small text-body-secondary mb-0' }, icon('star'), ' Click the star on any company to follow it. You’ll get a pop-up when it moves more than your threshold, crosses a price you set, or makes headlines.')),
      sectionHead('AI companies'),
      h('div', { class: 'row g-3 mb-5' }, group('ai').map(stockCard)),
      sectionHead('Cybersecurity companies'),
      h('div', { class: 'row g-3 mb-5' }, group('security').map(stockCard)),
      sectionHead('Private AI labs (not listed)'),
      h('p', { class: 'small text-body-secondary' }, 'These companies have no public share price. Here is what your feed says about them.'),
      h('div', { class: 'row g-3 mb-4' }, labs.map((l) => h('div', { class: 'col-sm-6 col-lg-3' },
        h('div', { class: 'stock-card h-100' }, h('div', { class: 'fw-bold' }, l.name), h('div', { class: 'byline mb-2' }, `${l.news.length} stories in feed`),
          l.news.slice(0, 2).map((i) => h('div', { class: 'small stock-headline mb-1', role: 'button', onclick: () => openItem(i) }, i.title)))))),
      h('p', { class: 'byline' }, `Prices as of ${asOf ? new Date(asOf).toLocaleString() : '–'} · Source: ${m.provider} · Delayed data, for information only. Not investment advice.`));
  });
  return h('div', {},
    h('header', { class: 'mb-4' }, h('h1', { class: 'serif fw-bold display-6 mb-1' }, 'Markets'),
      h('p', { class: 'text-body-secondary mb-0' }, 'Share prices of listed AI and cybersecurity companies, next to what the news says about them.')),
    view);
}

function marketsSidebox() {
  const box = h('div', { class: 'sidebox mb-4' }, h('h3', {}, icon('graph-up'), ' Markets'), h('div', { class: 'byline' }, 'Loading…'));
  getMarkets().then((m) => {
    if (!m) return box.remove();
    const syms = [...new Set([...mk.watch, 'NVDA', 'MSFT', 'GOOGL', 'CRWD', 'PANW', 'FTNT'])].slice(0, Math.max(6, mk.watch.size));
    const pick = syms.map((s) => m.companies.find((c) => c.symbol === s)).filter((c) => c?.quote);
    box.replaceChildren(h('h3', {}, icon('graph-up'), ' Markets'),
      h('div', { class: 'rule-list' }, pick.map((c) => h('div', { class: 'd-flex align-items-center gap-2 py-2 story', onclick: () => openStock(c) },
        h('span', { class: 'mono fw-semibold', style: 'width:3.9rem' }, isFollowed(c.symbol) ? icon('star-fill', 'text-warning small me-1') : null, c.symbol),
        h('span', { class: 'flex-grow-1' }, sparkline(c.quote.history.slice(-22), { w: 90, h: 22 })),
        h('span', { class: 'mono small text-end', style: 'width:4.8rem' }, money(c.quote.price, c.quote.currency)),
        h('span', { class: `mono small text-end ${chgClass(c.quote.changePct)}`, style: 'width:4.2rem' }, chg(c.quote.changePct))))),
      h('a', { href: '#/markets', class: 'small fw-semibold text-decoration-none d-inline-block mt-2' }, 'All AI & security stocks ', icon('chevron-right')),
      h('div', { class: 'byline mt-1' }, 'Delayed · not investment advice'));
  });
  return box;
}

// ---------- Privacy ----------
function storedKeys() {
  try { return Object.keys(localStorage).sort(); } catch { return []; }
}
function privacyPage() {
  const keys = storedKeys();
  const explain = { theme: 'Your theme choice', 'watch.terms': 'Your watchlist terms', 'watch.seen': 'Which watchlist matches you were already notified about', 'watch.notify': 'Whether desktop notifications are on', 'prompt.role': 'Prompt builder role', 'prompt.stack': 'Prompt builder environment text', 'notice.ok': 'That you closed the cookie & data notice', 'markets.watch': 'Companies you follow', 'markets.alerts': 'Your price alert rules', 'markets.defaultMove': 'Your default day-move alert', 'markets.fired': 'Which market alerts already fired (kept 7 days)', 'markets.seenNews': 'Company headlines you were already alerted about' };
  const out = h('div');
  const draw = () => {
    const k = storedKeys();
    out.replaceChildren(k.length
      ? h('table', { class: 'table table-sm table-news' }, h('thead', {}, h('tr', {}, h('th', {}, 'Key'), h('th', {}, 'What it is'))),
        h('tbody', {}, k.map((key) => h('tr', {}, h('td', { class: 'mono' }, key), h('td', { class: 'small' }, explain[key] || (key.startsWith('view.') ? 'Newspaper/Analyst layout choice' : 'App setting'))))))
      : h('div', { class: 'alert alert-success py-2' }, icon('check-circle'), ' Nothing is stored in this browser.'));
  };
  draw();
  const Y = (t) => h('li', { class: 'mb-2' }, icon('check-lg', 'text-success me-2'), t);
  return h('div', { class: 'row g-4' },
    h('div', { class: 'col-lg-8' },
      h('h1', { class: 'serif fw-bold display-6 mb-1' }, 'Privacy'),
      h('p', { class: 'lead text-body-secondary' }, 'We collect nothing about you. No cookies, no tracking, no analytics, no accounts.'),
      sectionHead('What we don’t do'),
      h('ul', { class: 'list-unstyled' },
        Y('No cookies. The server never sets one, so there is nothing to consent to. The notice at the bottom of the page is information only.'),
        Y('No analytics, tracking pixels, fingerprinting, or third-party scripts. Every script, font and stylesheet is served from this site.'),
        Y('No access logs. The server does not record your IP address, browser, or which pages you read.'),
        Y('Publishers never see you. Article images and logos are fetched by our server and passed through, so your browser never connects to them. A strict security policy blocks every outside connection.'),
        Y('Outbound links send no referrer, so the site you click to doesn’t learn you came from here.'),
        Y('Ads are plain images and links chosen by us. No ad network, no profiling, no impression or click tracking.'),
        Y('Opted out of browser ad-targeting features (Topics API, FLEDGE / Protected Audience, Attribution Reporting).'),
        Y('CVE, EPSS, OSV and GitHub lookups are made by our server. Your IP is never forwarded to those services.')),
      sectionHead('How this site gets its content'),
      h('p', { class: 'small text-body-secondary' }, 'Everything you see is collected by our server, never by your browser. Your browser only ever talks to this site.'),
      h('div', { class: 'flow my-3' },
        h('div', { class: 'flow-box' }, h('div', { class: 'kicker mb-1' }, '1 · Public sources'),
          h('div', { class: 'small' }, '24 publishers’ public RSS feeds, plus CISA KEV, NIST NVD, FIRST EPSS, OSV.dev, GitHub Advisories and GitHub PoC search.')),
        h('div', { class: 'flow-arrow' }, icon('arrow-right')),
        h('div', { class: 'flow-box flow-us' }, h('div', { class: 'kicker mb-1' }, '2 · Our server'),
          h('div', { class: 'small' }, 'Fetches feeds every 30 minutes, removes duplicates, groups related stories, adds tags. Images and logos are fetched and cached here too.')),
        h('div', { class: 'flow-arrow' }, icon('arrow-right')),
        h('div', { class: 'flow-box' }, h('div', { class: 'kicker mb-1' }, '3 · Your browser'),
          h('div', { class: 'small' }, 'Loads pages, scripts, fonts and images from this site only. No outside requests, no cookies, nothing sent back about you.'))),
      h('ul', { class: 'small text-body-secondary' },
        h('li', {}, h('strong', {}, 'Content: '), 'we show headlines, short summaries and images as published in each feed, always credited and linked to the original article. We don’t copy full articles.'),
        h('li', {}, h('strong', {}, 'Assets: '), 'Bootstrap, icons and fonts are bundled with this site, not loaded from a CDN.'),
        h('li', {}, h('strong', {}, 'Tags & groupings: '), 'attack type, exploit status and story clusters are computed automatically by keyword rules on our server, not by tracking readers.'),
        h('li', {}, h('strong', {}, 'Clicking a link: '), 'only then do you leave this site and visit the publisher directly, with no referrer sent.')),
      sectionHead('What stays on your device'),
      h('p', { class: 'small text-body-secondary' }, 'A few settings you choose (theme, watchlist, layout, prompt-builder details) are saved in your browser’s local storage so the site remembers them. They never leave your device: nothing is sent to our server or anyone else. You can delete them at any time.'),
      out,
      h('button', { type: 'button', class: 'btn btn-outline-danger btn-sm', onclick: () => {
        try { localStorage.clear(); } catch {}
        setWatch([]); draw(); location.reload();
      } }, icon('trash'), ' Delete everything stored in this browser'),
      h('p', { class: 'small text-body-secondary mt-4' }, 'Desktop notifications, if you turn them on, are generated in your browser from data already on the page. No push service is involved.')),
    h('aside', { class: 'col-lg-4 col-rule ps-lg-4' },
      h('div', { class: 'sidebox' }, h('h3', {}, icon('shield-check'), ' At a glance'),
        h('dl', { class: 'row small mb-0' },
          ...[['Cookies', 'None'], ['Analytics', 'None'], ['IP logging', 'None'], ['Third-party requests', 'Blocked'], ['Accounts', 'None'], ['Data sold / shared', 'Nothing to share'], ['Local settings', `${keys.length} key${keys.length === 1 ? '' : 's'}, on your device only`]]
            .flatMap(([a, b]) => [h('dt', { class: 'col-6 fw-normal text-body-secondary' }, a), h('dd', { class: 'col-6 fw-semibold' }, b)])))));
}

// ---------- Advertise ----------
function advertisePage() {
  const slots = state.data.ads?.slotInfo || {};
  const contact = state.data.ads?.contact || state.data.contact;
  return h('div', {},
    h('h1', { class: 'serif fw-bold display-6 mb-1' }, 'Advertise'),
    h('p', { class: 'lead text-body-secondary' }, 'Reach security engineers, analysts and leaders with clearly labeled, privacy-respecting sponsorships.'),
    h('div', { class: 'row g-4' },
      h('div', { class: 'col-lg-7' },
        sectionHead('Ad placements'),
        h('div', { class: 'row g-3' }, Object.entries(slots).map(([k, v]) => h('div', { class: 'col-sm-6' },
          h('div', { class: 'border rounded p-3 h-100' }, h('div', { class: 'kicker mb-1' }, v.label), h('div', { class: 'small mb-1' }, v.where), h('div', { class: 'mono small text-body-secondary' }, v.size))))),
        h('p', { class: 'mt-3' }, h('a', { href: '/?adpreview#/', class: 'btn btn-dark btn-sm' }, icon('eye'), ' Preview all ad slots on the site')),
        sectionHead('Our rules'),
        h('ul', { class: 'small' },
          h('li', {}, 'Every ad is labeled “Sponsored” with the sponsor’s name.'),
          h('li', {}, 'Static image + text + link only. No scripts, no third-party tags, no tracking pixels, no retargeting.'),
          h('li', {}, 'We don’t report impressions or clicks per user because we don’t collect them. Use your own UTM parameters on the landing page to measure results.'),
          h('li', {}, 'Security-relevant products and services only. No malware, “hacking services”, or misleading claims.'))),
      h('aside', { class: 'col-lg-5 col-rule ps-lg-4' },
        h('div', { class: 'sidebox' }, h('h3', {}, 'Get in touch'),
          contact ? h('a', { href: `mailto:${contact}?subject=Sponsorship%20on%20Cyber%20Intel%20Hub`, class: 'btn btn-outline-dark' }, icon('envelope'), ` ${contact}`)
            : h('p', { class: 'small text-body-secondary' }, 'Set "contact" in ads.json (or CONTACT_EMAIL) to show an address here.')),
        h('div', { class: 'sidebox mt-4' }, h('h3', {}, 'For the site owner'),
          h('p', { class: 'small text-body-secondary mb-1' }, 'Copy ads.example.json to ads.json and add ads to any slot. Images go in public/ads/ or can be https URLs (fetched through the privacy proxy). Changes are picked up within a minute, no restart needed.')))));
}

// ---------- Sources ----------
function sourcesPage() {
  const { feedStatus, items } = state.data;
  const layerOf = Object.fromEntries(items.map((i) => [i.source, i.layer]));
  return h('div', {},
    h('h1', { class: 'serif fw-bold display-6 mb-4' }, 'Sources'),
    h('div', { class: 'row g-4' },
      h('div', { class: 'col-lg-7' }, sectionHead('Feed health'),
        h('table', { class: 'table table-news align-middle' }, h('thead', {}, h('tr', {}, ['Source', 'Section', 'Status', 'Items'].map((t) => h('th', {}, t)))),
          h('tbody', {}, Object.entries(feedStatus).sort().map(([name, s]) => h('tr', {},
            h('td', { class: 'fw-semibold' }, name), h('td', {}, (LAYER[layerOf[name]] || {}).label || ''),
            h('td', {}, s.ok ? h('span', { class: 'badge text-bg-success' }, 'OK') : h('span', { class: 'badge text-bg-danger', title: s.error }, 'Failed')),
            h('td', {}, s.count ?? 0)))))),
      h('div', { class: 'col-lg-5' }, sectionHead('How stories are tagged'),
        h('ul', { class: 'small text-body-secondary ps-3' },
          h('li', { class: 'mb-2' }, h('span', { class: 'badge tag tag-active' }, 'Actively exploited'), ' CVE is in CISA KEV, or the text says exploited in the wild / zero-day.'),
          h('li', { class: 'mb-2' }, h('span', { class: 'badge tag tag-poc' }, 'PoC'), ' Exploit-DB entry, or proof-of-concept / public exploit mentioned.'),
          h('li', { class: 'mb-2' }, h('span', { class: 'badge tag text-bg-secondary' }, 'Disclosed'), ' References a CVE without evidence of exploitation.'),
          h('li', { class: 'mb-2' }, 'Attack types and MITRE ATT&CK / ATLAS hints are keyword heuristics (lib/enrich.js).'),
          h('li', {}, 'Feed content is untrusted: rendered as plain text, links open with noopener, and no referrer is sent.')))));
}

// ---------- Article & CVE modal ----------
// ---------- Modal building blocks ----------
function showModal(content) {
  const wrapped = content.classList?.contains('m-wrap') ? content : h('div', { class: 'm-wrap' }, h('div', { class: 'm-body m-plain' }, content));
  $('#drawerBody').replaceChildren(wrapped);
  const d = $('#drawer');
  if (!d.open) d.showModal();
  d.scrollTop = 0;
}
const fmtFull = (iso) => (iso ? new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '');
function mHead({ kicker: k, badges = [], title, titleClass = '', subtitle, meta = [] }) {
  return h('header', { class: 'm-head' },
    (k || badges.length) && h('div', { class: 'd-flex flex-wrap align-items-center gap-2 mb-2' }, k && h('span', { class: 'kicker' }, k), badges),
    h('h2', { class: `m-title ${titleClass}` }, title),
    subtitle && h('p', { class: 'm-subtitle' }, subtitle),
    meta.filter(Boolean).length > 0 && h('div', { class: 'm-meta' }, meta.filter(Boolean).flatMap((x, n) => (n ? [h('span', { class: 'm-dot', 'aria-hidden': 'true' }, '·'), x] : [x]))));
}
const mSection = (title, ic, ...content) => h('section', { class: 'm-section' }, h('h3', { class: 'm-section-h' }, ic && icon(ic), title), content);
// Fact tiles: [label, value, sub?, wide?]; empty values are skipped
function factGrid(list) {
  const items = list.filter((f) => f && f[1] != null && f[1] !== '' && !(Array.isArray(f[1]) && !f[1].length));
  return items.length ? h('div', { class: 'facts' }, items.map(([label, value, sub, wide]) =>
    h('div', { class: `fact ${wide ? 'wide' : ''}` }, h('div', { class: 'fact-label' }, label), h('div', { class: 'fact-value' }, value), sub && h('div', { class: 'fact-sub' }, sub)))) : null;
}
const mFoot = (...actions) => h('footer', { class: 'm-foot' }, actions);
function clampText(text, cls = '') {
  const p = h('p', { class: `clamp-3 ${cls}` }, text);
  const more = h('button', { type: 'button', class: 'btn btn-link btn-sm p-0 small', onclick: () => { p.classList.toggle('clamp-3'); more.textContent = p.classList.contains('clamp-3') ? 'Show more' : 'Show less'; } }, 'Show more');
  return text.length > 220 ? [p, more] : p;
}
const withEllipsis = (t) => (t && !/[.!?…)"'”’\]]$/.test(t.trim()) ? `${t.trim()}…` : t);
const detailsBlock = (title, ic, open, ...content) => h('details', { class: 'm-details', open: open || null },
  h('summary', {}, h('span', {}, icon(ic), ' ', title), icon('chevron-down', 'm-chev')), h('div', { class: 'm-details-body' }, content));

const spinner = (t) => h('div', { class: 'text-center text-body-secondary py-4' }, h('div', { class: 'spinner-border spinner-border-sm me-2' }), t);

function techLink(t) {
  const href = t.startsWith('AML.') ? `https://atlas.mitre.org/techniques/${t}` : `https://attack.mitre.org/techniques/${t.replace('.', '/')}/`;
  return ext(href, t, 'badge tag text-bg-light border mono me-1 text-decoration-none');
}

function openItem(i) {
  const c = clusterOf(i);
  const ex = EXPLOIT[i.exploit];
  const e = maxEpss(i);
  const tagBadges = [
    ex && i.exploit !== 'none' && h('span', { class: `badge tag ${ex[1]}` }, i.exploit === 'active' ? h('span', {}, icon('fire'), ' Actively exploited') : ex[0]),
    i.isAi && h('span', { class: 'badge tag tag-ai' }, 'AI'),
    watchHits(i).length > 0 && h('span', { class: 'badge tag watch-tag' }, icon('star-fill'), ` ${watchHits(i).join(', ')}`),
  ].filter(Boolean);
  const kick = i.categories[0] || (i.isAi ? 'AI Security' : (LAYER[i.layer] || LAYER.news).label);
  showModal(h('article', { class: 'm-wrap' },
    mHead({
      kicker: kick, badges: tagBadges, title: i.title,
      meta: [
        h('span', { class: 'd-inline-flex align-items-center gap-1 fw-semibold text-body' }, favicon(i.source, 16), i.source),
        (LAYER[i.layer] || {}).label,
        i.date ? h('time', { datetime: i.date, title: fmtFull(i.date) }, `${ago(i.date)} · ${fmtFull(i.date)}`) : 'undated',
        coverageBadge(i),
      ],
    }),
    h('div', { class: 'm-body' },
      i.image && h('figure', { class: 'm-figure' }, h('img', { src: imgSrc(i.image), alt: '', loading: 'eager', onerror: (ev) => ev.target.parentElement.remove() }), h('figcaption', {}, `Image: ${i.source}`)),
      h('div', { class: 'm-summary' },
        h('div', { class: 'm-summary-label' }, icon('quote'), ` From ${i.source}`),
        h('p', {}, withEllipsis(i.summary) || 'The feed didn’t include a summary for this story.')),
      mSection('Threat context', 'shield-lock',
        factGrid([
          ['Exploit status', ex && i.exploit !== 'none' ? h('span', { class: `badge tag ${ex[1]}` }, ex[0]) : null],
          ['Attack type', i.categories.join(', ') || null],
          ['Target', i.targets.join(', ') || null],
          ['EPSS', e ? h('span', { class: e >= 0.5 ? 'sev-CRITICAL' : e >= 0.1 ? 'sev-HIGH' : '' }, pctStr(e)) : null, e ? 'chance of exploitation in 30 days' : null],
          ['Package', i.advisory ? h('span', { class: 'mono small' }, i.advisory.pkg) : null, i.advisory ? `affected ${i.advisory.range} · ${i.advisory.patched ? `fixed in ${i.advisory.patched}` : 'no patch yet'}` : null],
          ['CVEs', i.cves.length ? h('div', { class: 'd-flex flex-wrap gap-1' }, i.cves.map((cv) => cveTag(cv, i.kevCves.includes(cv)))) : null, null, i.cves.length > 2],
          ['MITRE techniques', i.techniques.length ? h('div', { class: 'd-flex flex-wrap gap-1' }, i.techniques.map(techLink)) : null],
        ]) || h('p', { class: 'small text-body-secondary mb-0' }, 'No exploit indicators, CVEs or attack techniques were detected in this story.'),
        h('div', { class: 'byline mt-2' }, icon('info-circle'), ' Tags are assigned automatically by keyword rules and may be wrong.')),
      c && mSection(`Full coverage · ${c.members.length} articles from ${c.sources.length} sources`, 'collection', coverageList(i, { limit: 4, heading: false })),
      mSection('Ask AI about this story', 'magic', promptButtons({ kind: 'story', storyId: i.id }, i.isAi))),
    mFoot(
      ext(i.link, [favicon(i.source, 16), ` Read on ${i.source} `, icon('box-arrow-up-right')], 'btn btn-dark d-inline-flex align-items-center gap-1'),
      h('a', { href: storyUrl(i), class: 'btn btn-outline-secondary', title: 'Permanent page for this story' }, icon('link-45deg'), h('span', { class: 'd-none d-sm-inline' }, ' Story page')),
      copyLinkBtn(location.origin + storyUrl(i)))));
}

// "Prompt it" quick actions shown in article / CVE modals
function promptButtons(ctx, isAi = false) {
  const picks = ['explain', 'exposure', 'detect', 'mitigate', isAi ? 'llmtm' : 'exec'].map((id) => TEMPLATES.find((t) => t.id === id));
  return h('div', {},
    h('div', { class: 'ai-chips', role: 'group', 'aria-label': 'Generate a prompt' }, picks.map((t) => h('button', {
      type: 'button', class: 'ai-chip', title: t.desc,
      onclick: () => {
        Object.assign(state.prompt, ctx, { template: t.id, cveData: ctx.kind === 'cve' ? ctx.cveData : state.prompt.cveData });
        $('#drawer').close();
        location.hash = '#/prompts';
      },
    }, icon(t.icon), ` ${t.title}`))),
    h('div', { class: 'byline mt-2' }, 'Builds a ready-to-paste prompt for Claude, ChatGPT or Gemini. Nothing is sent anywhere.'));
}

async function openCve(cve) {
  showModal(spinner(`Looking up ${cve}…`));
  showModal(await cveDetail(cve, true));
}

async function cveDetail(cve, big) {
  const r = await fetch(`/api/cve/${encodeURIComponent(cve)}`).then((x) => x.json()).catch((e) => ({ error: e.message }));
  if (r.error) return h('div', { class: 'alert alert-danger m-3' }, r.error);
  const n = r.nvd && !r.nvd.error ? r.nvd : null, k = r.kev;
  const sevCls = n?.cvss ? `sev-${n.cvss.severity}` : '';
  const body = h('div', { class: 'm-body' },
    factGrid([
      ['CVSS', n?.cvss ? h('span', { class: sevCls }, `${n.cvss.score} ${n.cvss.severity}`) : null, n?.cvss ? `v${n.cvss.version} · severity, not risk` : null],
      ['EPSS', r.epss ? h('span', { class: r.epss.score >= 0.5 ? 'sev-CRITICAL' : r.epss.score >= 0.1 ? 'sev-HIGH' : '' }, pctStr(r.epss.score)) : null, r.epss ? `${Math.round(r.epss.pct * 100)}th percentile · next 30 days` : null],
      ['CISA KEV', k ? h('span', { class: 'sev-CRITICAL' }, icon('fire'), ' Exploited') : h('span', { class: 'text-body-secondary' }, 'Not listed'), k ? `added ${k.added} · due ${k.due}` : 'no confirmed exploitation'],
      ['Published', n?.published ? new Date(n.published).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : null, n?.status ? `NVD: ${n.status}` : null],
      ['Weakness', n?.cwes?.length ? n.cwes.join(', ') : null],
      ['PoC repos', r.pocs?.length ? h('span', { class: 'sev-HIGH' }, icon('github'), ` ${r.pocs.length}`) : null, r.pocs?.length ? 'unverified, see below' : null],
    ]),
    r.nvd?.error && h('div', { class: 'alert alert-warning py-2 small mt-3 mb-0' }, `NVD lookup failed: ${r.nvd.error}`),
    !r.nvd && h('p', { class: 'text-body-secondary mt-3 mb-0' }, 'Not published in NVD yet (the record may still be reserved).'),
    n?.description && mSection('Description', 'file-text', h('p', { class: 'm-text mb-2' }, n.description),
      n.cvss?.vector && h('div', { class: 'byline' }, 'Vector ', h('code', { class: 'user-select-all' }, n.cvss.vector))),
    k && h('div', { class: 'callout mt-3' }, h('div', { class: 'fw-semibold small mb-1' }, icon('exclamation-octagon'), ' Required action (CISA)'), clampText(k.action, 'small mb-1')),
    r.timeline?.length > 0 && mSection('Timeline', 'clock-history', timelineView(r.timeline)),
    (r.pocs?.length || r.mentions.length || n?.references?.length) ? mSection('Details', 'list-ul',
      r.mentions.length > 0 && detailsBlock(`In the news · ${r.mentions.length}`, 'newspaper', true,
        h('ul', { class: 'list-unstyled rule-list mb-0' }, r.mentions.slice(0, 15).map((m) => h('li', { class: 'py-2 d-flex gap-2' }, favicon(m.source, 16),
          h('div', {}, ext(m.link, m.title, 'fw-semibold text-decoration-none small'), h('div', { class: 'byline' }, `${m.source} · ${ago(m.date)}`)))))),
      r.pocs?.length > 0 && detailsBlock(`Public PoC repositories · ${r.pocs.length}`, 'github', false,
        h('div', { class: 'alert alert-danger py-2 small' }, icon('exclamation-triangle'), ' Unverified. Fake PoCs containing malware are common on GitHub. Never run them on your machine; read the code and use an isolated VM only.'),
        h('ul', { class: 'list-unstyled rule-list mb-0' }, r.pocs.slice(0, 10).map((p) => h('li', { class: 'py-2' },
          h('div', { class: 'd-flex justify-content-between gap-2' }, ext(p.url, p.repo, 'fw-semibold small text-decoration-none mono'), h('span', { class: 'byline text-nowrap' }, `★${p.stars} · ${ago(p.created)}`)),
          p.desc && h('div', { class: 'byline' }, p.desc))))),
      n?.references?.length > 0 && detailsBlock(`References · ${n.references.length}`, 'link-45deg', false,
        h('ul', { class: 'list-unstyled rule-list mb-0 refs' }, n.references.map((ref) => h('li', { class: 'py-1' }, ext(ref.url),
          ref.tags.length > 0 && h('div', { class: 'd-flex flex-wrap gap-1 mt-1' }, ref.tags.map((t) => h('span', { class: `badge tag ${t === 'Exploit' ? 'tag-poc' : 'text-bg-light border'}` }, t)))))))) : null,
    mSection('Ask AI about this CVE', 'magic', promptButtons({ kind: 'cve', cve: r.cve, cveData: r })),
    h('div', { class: 'd-flex flex-wrap gap-3 small mt-3' },
      ext(`https://www.cve.org/CVERecord?id=${r.cve}`, ['CVE.org ', icon('box-arrow-up-right')]),
      ext(`https://www.exploit-db.com/search?cve=${r.cve.slice(4)}`, ['Exploit-DB ', icon('box-arrow-up-right')]),
      ext(`https://github.com/search?q=${r.cve}&type=repositories`, ['GitHub search ', icon('box-arrow-up-right')])));
  return h('div', { class: `m-wrap ${big ? '' : 'm-inline'}` },
    mHead({
      kicker: k ? 'Actively exploited · CISA KEV' : 'Vulnerability', title: r.cve, titleClass: 'mono',
      subtitle: k ? `${k.vendor} ${k.product}: ${k.name}` : null,
      badges: [k?.ransomware && h('span', { class: 'badge tag tag-active' }, 'Known ransomware use')].filter(Boolean),
    }),
    body,
    mFoot(
      ext(`https://nvd.nist.gov/vuln/detail/${r.cve}`, ['View on NVD ', icon('box-arrow-up-right')], 'btn btn-dark'),
      h('a', { href: `/cve/${r.cve}`, class: 'btn btn-outline-secondary' }, icon('link-45deg'), h('span', { class: 'd-none d-sm-inline' }, ' CVE page')),
      copyLinkBtn(`${location.origin}/cve/${r.cve}`)));
}

const TL = { disclosed: ['megaphone', 'secondary'], news: ['newspaper', 'secondary'], poc: ['code-slash', 'warning'], active: ['fire', 'danger'], due: ['calendar-check', 'secondary'] };
function timelineView(events) {
  return h('ol', { class: 'timeline' }, events.map((e) => h('li', { class: `tl-${e.type}` },
    h('span', { class: `tl-dot text-bg-${TL[e.type]?.[1] || 'secondary'}` }, icon(TL[e.type]?.[0] || 'circle')),
    h('div', {}, h('div', { class: 'byline' }, new Date(e.date).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })),
      h('div', { class: 'small fw-semibold' }, e.link ? ext(e.link, e.label) : e.label)))));
}

function pocSidebox(n = 8) {
  const pocs = state.data.pocs || [];
  if (!pocs.length) return null;
  return h('div', { class: 'sidebox mb-4' },
    h('h3', {}, icon('github'), ' New PoCs on GitHub'),
    h('div', { class: 'byline mb-2' }, icon('exclamation-triangle', 'text-danger'), ' Unverified. Fake PoCs with malware are common. Read the code and only run it in an isolated VM.'),
    h('div', { class: 'rule-list' }, pocs.slice(0, n).map((p) => h('div', { class: 'py-2' },
      h('div', { class: 'd-flex justify-content-between align-items-center gap-2' },
        h('span', { class: 'mono fw-semibold cve-link', role: 'button', onclick: () => openCve(p.cve) }, p.cve), epssBadge(p.cve)),
      h('div', { class: 'small' }, ext(p.url, p.repo, 'text-decoration-none')),
      h('div', { class: 'byline' }, `★${p.stars} · ${ago(p.created)}`, p.desc && ` · ${p.desc.slice(0, 80)}`)))));
}

function watchSidebox() {
  if (!state.watch.length) {
    return h('div', { class: 'sidebox mb-4' }, h('h3', {}, icon('star'), ' Your Watchlist'),
      h('p', { class: 'small text-body-secondary mb-2' }, 'Track the vendors and products you use, like fortinet, next.js or okta. Matching stories are highlighted, and you can get notifications.'),
      h('a', { href: '#/watchlist', class: 'btn btn-sm btn-dark' }, icon('plus'), ' Set up watchlist'));
  }
  const hits = collapse(state.data.items.filter((i) => daysOld(i.date) <= 7 && watchHits(i).length)).slice(0, 5);
  const kevHit = state.data.kev.filter((k) => daysOld(k.added) <= 30 && kevHits(k).length);
  return h('div', { class: 'sidebox mb-4 watch-box' }, h('h3', {}, icon('star-fill', 'text-warning'), ' Your Watchlist'),
    kevHit.length > 0 && h('div', { class: 'alert alert-danger py-2 small mb-2', role: 'button', onclick: () => (location.hash = '#/watchlist') }, icon('shield-exclamation'), ` ${kevHit.length} of your products added to CISA KEV in the last 30 days`),
    hits.length
      ? h('div', { class: 'rule-list' }, hits.map((i) => h('div', { class: 'story py-2', onclick: open(i) }, h('div', { class: 'headline', style: 'font-size:.95rem' }, i.title), byline(i))))
      : h('p', { class: 'small text-body-secondary' }, `No matches this week for ${state.watch.join(', ')}.`),
    h('a', { href: '#/watchlist', class: 'small fw-semibold text-decoration-none' }, 'Open watchlist ', icon('chevron-right')));
}

// ---------- Watchlist page ----------
function watchPage() {
  const { items, kev } = state.data;
  const chips = h('div', { class: 'd-flex flex-wrap gap-2 mb-2' });
  const drawChips = () => chips.replaceChildren(...(state.watch.length ? state.watch.map((t) => h('span', { class: 'badge rounded-pill text-bg-dark fs-6 fw-normal d-inline-flex align-items-center gap-1' }, t,
    h('button', { type: 'button', class: 'btn-close btn-close-white ms-1', style: 'font-size:.6rem', 'aria-label': `Remove ${t}`, onclick: () => { setWatch(state.watch.filter((x) => x !== t)); render(false); } }))) : [h('span', { class: 'text-body-secondary small' }, 'No terms yet.')]));
  drawChips();
  const input = h('input', { class: 'form-control', placeholder: 'Add vendors, products, packages or CVEs, separated by commas', 'aria-label': 'Add watch terms' });
  const form = h('form', { class: 'input-group mb-3', onsubmit: (e) => { e.preventDefault(); setWatch([...state.watch, ...parseTerms(input.value)]); render(false); } },
    input, h('button', { class: 'btn btn-dark' }, icon('plus'), ' Add'));

  // Suggestions: most frequent KEV vendors (last 2 years) not already watched
  const vc = {};
  kev.filter((k) => daysOld(k.added) <= 730).forEach((k) => (vc[k.vendor.toLowerCase()] = (vc[k.vendor.toLowerCase()] || 0) + 1));
  const sugg = Object.entries(vc).sort((a, b) => b[1] - a[1]).map(([v]) => v).filter((v) => !state.watch.includes(v)).slice(0, 14);

  const notif = 'Notification' in window ? Notification.permission : 'unsupported';
  const notifOn = store.get('watch.notify', '0') === '1' && notif === 'granted';
  const notifCtl = notif === 'unsupported'
    ? h('div', { class: 'small text-body-secondary' }, 'This browser does not support notifications.')
    : h('div', { class: 'form-check form-switch' },
      h('input', { class: 'form-check-input', type: 'checkbox', id: 'notifSw', checked: notifOn, onchange: async (e) => {
        if (e.target.checked && Notification.permission !== 'granted') {
          const p = await Notification.requestPermission();
          if (p !== 'granted') { e.target.checked = false; return; }
        }
        store.set('watch.notify', e.target.checked ? '1' : '0');
        if (e.target.checked) { markSeen(); new Notification('Cyber Intel Hub', { body: 'Watchlist notifications are on. You’ll be notified about new matches while this tab is open.' }); }
      } }),
      h('label', { class: 'form-check-label', for: 'notifSw' }, 'Desktop notifications for new matches (while this tab is open)'));

  const hits = collapse(items.filter((i) => watchHits(i).length));
  const kevHit = kev.filter((k) => kevHits(k).length);

  return h('div', {},
    h('header', { class: 'mb-4' }, h('h1', { class: 'serif fw-bold display-6 mb-1' }, icon('star-fill', 'text-warning'), ' My Watchlist'),
      h('p', { class: 'text-body-secondary mb-0' }, 'Stories, advisories and CISA KEV entries that mention the technology you run. Saved in this browser.')),
    h('div', { class: 'row g-4' },
      h('div', { class: 'col-lg-8' },
        sectionHead(`Matching stories · ${hits.length}`),
        state.watch.length === 0
          ? h('div', { class: 'text-center text-body-secondary py-5' }, icon('star', 'fs-2 d-block mb-2'), 'Add a few terms on the right to start.')
          : hits.length ? h('div', { class: 'rule-list' }, hits.slice(0, 60).map(riverStory)) : h('p', { class: 'text-body-secondary' }, 'No matching stories in the current feed window.'),
        kevHit.length > 0 && h('div', { class: 'mt-5' }, sectionHead(`Your products in CISA KEV · ${kevHit.length}`),
          h('div', { class: 'table-responsive' }, h('table', { class: 'table table-hover table-news align-middle' },
            h('thead', {}, h('tr', {}, ['Added', 'CVE', 'Product', 'Vulnerability', 'EPSS'].map((t) => h('th', {}, t)))),
            h('tbody', {}, kevHit.slice(0, 50).map((k) => h('tr', { role: 'button', onclick: () => openCve(k.cve) },
              h('td', { class: 'mono' }, k.added), h('td', { class: 'mono fw-semibold' }, k.cve), h('td', {}, `${k.vendor} ${k.product}`),
              h('td', { class: 'small' }, k.name, k.ransomware && h('span', { class: 'badge tag tag-active ms-2' }, 'Ransomware')), h('td', {}, epssBadge(k.cve))))))))),
      h('aside', { class: 'col-lg-4 col-rule ps-lg-4' },
        h('div', { class: 'sidebox mb-4' }, h('h3', {}, 'Watch terms'), chips, form,
          sugg.length > 0 && [h('div', { class: 'byline mb-1' }, 'Most-exploited vendors (CISA KEV, last 2 years). Click to add:'),
            h('div', { class: 'd-flex flex-wrap gap-1' }, sugg.map((v) => h('button', { type: 'button', class: 'btn btn-sm btn-outline-secondary py-0', onclick: () => { setWatch([...state.watch, v]); render(false); } }, '+ ', v)))]),
        h('div', { class: 'sidebox mb-4' }, h('h3', {}, 'Alerts'), notifCtl,
          h('p', { class: 'small text-body-secondary mt-3 mb-0' }, 'Want alerts when the browser is closed? Start the server with ', h('code', {}, 'WATCHLIST="fortinet,okta"'), ' and ', h('code', {}, 'SLACK_WEBHOOK_URL=…'), ' to get new matches posted to Slack after each refresh.')))));
}

// Browser notifications for new watchlist matches
function markSeen() {
  const ids = state.data.items.filter((i) => watchHits(i).length).map((i) => i.id);
  store.set('watch.seen', JSON.stringify(ids.slice(-2000)));
}
function notifyNewMatches() {
  if (!state.watch.length || store.get('watch.notify', '0') !== '1' || !('Notification' in window) || Notification.permission !== 'granted') return;
  let seen;
  try { seen = new Set(JSON.parse(store.get('watch.seen', '[]'))); } catch { seen = new Set(); }
  const fresh = state.data.items.filter((i) => watchHits(i).length && !seen.has(i.id));
  if (!fresh.length) return;
  fresh.slice(0, 3).forEach((i) => {
    const n = new Notification(`★ ${watchHits(i).join(', ')}${i.exploit === 'active' ? ' · actively exploited' : ''}`, { body: `${i.title}\n${i.source}`, tag: i.id });
    n.onclick = () => { window.focus(); openItem(i); };
  });
  if (fresh.length > 3) new Notification('Cyber Intel Hub', { body: `${fresh.length - 3} more new watchlist matches` });
  markSeen();
}

// ---------- Chrome: ticker, nav, router ----------
function renderTicker() {
  const { kev, items } = state.data;
  const hot = items.filter((i) => i.exploit === 'active' && daysOld(i.date) <= 3).slice(0, 8);
  const entries = [
    ...hot.map((i) => h('a', { href: '#', onclick: open(i) }, h('strong', {}, i.source, ': '), i.title)),
    ...kev.slice(0, 10).map((k) => h('a', { href: '#', onclick: (e) => { e.preventDefault(); openCve(k.cve); } }, h('strong', { class: 'mono' }, k.cve), ` ${k.vendor} ${k.product} · added ${k.added}`)),
  ];
  $('#ticker').replaceChildren(...entries);
}

function renderFooterSources() {
  const src = state.data.sources || [];
  $('#footerSources').replaceChildren(...src.flatMap((s, idx) => [idx ? ' · ' : '', ext(s.home, s.name)]));
}

function render(scrollTop = true) {
  if (!state.data) return;
  const route = (location.hash.replace(/^#\/?/, '') || '').split('?')[0];
  if (route !== state.route) { state.route = route; state.page = 1; }
  window.navSetActive?.(SECTIONS[route] && route !== 'search' ? route : ['', 'vulns', 'markets', 'watchlist', 'prompts', 'sources', 'privacy', 'advertise'].includes(route) ? route : null);
  const view = route === '' ? frontPage() : route === 'vulns' ? vulnPage() : route === 'sources' ? sourcesPage() : route === 'prompts' ? promptsPage() : route === 'watchlist' ? watchPage() : route === 'privacy' ? privacyPage() : route === 'markets' ? marketsPage() : route === 'advertise' ? advertisePage() : SECTIONS[route] ? sectionPage(route) : frontPage();
  $('#view').replaceChildren(view);
  renderChromeAds();
  if (scrollTop) window.scrollTo({ top: 0 });
}

async function load({ quiet = false } = {}) {
  const data = await fetch('/api/state').then((r) => r.json()).catch(() => null);
  if (!data) return;
  if (!data.updatedAt) { $('#updated').textContent = 'First fetch in progress…'; setTimeout(load, 4000); return; }
  const changed = data.updatedAt !== state.data?.updatedAt;
  state.data = data;
  $('#updated').textContent = `Updated ${ago(data.updatedAt)}`;
  $('#refresh').hidden = !!data.publicMode;
  if (data.contact) $('#contact').replaceChildren(' Contact: ', h('a', { href: `mailto:${data.contact}` }, data.contact));
  updateWatchCount();
  if (!changed && quiet) return;
  renderTicker();
  renderFooterSources();
  // Background updates shouldn't wipe out forms the user is working in
  if (!quiet || !['prompts', 'vulns', 'watchlist'].includes(state.route)) render(false);
  notifyNewMatches();
  pollMarkets();
}

// ---------- Cookie & data notice (informational, nothing to consent to) ----------
function showNotice(force = false) {
  if (!force && store.get('notice.ok', '') === '1') return;
  $('#notice').hidden = false;
}
$('#noticeOk').addEventListener('click', () => { store.set('notice.ok', '1'); $('#notice').hidden = true; });
$('#noticeMore').addEventListener('click', () => { $('#notice').hidden = true; });
$('#showNotice').addEventListener('click', (e) => { e.preventDefault(); showNotice(true); });
showNotice();

// ---------- Wiring ----------
$('#today').textContent = new Date().toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
window.addEventListener('hashchange', () => render());
$('#searchForm').addEventListener('submit', (e) => { e.preventDefault(); if (location.hash !== '#/search') location.hash = '#/search'; else render(); });
// Searches started on server-rendered pages arrive as /?q=…  → move into the app, then clean the URL
{
  const sp = new URLSearchParams(location.search);
  if (sp.get('q')) { $('#q').value = sp.get('q'); sp.delete('q'); history.replaceState(null, '', `${location.pathname}${sp.toString() ? `?${sp}` : ''}#/search`); window.navOpenSearch?.(); }
}
$('#q').addEventListener('input', () => { if (SECTIONS[state.route]) render(false); });
// j/k to move between stories, Enter to open, o to open the original article
document.addEventListener('keydown', (e) => {
  const tag = document.activeElement?.tagName;
  if (['INPUT', 'SELECT', 'TEXTAREA'].includes(tag) || e.metaKey || e.ctrlKey || e.altKey || $('#drawer').open) return;
  const nodes = [...document.querySelectorAll('#view [data-nav]')];
  if (!nodes.length || !['j', 'k', 'Enter', 'o'].includes(e.key)) return;
  let idx = nodes.findIndex((n) => n.classList.contains('kb-active'));
  if (e.key === 'j' || e.key === 'k') {
    e.preventDefault();
    nodes[idx]?.classList.remove('kb-active');
    idx = e.key === 'j' ? Math.min(nodes.length - 1, idx + 1) : Math.max(0, idx < 0 ? 0 : idx - 1);
    nodes[idx].classList.add('kb-active');
    nodes[idx].scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  } else if (idx >= 0 && e.key === 'Enter') { e.preventDefault(); nodes[idx].click(); }
  else if (idx >= 0 && e.key === 'o' && nodes[idx].dataset.href) window.open(nodes[idx].dataset.href, '_blank', 'noopener,noreferrer');
});

$('#refresh').addEventListener('click', async () => {
  const b = $('#refresh'); b.disabled = true; b.replaceChildren(h('span', { class: 'spinner-border spinner-border-sm' }), ' Refreshing…');
  await fetch('/api/refresh', { method: 'POST' }).catch(() => {});
  b.disabled = false; b.replaceChildren(icon('arrow-clockwise'), ' Refresh');
  load();
});
// Themes: light (editorial) → dark (editorial) → terminal
const THEMES = { light: ['sun', 'Light'], dark: ['moon-stars', 'Dark'], terminal: ['terminal', 'Terminal'] };
const currentTheme = () => (document.documentElement.dataset.skin === 'terminal' ? 'terminal' : document.documentElement.dataset.bsTheme);
const applyTheme = (t) => {
  document.documentElement.dataset.bsTheme = t === 'light' ? 'light' : 'dark';
  if (t === 'terminal') document.documentElement.dataset.skin = 'terminal'; else delete document.documentElement.dataset.skin;
};
const syncThemeIcon = () => {
  const t = currentTheme();
  const next = { light: 'dark', dark: 'terminal', terminal: 'light' }[t];
  $('#theme').title = `Theme: ${THEMES[t][1]}. Click for ${THEMES[next][1]}`;
  $('#theme').replaceChildren(icon(THEMES[t][0]), h('span', { class: 'd-none d-sm-inline ms-1' }, THEMES[t][1]));
};
$('#theme').addEventListener('click', () => {
  const t = { light: 'dark', dark: 'terminal', terminal: 'light' }[currentTheme()];
  applyTheme(t);
  try { localStorage.setItem('theme', t); } catch {}
  syncThemeIcon();
});
document.querySelector('#drawer').addEventListener('click', (e) => { if (e.target.id === 'drawer') e.target.close(); }); // click backdrop to close
syncThemeIcon();
setInterval(() => state.data?.updatedAt && ($('#updated').textContent = `Updated ${ago(state.data.updatedAt)}`), 60e3);
setInterval(() => load({ quiet: true }), 5 * 60e3); // pick up server refreshes
setInterval(pollMarkets, 5 * 60e3);                  // market alerts for followed companies

load();
