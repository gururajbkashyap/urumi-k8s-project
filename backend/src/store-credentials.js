/**
 * Store WooCommerce API credentials per store (in-memory).
 * Keyed by store ID. Used when creating products via WooCommerce REST API.
 */

const credentialsByStore = new Map();

/**
 * @param {string} storeId
 * @param {{ consumerKey: string, consumerSecret: string }} creds
 */
function set(storeId, creds) {
  if (!storeId || !creds?.consumerKey || !creds?.consumerSecret) return;
  credentialsByStore.set(storeId, {
    consumerKey: String(creds.consumerKey).trim(),
    consumerSecret: String(creds.consumerSecret).trim(),
  });
}

/**
 * @param {string} storeId
 * @returns {{ consumerKey: string, consumerSecret: string } | null}
 */
function get(storeId) {
  return credentialsByStore.get(storeId) ?? null;
}

function has(storeId) {
  return credentialsByStore.has(storeId);
}

module.exports = { set, get, has };
