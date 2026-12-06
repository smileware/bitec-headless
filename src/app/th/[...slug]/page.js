import DynamicPage, {
  generateMetadata as generateDynamicMetadata,
} from '../../(site)/[...slug]/page';

// Thai WordPress pages ("/th/about-bitec", "/th/plan-an-event/…"). They render
// exactly like the English catch-all, which reads the language from a leading
// "th" segment; this route lives under app/th only for the Thai root layout.
export const revalidate = 7200;

export function generateStaticParams() {
  return [];
}

async function withThaiPrefix(params) {
  const { slug = [] } = await params;
  return { slug: ['th', ...slug] };
}

export function generateMetadata({ params }) {
  return generateDynamicMetadata({ params: withThaiPrefix(params) });
}

export default function ThaiDynamicPage({ params }) {
  return <DynamicPage params={withThaiPrefix(params)} />;
}
