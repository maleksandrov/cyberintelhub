// Markets: share prices for listed AI and cybersecurity companies.
// Providers:
//   - Twelve Data (licensed; set TWELVEDATA_API_KEY). Use this for a public/commercial site.
//   - Yahoo Finance chart endpoint (default, no key). Unofficial, for personal use only.
// Prices are delayed and for information only, not investment advice.

const UA = 'Mozilla/5.0 (compatible; CyberIntelHub/1.0)';
const TTL = 10 * 60e3;

// keywords: matched against story titles/summaries to show each company's news
export const COMPANIES = [
  { group: 'ai', symbol: 'NVDA', name: 'NVIDIA', keywords: ['nvidia'] },
  { group: 'ai', symbol: 'MSFT', name: 'Microsoft', keywords: ['microsoft', 'azure'] },
  { group: 'ai', symbol: 'GOOGL', name: 'Alphabet (Google)', keywords: ['google', 'alphabet', 'gemini', 'deepmind'] },
  { group: 'ai', symbol: 'META', name: 'Meta Platforms', keywords: ['meta', 'llama'] },
  { group: 'ai', symbol: 'AMZN', name: 'Amazon', keywords: ['amazon', 'aws'] },
  { group: 'ai', symbol: 'AMD', name: 'AMD', keywords: ['amd'] },
  { group: 'ai', symbol: 'AVGO', name: 'Broadcom', keywords: ['broadcom'] },
  { group: 'ai', symbol: 'TSM', name: 'TSMC', keywords: ['tsmc'] },
  { group: 'ai', symbol: 'ORCL', name: 'Oracle', keywords: ['oracle'] },
  { group: 'ai', symbol: 'PLTR', name: 'Palantir', keywords: ['palantir'] },
  { group: 'ai', symbol: 'ARM', name: 'Arm Holdings', keywords: ['arm holdings'] },
  { group: 'ai', symbol: 'SMCI', name: 'Super Micro Computer', keywords: ['supermicro', 'super micro'] },
  { group: 'security', symbol: 'CRWD', name: 'CrowdStrike', keywords: ['crowdstrike'] },
  { group: 'security', symbol: 'PANW', name: 'Palo Alto Networks', keywords: ['palo alto', 'unit 42', 'cortex xsiam'] },
  { group: 'security', symbol: 'FTNT', name: 'Fortinet', keywords: ['fortinet', 'fortigate', 'fortios'] },
  { group: 'security', symbol: 'ZS', name: 'Zscaler', keywords: ['zscaler'] },
  { group: 'security', symbol: 'NET', name: 'Cloudflare', keywords: ['cloudflare'] },
  { group: 'security', symbol: 'S', name: 'SentinelOne', keywords: ['sentinelone'] },
  { group: 'security', symbol: 'OKTA', name: 'Okta', keywords: ['okta'] },
  { group: 'security', symbol: 'CHKP', name: 'Check Point Software', keywords: ['check point'] },
];

// Not listed on a stock exchange: news only.
export const PRIVATE_LABS = [
  { name: 'OpenAI', keywords: ['openai', 'chatgpt', 'gpt-5', 'gpt-4'] },
  { name: 'Anthropic', keywords: ['anthropic', 'claude'] },
  { name: 'xAI', keywords: ['xai', 'grok'] },
  { name: 'Mistral AI', keywords: ['mistral'] },
];

let cache = { at: 0, data: null, pending: null };

async function getJson(url) {
  const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

async function fromYahoo(c) {
  const d = (await getJson(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(c.symbol)}?range=3mo&interval=1d`)).chart?.result?.[0];
  if (!d) throw new Error('no data');
  const m = d.meta;
  const closes = (d.indicators?.quote?.[0]?.close || []).map((x, i) => [d.timestamp[i] * 1000, x]).filter(([, x]) => x != null);
  const prev = closes.length > 1 ? closes[closes.length - 2][1] : m.chartPreviousClose;
  return {
    price: m.regularMarketPrice,
    changePct: m.regularMarketChangePercent ?? (prev ? ((m.regularMarketPrice - prev) / prev) * 100 : null),
    prevClose: prev,
    dayHigh: m.regularMarketDayHigh, dayLow: m.regularMarketDayLow,
    high52: m.fiftyTwoWeekHigh, low52: m.fiftyTwoWeekLow,
    volume: m.regularMarketVolume,
    currency: m.currency, exchange: m.fullExchangeName,
    asOf: new Date(m.regularMarketTime * 1000).toISOString(),
    history: closes.map(([t, x]) => [new Date(t).toISOString().slice(0, 10), Math.round(x * 100) / 100]),
  };
}

async function fromTwelveData(list, key) {
  const symbols = list.map((c) => c.symbol).join(',');
  const d = await getJson(`https://api.twelvedata.com/time_series?symbol=${symbols}&interval=1day&outputsize=66&apikey=${encodeURIComponent(key)}`);
  const out = {};
  for (const c of list) {
    const s = list.length === 1 ? d : d[c.symbol];
    if (!s?.values?.length) continue;
    const v = [...s.values].reverse();
    const last = Number(v.at(-1).close), prev = v.length > 1 ? Number(v.at(-2).close) : null;
    out[c.symbol] = {
      price: last, changePct: prev ? ((last - prev) / prev) * 100 : null, prevClose: prev,
      dayHigh: Number(v.at(-1).high), dayLow: Number(v.at(-1).low), high52: null, low52: null,
      volume: Number(v.at(-1).volume), currency: s.meta?.currency, exchange: s.meta?.exchange,
      asOf: new Date(v.at(-1).datetime).toISOString(),
      history: v.map((x) => [x.datetime.slice(0, 10), Number(x.close)]),
    };
  }
  return out;
}

async function load() {
  const key = process.env.TWELVEDATA_API_KEY;
  const quotes = {};
  if (key) {
    Object.assign(quotes, await fromTwelveData(COMPANIES, key));
  } else {
    const res = await Promise.allSettled(COMPANIES.map((c) => fromYahoo(c).then((q) => [c.symbol, q])));
    for (const r of res) if (r.status === 'fulfilled') quotes[r.value[0]] = r.value[1];
  }
  return {
    updatedAt: new Date().toISOString(),
    provider: key ? 'Twelve Data' : 'Yahoo Finance (unofficial, personal use)',
    companies: COMPANIES.map((c) => ({ ...c, quote: quotes[c.symbol] || null })),
    privateLabs: PRIVATE_LABS,
  };
}

export async function getMarkets() {
  if (cache.data && Date.now() - cache.at < TTL) return cache.data;
  if (!cache.pending) {
    cache.pending = load()
      .then((data) => { cache = { at: Date.now(), data, pending: null }; return data; })
      .catch((e) => { cache.pending = null; if (cache.data) return cache.data; throw e; });
  }
  return cache.pending;
}
