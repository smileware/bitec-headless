/**
 * WordPress stores non-ASCII post_name values (Thai slugs) with lowercase
 * percent escapes ("%e0%b8%87…"). Next route params can carry uppercase
 * escapes ("%E0%B8%87…"); REST accepts either, but WPGraphQL's slug lookups
 * (post idType SLUG, eventBy, galleryBy, hotelBy) compare case-sensitively and
 * return null, so the detail page 404s. Lowercase the escapes before querying.
 *
 * @param {string} slug
 * @returns {string}
 */
export function normalizeWordPressSlug(slug) {
  return String(slug || '').replace(/%[0-9A-F]{2}/g, (escape) => escape.toLowerCase());
}
