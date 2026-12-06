import RootShell, { buildRootMetadata } from '../components/layout/RootShell';

// Root layout for every Thai URL ("/th", "/th/about-bitec", "/th/event/…"),
// so the document says <html lang="th"> (SEO audit #5).
export const revalidate = 7200;

export function generateMetadata() {
  return buildRootMetadata('th');
}

export default function ThaiRootLayout({ children }) {
  return <RootShell lang="th">{children}</RootShell>;
}
