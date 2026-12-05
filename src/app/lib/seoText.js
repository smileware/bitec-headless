// Plain-text helpers for <title> / meta description built from WordPress HTML.
//
// WordPress content from GreenShift starts with inline <style> blocks, so a
// naive tag strip (`replace(/<[^>]*>/g, '')`) leaves raw CSS as the "text" and
// Google shows `#gspb_row-id-…{justify-content:…}` as the search snippet.

const NAMED_ENTITIES = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ndash: '–',
  mdash: '—',
  hellip: '…',
  lsquo: '‘',
  rsquo: '’',
  ldquo: '“',
  rdquo: '”',
};

/** Decode HTML entities (WordPress returns titles like `Trade &amp; Exhibition`). */
export function decodeEntities(value) {
  return String(value || '').replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (match, code) => {
    if (code[0] === '#') {
      const n = code[1].toLowerCase() === 'x'
        ? Number.parseInt(code.slice(2), 16)
        : Number.parseInt(code.slice(1), 10);
      return Number.isFinite(n) ? String.fromCodePoint(n) : match;
    }
    return NAMED_ENTITIES[code.toLowerCase()] ?? match;
  });
}

/** HTML → readable plain text: drops style/script blocks, tags and extra whitespace. */
export function htmlToText(html) {
  const text = String(html || '')
    .replace(/<(style|script|noscript|svg|template)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<[^>]*>/g, ' ');
  return decodeEntities(text).replace(/\s+/g, ' ').trim();
}

/** Meta description from HTML: plain text, cut on a word boundary near `max`. */
export function htmlToDescription(html, max = 160) {
  const text = htmlToText(html);
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  const lastSpace = cut.lastIndexOf(' ');
  // Thai has no spaces between words; only back off to a space when it is close.
  const trimmed = lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut;
  return `${trimmed.replace(/[\s,.;:–—-]+$/, '')}…`;
}
