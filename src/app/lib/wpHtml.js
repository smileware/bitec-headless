/**
 * Server-side clean-ups for HTML that comes from WordPress (GreenShift blocks,
 * the footer reusable block, CPT bodies) before it is rendered.
 *
 * Pure string → string functions: the same output is produced on the server
 * and in any client re-render, so they cannot cause hydration mismatches.
 */

import { renamedSlug } from './slugRenames';

// Hosts that must never appear in visitor-facing links (SEO audit item #2):
// the old Vercel project domain / its deployment URLs, and the WordPress backend.
const VERCEL_HOST = /^bitec-headless(?:-[a-z0-9-]+)?\.vercel\.app$/i;
const WP_BACKEND_HOST = 'wordpress-1328545-5763448.cloudwaysapps.com';

// Backend paths that only exist on WordPress (media, PDFs, admin, API): those
// links must keep pointing at the backend or they would 404 on the frontend.
const WP_ONLY_PATH = /^\/(?:wp-content|wp-admin|wp-includes|wp-json|wp-login\.php|xmlrpc\.php)(?:\/|$)/i;

// Downloadable documents (Fact Sheet, Floor Plan, tool kits) are linked through
// our own domain: next.config proxies /wp-content/uploads/* to the backend, so
// visitors see www.bitec.co.th in the URL they download or share. Images and
// CSS stay on the backend host (no SEO gain, and they would cost bandwidth).
const WP_DOCUMENT_PATH = /^\/wp-content\/uploads\/[^?#]+\.(?:pdf|zip|docx?|xlsx?|pptx?)(?:[?#]|$)/i;

function toFrontendPath(rawPath) {
  // Split off ?query / #hash so trailing-slash clean-up only touches the path.
  const match = /^([^?#]*)(.*)$/.exec(rawPath || '');
  let path = match[1] || '/';
  const rest = match[2] || '';

  // English lives at the root; "/en" is a duplicate prefix (308 in next.config).
  path = path.replace(/^\/en(?=\/|$)/i, '') || '/';
  // The frontend serves paths without a trailing slash (otherwise a 308 hop).
  if (path.length > 1) path = path.replace(/\/+$/, '');
  // Renamed WordPress slugs (/plan-and-event → /plan-an-event): link straight
  // to the new URL instead of through a 308.
  path = renamedSlug(path);

  return `${path}${rest}`;
}

/**
 * Rewrite absolute links to the old Vercel domain or the WordPress backend into
 * root-relative frontend links, e.g.
 *   https://bitec-headless.vercel.app/about-bitec#awards → /about-bitec#awards
 *   https://wordpress-…cloudwaysapps.com/th/contact/     → /th/contact
 *   /plan-and-event/exhibition/                         → /plan-an-event/exhibition/
 *   https://wordpress-…cloudwaysapps.com/wp-content/uploads/x.pdf → /wp-content/uploads/x.pdf
 * Other /wp-content links (images, CSS) stay on the backend host.
 *
 * @param {string} html
 * @returns {string}
 */
export function rewriteInternalLinks(html) {
  if (!html || typeof html !== 'string') return html;

  return html
    .replace(
      /(\bhref=)(["'])(https?:)?\/\/([^/"'?#]+)([^"']*)\2/gi,
      (match, attr, quote, _scheme, host, rest) => {
        const isVercel = VERCEL_HOST.test(host);
        const isBackend = host.toLowerCase() === WP_BACKEND_HOST;
        if (!isVercel && !isBackend) return match;

        const path = rest.startsWith('/') ? rest : `/${rest}`;
        if (isBackend && WP_DOCUMENT_PATH.test(path)) return `${attr}${quote}${path}${quote}`;
        if (isBackend && WP_ONLY_PATH.test(path)) return match;

        return `${attr}${quote}${toFrontendPath(path)}${quote}`;
      }
    )
    .replace(
      // Root-relative links that still use a renamed slug.
      /(\bhref=)(["'])(\/(?!\/)[^"']*)\2/gi,
      (match, attr, quote, href) => {
        if (WP_ONLY_PATH.test(href)) return match;
        const [, path, rest] = /^([^?#]*)(.*)$/.exec(href);
        const renamed = renamedSlug(path);
        return renamed === path ? match : `${attr}${quote}${renamed}${rest}${quote}`;
      }
    );
}

/**
 * Give a CMS page exactly one <h1> (SEO audit item #11). Editors build page
 * titles with GreenShift "Heading" blocks set to H2, so pages had no H1 at all.
 * When the content has no <h1>, the first <h2> is promoted. GreenShift styles
 * headings by their #id / class, not by tag, so the look does not change.
 *
 * @param {string} html
 * @returns {string}
 */
export function ensureSingleH1(html, fallbackTitle) {
  if (!html || typeof html !== 'string') return html;
  if (/<h1[\s>]/i.test(html)) return html;

  // Promote the first H2; pages built without H2s (SAMA Garden, BEAT Active)
  // get their first H3 instead.
  for (const level of ['h2', 'h3']) {
    const heading = new RegExp(`<${level}(\\s[^>]*)?>([\\s\\S]*?)<\\/${level}>`, 'i');
    if (heading.test(html)) {
      return html.replace(heading, (match, attrs = '', inner) => `<h1${attrs}>${inner}</h1>`);
    }
  }

  // No heading at all (e.g. Cookie Policy, plain paragraphs): give the page its
  // title as a visually hidden H1 so it still has one for search engines and
  // screen readers.
  if (!fallbackTitle) return html;
  return `<h1 class="sr-only">${escapeHtml(fallbackTitle)}</h1>${html}`;
}

/**
 * Article/event/hotel bodies sit under a template that already renders the
 * title as the page's H1, so any H1 an editor puts in the body becomes an H2
 * (SEO audit #11: one H1 per page). Headings look the same either way: the
 * site's CSS resets heading sizes and GreenShift styles them by class.
 *
 * @param {string} html
 * @returns {string}
 */
export function demoteH1(html) {
  if (!html || typeof html !== 'string') return html;
  return html.replace(/<(\/?)h1(?=[\s>])/gi, '<$1h2');
}

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
