// One navigation markup for every page (SPA index.html and server-rendered /story, /cve pages).
// base = ''  → links like "#/ai"   (inside the app)
// base = '/' → links like "/#/ai"  (from server-rendered pages)

export const SECTIONS = [
  ['', 'Front Page', null],
  ['exploited', 'Exploited', 'fire text-danger'],
  ['ai', 'AI Security', null],
  ['threat', 'Threat Intel', null],
  ['research', 'Research & PoCs', null],
  ['news', 'News', null],
  ['vulns', 'Vulnerabilities', null],
  ['markets', 'Markets', 'graph-up'],
];
const TOOLS = [
  ['watchlist', 'Watchlist', 'star-fill text-warning'],
  ['prompts', 'Prompt builder', 'magic'],
];
const MORE = [
  ['sources', 'Sources & feed health', 'rss'],
  ['privacy', 'Privacy', 'shield-check'],
  ['advertise', 'Advertise', 'megaphone'],
];

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const icon = (i) => (i ? `<i class="bi bi-${i}" aria-hidden="true"></i> ` : '');

export function navHtml({ base = '' } = {}) {
  const href = (r) => `${base}#/${r}`;
  const link = ([r, label, ic]) => `<li class="nav-item"><a class="nav-link" href="${href(r)}" data-route="${r}">${icon(ic)}${esc(label)}</a></li>`;
  const panelLink = ([r, label, ic]) => `<a class="nav-panel-link" href="${href(r)}" data-route="${r}">${icon(ic || 'chevron-right')}${esc(label)}</a>`;
  return `<nav class="sections sticky-top bg-body" aria-label="Main">
  <div class="container-xl nav-row">
    <button id="navToggle" class="nav-burger d-lg-none" type="button" aria-expanded="false" aria-controls="navPanel">
      <i class="bi bi-list" aria-hidden="true"></i><span class="nav-current">Sections</span><i class="bi bi-chevron-down small" aria-hidden="true"></i>
    </button>
    <ul id="tabs" class="nav nav-sections d-none d-lg-flex">${SECTIONS.map(link).join('')}</ul>
    <div class="nav-tools">
      <a class="nav-tool" href="${href('watchlist')}" data-route="watchlist" title="Watchlist"><i class="bi bi-star-fill text-warning" aria-hidden="true"></i><span class="nav-tool-label">Watchlist</span><span id="watchCount" class="badge rounded-pill text-bg-danger" hidden></span></a>
      <a class="nav-tool" href="${href('prompts')}" data-route="prompts" title="Prompt builder"><i class="bi bi-magic" aria-hidden="true"></i><span class="nav-tool-label">Prompts</span></a>
      <button id="searchToggle" class="nav-tool" type="button" aria-expanded="false" aria-controls="searchRow" title="Search (press /)"><i class="bi bi-search" aria-hidden="true"></i><span class="visually-hidden">Search</span></button>
    </div>
  </div>
  <div id="navPanel" class="nav-panel d-lg-none" hidden>
    <div class="container-xl py-3">
      <div class="nav-panel-title">Sections</div>
      <div class="nav-panel-grid">${SECTIONS.map(panelLink).join('')}</div>
      <div class="nav-panel-title mt-3">Tools</div>
      <div class="nav-panel-grid">${TOOLS.map(panelLink).join('')}</div>
      <div class="nav-panel-title mt-3">More</div>
      <div class="nav-panel-grid">${MORE.map(panelLink).join('')}</div>
    </div>
  </div>
  <div id="searchRow" class="search-row" hidden>
    <div class="container-xl py-2">
      <form id="searchForm" role="search" action="/" method="get" class="d-flex gap-2">
        <div class="input-group">
          <span class="input-group-text bg-body"><i class="bi bi-search" aria-hidden="true"></i></span>
          <input id="q" name="q" class="form-control" type="search" placeholder="Search stories, CVEs, vendors…" aria-label="Search" autocomplete="off">
        </div>
        <button class="btn btn-dark" type="submit">Search</button>
        <button id="searchClose" class="btn btn-outline-secondary" type="button" aria-label="Close search"><i class="bi bi-x-lg"></i></button>
      </form>
    </div>
  </div>
</nav>`;
}
