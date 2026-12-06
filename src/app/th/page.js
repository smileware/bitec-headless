import DynamicPage, {
  generateMetadata as generateDynamicMetadata,
} from '../(site)/[...slug]/page';

// Thai home page ("/th"), rendered by the catch-all as slug ["th"].
export const revalidate = 7200;

const THAI_HOME_PARAMS = { slug: ['th'] };

export function generateMetadata() {
  return generateDynamicMetadata({ params: Promise.resolve(THAI_HOME_PARAMS) });
}

export default function ThaiHomePage() {
  return <DynamicPage params={Promise.resolve(THAI_HOME_PARAMS)} />;
}
