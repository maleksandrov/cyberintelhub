// Server-rendered pages: /story/:id/:slug and /cve/:id — fast, indexable, shareable.
// All feed-derived text is untrusted: everything goes through esc().
import { storyPath, slugify } from './archive.js';
import { navHtml } from './nav.js';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const safeHref = (u) => (/^https?:\/\//i.test(u || '') ? esc(u) : '#');
const imgSrc = (u) => (!u ? '' : u.startsWith('/') ? u : `/api/img?u=${encodeURIComponent(u)}`);
const fmtDate = (iso) => (iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : '');
const fmtDateTime = (iso) => (iso ? new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' }) + ' UTC' : '');
const pct = (x) => (x >= 0.1 ? `${Math.round(x * 100)}%` : x >= 0.01 ? `${(x * 100).toFixed(1)}%` : `${(x * 100).toFixed(2)}%`);
const favicon = (source, size = 16) => `<img class="fav" src="/api/favicon?s=${encodeURIComponent(source)}" width="${size}" height="${size}" alt="" loading="lazy">`;

const EXPLOIT = { active: ['Actively exploited', 'tag-active'], poc: ['PoC available', 'tag-poc'], disclosed: ['Disclosed', 'text-bg-secondary'] };
const LAYER = { news: 'News', threat: 'Threat Intel', exploit: 'Exploits & Vulnerabilities', ai: 'AI Security', appsec: 'AppSec & Tools' };

function techLink(t) {
  const href = t.startsWith('AML.') ? `https://atlas.mitre.org/techniques/${t}` : `https://attack.mitre.org/techniques/${t.replace('.', '/')}/`;
  return `<a class="badge tag text-bg-light border mono text-decoration-none" href="${href}" target="_blank" rel="noopener noreferrer">${esc(t)}</a>`;
}
const cveLink = (c, kev, epss) => `<a class="badge tag cve-tag text-decoration-none ${kev ? 'tag-active' : 'text-bg-light border'}" href="/cve/${esc(c)}">${esc(c)}${epss?.score >= 0.1 ? ` <span class="opacity-75">${pct(epss.score)}</span>` : ''}</a>`;

function adHtml(ads, slot) {
  const list = ads?.enabled ? ads.slots?.[slot] || [] : [];
  if (!list.length) return '';
  const ad = list[Math.floor(Math.random() * list.length)];
  return `<aside class="ad ad-${slot} mb-4" aria-label="Sponsored by ${esc(ad.sponsor)}">
    <div class="ad-label">Sponsored<span class="ad-sponsor"> · ${esc(ad.sponsor)}</span></div>
    <a class="ad-link" href="${safeHref(ad.url)}" target="_blank" rel="sponsored noopener noreferrer">
      ${ad.image ? `<div class="ad-img"><img src="${esc(imgSrc(ad.image))}" alt="${esc(ad.title || ad.sponsor)}" loading="lazy"></div>` : ''}
      <div class="ad-body">${ad.title ? `<div class="ad-title">${esc(ad.title)}</div>` : ''}${ad.text ? `<div class="ad-text">${esc(ad.text)}</div>` : ''}
      <span class="ad-cta">${esc(ad.cta || 'Learn more')} <i class="bi bi-arrow-up-right"></i></span></div></a></aside>`;
}

// ---------- Shell ----------
function shell({ title, description, canonical, base, body, type = 'article', published, noindex = false, active = '' }) {
  const full = `${title} · Cyber Intel Hub`;
  return `<!doctype html>
<html lang="en" data-bs-theme="light">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(full)}</title>
<meta name="description" content="${esc(description)}">
${canonical ? `<link rel="canonical" href="${esc(base + canonical)}">` : ''}
${noindex ? '<meta name="robots" content="noindex">' : '<meta name="robots" content="index, follow, max-snippet:-1">'}
<meta property="og:site_name" content="Cyber Intel Hub">
<meta property="og:type" content="${type}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
${canonical ? `<meta property="og:url" content="${esc(base + canonical)}">` : ''}
${published ? `<meta property="article:published_time" content="${esc(published)}">` : ''}
<meta name="twitter:card" content="summary">
<link rel="stylesheet" href="/vendor/bootstrap/css/bootstrap.min.css">
<link rel="stylesheet" href="/vendor/icons/bootstrap-icons.min.css">
<link rel="stylesheet" href="/styles.css">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Cpath d='M16 2 4 7v8c0 7.5 5 13 12 15 7-2 12-7.5 12-15V7z' fill='%23c1121f'/%3E%3C/svg%3E">
<script src="/theme.js"></script>
</head>
<body>
<header class="masthead masthead-sm text-center py-3 border-bottom">
  <div class="container-xl d-flex align-items-center justify-content-between gap-3">
    <span class="d-none d-md-inline small text-body-secondary">${esc(fmtDate(new Date().toISOString()))}</span>
    <a href="/" class="masthead-title text-body text-decoration-none">Cyber Intel Hub</a>
    <button id="theme" class="btn btn-sm btn-link text-body-secondary text-decoration-none p-0" title="Change theme" type="button"><i class="bi bi-circle-half"></i></button>
  </div>
</header>
${navHtml({ base: '/' })}
<main class="container-xl py-4">${body}</main>
<footer class="site-footer mt-5 pt-4 pb-4 small">
  <div class="container-xl">
    <div class="alert alert-warning d-flex gap-3 align-items-start" role="note"><i class="bi bi-robot fs-4 flex-shrink-0"></i>
      <div><strong>This website is AI-generated and aggregates content from other sites.</strong> Headlines, summaries and images come from the publisher's public RSS feed and belong to the original author. Always read the original source.</div></div>
    <div class="d-flex flex-wrap gap-3 justify-content-between text-body-secondary">
      <span class="fw-semibold text-body"><i class="bi bi-shield-check text-success"></i> No cookies · No tracking · No analytics · No IP logging</span>
      <span><a href="/#/privacy">Privacy</a> · <a href="/#/advertise">Advertise</a> · <a href="/#/sources">Sources</a> · <a href="/sitemap.xml">Sitemap</a></span>
    </div>
  </div>
</footer>
<script src="/nav.js"></script>
<script src="/page.js" data-active="${esc(active)}"></script>
</body>
</html>`;
}

// ---------- Story page ----------
export function renderStory({ item, related, kevSet, epss, ads, base, publicMode }) {
  const summary = publicMode && item.summary.length > 200 ? `${item.summary.slice(0, 200).replace(/\s+\S*$/, '')}…` : item.summary;
  const image = publicMode ? '' : item.image;
  const ex = EXPLOIT[item.exploit];
  const kicker = item.exploit === 'active' ? 'Actively exploited' : item.categories?.[0] || (item.isAi ? 'AI Security' : LAYER[item.layer] || 'News');
  const desc = (summary || item.title).slice(0, 180);
  const coverage = item.coverage || [];
  const row = (k, v) => `<dt class="col-sm-4">${k}</dt><dd class="col-sm-8 mb-2">${v}</dd>`;

  const body = `
<nav aria-label="breadcrumb" class="small mb-3"><a href="/#/">Home</a> <span class="text-body-secondary">/</span> <a href="/#/${item.isAi ? 'ai' : item.layer === 'threat' ? 'threat' : item.layer === 'news' ? 'news' : 'research'}">${esc(item.isAi ? 'AI Security' : LAYER[item.layer] || 'News')}</a></nav>
<div class="row g-4">
  <article class="col-lg-8">
    <div class="kicker mb-2">${esc(kicker)}</div>
    <h1 class="serif fw-bold story-h1">${esc(item.title)}</h1>
    <div class="byline mb-3 d-flex flex-wrap align-items-center gap-2">
      <span class="fw-semibold d-inline-flex align-items-center gap-1">${favicon(item.source)} ${esc(item.source)}</span>
      <span>·</span><time datetime="${esc(item.date || '')}">${esc(fmtDateTime(item.date))}</time>
      ${coverage.length ? `<span>·</span><a href="#coverage" class="coverage-badge text-decoration-none">${coverage.length + 1} articles · ${new Set([item.source, ...coverage.map((c) => c.source)]).size} sources</a>` : ''}
    </div>
    ${image ? `<figure class="mb-3"><div class="thumb"><img src="${esc(imgSrc(image))}" alt="" loading="eager"></div><figcaption class="byline mt-1">Image: ${esc(item.source)}</figcaption></figure>` : ''}
    <p class="fs-5 story-summary">${esc(summary || 'No summary was provided by the feed.')}</p>
    <a class="source-banner my-4" href="${safeHref(item.link)}" target="_blank" rel="noopener noreferrer">
      ${favicon(item.source, 28)}<span class="sb-text"><span class="sb-name">Read the full story on ${esc(item.source)}</span><span class="sb-domain">${esc(new URL(item.link).hostname.replace(/^www\./, ''))}</span></span>
      <span class="sb-cta">Original article <i class="bi bi-arrow-up-right"></i></span></a>

    <section class="intel-box p-3 rounded-end my-4">
      <div class="kicker mb-2"><i class="bi bi-shield-lock"></i> Intel brief</div>
      <dl class="row mb-0 small">
        ${row('Exploit status', ex ? `<span class="badge tag ${ex[1]}">${ex[0]}</span>` : 'No indicators')}
        ${row('Attack type', esc((item.categories || []).join(', ') || 'n/a'))}
        ${row('Target', esc((item.targets || []).join(', ') || 'n/a'))}
        ${row('Techniques', (item.techniques || []).length ? item.techniques.map(techLink).join(' ') : 'n/a')}
        ${row('CVEs', item.cves?.length ? `<span class="d-flex flex-wrap gap-1">${item.cves.map((c) => cveLink(c, kevSet.has(c), epss[c])).join('')}</span>` : 'none')}
        ${item.advisory ? row('Package', `<span class="mono">${esc(item.advisory.pkg)}</span> · affected ${esc(item.advisory.range)} · ${item.advisory.patched ? `fixed in ${esc(item.advisory.patched)}` : 'no patch yet'}`) : ''}
      </dl>
      <div class="byline mt-2">Tags are assigned automatically by keyword rules and may be wrong.</div>
    </section>

    ${coverage.length ? `<section id="coverage" class="my-4"><div class="section-head"><h2>Full coverage</h2></div>
      <ol class="list-unstyled rule-list">${[item, ...coverage].sort((a, b) => (a.date || '').localeCompare(b.date || '')).map((c) => `
        <li class="py-2 d-flex gap-2 align-items-start ${c.id === item.id ? 'is-current' : ''}">${favicon(c.source, 18)}
          <div><a class="fw-semibold text-decoration-none" href="${c.id === item.id ? safeHref(c.link) : `/story/${esc(c.id)}/${esc(slugify(c.title))}`}">${esc(c.title)}</a>
          <div class="byline">${esc(c.source)} · ${esc(fmtDate(c.date))}</div></div></li>`).join('')}</ol></section>` : ''}

    <p class="small text-body-secondary mt-4">Permanent link: <code class="user-select-all">${esc(base + storyPath(item))}</code></p>
  </article>
  <aside class="col-lg-4 col-rule ps-lg-4">
    ${adHtml(ads, 'sidebar')}
    ${related.length ? `<div class="sidebox mb-4"><h3>Related stories</h3><div class="rule-list">${related.map((r) => `
      <a class="story d-block py-2 text-decoration-none text-body" href="${esc(storyPath(r))}"><div class="headline" style="font-size:.95rem">${esc(r.title)}</div>
      <div class="byline">${esc(r.source)} · ${esc(fmtDate(r.date))}</div></a>`).join('')}</div></div>` : ''}
    <div class="sidebox"><h3>About this page</h3><p class="small text-body-secondary mb-0">This page summarizes an article published by ${esc(item.source)} and adds automated threat context. The article belongs to its publisher. Use the link above to read it in full.</p></div>
  </aside>
</div>`;
  const active = item.isAi ? 'ai' : item.layer === 'threat' ? 'threat' : item.layer === 'news' ? 'news' : 'research';
  return shell({ title: item.title, description: desc, canonical: storyPath(item), base, body, published: item.date, active });
}

// ---------- CVE page ----------
export function renderCve({ cve, nvd, kev, epss, pocs, mentions, timeline, ads, base }) {
  const n = nvd && !nvd.error ? nvd : null;
  const desc = (n?.description || kev?.description || `Exploitation status, EPSS score, proof-of-concept repositories and news coverage for ${cve}.`).slice(0, 180);
  const row = (k, v) => `<dt class="col-sm-3">${k}</dt><dd class="col-sm-9 mb-2">${v}</dd>`;
  const TL = { disclosed: ['megaphone', 'secondary'], news: ['newspaper', 'secondary'], poc: ['code-slash', 'warning'], active: ['fire', 'danger'], due: ['calendar-check', 'secondary'] };
  const title = `${cve}${kev ? `: ${kev.vendor} ${kev.product} (actively exploited)` : n?.cvss ? ` (CVSS ${n.cvss.score} ${n.cvss.severity})` : ''}`;
  const body = `
<nav aria-label="breadcrumb" class="small mb-3"><a href="/#/">Home</a> <span class="text-body-secondary">/</span> <a href="/#/vulns">Vulnerabilities</a></nav>
<div class="row g-4">
  <article class="col-lg-8">
    <div class="kicker mb-2">${kev ? 'Actively exploited · CISA KEV' : 'Vulnerability'}</div>
    <h1 class="serif fw-bold story-h1 mono-h1">${esc(cve)}</h1>
    ${kev ? `<p class="fs-5 fw-semibold mb-2">${esc(kev.vendor)} ${esc(kev.product)}: ${esc(kev.name)}</p>` : ''}
    <div class="d-flex flex-wrap gap-1 mb-3">
      ${kev ? '<span class="badge tag tag-active"><i class="bi bi-fire"></i> CISA KEV</span>' : ''}
      ${kev?.ransomware ? '<span class="badge tag tag-active">Known ransomware use</span>' : ''}
      ${n?.cvss ? `<span class="badge text-bg-light border"><span class="sev-${esc(n.cvss.severity)}">CVSS ${esc(n.cvss.score)} ${esc(n.cvss.severity)}</span></span>` : ''}
      ${epss ? `<span class="badge tag ${epss.score >= 0.5 ? 'tag-active' : epss.score >= 0.1 ? 'tag-poc' : 'text-bg-light border'}">EPSS ${pct(epss.score)}</span>` : ''}
      ${pocs.length ? `<span class="badge tag tag-poc"><i class="bi bi-github"></i> ${pocs.length} PoC repo${pocs.length > 1 ? 's' : ''}</span>` : ''}
    </div>
    ${n?.description ? `<p class="fs-6">${esc(n.description)}</p>` : !n ? '<p class="text-body-secondary">Not yet published in NVD (the record may still be reserved).</p>' : ''}
    <dl class="row small">
      ${n?.cvss ? row('CVSS vector', `<code>${esc(n.cvss.vector)}</code>`) : ''}
      ${n?.cwes?.length ? row('Weakness', esc(n.cwes.join(', '))) : ''}
      ${n?.published ? row('Published', esc(fmtDate(n.published))) : ''}
      ${epss ? row('EPSS', `${pct(epss.score)} probability of exploitation in the next 30 days · ${Math.round(epss.pct * 100)}th percentile (${esc(epss.date)})`) : ''}
      ${kev ? row('KEV added', `${esc(kev.added)} · remediation due ${esc(kev.due)}`) : ''}
      ${kev ? row('Required action', esc(kev.action)) : ''}
    </dl>
    ${!kev && n?.cvss ? '<div class="alert alert-secondary py-2 small"><i class="bi bi-info-circle"></i> CVSS measures severity, not real-world risk. This CVE is not in CISA KEV.</div>' : ''}

    ${timeline.length ? `<section class="my-4"><div class="section-head"><h2>Timeline</h2></div><ol class="timeline">${timeline.map((e) => `
      <li><span class="tl-dot text-bg-${TL[e.type]?.[1] || 'secondary'}"><i class="bi bi-${TL[e.type]?.[0] || 'circle'}"></i></span>
      <div><div class="byline">${esc(fmtDate(e.date))}</div><div class="small fw-semibold">${e.link ? `<a href="${safeHref(e.link)}" target="_blank" rel="noopener noreferrer">${esc(e.label)}</a>` : esc(e.label)}</div></div></li>`).join('')}</ol></section>` : ''}

    ${mentions.length ? `<section class="my-4"><div class="section-head"><h2>In the news · ${mentions.length}</h2></div><ul class="list-unstyled rule-list">${mentions.slice(0, 30).map((m) => `
      <li class="py-2 d-flex gap-2">${favicon(m.source, 18)}<div><a class="fw-semibold text-decoration-none" href="${esc(storyPath(m))}">${esc(m.title)}</a><div class="byline">${esc(m.source)} · ${esc(fmtDate(m.date))}</div></div></li>`).join('')}</ul></section>` : ''}

    ${pocs.length ? `<section class="my-4"><div class="section-head"><h2>Public PoC repositories</h2></div>
      <div class="alert alert-danger py-2 small"><i class="bi bi-exclamation-triangle"></i> Unverified. Fake PoCs containing malware are common on GitHub. Never run them on your machine; read the code and use an isolated VM only.</div>
      <ul class="small">${pocs.slice(0, 15).map((p) => `<li><a href="${safeHref(p.url)}" target="_blank" rel="noopener noreferrer">${esc(p.repo)}</a> <span class="byline">· ★${esc(p.stars)} · created ${esc(fmtDate(p.created))}</span>${p.desc ? `<div class="byline">${esc(p.desc)}</div>` : ''}</li>`).join('')}</ul></section>` : ''}

    ${n?.references?.length ? `<section class="my-4"><div class="section-head"><h2>References</h2></div><ul class="refs">${n.references.map((r) => `<li><a href="${safeHref(r.url)}" target="_blank" rel="noopener noreferrer">${esc(r.url)}</a>${r.tags.length ? ` <span class="badge tag ${r.tags.includes('Exploit') ? 'tag-poc' : 'text-bg-light border'}">${esc(r.tags.join(', '))}</span>` : ''}</li>`).join('')}</ul></section>` : ''}

    <div class="d-flex flex-wrap gap-2 mt-3">
      <a class="btn btn-sm btn-outline-secondary" href="https://nvd.nist.gov/vuln/detail/${esc(cve)}" target="_blank" rel="noopener noreferrer">NVD</a>
      <a class="btn btn-sm btn-outline-secondary" href="https://www.cve.org/CVERecord?id=${esc(cve)}" target="_blank" rel="noopener noreferrer">CVE.org</a>
      <a class="btn btn-sm btn-dark" href="/#/prompts"><i class="bi bi-magic"></i> Build an AI prompt for this CVE</a>
    </div>
    <p class="small text-body-secondary mt-4">This product uses data from the NVD API but is not endorsed or certified by the NVD. EPSS data from FIRST.org.</p>
  </article>
  <aside class="col-lg-4 col-rule ps-lg-4">${adHtml(ads, 'sidebar')}
    <div class="sidebox"><h3>What this means</h3><ul class="small text-body-secondary ps-3 mb-0">
      <li class="mb-2"><b>CISA KEV</b>: confirmed exploitation in the wild. Patch first.</li>
      <li class="mb-2"><b>EPSS</b>: estimated probability this CVE is exploited in the next 30 days.</li>
      <li><b>CVSS</b>: technical severity, not likelihood of attack.</li></ul></div>
  </aside>
</div>`;
  return shell({ title, description: desc, canonical: `/cve/${cve}`, base, body, type: 'website', active: 'vulns' });
}

export function renderNotFound({ base, what = 'page' }) {
  return shell({ title: 'Not found', description: 'This page does not exist.', base, noindex: true, body: `
    <div class="text-center py-5"><div class="display-1 serif fw-bold">404</div>
    <p class="lead">This ${esc(what)} isn’t in our archive. It may be older than our retention period.</p>
    <a class="btn btn-dark" href="/">Back to the front page</a></div>` });
}

export function renderSitemap({ base, stories, cves }) {
  const url = (loc, lastmod) => `<url><loc>${esc(base + loc)}</loc>${lastmod ? `<lastmod>${esc(lastmod.slice(0, 10))}</lastmod>` : ''}</url>`;
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${url('/', new Date().toISOString())}
${stories.map((s) => url(storyPath(s), s.date)).join('\n')}
${cves.map(([c, d]) => url(`/cve/${c}`, d)).join('\n')}
</urlset>`;
}
