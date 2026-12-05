import { cache } from 'react';
import { decodeEntities } from './seoText';
import { getSiteUrl } from './seoUrls';

/**
 * Rank Math SEO → Next metadata (SEO audit slide 11 / 51: "ต่อ Next.js ↔ Rank Math").
 *
 * Editors (BX) manage Title / Meta description / robots per page in Rank Math.
 * Rank Math's "Headless CMS Support" (Rank Math → General Settings → Others)
 * exposes GET /wp-json/rankmath/v1/getHead?url=…&lang=… returning the <head>
 * HTML WordPress would render. We read only what the frontend should honour:
 *   - title / meta description (editor-controlled)
 *   - robots noindex (an editor can hide one page)
 *   - og:image (served through our own domain, never the backend host)
 * Canonical, hreflang and JSON-LD stay ours: Rank Math's point at the backend.
 *
 * Any failure returns null, so metadata falls back to the values derived from
 * the page itself; SEO tags must never take a page down.
 */

const WORDPRESS_ORIGIN = (
  process.env.API_DOMAIN || 'https://wordpress-1328545-5763448.cloudwaysapps.com/graphql'
).replace(/\/graphql\/?$/, '');

// Rank Math's default page title is "%title% %sep% %sitename%". When the title
// still has that shape, nobody customised it, so our "<title> | BITEC" format
// (same information, shorter) is used instead.
const WP_SITE_NAME = 'Bangkok International Trade & Exhibition Centre: BITEC';

const TIMEOUT_MS = 4000;

function wpPagePath(slug, language) {
  const clean = String(slug || '/').replace(/^\/+|\/+$/g, '');
  const prefix = language === 'th' ? '/th' : '';
  return clean ? `${prefix}/${clean}/` : `${prefix}/`;
}

function pick(head, regex) {
  const m = regex.exec(head);
  return m ? decodeEntities(m[1]).trim() : '';
}

/** Route an image through the canonical domain's image optimizer. */
function toCanonicalImageUrl(src) {
  if (!src) return '';
  return `${getSiteUrl()}/_next/image?url=${encodeURIComponent(src)}&w=1200&q=75`;
}

async function fetchRankMathHead(slug, language) {
  const lang = language === 'th' ? 'th' : 'en';
  const pageUrl = `${WORDPRESS_ORIGIN}${wpPagePath(slug, lang)}`;
  const endpoint = new URL('/wp-json/rankmath/v1/getHead', WORDPRESS_ORIGIN);
  endpoint.searchParams.set('url', pageUrl);
  endpoint.searchParams.set('lang', lang);

  try {
    const response = await fetch(endpoint, {
      // Cloudways WAF rejects some Accept values; */* always passes.
      headers: { Accept: '*/*' },
      // 'wp:page' → the WordPress save webhook (/api/revalidate, contentType
      // "page") also refreshes Rank Math values after an editor saves a page.
      next: { revalidate: 7200, tags: ['wp:seo', 'wp:page'] },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) return null;

    const data = await response.json();
    const head = data?.success ? String(data.head || '') : '';
    // Rank Math returns a generic site head (no canonical) when it cannot
    // resolve the URL to a post: treat that as "no data".
    if (!head || !/rel="canonical"/i.test(head)) return null;

    return {
      title: pick(head, /<title>([\s\S]*?)<\/title>/i),
      description: pick(head, /<meta\s+name="description"\s+content="([^"]*)"/i),
      robots: pick(head, /<meta\s+name="robots"\s+content="([^"]*)"/i),
      ogImage: pick(head, /<meta\s+property="og:image"\s+content="([^"]*)"/i),
    };
  } catch {
    return null;
  }
}

/** Raw Rank Math values for a page, or null. Cached per render. */
export const getRankMathHead = cache(fetchRankMathHead);

/**
 * Merge Rank Math values over our own fallbacks.
 *
 * @param {object} opts
 * @param {string} opts.slug      route slug ("/", "about-bitec", …)
 * @param {'th'|'en'|null} opts.language
 * @param {string} opts.pageTitle the WordPress page title (for default detection)
 * @param {string|object} opts.fallbackTitle
 * @param {string} opts.fallbackDescription
 * @param {string} [opts.fallbackImage] absolute image URL from WordPress
 * @param {boolean} [opts.keepFallbackDescription] keep ours even if Rank Math has one
 * @returns {Promise<{title, description, image, noindex}>}
 */
export async function resolveSeoMeta({
  slug,
  language,
  pageTitle,
  fallbackTitle,
  fallbackDescription,
  fallbackImage,
  keepFallbackDescription = false,
}) {
  const rm = await getRankMathHead(slug, language);

  let title = fallbackTitle;
  if (rm?.title) {
    const isDefault =
      rm.title === WP_SITE_NAME ||
      rm.title === `${decodeEntities(pageTitle)} - ${WP_SITE_NAME}`;
    if (!isDefault) title = { absolute: rm.title };
  }

  const description =
    (!keepFallbackDescription && rm?.description) || fallbackDescription;

  return {
    title,
    description,
    image: toCanonicalImageUrl(rm?.ogImage || fallbackImage),
    noindex: /\bnoindex\b/i.test(rm?.robots || ''),
  };
}
