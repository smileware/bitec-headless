'use client';

import { usePathname } from 'next/navigation';

const HOME_PATHS = new Set(['/', '/th']);

/**
 * Applies the wp-admin grayscale setting as `filter: grayscale()` on <html>
 * (the root element is the one place a filter doesn't break position: fixed
 * descendants such as the header).
 *
 * A client component only so "home page only" can follow client-side
 * navigation; it still renders on the server, so there is no colour flash.
 * @param {{ amount: number, scope: 'all'|'home' }} props
 */
export default function GrayscaleMode({ amount, scope }) {
  const pathname = usePathname() || '/';
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  if (scope === 'home' && !HOME_PATHS.has(path)) return null;

  // Popups sit in the top layer, outside <html>'s filter, so they get their own.
  return (
    <style>{`html,dialog.bitec-popup,dialog.bitec-popup::backdrop{filter:grayscale(${amount}%)}`}</style>
  );
}
