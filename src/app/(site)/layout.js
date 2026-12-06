import RootShell, { buildRootMetadata } from '../components/layout/RootShell';

// Root layout for every English URL ("/", "/about-bitec", "/event/…").
// Thai URLs ("/th/…") have their own root layout in app/th/layout.js.
export const revalidate = 7200;

export function generateMetadata() {
  return buildRootMetadata('en');
}

export default function EnglishRootLayout({ children }) {
  return <RootShell lang="en">{children}</RootShell>;
}
