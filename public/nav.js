// Navigation behavior shared by every page: mobile menu, search bar, keyboard shortcuts.
(function () {
  const $ = (s) => document.querySelector(s);
  const toggle = $('#navToggle'), panel = $('#navPanel');
  const sToggle = $('#searchToggle'), sRow = $('#searchRow'), q = $('#q');
  if (!toggle || !sToggle) return;

  const setMenu = (open) => {
    panel.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
    toggle.classList.toggle('open', open);
    if (open) setSearch(false);
  };
  const setSearch = (open) => {
    sRow.hidden = !open;
    sToggle.setAttribute('aria-expanded', String(open));
    sToggle.classList.toggle('active', open);
    if (open) { setMenu(false); setTimeout(() => q.focus(), 0); }
  };

  toggle.addEventListener('click', () => setMenu(panel.hidden));
  sToggle.addEventListener('click', () => setSearch(sRow.hidden));
  $('#searchClose').addEventListener('click', () => setSearch(false));
  panel.addEventListener('click', (e) => { if (e.target.closest('a')) setMenu(false); });

  document.addEventListener('keydown', (e) => {
    const typing = ['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement?.tagName);
    if (e.key === 'Escape') { setMenu(false); if (!q.value) setSearch(false); }
    if (e.key === '/' && !typing && !e.metaKey && !e.ctrlKey) { e.preventDefault(); setSearch(true); }
  });
  document.addEventListener('click', (e) => {
    if (!panel.hidden && !e.target.closest('#navPanel, #navToggle')) setMenu(false);
  });

  // Highlight the current section (server-rendered pages have no hash route)
  window.navSetActive = (route) => {
    let label = null;
    document.querySelectorAll('.sections [data-route]').forEach((a) => {
      const on = route !== null && a.dataset.route === route;
      a.classList.toggle('active', on);
      if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
      if (on && !label) label = a.textContent.trim();
    });
    const cur = document.querySelector('.nav-current');
    if (cur) cur.textContent = label || 'Sections';
  };
  window.navOpenSearch = () => setSearch(true);
})();
