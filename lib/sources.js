// Feed sources from notes.md, grouped by intelligence layer.
// layer: news | threat | exploit | vendor | ai | appsec
export const FEEDS = [
  // Cybersecurity news
  { name: 'BleepingComputer', url: 'https://www.bleepingcomputer.com/feed/', layer: 'news' },
  { name: 'The Hacker News', url: 'https://feeds.feedburner.com/TheHackersNews', layer: 'news', home: 'https://thehackernews.com' },
  { name: 'Krebs on Security', url: 'https://krebsonsecurity.com/feed/', layer: 'news' },
  { name: 'The Record', url: 'https://therecord.media/feed', layer: 'news' },
  { name: 'Dark Reading', url: 'https://www.darkreading.com/rss.xml', layer: 'news' },
  { name: 'SecurityWeek', url: 'https://www.securityweek.com/feed/', layer: 'news' },

  // Threat intelligence
  { name: 'SANS ISC', url: 'https://isc.sans.edu/rssfeed.xml', layer: 'threat' },
  { name: 'Unit 42', url: 'https://unit42.paloaltonetworks.com/feed/', layer: 'threat' },
  { name: 'Cisco Talos', url: 'https://blog.talosintelligence.com/rss/', layer: 'threat' },
  { name: 'Check Point Research', url: 'https://research.checkpoint.com/feed/', layer: 'threat' },
  { name: 'The DFIR Report', url: 'https://thedfirreport.com/feed/', layer: 'threat' },
  { name: 'Google Threat Intelligence', url: 'https://cloudblog.withgoogle.com/topics/threat-intelligence/rss/', layer: 'threat' },
  { name: 'Microsoft Security', url: 'https://www.microsoft.com/en-us/security/blog/feed/', layer: 'threat' },

  // Exploits & vulnerabilities
  { name: 'Exploit-DB', url: 'https://www.exploit-db.com/rss.xml', layer: 'exploit' },
  { name: 'Zero Day Initiative', url: 'https://www.zerodayinitiative.com/rss/published/', layer: 'exploit' },
  { name: 'CERT/CC VU Notes', url: 'https://www.kb.cert.org/vuls/atomfeed/', layer: 'exploit' },
  { name: 'CVEfeed', url: 'https://cvefeed.io/rssfeed/latest.xml', layer: 'exploit' },
  { name: 'Google Project Zero', url: 'https://projectzero.google/feed.xml', layer: 'exploit' },

  // AI security
  { name: 'Simon Willison', url: 'https://simonwillison.net/atom/everything/', layer: 'ai' },
  { name: 'Embrace The Red', url: 'https://embracethered.com/blog/index.xml', layer: 'ai' },
  { name: 'OWASP GenAI', url: 'https://genai.owasp.org/feed/', layer: 'ai' },

  // Web & application security / tooling
  { name: 'PortSwigger Research', url: 'https://portswigger.net/research/rss', layer: 'appsec' },
  { name: 'ProjectDiscovery', url: 'https://blog.projectdiscovery.io/rss/', layer: 'appsec' },
  { name: 'Schneier on Security', url: 'https://www.schneier.com/feed/atom/', layer: 'appsec' },
];

export const KEV_URL = 'https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json';
export const NVD_URL = 'https://services.nvd.nist.gov/rest/json/cves/2.0';
export const OSV_URL = 'https://api.osv.dev/v1/query';
