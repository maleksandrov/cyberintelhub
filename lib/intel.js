// Structured intel sources: GitHub Security Advisories, GitHub PoC repositories, FIRST EPSS.
import { extractCves } from './enrich.js';

const UA = 'Mozilla/5.0 (compatible; CyberIntelHub/1.0)';

function ghHeaders() {
  const h = { 'User-Agent': UA, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
  if (process.env.GITHUB_TOKEN) h.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  return h;
}

async function getJson(url, headers = { 'User-Agent': UA }, ms = 20000) {
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(ms) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

function stripMarkdown(s = '') {
  return s
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^#+\s*/gm, '')
    .replace(/[*_>|]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

// ---------- GitHub Security Advisories (reviewed, high + critical) ----------
export async function loadGhsa() {
  const data = await getJson('https://api.github.com/advisories?type=reviewed&per_page=100&sort=published&direction=desc', ghHeaders());
  return data
    .filter((a) => a.severity === 'critical' || a.severity === 'high')
    .slice(0, 40)
    .map((a) => {
      const v = a.vulnerabilities?.[0] || {};
      const pkg = v.package ? `${v.package.ecosystem}/${v.package.name}` : '';
      const fix = v.first_patched_version ? `fixed in ${v.first_patched_version}` : 'no patched version yet';
      const lead = [pkg, v.vulnerable_version_range && `affected ${v.vulnerable_version_range}`, pkg && fix].filter(Boolean).join(' · ');
      return {
        title: a.summary,
        link: a.html_url,
        date: a.published_at,
        summary: `[${a.severity.toUpperCase()}] ${lead}. ${stripMarkdown(a.description).replace(/^Description\s*/i, '').replace(/^Summary\s*/i, '')}`.slice(0, 600),
        image: '',
        source: 'GitHub Advisories',
        layer: 'exploit',
        extraCves: a.cve_id ? [a.cve_id] : [],
        advisory: { id: a.ghsa_id, severity: a.severity, pkg, range: v.vulnerable_version_range || '', patched: v.first_patched_version || null },
      };
    });
}

// ---------- GitHub PoC repositories ----------
function toPoc(r) {
  const cves = extractCves(`${r.name} ${r.description || ''}`);
  return cves.map((cve) => ({
    cve,
    repo: r.full_name,
    url: r.html_url,
    desc: (r.description || '').slice(0, 200),
    stars: r.stargazers_count,
    created: r.created_at,
    pushed: r.pushed_at,
  }));
}

// Repos created in the last `days` days whose name mentions a CVE.
export async function loadRecentPocs(days = 14) {
  const since = new Date(Date.now() - days * 86400e3).toISOString().slice(0, 10);
  const q = encodeURIComponent(`CVE in:name created:>${since}`);
  const data = await getJson(`https://api.github.com/search/repositories?q=${q}&sort=updated&order=desc&per_page=100`, ghHeaders());
  return (data.items || []).flatMap(toPoc).sort((a, b) => b.created.localeCompare(a.created));
}

// All repos mentioning one CVE (on demand, for the CVE detail view).
export async function searchPocs(cve) {
  const q = encodeURIComponent(`${cve} in:name,description`);
  const data = await getJson(`https://api.github.com/search/repositories?q=${q}&sort=stars&order=desc&per_page=20`, ghHeaders());
  return (data.items || []).flatMap(toPoc).filter((p) => p.cve === cve);
}

// ---------- FIRST EPSS (probability of exploitation in the next 30 days) ----------
export async function loadEpss(cves) {
  const out = {};
  const list = [...new Set(cves)];
  for (let i = 0; i < list.length; i += 100) {
    const batch = list.slice(i, i + 100);
    try {
      const data = await getJson(`https://api.first.org/data/v1/epss?cve=${batch.join(',')}`);
      for (const d of data.data || []) out[d.cve] = { score: Number(d.epss), pct: Number(d.percentile), date: d.date };
    } catch (e) {
      console.warn('EPSS batch failed:', e.message);
    }
  }
  return out;
}
