import { getSitemapEntries } from './lib/api';
import { getSiteUrl, buildCanonicalUrl } from './lib/seoUrls';

export const revalidate = 7200;

/**
 * Core routes we always include even if the WP query fails. Language-neutral
 * slugs ("/" = home). Keep in sync with the real top-level pages.
 */
const CORE_SLUGS = [
  '/',
  'about-bitec',
  'bitec-live',
];

/**
 * Build EN + TH <url> entries for one language-neutral slug, with hreflang
 * alternates (Google reads `alternates.languages` in the sitemap too).
 */
function urlPair(slug, lastModified) {
  const enUrl = buildCanonicalUrl({ slug, language: 'en' });
  const thUrl = buildCanonicalUrl({ slug, language: 'th' });
  const alternates = { languages: { en: enUrl, th: thUrl } };
  const common = lastModified ? { lastModified } : {};
  return [
    { url: enUrl, ...common, alternates },
    { url: thUrl, ...common, alternates },
  ];
}

export default async function sitemap() {
  const seen = new Set();
  const out = [];

  const add = (slug, lastmod) => {
    const key = slug === '/' ? '/' : slug.replace(/^\/+|\/+$/g, '');
    if (seen.has(key)) return;
    seen.add(key);
    out.push(...urlPair(key || '/', lastmod ? new Date(lastmod) : undefined));
  };

  // Core pages first (always present).
  for (const s of CORE_SLUGS) add(s);

  // Dynamic entries from WordPress (best-effort; never throws).
  try {
    const entries = await getSitemapEntries();
    for (const e of entries) add(e.slug, e.lastmod);
  } catch {
    /* core pages still shipped */
  }

  return out;
}

// Ensure the base URL is importable for debugging / future split sitemaps.
export const SITE_URL = getSiteUrl();
