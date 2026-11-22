// Minimal, dependency-free RSS 2.0 / Atom parser. Feed content is untrusted:
// we only extract text and URLs, and strip all markup before it reaches the UI.

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

export function decodeEntities(s) {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === '#') {
      const code = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      try { return String.fromCodePoint(code); } catch { return ''; }
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}

function unwrapCdata(s) {
  return s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
}

export function stripHtml(s) {
  return decodeEntities(
    unwrapCdata(s)
      .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
  )
    .replace(/<[^>]+>/g, ' ') // entity-encoded HTML (e.g. &lt;p&gt;) decoded above
    .replace(/\s+/g, ' ')
    .trim();
}

function tag(block, name) {
  const re = new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, 'i');
  const m = block.match(re);
  return m ? unwrapCdata(m[1]).trim() : '';
}

function atomLink(block) {
  const links = [...block.matchAll(/<link\b([^>]*?)\/?>/gi)].map((m) => m[1]);
  const pick = links.find((a) => /rel=["']alternate["']/i.test(a)) || links.find((a) => !/rel=/i.test(a)) || links[0];
  const href = pick?.match(/href=["']([^"']+)["']/i);
  return href ? decodeEntities(href[1]) : '';
}

function safeUrl(u) {
  try {
    const url = new URL(u.trim());
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : '';
  } catch {
    return '';
  }
}

function findImage(block) {
  const b = decodeEntities(unwrapCdata(block));
  const m =
    b.match(/<media:(?:content|thumbnail)[^>]*?url=["']([^"']+)["']/i) ||
    b.match(/<enclosure[^>]*?url=["']([^"']+\.(?:jpe?g|png|webp|gif)[^"']*)["']/i) ||
    b.match(/<enclosure(?=[^>]*type=["']image)[^>]*?url=["']([^"']+)["']/i) ||
    b.match(/<img[^>]*?src=["']([^"']+)["']/i);
  if (!m) return '';
  const u = safeUrl(m[1]);
  // Skip tracking pixels / share buttons
  return /feedburner|pixel|gravatar|share|1x1|emoji|wp-includes/i.test(u) ? '' : u.replace(/^http:/, 'https:');
}

export function parseFeed(xml) {
  const isAtom = /<feed[\s>]/i.test(xml.slice(0, 2000));
  const blocks = isAtom
    ? [...xml.matchAll(/<entry[\s>][\s\S]*?<\/entry>/gi)].map((m) => m[0])
    : [...xml.matchAll(/<item[\s>][\s\S]*?<\/item>/gi)].map((m) => m[0]);

  return blocks.map((b) => {
    const title = stripHtml(tag(b, 'title'));
    const link = safeUrl(isAtom ? atomLink(b) : decodeEntities(tag(b, 'link')) || tag(b, 'guid'));
    const rawDate = isAtom
      ? tag(b, 'published') || tag(b, 'updated')
      : tag(b, 'pubDate') || tag(b, 'dc:date');
    const body = isAtom
      ? tag(b, 'summary') || tag(b, 'content')
      : tag(b, 'description') || tag(b, 'content:encoded');
    const date = rawDate ? new Date(rawDate) : null;
    return {
      title,
      link,
      date: date && !isNaN(date) ? date.toISOString() : null,
      summary: stripHtml(body).slice(0, 600),
      image: findImage(b),
    };
  }).filter((i) => i.title && i.link);
}
