/**
 * WooCommerce REST API: create products (name, price) for a store.
 * Uses query auth: consumer_key and consumer_secret.
 */

/**
 * Create products in a WooCommerce store via REST API v3.
 * @param {string} storeBaseUrl - e.g. http://store-xxx.127-0-0-1.nip.io (no trailing slash)
 * @param {{ consumerKey: string, consumerSecret: string }} credentials
 * @param {Array<{ name: string, price: number }>} products
 * @returns {Promise<{ created: number, failed: Array<{ name: string, error: string }> }>}
 */
async function createProducts(storeBaseUrl, credentials, products) {
  const base = storeBaseUrl.replace(/\/$/, '');
  const url = `${base}/wp-json/wc/v3/products`;
  const created = [];
  const failed = [];

  for (const product of products) {
    const params = new URLSearchParams({
      consumer_key: credentials.consumerKey,
      consumer_secret: credentials.consumerSecret,
    });
    const productUrl = `${url}?${params.toString()}`;

    try {
      const res = await fetch(productUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: product.name,
          regular_price: String(product.price),
          type: 'simple',
          status: 'publish',
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (res.ok && data.id) {
        created.push({ id: data.id, name: product.name });
      } else {
        failed.push({
          name: product.name,
          error: data.message || data.code || res.statusText || `HTTP ${res.status}`,
        });
      }
    } catch (err) {
      failed.push({ name: product.name, error: err.message || 'Request failed' });
    }
  }

  return { created: created.length, failed };
}

module.exports = { createProducts };
