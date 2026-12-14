import { getGrayscale } from '../../lib/grayscale';
import GrayscaleMode from '../GrayscaleMode';

/**
 * Grayscale (mourning) mode set in wp-admin. Renders nothing when it is off.
 */
export default async function SiteGrayscale() {
  const settings = await getGrayscale();
  if (!settings) return null;
  return <GrayscaleMode {...settings} />;
}
