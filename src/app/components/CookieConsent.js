'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

const COPY = {
  en: {
    text: 'We use cookies to analyse site traffic and improve your experience. You can accept all cookies or keep only the ones the site needs to work.',
    policy: 'Cookie Policy',
    policyHref: '/cookie-policy',
    accept: 'Accept all',
    reject: 'Necessary only',
  },
  th: {
    text: 'เว็บไซต์นี้ใช้คุกกี้เพื่อวิเคราะห์การใช้งานและพัฒนาประสบการณ์ของคุณ คุณสามารถยอมรับคุกกี้ทั้งหมด หรือเลือกใช้เฉพาะคุกกี้ที่จำเป็นต่อการทำงานของเว็บไซต์',
    policy: 'นโยบายคุกกี้',
    policyHref: '/th/cookie-policy',
    accept: 'ยอมรับทั้งหมด',
    reject: 'เฉพาะที่จำเป็น',
  },
};

/**
 * PDPA cookie banner. Shown until the visitor chooses; the choice is stored in
 * localStorage and applied through window.bitecSetConsent (see Analytics.js).
 * Renders nothing on the server, so it cannot cause a hydration mismatch.
 */
export default function CookieConsent({ storageKey }) {
  const pathname = usePathname() || '/';
  const [visible, setVisible] = useState(false);
  const lang = pathname === '/th' || pathname.startsWith('/th/') ? 'th' : 'en';
  const t = COPY[lang];

  useEffect(() => {
    let stored = null;
    try {
      stored = window.localStorage.getItem(storageKey);
    } catch {
      /* storage blocked: show the banner */
    }
    if (stored !== 'granted' && stored !== 'denied') setVisible(true);
  }, [storageKey]);

  const choose = (value) => {
    if (typeof window.bitecSetConsent === 'function') {
      window.bitecSetConsent(value);
    } else {
      try {
        window.localStorage.setItem(storageKey, value);
      } catch {
        /* ignore */
      }
    }
    setVisible(false);
  };

  if (!visible) return null;

  return (
    <div
      role="dialog"
      aria-live="polite"
      aria-label={t.policy}
      className="fixed inset-x-0 bottom-0 z-[9999] border-t border-[#e5e5e5] bg-white shadow-[0_-4px_20px_rgba(0,0,0,0.08)]"
    >
      <div className="mx-auto flex max-w-[1380px] flex-col gap-4 px-[20px] py-[18px] lg:flex-row lg:items-center lg:justify-between">
        <p className="text-[15px] leading-[1.5] text-[#161616]">
          {t.text}{' '}
          <Link href={t.policyHref} className="underline">
            {t.policy}
          </Link>
        </p>
        <div className="flex shrink-0 gap-3">
          <button
            type="button"
            onClick={() => choose('denied')}
            className="border border-[#161616] px-5 py-2 text-[15px] text-[#161616]"
          >
            {t.reject}
          </button>
          <button
            type="button"
            onClick={() => choose('granted')}
            className="bg-[#161616] px-5 py-2 text-[15px] text-white"
          >
            {t.accept}
          </button>
        </div>
      </div>
    </div>
  );
}
