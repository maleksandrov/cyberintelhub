// Privacy-friendly, self-served sponsorships.
// Ads are defined by you in ads.json (see ads.example.json). There is no ad network,
// no tracking pixels, no cookies, no impression or click logging: an ad is just
// an image + text + link, rendered like any other content.
import fs from 'node:fs/promises';

export const SLOTS = {
  leaderboard: { label: 'Leaderboard', where: 'Below the ticker, top of every page', size: '970×90 (wide banner, scales down on mobile)' },
  sidebar: { label: 'Sidebar', where: 'Right column on the front page and section pages', size: '300×250 (card)' },
  infeed: { label: 'In-feed', where: 'Between front-page sections and every 12 stories in lists', size: 'Native story card (image 3:2 + headline + text)' },
  footer: { label: 'Footer', where: 'Above the footer on every page', size: '970×90 (wide banner)' },
};

let cache = { at: 0, mtime: 0, value: { enabled: false, slots: {} } };

function valid(ad) {
  try {
    const u = new URL(ad.url);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return false;
  } catch { return false; }
  if (ad.image && !/^(https:\/\/|\/ads\/)/.test(ad.image)) return false;
  return Boolean(ad.sponsor && (ad.title || ad.image));
}

export async function loadAds(file) {
  try {
    const st = await fs.stat(file);
    if (st.mtimeMs === cache.mtime && Date.now() - cache.at < 60e3) return cache.value;
    const cfg = JSON.parse(await fs.readFile(file, 'utf8'));
    const today = new Date().toISOString().slice(0, 10);
    const slots = {};
    for (const name of Object.keys(SLOTS)) {
      slots[name] = (cfg.slots?.[name] || [])
        .filter(valid)
        .filter((a) => (!a.start || a.start <= today) && (!a.end || a.end >= today))
        .map(({ id, sponsor, title, text, image, url, cta }) => ({ id, sponsor, title, text, image, url, cta }));
    }
    cache = { at: Date.now(), mtime: st.mtimeMs, value: { enabled: cfg.enabled !== false, contact: cfg.contact || '', slots } };
  } catch (e) {
    if (e.code !== 'ENOENT') console.warn('ads.json ignored:', e.message);
    cache = { at: Date.now(), mtime: 0, value: { enabled: false, slots: {} } };
  }
  return cache.value;
}
