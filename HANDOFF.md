# HANDOFF — BITEC Headless SEO work + open issues

_Written 2026-11-28. Context for the next agent/model picking up this project._

Project: Headless Next.js 16.0.7 (App Router, JavaScript only) for BITEC. CMS = WordPress + WPML + GreenShift over GraphQL, hosted on Cloudways. Frontend on Vercel. Canonical domain: **https://www.bitec.co.th** (English at root `/`, Thai under `/th`).

Origin of this work: an agency SEO/AEO audit deck ("[BX] BITEC AI SEO Proposal") assigned a set of technical fixes to the web team (= the sole developer, the user). The user chose to do the web-team fixes themselves. This session implemented them.

---

## 1. WORK DONE — uncommitted, on `main`, build passes (exit 0)

**NOT committed yet.** The user works solo and chose to work directly on `main` (no feature branch), and asked that nothing be committed/pushed without their go-ahead. All of the following is in the working tree.

### New files (7)
- `src/app/lib/seoUrls.js` — canonical/hreflang/noindex helpers: `getSiteUrl()`, `buildCanonicalPath()`, `buildCanonicalUrl()`, `buildLanguageAlternates()`, `isNoindexHost()`.
- `src/app/lib/structuredData.js` — JSON-LD builders: `buildOrganizationSchema()` (EventVenue+Organization, parent BHIRAJ BURI GROUP, sub-venues BITEC LIVE/SAMA/BEAT, official figures), `buildBreadcrumb()`, `jsonLdString()`.
- `src/app/components/JsonLd.js` — server component that renders a `<script type="application/ld+json">`.
- `src/app/lib/counterSsr.js` — `injectCounterEndValues(html)`: rewrites GreenShift `.gs-counter` placeholder `0` text to the real `data-end` value in the server HTML (so crawlers read real figures; client animation unchanged).
- `src/app/robots.js` — robots.txt (allow all but /api,/_next; sitemap+host; full disallow on non-canonical hosts).
- `src/app/sitemap.js` — sitemap.xml: core pages + dynamic from WP, EN+TH with hreflang alternates.
- `src/app/llms.txt/route.js` — /llms.txt summary for AI assistants with official facts.

### Modified files (12)
- `src/app/layout.js` — `metadataBase`, canonical `/`, hreflang on home, `isNoindexHost()` → `robots:{index:false}` on preview, Organization JSON-LD in `<body>`.
- `src/app/[...slug]/page.js` — canonical + hreflang in metadata; BreadcrumbList JSON-LD + `injectCounterEndValues()` in render.
- `src/app/lib/api.js` — added `getSitemapEntries()` (fail-safe page+CPT list for sitemap).
- `next.config.mjs` — `redirects()`: `/en`→`/` and `/en/:path*`→`/:path*` (308). De-dups the English `/en` prefix. `/th` untouched.
- 8 CPT routes (`{news,event,gallery,hotel}/[slug]` + `th/` mirrors) — canonical + hreflang in metadata.

### Verified on dev + production build (server HTML, not just browser)
- canonical correct on `/`, `/th`, nested pages, CPT.
- hreflang en/th/x-default reciprocal, nested paths correct.
- JSON-LD: 2 blocks (Organization + BreadcrumbList); TH breadcrumb drops the `/th` crumb (bug found & fixed this session).
- counters render real numbers (51000/11300/5050…) in server HTML.
- robots.txt / llms.txt / sitemap.xml (836 URLs, no leaked vercel/cloudways hosts, no malformed URLs).
- `/en/*` → 308 redirect; `/th` stays 200.

