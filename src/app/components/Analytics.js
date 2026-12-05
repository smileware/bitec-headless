import Script from 'next/script';
import CookieConsent from './CookieConsent';

// Tracking for the headless frontend. These tags used to live only in
// WordPress (WPCode → Header & Footer), but visitors never load WordPress
// pages, so nothing was tracked. Containers (checked 2026-12-05):
//   GTM-T2WX68VJ  GA4 G-HSFKTLBBR4 (client's property) + its events + Ads remarketing
//   GTM-KCQ26W4K  GA4 G-05WHL5EQEV + Google Ads AW-17097408775 conversions
// GA4 is configured inside GTM, so do NOT also add a direct gtag('config')
// for G-HSFKTLBBR4 — every page view would be counted twice.
const GTM_IDS = (process.env.NEXT_PUBLIC_GTM_IDS || 'GTM-T2WX68VJ,GTM-KCQ26W4K')
  .split(',')
  .map((id) => id.trim())
  .filter(Boolean);
const META_PIXEL_ID = process.env.NEXT_PUBLIC_META_PIXEL_ID || '4148279518638063';

export const CONSENT_STORAGE_KEY = 'bitec_cookie_consent';

/**
 * PDPA: non-essential cookies are opt-in. Google Consent Mode v2 starts
 * "denied" (Google tags send cookieless pings only) and is granted when the
 * visitor accepts in <CookieConsent/>. The Meta Pixel has no consent mode, so
 * it is not loaded at all until consent is granted.
 *
 * Renders only on the production deployment (or ANALYTICS_FORCE=true), so
 * previews / localhost never send hits to the client's properties.
 */
export default function Analytics() {
  const enabled =
    process.env.VERCEL_ENV === 'production' || process.env.ANALYTICS_FORCE === 'true';
  if (!enabled || GTM_IDS.length === 0) return null;

  // One inline script so the consent default is guaranteed to run before GTM.
  const bootstrap = `
(function(w,d){
  var KEY=${JSON.stringify(CONSENT_STORAGE_KEY)};
  var PIXEL=${JSON.stringify(META_PIXEL_ID)};
  var GTM=${JSON.stringify(GTM_IDS)};
  w.dataLayer=w.dataLayer||[];
  function gtag(){w.dataLayer.push(arguments);}
  w.gtag=w.gtag||gtag;
  var stored=null; try{stored=w.localStorage.getItem(KEY);}catch(e){}
  var granted=stored==='granted'?'granted':'denied';
  gtag('consent','default',{
    ad_storage:granted, ad_user_data:granted, ad_personalization:granted,
    analytics_storage:granted, functionality_storage:'granted', security_storage:'granted',
    wait_for_update:500
  });
  function loadPixel(){
    if(!PIXEL||w.fbq)return;
    !function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?
    n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;
    n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;
    t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(w,d,'script',
    'https://connect.facebook.net/en_US/fbevents.js');
    w.fbq('init',PIXEL); w.fbq('track','PageView');
  }
  // Called by the cookie banner.
  w.bitecSetConsent=function(value){
    var v=value==='granted'?'granted':'denied';
    try{w.localStorage.setItem(KEY,v);}catch(e){}
    gtag('consent','update',{ad_storage:v, ad_user_data:v, ad_personalization:v, analytics_storage:v});
    w.dataLayer.push({event:'consent_update', consent:v});
    if(v==='granted')loadPixel();
  };
  w.dataLayer.push({'gtm.start':new Date().getTime(),event:'gtm.js'});
  for(var i=0;i<GTM.length;i++){
    var j=d.createElement('script'); j.async=true;
    j.src='https://www.googletagmanager.com/gtm.js?id='+encodeURIComponent(GTM[i]);
    d.head.appendChild(j);
  }
  if(granted==='granted')loadPixel();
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
      <CookieConsent storageKey={CONSENT_STORAGE_KEY} />
    </>
  );
}
