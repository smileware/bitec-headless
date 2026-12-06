import { getPageBySlug } from '../lib/api';
import { resolvePageContext } from '../lib/pageContext';
import PrefetchedBlockContent from '../components/PrefetchedBlockContent';
import { injectCounterEndValues } from '../lib/counterSsr';
import { ensureSingleH1, rewriteInternalLinks } from '../lib/wpHtml';
import { resolveSeoMeta } from '../lib/rankMath';
import { notFound } from 'next/navigation';

export const revalidate = 7200;

// Home metadata: layout supplies the default title/description; this only adds
// what Rank Math knows (a customised title, noindex, og:image). It does not
// call getPageBySlug, and the Rank Math request is cached with the page (ISR).
export async function generateMetadata() {
  const seo = await resolveSeoMeta({
    slug: '/',
    language: null,
    pageTitle: 'Home',
    fallbackTitle: null,
    fallbackDescription: null,
    keepFallbackDescription: true,
  });
  return {
    ...(seo.title ? { title: seo.title } : {}),
    ...(seo.noindex ? { robots: { index: false, follow: true } } : {}),
    ...(seo.image
      ? {
          openGraph: { type: 'website', url: '/', images: [{ url: seo.image }] },
          twitter: { card: 'summary_large_image', images: [seo.image] },
        }
      : {}),
  };
}

async function HomeContent() {
  const page = await getPageBySlug('/', null);

  if (!page) {
    notFound();
  }

  // Same server-side clean-up as the [...slug] pages: real counter values,
  // one H1, and no links to the vercel.app / WordPress backend hosts.
  const content = ensureSingleH1(
    rewriteInternalLinks(injectCounterEndValues(page.content))
  );

  const { slug, isTH, language } = resolvePageContext({
    actualSlug: '/',
    language: null,
  });

  // Do NOT Suspense BlockRenderer without HydrationBoundary as a fallback —
  // that SSR'd skeletons while the client hydrated with prefetched data.
  return (
    <main>
      {page.greenshiftInlineCss && (
        <style dangerouslySetInnerHTML={{ __html: page.greenshiftInlineCss }} />
      )}
      <PrefetchedBlockContent
        content={content}
        slug={slug}
        isTH={isTH}
        language={language}
        scripts={page.greenshiftScripts}
      />
    </main>
  );
}

export default function Home() {
  // Render content directly (no Suspense boundary). On this setup the client
  // never completes the Suspense reveal — content stays stranded in a hidden
  // `#S:n` placeholder (accordions unclickable, footer empty). Awaiting directly
  // is the only configuration where content actually renders. ISR caches the
  // result so warm pages stay fast; footer parallelism is handled in components/layout/RootShell.js.
  return <HomeContent />;
}
