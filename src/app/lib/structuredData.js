/**
 * JSON-LD structured data (schema.org) for BITEC.
 *
 * The Organization / EventVenue graph tells Google & AI how BITEC, its parent
 * group (BHIRAJ BURI GROUP), the surrounding district (BITEC BURI) and the
 * bookable sub-venues relate. Official figures come from the BITEC fact sheet
 * (51,000 sq.m. column-free, address 88 Debaratna Road, Bangna) — keep these as
 * the single source of truth; do not let page copy drift from them.
 *
 * Emitted once site-wide from the root layout. Per-page BreadcrumbList is built
 * separately by buildBreadcrumb(); event and news detail pages add an Event /
 * NewsArticle node from buildEventSchema() / buildNewsArticleSchema().
 */

import { getSiteUrl } from './seoUrls';

const BITEC_ADDRESS = {
  '@type': 'PostalAddress',
  streetAddress: '88 Debaratna Road, Bangna',
  addressLocality: 'Bangkok',
  postalCode: '10260',
  addressCountry: 'TH',
};

/**
 * The primary Organization + EventVenue node for BITEC.
 * @returns {object} schema.org JSON-LD object
 */
export function buildOrganizationSchema() {
  const site = getSiteUrl();
  return {
    '@context': 'https://schema.org',
    '@type': ['EventVenue', 'Organization'],
    '@id': `${site}/#organization`,
    name: 'BITEC',
    alternateName: [
      'Bangkok International Trade & Exhibition Centre',
      'BITEC Bangna',
      'ไบเทค',
      'ไบเทค บางนา',
    ],
    url: `${site}/`,
    foundingDate: '1997',
    parentOrganization: {
      '@type': 'Organization',
      name: 'BHIRAJ BURI GROUP',
    },
    containedInPlace: {
      '@type': 'Place',
      name: 'BITEC BURI',
    },
    containsPlace: [
      { '@type': 'EventVenue', name: 'BITEC LIVE' },
      { '@type': 'EventVenue', name: 'SAMA Garden Event Space' },
      { '@type': 'EventVenue', name: 'BEAT Active Arena' },
    ],
    address: BITEC_ADDRESS,
    publicAccess: true,
  };
}

/**
 * Build a BreadcrumbList for a page from its path segments.
 *
 * @param {Object} opts
 * @param {string} [opts.canonicalPath] the page's canonical path ("/", "/about-bitec", "/th/plan-and-event/exhibition")
 * @param {string} [opts.title] the page's title, used for the last crumb
 * @returns {object|null} schema.org BreadcrumbList, or null for the home page
 */
export function buildBreadcrumb({ canonicalPath, title } = {}) {
  const site = getSiteUrl();
  const path = (canonicalPath || '/').replace(/^\/+|\/+$/g, '');
  if (!path) return null; // home: no breadcrumb

  const rawSegments = path.split('/').filter(Boolean);
  // Drop a leading "/th" language prefix: it is not a navigable crumb, and the
  // Home item already points at the correct language root.
  const isTH = rawSegments[0] === 'th';
  const segments = isTH ? rawSegments.slice(1) : rawSegments;
  if (segments.length === 0) return null; // language root (e.g. "/th"): no breadcrumb

  const homeUrl = isTH ? `${site}/th` : `${site}/`;
  const basePrefix = isTH ? '/th' : '';
  const items = [
    {
      '@type': 'ListItem',
      position: 1,
      name: 'Home',
      item: homeUrl,
    },
  ];

  let acc = basePrefix;
  segments.forEach((seg, i) => {
    acc += `/${seg}`;
    const isLast = i === segments.length - 1;
    items.push({
      '@type': 'ListItem',
      position: i + 2,
      name: isLast && title ? title : decodeURIComponent(seg).replace(/-/g, ' '),
      item: `${site}${acc}`,
    });
  });

  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items,
  };
}

/**
 * ACF event dates are typed by editors as Bangkok wall-clock times but come
 * back with a misleading "+00:00" (the pages print them in UTC to show the
 * stored clock time). Keep the clock time and state the real offset, so
 * "09:00" means 09:00 in Bangkok.
 * @param {string} value
 * @returns {string|undefined} e.g. "2027-07-07T09:00:00+07:00"
 */
function toBangkokIso(value) {
  return withOffset(value, '+07:00');
}

/**
 * WPGraphQL dateGmt / modifiedGmt: UTC with no offset in the string.
 * @param {string} value
 * @returns {string|undefined} e.g. "2026-10-28T03:32:57+00:00"
 */
