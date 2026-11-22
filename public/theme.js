// Runs before paint to avoid a flash of the wrong theme. Themes: light | dark | terminal
(function () {
  let t = null;
  try { t = localStorage.getItem('theme'); } catch {}
  if (!t) t = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  document.documentElement.setAttribute('data-bs-theme', t === 'light' ? 'light' : 'dark');
  if (t === 'terminal') document.documentElement.setAttribute('data-skin', 'terminal');
})();
