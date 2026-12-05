import { Suspense } from 'react';
import { SpeedInsights } from '@vercel/speed-insights/next';
import { getSiteInfo } from './lib/api';
import { getSiteUrl, buildLanguageAlternates, isNoindexHost } from './lib/seoUrls';
import { buildOrganizationSchema } from './lib/structuredData';
import { decodeEntities } from './lib/seoText';
import JsonLd from './components/JsonLd';
import Analytics from './components/Analytics';
import Header from './components/header/Header';
import Footer from './components/footer/Footer';
import FluentFormHandler from './components/FluentFormHandler';
import GreenShiftAccordion from './components/GreenShiftAccordion';
import NavigationProgress from './components/NavigationProgress';
import { QueryProvider } from './components/QueryProvider';
import SiteHeader from './components/layout/SiteHeader';
import SiteFooter from './components/layout/SiteFooter';
import GlobalCmsStyles from './components/layout/GlobalCmsStyles';
import './globals.css';
import './css/scss/main.scss';

export const revalidate = 7200;

const DEFAULT_SITE_TITLE = 'Bangkok International Trade & Exhibition Centre: BITEC';
// Home page description (WP's site tagline is empty). Facts match
// buildOrganizationSchema() / the BITEC fact sheet.
const DEFAULT_SITE_DESCRIPTION =
  "BITEC Bangna is Thailand's first purpose-built exhibition and convention centre, with 51,000 sq.m. of column-free space for exhibitions, meetings, banquets and special events in Bangkok.";

export async function generateMetadata() {
  // metadataBase lets Next resolve relative canonical/OG URLs against the real
  // canonical domain. The home page ("/") inherits this metadata (it has no
  // generateMetadata of its own), so its canonical is set here.
  const base = {
    metadataBase: new URL(getSiteUrl()),
    alternates: {
      canonical: '/',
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
 */
export default function RootLayout({ children }) {
  return (
    <html lang="en">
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
          <SpeedInsights />
        </QueryProvider>
        <Analytics />
      </body>
    </html>
  );
}