function toUtcIso(value) {
  return withOffset(value, '+00:00');
}

// WordPress titles / ACF text often carry stray, doubled or non-breaking spaces.
function squash(text) {
  return String(text || '').replace(/\s+/g, ' ').trim();
}

function withOffset(value, offset) {
  const m = /^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}:\d{2})(:\d{2})?)?/.exec(String(value || ''));
  if (!m) return undefined;
  return m[2] ? `${m[1]}T${m[2]}${m[3] || ':00'}${offset}` : m[1];
}

/**
 * schema.org Event for an event detail page, so Google can show it as an event
 * (date + venue) in search. Events at BITEC are in-person and organised by
 * third parties, so organizer/offers are left out rather than guessed.
 *
 * @param {Object} opts
 * @param {string} opts.name
 * @param {string} opts.url canonical URL of the page
 * @param {string} [opts.description]
 * @param {string} [opts.image] absolute image URL
 * @param {string} [opts.startDate] ACF eventStartdate
 * @param {string} [opts.endDate] ACF eventEnddate
 * @param {string} [opts.hall] ACF eventHall ("EH 101")
 * @param {string[]} [opts.venues] event-location term names ("BITEC LIVE")
 * @param {'en'|'th'} [opts.language]
 * @returns {object|null} null when the event has no start date (required)
 */
export function buildEventSchema({
  name,
  url,
  description,
  image,
  startDate,
  endDate,
  hall,
  venues = [],
  language = 'en',
} = {}) {
  const title = squash(name);
  const start = toBangkokIso(startDate);
  if (!title || !start) return null;
  let end = toBangkokIso(endDate);
  // Some events in WordPress have an end date before the start (data-entry
  // slip); an invalid range is worse than none.
  if (end && end < start) end = undefined;

  const site = getSiteUrl();
  const venue = squash(venues.find(Boolean)) || 'BITEC';
  const placeName = [venue, squash(hall)].filter(Boolean).join(', ');

  return {
    '@context': 'https://schema.org',
    '@type': 'Event',
    name: title,
    url,
    ...(description ? { description } : {}),
    ...(image ? { image: [image] } : {}),
    startDate: start,
    ...(end ? { endDate: end } : {}),
    eventStatus: 'https://schema.org/EventScheduled',
    eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
    inLanguage: language === 'th' ? 'th' : 'en',
    location: {
      '@type': 'Place',
      name: placeName,
      address: BITEC_ADDRESS,
      containedInPlace: { '@id': `${site}/#organization` },
    },
  };
}

/**
 * schema.org NewsArticle for a news detail page, published by BITEC.
 *
 * @param {Object} opts
 * @param {string} opts.headline
 * @param {string} opts.url canonical URL of the page
 * @param {string} [opts.description]
 * @param {string} [opts.image] absolute image URL
 * @param {string} [opts.datePublished] WPGraphQL dateGmt (UTC)
 * @param {string} [opts.dateModified] WPGraphQL modifiedGmt (UTC)
 * @param {'en'|'th'} [opts.language]
 * @returns {object|null}
 */
export function buildNewsArticleSchema({
  headline,
  url,
  description,
  image,
  datePublished,
  dateModified,
  language = 'en',
} = {}) {
  const title = squash(headline);
  if (!title) return null;
  const site = getSiteUrl();
  const published = toUtcIso(datePublished);
  const modified = toUtcIso(dateModified) || published;
  // Google truncates headlines over 110 characters.
  const shortHeadline = title.length > 110 ? `${title.slice(0, 109).trimEnd()}…` : title;

  return {
    '@context': 'https://schema.org',
    '@type': 'NewsArticle',
    headline: shortHeadline,
    url,
    mainEntityOfPage: url,
    ...(description ? { description } : {}),
    ...(image ? { image: [image] } : {}),
    ...(published ? { datePublished: published } : {}),
    ...(modified ? { dateModified: modified } : {}),
    inLanguage: language === 'th' ? 'th' : 'en',
    author: { '@type': 'Organization', name: 'BITEC', url: `${site}/` },
    publisher: { '@type': 'Organization', '@id': `${site}/#organization`, name: 'BITEC' },
  };
}

/**
 * Serialize a JSON-LD object for safe embedding in a <script> tag.
 * Escapes "<" to avoid breaking out of the script element.
 * @param {object} obj
 * @returns {string}
 */
export function jsonLdString(obj) {
  return JSON.stringify(obj).replace(/</g, '\\u003c');
}