### Still to do on the SEO list (NOT done, deferred with the user's agreement)
- **Slug redirects** `/plan-and-event`→`/plan-an-event`, `/spacial-event`→`/special-event`: deferred. These are real WP slugs — the slug must be changed in WordPress FIRST, THEN add the old→new redirect in `next.config.mjs`, or the new URL 404s. Do NOT add these redirects until WP slugs change.
- **Rank Math head piping** (agency "quick win", slide 11): wire WPGraphQL Rank Math `head`/`seo` fields into Next metadata so editors control SEO in WP. Not started. The user leaned toward doing this (option B) for future-proofing. Current metadata is hand-rolled (fine, but editors can't manage it).
- WordPress-side items (not this repo): outdated Fact Sheet 2025 PDF, Thai pages serving English content + "Spacial Event" typo, REST API lockdown, footer "rigshts" typo.

---

## 2. OPEN BUG — Soft 404 (attempted, reverted this session)

`/<nonexistent>` returns **HTTP 200**, not 404 (soft 404). The page DOES render NotFoundState + `<meta robots noindex>`, but the status stays 200.

**Attempted fix (REVERTED):** calling `notFound()` in `generateMetadata` when the page fetch returns null. On a production build this did NOT set 404 status in Next 16 — pages stayed 200. `notFound()` in the page body (CPT already does it) also stays 200. Root cause is the **no-Suspense render architecture**: `DynamicPage` awaits `<DynamicPageContent/>` directly (a deliberate choice — Suspense there strands content in a hidden `#S:n` placeholder and breaks GreenShift accordions). Because the async child runs after headers flush, `notFound()` can't set status.

A real fix must resolve the page BEFORE the response streams (e.g. a server parent that awaits the fetch and calls `notFound()` before rendering children) and must re-verify accordions + footer still work. This is a dedicated effort, not a metadata tweak. See memory `soft-404-status.md`.

**Also found (pre-existing, unrelated):** `/news/<fake-slug>` returns **HTTP 500** (`digest: DYNAMIC_SERVER_USAGE`), from `postExistsInRest` in `src/app/lib/news-activity.js` (~line 209) doing a REST lookup in a static-render context. Present before this session's work. Should be 404, not 500. Needs its own fix.

---

## 3. ACTIVE ISSUE the user is on right now — WebP images invisible

**Customer report:** images don't show on `https://www.bitec.co.th/hotel/somerset-ekamai-bangkok-2` (WP post 48395), even after re-upload.

**Diagnosed this session — root cause is WordPress, NOT the frontend code:**
- GraphQL `hotelBy(slug:"somerset-ekamai-bangkok-2")` → `featuredImage: null`, `hotelGallery.nodes: []`.
- GraphQL `mediaItem(id:48368)` (the post's featured_media) → `null`.
- GraphQL `mediaItems` and REST `?mime_type=image/webp` → **zero webp site-wide**; only jpeg/png are visible.
- Every other hotel resolves its image — all `.jpg`. The broken one uses **`.webp`** featured image + gallery (user confirmed).

**Conclusion:** this WordPress does not expose `.webp` to WPGraphQL/REST (likely `image/webp` not an allowed/visible mime). WebP uploads show in the editor but are unqueryable → headless shows placeholder `/img/thumb.jpg`.

**Fix (WordPress side):**
- Quick: re-upload images as **JPG/PNG**, re-set Featured Image + gallery (matches every working hotel).
- Proper: enable `image/webp` via `upload_mimes` filter / plugin, confirm server GD/Imagick webp support, re-upload. Verify with GraphQL `mediaItems { nodes { mimeType } }` showing `image/webp`.

The headless query in `src/app/lib/hotel.js` (`featuredImage.node.sourceUrl` + `hotelDetail.hotelGallery`) is correct — it just gets null from WP. See memory `webp-images-invisible-graphql.md`.

NOTE: an earlier confusion in this session misread the URL as `...plbangkok-2`; the correct slug is `somerset-ekamai-bangkok-2`. Disregard any "pl" reference.

---

## 4. Key project facts / gotchas for the next agent

- **Cloudways WAF**: GraphQL requests MUST send `Accept: */*` (not `application/json`). See memory `cloudways-waf-graphql-403`.
- WP can cold-fail/time out — that's why `getPageBySlug` etc. THROW on error and only return `null` for a genuinely missing page. Don't turn a throw into a 404.
- Render architecture is deliberately **no-Suspense** on the catch-all (accordion history) — treat it as load-bearing. Memory `greenshift-accordion-language-switch`.
- Dev mode is NOT reliable for HTTP status (404/500) — always confirm status with `npm run build && npm start` (user ran on `PORT=3100` in this session).
- `getPageBySlug`/CPT `page.slug` from WPGraphQL is the LAST path segment only (nested `plan-and-event/exhibition` → `exhibition`). Derive canonical/hreflang from the route's `actualSlug`, never `page.slug`.
- Memory dir: `/Users/pusitkittiteeranurak/.claude/projects/-Users-pusitkittiteeranurak-Desktop-bitec-headless/memory/` — read `MEMORY.md` index first.
- Unrelated noise in `git status`: `.agents/`, `.claude/skills/`, `skills-lock.json` were added by a `npx skills add mattpocock/skills` run earlier — NOT part of the SEO work; decide separately whether to commit/gitignore.

---

## 5. Immediate next step the user is deciding

For the webp issue: user to either (a) re-upload as jpg/png, or (b) enable webp in WP. After they change it, run GraphQL to confirm `featuredImage` resolves, then the hotel page image will show. Nothing to change in this repo for that issue.

Separately: the SEO work (section 1) is ready to commit when the user says so.
