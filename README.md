# Cyber Intel Hub

A personal cybersecurity and AI-hacking news feed, built from `notes.md`. It needs Node 20+. The UI uses Bootstrap 5 and Bootstrap Icons, served locally from `node_modules`.

```bash
npm install
npm start            # http://localhost:1234
```

## What it does
- **Collects** 24 RSS/Atom feeds (news, threat intel, exploits, AI security, AppSec), **GitHub Security Advisories** (high/critical), **new GitHub PoC repositories** (last 14 days), the **CISA KEV** catalog and **FIRST EPSS** scores, refreshing every 30 min. Results are cached in `data/cache.json`.
- **Watchlist**: track vendors, products, packages or CVEs. Matches are highlighted everywhere, shown on the front page and the watchlist page (including your products in CISA KEV), with optional desktop notifications and server-side Slack alerts.
- **Prioritization**: EPSS (probability of exploitation in the next 30 days) on CVE tags, the KEV table and trending CVEs. Each CVE gets a timeline: NVD published, first news coverage, first PoC, added to KEV, due date.
- **Normalizes**: strips tracking params, removes duplicate URLs and duplicate titles across sources, extracts CVEs.
- **Tags each item** with keyword rules (`lib/enrich.js`): attack type, target, MITRE ATT&CK/ATLAS hints, and exploit status (actively exploited if in KEV or "in the wild", PoC, or disclosed).
- **News-site UI**: masthead, lead story, section fronts, an "exploited" ticker, a sidebar (actively exploited, trending CVEs, new KEV entries), article images, and dark mode.
- **Story clusters** (time.mk-style, `lib/cluster.js`): articles about the same event from different outlets are grouped into one story with an "N articles · N sources" badge and a full-coverage view. Stories covered by more outlets rank higher on the front page.
- **Two layouts per section**: *Newspaper* (editorial) or *Analyst* (dense, sortable table with EPSS/KEV/status, plus j/k/Enter/o shortcuts). Research & PoCs and Exploited default to Analyst.
- **Themes**: Light, Dark and Terminal (monospace, high-contrast). Stories without images show a small banner crediting the original publisher.
- **Sections**: Front Page, Exploited, AI Security, Threat Intel, Research & PoCs, News, Vulnerabilities (KEV table, NVD CVE lookup, OSV dependency check), Prompts, Sources (feed health).
- **Prompt builder** (`public/prompts.js`): turns any story, CVE, the day's top stories or pasted text into a structured prompt (technical breakdown, exposure check, patch plan, detection rules, threat hunt, safe validation, AI app threat model, executive brief, daily briefing). Your role and stack are saved in the browser. Includes prompting best practices and curated sources. Prompts are generated locally and nothing is sent to an AI provider.

## Config (env vars)
| Var | Default | |
|---|---|---|
| `PORT` | 1234 | |
| `REFRESH_MINUTES` | 30 | feed refresh interval |
| `NVD_API_KEY` | none | optional; raises the NVD rate limit |
| `GITHUB_TOKEN` | none | optional; raises GitHub API limits (advisories and PoC search) |
| `PUBLIC_MODE` | off | `1` = snippets capped at 200 chars, no publisher images, manual refresh disabled |
| `CONTACT_EMAIL` | none | shown in the footer for takedown requests |
| `WATCHLIST` | none | comma-separated terms for server-side alerts, e.g. `fortinet,okta,next.js` |
| `TWELVEDATA_API_KEY` | none | licensed market data for the Markets page (default: Yahoo, personal use only) |
| `BASE_URL` | request host | your public URL, used for canonical links and the sitemap |
| `ARCHIVE_DAYS` | 365 | how long story pages are kept |
| `SLACK_WEBHOOK_URL` | none | Slack incoming webhook; new `WATCHLIST` matches are posted after each refresh |

## API
`GET /api/state` · `POST /api/refresh` · `GET /api/cve/CVE-YYYY-NNNN` · `GET /api/osv?ecosystem=npm&name=next&version=14.0.0`

## Add a source
Edit `lib/sources.js`.

## Markets
`#/markets` shows share prices of 12 listed AI companies and 8 cybersecurity companies: price, day change, a 1-month chart, 3-month history, 52-week range, and each company's stories from your feed. Private labs (OpenAI, Anthropic, xAI, Mistral) show news only. Companies and their news keywords are configured in `lib/markets.js`.

- **Default data source:** Yahoo Finance's public chart endpoint. No key needed, but it's **unofficial and for personal use only**.
- **For a public or commercial site:** set `TWELVEDATA_API_KEY` to use Twelve Data, a licensed provider. Displaying exchange data publicly may need a paid plan, so check the provider's terms.
- Data is fetched by the server and cached for 10 minutes. Prices are delayed and are not investment advice.

