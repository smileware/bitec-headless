import { Suspense } from 'react';
import { SpeedInsights } from '@vercel/speed-insights/next';
import { getSiteInfo } from '../../lib/api';
import { getSiteUrl, buildLanguageAlternates, isNoindexHost } from '../../lib/seoUrls';
import { buildOrganizationSchema } from '../../lib/structuredData';
import { decodeEntities } from '../../lib/seoText';
import JsonLd from '../JsonLd';
import Analytics from '../Analytics';
import Header from '../header/Header';
import Footer from '../footer/Footer';
import FluentFormHandler from '../FluentFormHandler';
import GreenShiftAccordion from '../GreenShiftAccordion';
import NavigationProgress from '../NavigationProgress';
import { QueryProvider } from '../QueryProvider';
import SiteHeader from './SiteHeader';
import SiteFooter from './SiteFooter';
import GlobalCmsStyles from './GlobalCmsStyles';
import SitePopups from './SitePopups';
import SiteGrayscale from './SiteGrayscale';
import '../../globals.css';
import '../../css/scss/main.scss';

/*
 * The document shell shared by the two root layouts:
 *   app/(site)/layout.js → English, <html lang="en">
 *   app/th/layout.js     → Thai,    <html lang="th">
 * Next.js only lets a root layout know its language from its place in the
 * route tree, so EN and TH each get their own root layout (SEO audit #5).
 * Moving between them (the language switch) is a full page load.
 */

const DEFAULT_SITE_TITLE = 'Bangkok International Trade & Exhibition Centre: BITEC';
// Home page description (WP's site tagline is empty). Facts match
// buildOrganizationSchema() / the BITEC fact sheet.
const DEFAULT_SITE_DESCRIPTION =
  "BITEC Bangna is Thailand's first purpose-built exhibition and convention centre, with 51,000 sq.m. of column-free space for exhibitions, meetings, banquets and special events in Bangkok.";

const OG_LOCALE = { en: 'en_US', th: 'th_TH' };

/**
 * Root metadata for one language. Pages override title/description/canonical;
 * the home pages ("/" and "/th") inherit the canonical set here.
 * @param {'en'|'th'} lang
 */
export async function buildRootMetadata(lang) {
  // metadataBase lets Next resolve relative canonical/OG URLs against the real
  // canonical domain.
  const base = {
    metadataBase: new URL(getSiteUrl()),
    alternates: {
      canonical: lang === 'th' ? '/th' : '/',
      languages: buildLanguageAlternates({ slug: '/' }),
    },
    // On preview *.vercel.app / non-production hosts, keep the duplicate copy out
    // of search indexes. Production (canonical host) stays fully indexable.
    ...(isNoindexHost()
      ? { robots: { index: false, follow: false } }
      : {}),
  };
  let siteTitle = DEFAULT_SITE_TITLE;
  let siteDescription = '';
  try {
    const site = await getSiteInfo();
    // WP generalSettings returns HTML-encoded text ("Trade &amp; Exhibition");
    // Next escapes again, so decode first or the tab shows "&amp;amp;".
    siteTitle = decodeEntities(site?.title) || DEFAULT_SITE_TITLE;
    siteDescription = decodeEntities(site?.description);
  } catch {
    // keep defaults
  }
  return {
    ...base,
    // Child pages return a bare title ("About BITEC"); the template brands it.
    title: { default: siteTitle, template: '%s | BITEC' },
    description: siteDescription || DEFAULT_SITE_DESCRIPTION,
  };
}

/**
 * Sync shell — does not await GraphQL. Header/footer/CMS CSS stream in via Suspense
 * so the browser can paint immediately instead of a blank document for seconds.
 * @param {{ lang: 'en'|'th', children: React.ReactNode }} props
 */
export default function RootShell({ lang, children }) {
  const otherLang = lang === 'th' ? 'en' : 'th';
  return (
    <html lang={lang}>
      <head>
        {/* Pages replace openGraph wholesale, so the locale lives here. */}
        <meta property="og:locale" content={OG_LOCALE[lang]} />
        <meta property="og:locale:alternate" content={OG_LOCALE[otherLang]} />
      </head>
      <body className="gspbody gspb-bodyfront">
        <JsonLd data={buildOrganizationSchema()} id="schema-organization" />
        <QueryProvider>
          <NavigationProgress />
          <Suspense fallback={null}>
            <GlobalCmsStyles />
          </Suspense>
          <div id="page" className="site">
            <Suspense fallback={<Header isServerSide={false} />}>
              <SiteHeader />
            </Suspense>
            <div className="site-header-space" />
            {children}
            <Suspense fallback={<Footer isServerSide={false} />}>
              <SiteFooter />
            </Suspense>
            <FluentFormHandler />
            <GreenShiftAccordion />
          </div>
          <Suspense fallback={null}>
            <SitePopups lang={lang} />
          </Suspense>
          <Suspense fallback={null}>
            <SiteGrayscale />
          </Suspense>
          <SpeedInsights />
        </QueryProvider>
        <Analytics />
      </body>
    </html>
  );
}
