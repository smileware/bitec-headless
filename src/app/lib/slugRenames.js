/**
 * WordPress page slugs that were renamed (SEO audit #3, slide 46):
 *   /plan-and-event/              → /plan-an-event/
 *   /plan-and-event/spacial-event/ → /plan-an-event/special-event/
 * (same for /th/…). Renamed per path segment, so children follow the parent.
 *
 * The frontend handles both states, so the WordPress rename and the deploy can
 * happen in any order:
 *   - before the rename: the old URL exists in WP and renders normally;
 *   - after the rename: the old URL is missing in WP, the [...slug] page finds
 *     the renamed page and answers with a permanent (308) redirect.
 */
const SEGMENT_RENAMES = {
  'plan-and-event': 'plan-an-event',
  'spacial-event': 'special-event',
};

/** "plan-and-event/spacial-event" → "plan-an-event/special-event" (else unchanged). */
export function renamedSlug(slug) {
  if (!slug || slug === '/') return slug;
  return String(slug)
    .split('/')
    .map((segment) => SEGMENT_RENAMES[segment] || segment)
    .join('/');
}

/** Candidate slugs to try for a page: the renamed one first, then the original. */
export function slugCandidates(slug) {
  const renamed = renamedSlug(slug);
  return renamed === slug ? [slug] : [renamed, slug];
}
