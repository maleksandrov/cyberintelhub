// Tiny script for server-rendered pages (/story, /cve): theme switch + cookie & data notice.
(function () {
  const get = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
  const set = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
  const root = document.documentElement;

  // Theme: light → dark → terminal
  const current = () => (root.dataset.skin === 'terminal' ? 'terminal' : root.dataset.bsTheme);
  const icons = { light: 'sun', dark: 'moon-stars', terminal: 'terminal' };
  const btn = document.getElementById('theme');
  const sync = () => { if (btn) btn.innerHTML = `<i class="bi bi-${icons[current()]}"></i>`; };
  if (btn) btn.addEventListener('click', () => {
    const t = { light: 'dark', dark: 'terminal', terminal: 'light' }[current()];
    root.dataset.bsTheme = t === 'light' ? 'light' : 'dark';
    if (t === 'terminal') root.dataset.skin = 'terminal'; else delete root.dataset.skin;
    set('theme', t); sync();
  });
  sync();
  window.navSetActive?.(document.currentScript?.dataset.active || null);

  // Cookie & data notice (information only)
  if (get('notice.ok') === '1') return;
  const n = document.createElement('section');
  n.className = 'site-notice';
  n.setAttribute('role', 'region');
  n.setAttribute('aria-label', 'Cookie and data notice');
  n.innerHTML = `<div class="container-xl d-flex flex-column flex-lg-row gap-3 align-items-lg-center">
    <div class="notice-icon"><i class="bi bi-shield-check"></i></div>
    <div class="flex-grow-1 small"><div class="fw-bold mb-1">No cookies. Nothing collected.</div>
      <div class="notice-text">No analytics, no tracking, no IP logs. Content comes from public RSS feeds and open vulnerability databases. Our server fetches everything, images included, so your browser never contacts other sites.</div></div>
    <div class="d-flex gap-2 flex-shrink-0"><a href="/#/privacy" class="btn btn-sm btn-outline-secondary">How it works</a>
      <button type="button" class="btn btn-sm btn-dark">Got it</button></div></div>`;
  n.querySelector('button').addEventListener('click', () => { set('notice.ok', '1'); n.remove(); });
  document.body.appendChild(n);
})();
