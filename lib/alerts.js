// Optional server-side watchlist alerts to a Slack-compatible incoming webhook.
//   WATCHLIST="fortinet,next.js,okta"  SLACK_WEBHOOK_URL="https://hooks.slack.com/services/..."
import fs from 'node:fs/promises';
import { makeMatcher, itemText, kevText, parseTerms } from '../public/watch.js';

export async function sendWatchlistAlerts({ items, kev }, file) {
  const terms = parseTerms(process.env.WATCHLIST);
  const hook = process.env.SLACK_WEBHOOK_URL;
  if (!terms.length || !hook) return;

  let seen = null;
  try { seen = new Set(JSON.parse(await fs.readFile(file, 'utf8'))); } catch { /* first run */ }
  const firstRun = !seen;
  seen ??= new Set();

  const match = makeMatcher(terms);
  const recent = (d) => d && Date.now() - new Date(d) < 3 * 86400e3;
  const hits = [
    ...items.filter((i) => recent(i.date)).map((i) => ({ id: `i:${i.id}`, terms: match(itemText(i)), text: `${i.exploit === 'active' ? ':fire: ' : ''}<${i.link}|${i.title}> (${i.source})` })),
    ...kev.filter((k) => recent(k.added)).map((k) => ({ id: `k:${k.cve}`, terms: match(kevText(k)), text: `:rotating_light: CISA KEV: *${k.cve}* ${k.vendor} ${k.product}: ${k.name}` })),
  ].filter((x) => x.terms.length && !seen.has(x.id));

  hits.forEach((x) => seen.add(x.id));
  await fs.writeFile(file, JSON.stringify([...seen].slice(-5000)));
  if (firstRun || !hits.length) return; // don't flood on first start

  const lines = hits.slice(0, 15).map((x) => `• ${x.text}  _[${x.terms.join(', ')}]_`);
  if (hits.length > 15) lines.push(`…and ${hits.length - 15} more`);
  try {
    const res = await fetch(hook, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: `*Cyber Intel Hub: ${hits.length} new watchlist match${hits.length > 1 ? 'es' : ''}*\n${lines.join('\n')}` }),
      signal: AbortSignal.timeout(15000),
    });
    console.log(`Watchlist alert sent (${hits.length} matches): HTTP ${res.status}`);
  } catch (e) {
    console.warn('Watchlist alert failed:', e.message);
  }
}
