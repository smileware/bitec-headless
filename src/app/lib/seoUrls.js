/**
 * SEO URL helpers: canonical + hreflang path construction.
 *
 * Canonical domain: https://www.bitec.co.th
 *   - English lives at the root ("/", "/about-bitec", ...)
 *   - Thai lives under the "/th" prefix ("/th", "/th/about-bitec", ...)
 *
 * Override the base in non-production environments with NEXT_PUBLIC_SITE_URL
 * (e.g. a preview URL) — but default to the real canonical domain so a missing
 * env var can never emit a wrong canonical on production.
 */

const DEFAULT_SITE_URL = 'https://www.bitec.co.th';

/** Hostname of the canonical production site. */
const CANONICAL_HOST = 'www.bitec.co.th';

/**
 * True when the current deployment is NOT the canonical production host and
 * should therefore be kept out of search indexes (preview *.vercel.app builds,
 * and any non-production Vercel environment). Used by robots.js and by each
 * page's metadata `robots` flag.
 *
 * Signals (all server-side):
 *   - VERCEL_ENV: "production" only on the production deployment; "preview"
 *     and "development" are non-canonical.
 *   - NEXT_PUBLIC_SITE_URL: if explicitly set to a non-canonical host, honour it.
 *
 * Defaults to indexable when nothing indicates a preview, so a misconfigured
 * env can't accidentally deindex production.
 */
export function isNoindexHost() {
  // Explicit override: a site URL pointing somewhere other than the canonical host.
  const explicit = process.env.NEXT_PUBLIC_SITE_URL;
  if (explicit) {
    try {
      const h = new URL(explicit).hostname;
      if (h && h !== CANONICAL_HOST) return true;
    } catch {
      /* ignore malformed override */
    }
  }

  // Vercel environment: anything other than an explicit "production" is preview/dev.
  const vercelEnv = process.env.VERCEL_ENV;
  if (vercelEnv && vercelEnv !== 'production') return true;
  // Production is served on www.bitec.co.th. Return before the VERCEL_URL
  // check: on Vercel, VERCEL_URL is the per-deployment *.vercel.app hostname
  // even for production, so checking it would noindex the live site.
  if (vercelEnv === 'production') return false;

  // Outside Vercel's env (e.g. a self-hosted build), a *.vercel.app URL is
  // never the canonical host.
  const vercelUrl = process.env.VERCEL_URL || '';
  if (vercelUrl.endsWith('.vercel.app')) return true;

  return false;
}

/**
 * The canonical site origin, without a trailing slash.
 * @returns {string}
 */
export function getSiteUrl() {
  const raw = process.env.NEXT_PUBLIC_SITE_URL || DEFAULT_SITE_URL;
  return raw.replace(/\/+$/, '');
}

/**
 * Build the canonical PATH (leading slash, no trailing slash except root)
 * for a page, given the slug used by getPageBySlug and its language.
 *
 * @param {Object} opts
 * @param {string} [opts.slug] slug as passed to getPageBySlug ("/", "about-bitec", "plan-an-event/exhibition")
 * @param {'th'|'en'|null} [opts.language] "th" for Thai, "en"/null for English
 * @returns {string} e.g. "/", "/about-bitec", "/th", "/th/about-bitec"
 */
export function buildCanonicalPath({ slug, language } = {}) {
  const isTH = language === 'th';

  // Normalise the slug: strip leading/trailing slashes, treat "/" and "home" as root.
  let clean = (slug || '').replace(/^\/+|\/+$/g, '');
  if (clean === '' || clean === '/' || clean === 'home') {
    clean = '';
  }

  const prefix = isTH ? '/th' : '';

  if (clean === '') {
    // Root of the language: "/" for EN, "/th" for TH.
    return prefix || '/';
  }

  return `${prefix}/${clean}`;
}

/**
 * Build an absolute canonical URL for a page.
 * @param {Object} opts see buildCanonicalPath
 * @returns {string} absolute URL on the canonical domain
 */
export function buildCanonicalUrl(opts) {
  const path = buildCanonicalPath(opts);
  return path === '/' ? `${getSiteUrl()}/` : `${getSiteUrl()}${path}`;
}

/**
 * Build the hreflang language map for a page, for Next's `alternates.languages`.
 *
 * EN and TH share the same slug (verified against WPML): the only difference is
 * the "/th" prefix. So the EN/TH pair is derived from the language-neutral slug —
 * never from `page.slug`, which WPGraphQL returns as the last path segment only
 * (e.g. nested "plan-and-event/exhibition" comes back as just "exhibition").
 *
 * Pass `slug` WITHOUT any language prefix, exactly as getPageBySlug receives it
 * (e.g. "/", "about-bitec", "plan-and-event/exhibition").
 *
 * @param {Object} opts
 * @param {string} [opts.slug] language-neutral slug
 * @returns {{ en: string, th: string, 'x-default': string }}
 */
export function buildLanguageAlternates({ slug } = {}) {
  const en = buildCanonicalUrl({ slug, language: 'en' });
  const th = buildCanonicalUrl({ slug, language: 'th' });
  return {
    en,
    th,
    'x-default': en,
  };
}
