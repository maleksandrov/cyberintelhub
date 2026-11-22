// Story clustering (time.mk-style): group articles about the same event from different sources.
// TF-IDF cosine similarity on title + start of summary, plus shared-CVE links, within a time window.
// Union-find with a size cap so clusters don't snowball through weak chains.

const STOP = new Set(`a an and are as at be been but by can could did do does for from had has have how in into is it its
its just more most new not now of on or our over said says than that the their them then there these they this those
through to under up via was we were what when where which while who why will with would you your after before about
also amid against all any been being both each few get gets got here him his her its may might much must off once only
other out own same she should so some such too very week weeks day days today year years report reports reported
researchers researcher security cyber attack attacks attacker attackers hacker hackers hacking flaw flaws bug bugs
vulnerability vulnerabilities vulnerable exploit exploits exploited exploitation issue issues patch patches patched
update updates warns warn warning critical high severity users user company companies firm firms post appeared first
cve could allows allow allowed using used use new data via version versions affected affects fix fixes fixed fixing
affecting supported coming urges urge lets let found finds discovered disclose disclosed patches release released
january february march april may june july august september october november december monday tuesday wednesday
thursday friday saturday sunday weekly daily podcast stormcast episode edition roundup recap`.split(/\s+/));

function tokens(text) {
  return (text.toLowerCase().match(/[a-z0-9][a-z0-9.+-]*[a-z0-9]/g) || [])
    .filter((t) => t.length >= 3 && !STOP.has(t) && !/^\d+(st|nd|rd|th)?$/.test(t) && !/^cve-/.test(t))
    .map((t) => (t.length > 4 && t.endsWith('s') && !t.endsWith('ss') ? t.slice(0, -1) : t));
}

function vectorize(item) {
  const tf = new Map();
  for (const t of tokens(item.title)) tf.set(t, (tf.get(t) || 0) + 2); // title words count double
  for (const t of tokens((item.summary || '').slice(0, 220))) tf.set(t, (tf.get(t) || 0) + 1);
  return tf;
}

// Sources that publish one entry per CVE/advisory: link them by CVE, not by wording.
const STRUCTURED = new Set(['CVEfeed', 'GitHub Advisories', 'Exploit-DB', 'Zero Day Initiative', 'CERT/CC VU Notes']);

export function clusterItems(items, { windowDays = 4, threshold = 0.34, maxSize = 15 } = {}) {
  const n = items.length;
  const vecs = items.map(vectorize);
  const df = new Map();
  vecs.forEach((v) => v.forEach((_, t) => df.set(t, (df.get(t) || 0) + 1)));
  const idf = (t) => Math.log((n + 1) / ((df.get(t) || 0) + 0.5));
  const weighted = vecs.map((v) => {
    const w = new Map();
    let norm = 0;
    v.forEach((tf, t) => { const x = tf * idf(t); w.set(t, x); norm += x * x; });
    return { w, norm: Math.sqrt(norm) || 1 };
  });
  const cos = (a, b) => {
    const [s, l] = a.w.size < b.w.size ? [a, b] : [b, a];
    let dot = 0;
    s.w.forEach((x, t) => { const y = l.w.get(t); if (y) dot += x * y; });
    return dot / (a.norm * b.norm);
  };

  const parent = items.map((_, i) => i);
  const size = items.map(() => 1);
  const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const union = (a, b) => {
    let ra = find(a), rb = find(b);
    if (ra === rb || size[ra] + size[rb] > maxSize) return;
    if (size[ra] < size[rb]) [ra, rb] = [rb, ra];
    parent[rb] = ra; size[ra] += size[rb];
  };

  const t = items.map((i) => (i.date ? Date.parse(i.date) : NaN));
  const win = windowDays * 86400e3;
  const pairs = [];
  for (let i = 0; i < n; i++) {
    if (isNaN(t[i])) continue;
    for (let j = i + 1; j < n; j++) {
      if (isNaN(t[j]) || Math.abs(t[i] - t[j]) > win) continue;
      const a = items[i], b = items[j];
      const sa = STRUCTURED.has(a.source), sb = STRUCTURED.has(b.source);
      // Shared CVE: only for focused articles (≤ 3 CVEs), so roundups don't swallow everything
      const sharedCve = a.cves.length && b.cves.length && a.cves.length <= 3 && b.cves.length <= 3 && a.cves.some((c) => b.cves.includes(c));
      if (sharedCve && !(sa && sb && a.source === b.source)) { pairs.push([1, i, j]); continue; }
      if (sa && sb) continue; // two structured entries never match on wording alone
      if (a.source === b.source) continue; // same outlet: recurring series / follow-ups, not "coverage"
      const s = cos(weighted[i], weighted[j]);
      if (s >= threshold) pairs.push([s, i, j]);
    }
  }
  pairs.sort((x, y) => y[0] - x[0]).forEach(([, i, j]) => union(i, j)); // strongest links first

  const groups = new Map();
  items.forEach((_, i) => { const r = find(i); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(i); });

  const rank = { active: 3, poc: 2, disclosed: 1, none: 0 };
  const leadScore = (i) => (i.image ? 3 : 0) + (['news', 'threat'].includes(i.layer) ? 2 : 0) + (STRUCTURED.has(i.source) ? -3 : 0) + Math.min(i.summary.length, 400) / 200;
  const clusters = {};
  for (const idx of groups.values()) {
    if (idx.length < 2) continue;
    const members = idx.map((i) => items[i]).sort((a, b) => (a.date || '').localeCompare(b.date || ''));
    const lead = [...members].sort((a, b) => leadScore(b) - leadScore(a))[0];
    const id = `c${lead.id}`;
    clusters[id] = {
      id,
      lead: lead.id,
      members: members.map((m) => m.id),
      sources: [...new Set(members.flatMap((m) => [m.source, ...m.alsoIn]))],
      first: members[0].date,
      exploit: members.reduce((best, m) => (rank[m.exploit] > rank[best] ? m.exploit : best), 'none'),
      cves: [...new Set(members.flatMap((m) => m.cves))].slice(0, 12),
    };
    members.forEach((m) => (m.clusterId = id));
  }
  return clusters;
}
