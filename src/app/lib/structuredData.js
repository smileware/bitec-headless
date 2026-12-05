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
 * separately by buildBreadcrumb().
 */

import { getSiteUrl } from './seoUrls';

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
    address: {
      '@type': 'PostalAddress',
      streetAddress: '88 Debaratna Road, Bangna',
      addressLocality: 'Bangkok',
      postalCode: '10260',
      addressCountry: 'TH',
    },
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
 * Serialize a JSON-LD object for safe embedding in a <script> tag.
 * Escapes "<" to avoid breaking out of the script element.
 * @param {object} obj
 * @returns {string}
 */
export function jsonLdString(obj) {
  return JSON.stringify(obj).replace(/</g, '\\u003c');
}
