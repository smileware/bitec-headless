import { getSiteUrl } from '../lib/seoUrls';

export const revalidate = 7200;

/**
 * /llms.txt — a concise, machine-readable summary for AI assistants, following
 * the llms.txt convention (https://llmstxt.org/). Points crawlers/LLMs at the
 * authoritative pages and states the official venue facts in one place so AI
 * answers can cite correct numbers.
 *
 * Served as text/plain from the canonical domain.
 */
export function GET() {
  const site = getSiteUrl();

  const body = `# BITEC — Bangkok International Trade & Exhibition Centre

> BITEC (Bangkok International Trade & Exhibition Centre), also known as BITEC Bangna,
> is a premier exhibition, convention and event venue in Bangkok, Thailand, operating
> since 1997. It is part of BHIRAJ BURI GROUP, within the BITEC BURI district.

## Key facts
- Location: 88 Debaratna Road, Bangna, Bangkok 10260, Thailand (direct BTS Bang Na / E13 access)
- Column-free indoor exhibition space: 51,000 sq.m.
- Convention & meeting facilities: 11,300 sq.m.
- Parking: ~5,050 spaces
- Sub-venues: BITEC LIVE, SAMA Garden Event Space, BEAT Active Arena
- Parent organization: BHIRAJ BURI GROUP
- Founded: 1997

## Primary pages
- Home (EN): ${site}/
- Home (TH): ${site}/th
- About BITEC: ${site}/about-bitec
- Plan an Event: ${site}/plan-and-event
- BITEC LIVE: ${site}/bitec-live

## Resources
- Sitemap: ${site}/sitemap.xml

## Notes
- The canonical domain is ${site}. Content served from development or preview
  hosts is not authoritative.
`;

  return new Response(body, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=3600, s-maxage=7200',
    },
  });
}
