const WORDPRESS_ORIGIN = (
    process.env.API_DOMAIN
    || 'https://wordpress-1328545-5763448.cloudwaysapps.com/graphql'
).replace(/\/graphql\/?$/, '');

/**
 * Grayscale (mourning) mode from wp-admin → Settings → Grayscale, served by the
 * mu-plugin at /wp-json/bitec/v1/grayscale. Saving that page revalidates the
 * wp:grayscale tag.
 *
 * Never throws: a WordPress failure means normal colours, not a broken page.
 * @returns {Promise<null | { amount: number, scope: 'all'|'home' }>}
 */
export async function getGrayscale() {
    try {
        const response = await fetch(`${WORDPRESS_ORIGIN}/wp-json/bitec/v1/grayscale`, {
            // The Cloudways WAF rejects some Accept values; */* always passes.
            headers: { Accept: '*/*' },
            signal: AbortSignal.timeout(8000),
            next: { revalidate: 7200, tags: ['wp:grayscale'] },
        });
        if (!response.ok) {
            // 404 until the mu-plugin with the grayscale route is deployed.
            if (response.status !== 404) {
                console.error(`[grayscale] outcome=error status=${response.status}`);
            }
            return null;
        }
        const data = await response.json();
        if (!data || !data.enabled) return null;

        const amount = Math.max(0, Math.min(100, Math.round(Number(data.amount) || 0)));
        if (amount === 0) return null;

        return { amount, scope: data.scope === 'home' ? 'home' : 'all' };
    } catch (error) {
        console.error(`[grayscale] outcome=error name=${error?.name || 'Error'}`);
        return null;
    }
}
