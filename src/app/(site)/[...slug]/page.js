import { getPageBySlug } from '../../lib/api';
import { resolvePageContext } from '../../lib/pageContext';
import { buildCanonicalPath, buildLanguageAlternates } from '../../lib/seoUrls';
import { buildBreadcrumb } from '../../lib/structuredData';
import { htmlToDescription, decodeEntities } from '../../lib/seoText';
import { resolveSeoMeta } from '../../lib/rankMath';
import { injectCounterEndValues } from '../../lib/counterSsr';
import { ensureSingleH1, rewriteInternalLinks } from '../../lib/wpHtml';
import JsonLd from '../../components/JsonLd';
import PrefetchedBlockContent from '../../components/PrefetchedBlockContent';
import { notFound, permanentRedirect } from 'next/navigation';
import { renamedSlug } from '../../lib/slugRenames';

// ISR: pages render on first request, then serve from cache and revalidate in
// the background every 30 min. generateStaticParams returns no paths so the build
// stays light; each slug is generated on its first request and then cached.
export const revalidate = 7200;

// Empty params keeps the build light while enabling on-demand ISR for every slug.
export function generateStaticParams() {
  return [];
}

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const languageCodes = ['th', 'en'];
  let actualSlug;
  let language;
  if (Array.isArray(slug) && slug.length > 0) {
    if (languageCodes.includes(slug[0])) {
      language = slug[0];
      actualSlug = slug.length === 1 ? '/' : slug.slice(1).join('/');
    } else {
      language = null;
      actualSlug = slug.join('/');
    }
  } else {
    actualSlug = '/';
    language = null;
  }

  try {
    const page = await getPageBySlug(actualSlug, language);
    if (!page) return { title: { absolute: 'Page not found | BITEC' } };

    // "/th" is the Thai home page; WP's page title there is just "Home".
    const homeTitle =
      actualSlug === '/' && language === 'th'
        ? { absolute: 'ศูนย์นิทรรศการและการประชุมไบเทค | BITEC Bangkok' }
        : null;

    const pageTitle = decodeEntities(
      (language === 'th' && page.translations?.[0]?.title) ||
        page.title ||
        'Page'
    );
    const rawContent =
      (language === 'th' && page.translations?.[0]?.content) ||
      page.content ||
      '';
    const isHome = actualSlug === '/';

    // Rank Math (edited by BX in WordPress) wins when it has a value; our
    // derived title/description are the fallback. Home keeps its curated text.
    const seo = await resolveSeoMeta({
      slug: actualSlug,
      language,
      pageTitle,
      fallbackTitle: homeTitle || pageTitle,
      fallbackDescription: htmlToDescription(rawContent),
      fallbackImage: page.featuredImage?.node?.sourceUrl,
      keepFallbackDescription: isHome,
    });
    const socialTitle =
      typeof seo.title === 'string' ? `${seo.title} | BITEC` : seo.title.absolute;
    const canonical = buildCanonicalPath({ slug: actualSlug, language });
    const languages = buildLanguageAlternates({ slug: actualSlug });

    return {
      title: seo.title,
      description: seo.description,
      alternates: { canonical, languages },
      ...(seo.noindex ? { robots: { index: false, follow: true } } : {}),
      openGraph: {
        type: 'website',
        title: socialTitle,
        description: seo.description,
        url: canonical,
        images: seo.image ? [{ url: seo.image }] : undefined,
      },
      twitter: {
        card: 'summary_large_image',
        title: socialTitle,
        description: seo.description,
        images: seo.image ? [seo.image] : undefined,
      },
    };
  } catch {
    return { title: { absolute: 'BITEC' } };
  }
}

async function DynamicPageContent({ params }) {
  const { slug } = await params;

  let actualSlug;
  let language;
  const languageCodes = ['th', 'en'];

  if (Array.isArray(slug) && slug.length > 0) {
    if (languageCodes.includes(slug[0])) {
      language = slug[0];
      actualSlug = slug.length === 1 ? '/' : slug.slice(1).join('/');
    } else {
      language = null;
      actualSlug = slug.join('/');
    }
  } else {
    actualSlug = '/';
    language = null;
  }

  const page = await getPageBySlug(actualSlug, language);
  if (!page) {
    // Old URL of a page whose slug was renamed in WordPress → 308 to the new one.
    const renamed = renamedSlug(actualSlug);
    if (renamed !== actualSlug && (await getPageBySlug(renamed, language))) {
      permanentRedirect(buildCanonicalPath({ slug: renamed, language }));
    }
    notFound();
  }

  let displayBlocks = page.content;
  let displayCss = page.greenshiftInlineCss;
  if (language === 'th' && page.translations && page.translations.length > 0) {
    const translation = page.translations[0];
    displayBlocks = translation.content || page.content;
    displayCss = translation.greenshiftInlineCss || page.greenshiftInlineCss;
  }

  // Put real counter values in the server HTML so crawlers/LLMs read the actual
  // figures instead of the "0" placeholder (client animation still runs).
  displayBlocks = injectCounterEndValues(displayBlocks);
  // SEO audit #11 (one H1 per page) and #2 (no links to vercel.app / backend).
  const pageTitle =
    (language === 'th' && page.translations?.[0]?.title) || page.title || '';
  displayBlocks = ensureSingleH1(
    rewriteInternalLinks(displayBlocks),
    decodeEntities(pageTitle)
  );

  const { slug: pageSlug, isTH, language: lang } = resolvePageContext({
    actualSlug,
    language,
  });

  const breadcrumb = buildBreadcrumb({
    canonicalPath: buildCanonicalPath({ slug: actualSlug, language }),
    title: pageTitle,
  });

  // Single hydrated tree only — no BlockRenderer Suspense fallback without RQ state.
  return (
    <div>
      {breadcrumb && <JsonLd data={breadcrumb} id="schema-breadcrumb" />}
      {displayCss && (
        <style dangerouslySetInnerHTML={{ __html: displayCss }} />
      )}
      <PrefetchedBlockContent
        content={displayBlocks}
        slug={pageSlug}
        isTH={isTH}
        language={lang}
        scripts={page.greenshiftScripts}
      />
    </div>
  );
}

export default function DynamicPage({ params }) {
  // Render content directly (no Suspense boundary). On this setup the client
  // never completes the Suspense reveal — content stays stranded in a hidden
  // `#S:n` placeholder (accordions unclickable, footer empty). Awaiting directly
  // is the only configuration where content actually renders. ISR caches the
  // result so warm pages stay fast; footer parallelism is handled in components/layout/RootShell.js.
  //
  // Do NOT add a loading.js here or in src/app: it is an implicit Suspense
  // boundary, so the response starts streaming with HTTP 200 before notFound()
  // runs, and every missing URL becomes a soft 404 (200 + NotFoundState).
  return <DynamicPageContent params={params} />;
}
