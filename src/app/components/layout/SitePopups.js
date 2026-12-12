import { getPopups } from '../../lib/popups';
import PopupManager from '../PopupManager';

/**
 * Popup Maker popups for this language. Streams in after the page (Suspense in
 * RootShell); renders nothing when WordPress has no enabled popups.
 * @param {{ lang: 'en'|'th' }} props
 */
export default async function SitePopups({ lang }) {
  const popups = await getPopups(lang);
  if (!popups.length) return null;
  return <PopupManager popups={popups} lang={lang} />;
}
