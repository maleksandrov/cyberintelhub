// Heuristic enrichment: attack category, target, CVEs, exploit status,
// MITRE ATT&CK / ATLAS hints. Fast, offline, and deterministic.

const CVE_RE = /\bCVE-\d{4}-\d{4,7}\b/gi;

// [label, regex, ATT&CK/ATLAS technique hint]
const CATEGORIES = [
  ['Prompt injection', /prompt[\s-]?injection|jailbreak|indirect injection/i, 'AML.T0051'],
  ['AI agent abuse', /\b(ai|llm) agents?\b|agentic|\bmcp\b|model context protocol|tool[\s-]?(call|invocation)|copilot|coding assistant/i, 'AML.T0053'],
  ['RAG / data poisoning', /\brag\b|retrieval[\s-]augmented|data poisoning|model poisoning|training data/i, 'AML.T0020'],
  ['Model theft / extraction', /model (theft|extraction|stealing)|weights? (leak|stolen)/i, 'AML.T0024'],
  ['RCE', /remote code execution|\brce\b|code execution|command injection/i, 'T1203'],
  ['Privilege escalation', /privilege escalation|\blpe\b|elevation of privilege|root access/i, 'T1068'],
  ['Auth bypass', /auth(entication)? bypass|authorization bypass|account takeover|\bato\b|\bmfa\b bypass/i, 'T1556'],
  ['SSRF', /\bssrf\b|server[\s-]side request forgery/i, 'T1190'],
  ['SQL injection', /sql injection|\bsqli\b/i, 'T1190'],
  ['XSS', /\bxss\b|cross[\s-]site scripting/i, 'T1189'],
  ['Deserialization', /deserializ/i, 'T1190'],
  ['Path traversal', /path traversal|directory traversal|arbitrary file (read|write)/i, 'T1083'],
  ['Memory corruption', /buffer overflow|use[\s-]after[\s-]free|heap overflow|out[\s-]of[\s-]bounds|memory corruption|type confusion/i, 'T1203'],
  ['Supply chain', /supply[\s-]chain|malicious (npm|pypi|package)|typosquat|dependency confusion/i, 'T1195'],
  ['Ransomware', /ransomware/i, 'T1486'],
  ['Phishing', /phishing|smishing|vishing|credential harvest/i, 'T1566'],
  ['Malware', /malware|backdoor|trojan|infostealer|stealer|botnet|loader|\brat\b/i, 'T1204'],
  ['Data breach', /data breach|breach(ed)?|leak(ed)? data|exposed .{0,20}records/i, 'T1530'],
  ['DoS', /denial[\s-]of[\s-]service|\bddos\b/i, 'T1498'],
];

const TARGETS = [
  ['AI model / agent', /\b(llm|gpt|claude|gemini|chatgpt|openai|anthropic|ai model|ai agent|copilot|mcp)\b/i],
  ['Cloud', /\b(aws|azure|gcp|google cloud|kubernetes|k8s|s3 bucket|entra|okta|saas)\b/i],
  ['Web application', /\b(wordpress|plugin|web app|php|react|next\.js|node\.js|api|browser|chrome|firefox)\b/i],
  ['Network device', /\b(router|firewall|vpn|fortinet|fortigate|cisco|palo alto|ivanti|citrix|sonicwall|juniper)\b/i],
  ['Operating system', /\b(windows|linux|kernel|macos|ios|android)\b/i],
  ['Open-source package', /\b(npm|pypi|crates\.io|rubygems|maven|github action)\b/i],
];

const ACTIVE = /actively exploited|exploited in the wild|under active exploitation|zero[\s-]day|0[\s-]day|in-the-wild/i;
const POC = /proof[\s-]of[\s-]concept|\bpoc\b|exploit (code|released|published|available)|public exploit|metasploit/i;

const AI_RE = /\b(ai|llm|llms|gpt|genai|generative ai|machine learning|prompt|chatgpt|claude|gemini|copilot|agentic|mcp|deepfake)\b/i;
// Advisory feeds mention "AI" in product names constantly (e.g. "AI-Powered SEO plugin"), so require a real AI/ML-stack signal there.
const AI_STRICT = /\b(llms?|large language model|prompt injection|jailbreak|model context protocol|mcp server|langchain|llamaindex|llama\.cpp|ollama|vllm|comfyui|hugging ?face|transformers|pytorch|tensorflow|openai|anthropic|chatgpt|copilot|ai agents?|agentic|rag pipeline|vector (db|database)|inference server)\b/i;
const STRUCTURED = new Set(['CVEfeed', 'GitHub Advisories', 'Exploit-DB', 'Zero Day Initiative', 'CERT/CC VU Notes']);

export function extractCves(text) {
  return [...new Set((text.match(CVE_RE) || []).map((c) => c.toUpperCase()))];
}

// ctx: { kevSet: Set<cve>, pocSet: Set<cve> (CVEs with public PoC repos on GitHub) }
export function enrich(item, { kevSet, pocSet = new Set() }) {
  const text = `${item.title} ${item.summary}`;
  const { extraCves, ...rest } = item;
  const cves = [...new Set([...(extraCves || []), ...extractCves(text)])];

  const categories = [];
  const techniques = [];
  for (const [label, re, tech] of CATEGORIES) {
    if (re.test(text)) {
      categories.push(label);
      if (!techniques.includes(tech)) techniques.push(tech);
    }
  }
  const targets = TARGETS.filter(([, re]) => re.test(text)).map(([l]) => l);

  const inKev = cves.filter((c) => kevSet.has(c));
  let exploit = 'none';
  if (inKev.length || ACTIVE.test(text)) exploit = 'active';
  const pocCves = cves.filter((c) => pocSet.has(c));
  if (exploit === 'none' && (POC.test(text) || item.source === 'Exploit-DB' || pocCves.length)) exploit = 'poc';
  if (exploit === 'none' && cves.length) exploit = 'disclosed';

  const isAi = item.layer === 'ai' || (STRUCTURED.has(item.source) ? AI_STRICT.test(text) : AI_RE.test(text) || categories.some((c) => /prompt|agent|rag|model/i.test(c)));

  return { ...rest, cves, kevCves: inKev, pocCves, categories: categories.slice(0, 4), techniques: techniques.slice(0, 4), targets, exploit, isAi };
}
