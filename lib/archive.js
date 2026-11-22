// Story archive: every article ever seen keeps a permanent page, even after it
// drops out of its RSS feed. Append-only JSONL on disk + in-memory index.
//   data/archive.jsonl   one JSON object per line; later lines override earlier ones
import fs from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import readline from 'node:readline';

const KEEP_DAYS = Number(process.env.ARCHIVE_DAYS) || 365;
const MUTABLE = ['exploit', 'kevCves', 'pocCves', 'alsoIn', 'clusterId', 'categories', 'techniques', 'targets', 'isAi', 'image', 'coverage'];

export class Archive {
  constructor(file) {
    this.file = file;
    this.items = new Map(); // id -> item
    this.byCve = new Map(); // cve -> Set(id)
  }

  index(item) {
    this.items.set(item.id, item);
    for (const c of item.cves || []) {
      if (!this.byCve.has(c)) this.byCve.set(c, new Set());
      this.byCve.get(c).add(item.id);
    }
  }

  async load() {
    try {
      const rl = readline.createInterface({ input: createReadStream(this.file), crlfDelay: Infinity });
      for await (const line of rl) {
        if (!line.trim()) continue;
        try { this.index(JSON.parse(line)); } catch { /* skip corrupt line */ }
      }
    } catch (e) {
      if (e.code !== 'ENOENT') throw e;
    }
    await this.compact();
    return this.items.size;
  }

  // Rewrite the file without duplicates and without items older than KEEP_DAYS.
  async compact() {
    const cutoff = Date.now() - KEEP_DAYS * 86400e3;
    for (const [id, i] of this.items) if (i.date && Date.parse(i.date) < cutoff) this.items.delete(id);
    this.byCve.clear();
    for (const i of this.items.values()) this.index(i);
    const tmp = `${this.file}.tmp`;
    await fs.writeFile(tmp, [...this.items.values()].map((i) => JSON.stringify(i)).join('\n') + (this.items.size ? '\n' : ''));
    await fs.rename(tmp, this.file);
  }

  // Merge the latest refresh: new stories are appended, known ones get their live fields updated.
  async ingest(items, clusters) {
    const lines = [];
    const now = new Date().toISOString();
    for (const it of items) {
      const c = it.clusterId && clusters[it.clusterId];
      const coverage = c ? c.members.filter((id) => id !== it.id).map((id) => items.find((x) => x.id === id)).filter(Boolean)
        .map(({ id, title, source, link, date }) => ({ id, title, source, link, date })) : undefined;
      const prev = this.items.get(it.id);
      const snapshot = { ...it, coverage: coverage?.length ? coverage : prev?.coverage, firstSeen: prev?.firstSeen || now, lastSeen: now };
      const changed = !prev || MUTABLE.some((k) => JSON.stringify(prev[k]) !== JSON.stringify(snapshot[k]));
      if (changed) lines.push(JSON.stringify(snapshot));
      this.index(snapshot);
    }
    if (lines.length) await fs.appendFile(this.file, lines.join('\n') + '\n');
    return lines.length;
  }

  get(id) { return this.items.get(id) || null; }

  forCve(cve) {
    return [...(this.byCve.get(cve) || [])].map((id) => this.items.get(id)).filter(Boolean)
      .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  }

  recent(limit = 5000) {
    return [...this.items.values()].sort((a, b) => (b.date || '').localeCompare(a.date || '')).slice(0, limit);
  }

  related(item, limit = 6) {
    const score = (x) => {
      if (x.id === item.id) return -1;
      let s = 0;
      if (x.cves?.some((c) => item.cves?.includes(c))) s += 5;
      s += (x.categories || []).filter((c) => item.categories?.includes(c)).length * 2;
      if (x.isAi && item.isAi) s += 1;
      const dt = Math.abs(Date.parse(x.date || 0) - Date.parse(item.date || 0)) / 86400e3;
      return s > 0 ? s - Math.min(dt, 14) / 7 : -1;
    };
    const out = [...this.items.values()].map((x) => [score(x), x]).filter(([s]) => s > 0)
      .sort((a, b) => b[0] - a[0]).slice(0, limit).map(([, x]) => x);
    if (out.length < limit) { // fill with the latest stories from the same section
      const have = new Set([item.id, ...out.map((x) => x.id), ...(item.coverage || []).map((c) => c.id)]);
      out.push(...this.recent(300).filter((x) => !have.has(x.id) && x.layer === item.layer).slice(0, limit - out.length));
    }
    return out;
  }
}

export function slugify(title) {
  return title.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80).replace(/-+$/, '') || 'story';
}
export const storyPath = (item) => `/story/${item.id}/${slugify(item.title)}`;
