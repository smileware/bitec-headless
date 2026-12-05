import Script from 'next/script';

// Tracking for the headless frontend. These tags used to live only in
// WordPress (WPCode → Header & Footer), but visitors never load WordPress
// pages, so nothing was tracked. Containers (checked 2026-12-05):
//   GTM-T2WX68VJ  GA4 G-HSFKTLBBR4 (client's property) + its events
//                 + Google Ads 16699495521 remarketing + Meta Pixel 549779364110287
//   GTM-KCQ26W4K  GA4 G-05WHL5EQEV + Google Ads AW-17097408775 conversions
//                 + Meta Pixel 1443024420061954
// GA4 is configured inside GTM, so do NOT also add a direct gtag('config')
// for G-HSFKTLBBR4 — every page view would be counted twice.
//
// Tags load immediately, with no cookie banner or consent gating, the same as
// they did on WordPress. This was the client's decision (2026-12-05), and the
// client accepts the PDPA risk.
const GTM_IDS = (process.env.NEXT_PUBLIC_GTM_IDS || 'GTM-T2WX68VJ,GTM-KCQ26W4K')
  .split(',')
  .map((id) => id.trim())
  .filter(Boolean);
const META_PIXEL_ID = process.env.NEXT_PUBLIC_META_PIXEL_ID || '4148279518638063';

/**
 * Renders only on the production deployment (or ANALYTICS_FORCE=true), so
 * previews / localhost never send hits to the client's properties.
 */
export default function Analytics() {
  const enabled =
    process.env.VERCEL_ENV === 'production' || process.env.ANALYTICS_FORCE === 'true';
  if (!enabled || GTM_IDS.length === 0) return null;

  const bootstrap = `
(function(w,d){
  var PIXEL=${JSON.stringify(META_PIXEL_ID)};
  var GTM=${JSON.stringify(GTM_IDS)};
  w.dataLayer=w.dataLayer||[];
  w.dataLayer.push({'gtm.start':new Date().getTime(),event:'gtm.js'});
  for(var i=0;i<GTM.length;i++){
    var j=d.createElement('script'); j.async=true;
    j.src='https://www.googletagmanager.com/gtm.js?id='+encodeURIComponent(GTM[i]);
    d.head.appendChild(j);
  }
  if(PIXEL&&!w.fbq){
    !function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?
    n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;
    n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;
    t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(w,d,'script',
    'https://connect.facebook.net/en_US/fbevents.js');
  }
  if(PIXEL&&w.fbq){w.fbq('init',PIXEL); w.fbq('track','PageView');}
})(window,document);`;

  return (
    <>
      <Script id="bitec-tracking" strategy="afterInteractive">
        {bootstrap}
      </Script>
      {GTM_IDS.map((id) => (
        <noscript key={id}>
          <iframe
            src={`https://www.googletagmanager.com/ns.html?id=${id}`}
            height="0"
            width="0"
            style={{ display: 'none', visibility: 'hidden' }}
          />
        </noscript>
      ))}
    </>
  );
}
