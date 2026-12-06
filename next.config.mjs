/** @type {import('next').NextConfig} */
const nextConfig = {
  sassOptions: {
    includePaths: ['./src/app/css/scss'],
    outputStyle: 'compressed',
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'wordpress-1328545-5763448.cloudwaysapps.com',
        pathname: '/**',
      },
    ],
    formats: ['image/avif', 'image/webp'],
    deviceSizes: [640, 750, 828, 1080, 1200, 1920, 2048, 3840],
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
    minimumCacheTTL: 60,
  },
  // Enable compression
  compress: true,
  // swcMinify is now default in Next.js 16, no need to specify
  async rewrites() {
    return [
      // SEO audit #2: document links (Fact Sheet, Floor Plan…) are rewritten to
      // www.bitec.co.th/wp-content/uploads/… by lib/wpHtml.js; serve them from
      // the WordPress backend. Response headers (incl. its x-robots-tag) pass through.
      {
        source: '/wp-content/uploads/:path*',
        destination: 'https://wordpress-1328545-5763448.cloudwaysapps.com/wp-content/uploads/:path*',
      },
    ];
  },
  async redirects() {
    return [
      // SEO audit #2: the public Vercel alias is a full, indexable copy of the
      // site. Send it to the canonical domain. (The team/git aliases are behind
      // Vercel Authentication; per-deployment URLs stay reachable for checks.)
      {
        source: '/:path*',
        has: [{ type: 'host', value: 'bitec-headless.vercel.app' }],
        destination: 'https://www.bitec.co.th/:path*',
        permanent: true,
      },
      // De-duplicate the English "/en" prefix. English is served at the root,
      // so "/en" and "/en/<path>" are duplicate copies of "/" and "/<path>".
      // Permanent 301 so Google consolidates to the canonical root URLs.
      // NOTE: this is safe because "en" is a language prefix handled by the
      // catch-all, never a real WordPress slug. Thai ("/th") is untouched.
      { source: '/en', destination: '/', permanent: true },
      { source: '/en/:path*', destination: '/:path*', permanent: true },
    ];
  },
};

export default nextConfig;
