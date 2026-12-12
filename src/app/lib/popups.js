import { rewriteInternalLinks } from './wpHtml';

const WORDPRESS_ORIGIN = (
    process.env.API_DOMAIN
    || 'https://wordpress-1328545-5763448.cloudwaysapps.com/graphql'
).replace(/\/graphql\/?$/, '');

/**
 * Popup Maker popups for one language, from the mu-plugin's
 * /wp-json/bitec/v1/popups (see ops/wordpress/mu-plugins/bitec-headless.php for
 * which Popup Maker settings are supported). Saving a popup in wp-admin
 * revalidates the wp:popup tag.
 *
 * Never throws: a WordPress failure means no popups, not a broken page.
 * @param {'en'|'th'} language
 */
export async function getPopups(language = 'en') {
    const url = `${WORDPRESS_ORIGIN}/wp-json/bitec/v1/popups?language=${language === 'th' ? 'th' : 'en'}`;
    try {
        const response = await fetch(url, {
            // The Cloudways WAF rejects some Accept values; */* always passes.
            headers: { Accept: '*/*' },
            signal: AbortSignal.timeout(8000),
            next: { revalidate: 7200, tags: ['wp:popup'] },
        });
        if (!response.ok) {
            // 404 until the mu-plugin with the popups route is deployed.
            if (response.status !== 404) {
                console.error(`[popups] outcome=error status=${response.status}`);
            }
            return [];
        }
        const data = await response.json();
        if (!Array.isArray(data)) return [];

        return data
            .filter((popup) => popup && popup.id && popup.content)
            .map((popup) => ({
                ...popup,
                content: rewriteInternalLinks(popup.content),
            }));
    } catch (error) {
        console.error(`[popups] outcome=error name=${error?.name || 'Error'}`);
        return [];
    }
}
