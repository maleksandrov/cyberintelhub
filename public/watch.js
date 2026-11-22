// Watchlist matching, shared by the browser (UI + notifications) and the server (Slack alerts).

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function parseTerms(input) {
  const list = Array.isArray(input) ? input : String(input || '').split(',');
  return [...new Set(list.map((t) => t.trim().toLowerCase()).filter((t) => t.length >= 2))];
}

// Returns a matcher: (text) => [matched terms]
export function makeMatcher(terms) {
  const compiled = parseTerms(terms).map((t) => [t, new RegExp(`(^|[^a-z0-9])${esc(t)}($|[^a-z0-9])`, 'i')]);
  return (text) => (compiled.length ? compiled.filter(([, re]) => re.test(text)).map(([t]) => t) : []);
}

export const itemText = (i) => `${i.title} ${i.summary} ${i.cves.join(' ')} ${i.advisory?.pkg || ''}`;
export const kevText = (k) => `${k.cve} ${k.vendor} ${k.product} ${k.name}`;