## Permanent pages (shareable, indexable)
- **`/story/<id>/<slug>`**: every article gets its own server-rendered page with the summary, a credited link to the original, the intel brief, full coverage from other outlets and related stories. The id is a hash of the article URL, so it never changes between refreshes.
- **`/cve/<CVE-ID>`**: NVD details, CISA KEV, EPSS, a timeline, news coverage and PoC repositories, generated on request.
- **Archive**: every story ever seen is kept in `data/archive.jsonl` (default 365 days, `ARCHIVE_DAYS`), so links keep working after articles drop out of their feeds.
- **SEO**: canonical URLs, meta and Open Graph tags, `/sitemap.xml` and `/robots.txt`. Set `BASE_URL=https://your-domain` in production so canonical links and the sitemap use your real domain.

## Advertising
Ads are self-served sponsorships: no ad network, no scripts, no tracking. Copy `ads.example.json` to `ads.json` and fill in any of the four slots:

| Slot | Where | Size |
|---|---|---|
| `leaderboard` | Below the ticker, top of every page | 970×90 banner |
| `sidebar` | Right column, front page and section pages | 300×250 card |
| `infeed` | Between front-page sections and every 12 stories | native story card |
| `footer` | Above the footer, every page | 970×90 banner |

Each ad has `sponsor`, `title`, `text`, `image` (a file in `public/ads/` or an https URL, loaded through the image proxy), `url`, `cta`, and optional `start`/`end` dates. Ads are labeled "Sponsored", links use `rel="sponsored noopener noreferrer"`, and changes are picked up within a minute. Open `/?adpreview` to see every slot outlined on the live site. Advertisers get an info page at `#/advertise`.

## Privacy: nothing is collected
- **No cookies**: the server never sets any, so no cookie banner is needed.
- **No analytics, trackers or third-party scripts**: all JS, CSS and fonts are served locally.
- **No request logging**: the app doesn't record IPs, user agents or visited pages. Errors log only the path.
- **No third-party connections from the browser**: article images and favicons go through `/api/img` and `/api/favicon`, which fetch them server-side and only for URLs the app itself put on the page (not an open proxy; SVG is blocked). The CSP (`default-src 'self'; img-src 'self' data:`) blocks anything else.
- **No referrers** on outbound links; `Permissions-Policy` opts out of Topics, Protected Audience and Attribution Reporting.
- **Local-only settings**: theme, watchlist, layout and prompt-builder details live in the visitor's `localStorage` and are never sent anywhere. `#/privacy` lists them and has a delete-all button.

**When you deploy:** your hosting provider, reverse proxy (nginx, Caddy) or CDN (Cloudflare) may keep access logs with IP addresses. Turn those off (e.g. `access_log off;` in nginx) so the privacy page stays true.

## Deploying for free

### Option A: Render (easiest, free tier)
1. Push this repo to GitHub.
2. Go to [render.com](https://render.com), sign in with GitHub, then **New → Blueprint** and pick this repo. `render.yaml` configures everything.
3. When asked, set `BASE_URL` to the URL Render gives you (e.g. `https://cyberintelhub.onrender.com`) and optionally `CONTACT_EMAIL`.
4. Every push to `main` redeploys automatically. Health check: `/healthz`.

**Free-tier limits:** the service sleeps after ~15 minutes without visitors, so the first visit after that takes ~30–60 seconds while it wakes up and fetches the feeds. The disk is also temporary: `data/` (cache and story archive) is wiped on every deploy or restart, so old `/story/…` links only last until then. For permanent story links, use a host with a persistent disk (Option B, or a paid Render disk mounted at `/app/data`).

### Option B: Docker (Koyeb, Fly.io, Railway, any VPS)
```bash
docker build -t cyberintelhub .
docker run -d -p 8080:8080 -v cyberintel-data:/app/data -e BASE_URL=https://your-domain cyberintelhub
```
The `-v` volume keeps the story archive between restarts.

### Before going public
- Market prices use Yahoo's unofficial endpoint, which is for **personal use only**. Set `TWELVEDATA_API_KEY` (licensed) or remove the Markets section for a public site.
- Consider `PUBLIC_MODE=1` (shorter snippets, no publisher images) until you have publishers' permission.
- Turn off access logging at your host or CDN, so the privacy promises stay true.

## Publishing it
Run with `PUBLIC_MODE=1 CONTACT_EMAIL=you@example.com npm start`. Check each publisher's terms, and remove any feed on request.

## Safety
GitHub "PoC" repositories are unverified and often fake or malicious. The UI warns about this, but never run them outside an isolated VM.

Feed content is treated as untrusted. It's rendered as plain text only (no `innerHTML`), behind a strict CSP, and no downloaded content is ever run.
