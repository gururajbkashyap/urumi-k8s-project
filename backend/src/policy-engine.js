/**
 * Policy engine: validates quotas and rate limits before provisioning.
 * Used by API before enqueueing create/delete jobs.
 */

const stores = require('./stores-memory');

const MAX_STORES = parseInt(process.env.MAX_STORES || '20', 10);
const RATE_WINDOW_MS = 60 * 1000;
const RATE_MAX_CREATES = 10;

const createCountByIp = new Map();

function checkMaxStores() {
  const count = stores.list().length;
  if (count >= MAX_STORES) {
    return { allowed: false, reason: `Maximum stores (${MAX_STORES}) reached` };
  }
  return { allowed: true };
}

function checkRateLimit(ip) {
  const now = Date.now();
  let entry = createCountByIp.get(ip) || { count: 0, resetAt: now + RATE_WINDOW_MS };
  if (now > entry.resetAt) entry = { count: 0, resetAt: now + RATE_WINDOW_MS };
  entry.count++;
  createCountByIp.set(ip, entry);
  if (entry.count > RATE_MAX_CREATES) {
    try { require('./metrics').incRateLimitHits(ip); } catch (_) {}
    return { allowed: false, reason: 'Too many store creations; try again later' };
  }
  return { allowed: true };
}

function checkKubeConfig() {
  if (!process.env.KUBECONFIG) {
    return { allowed: false, reason: 'KUBECONFIG not set. Start the backend with KUBECONFIG so stores can be created.' };
  }
  return { allowed: true };
}

/**
 * Run all policy checks for create-store.
 * @param {{ ip?: string }} context
 * @returns {{ allowed: boolean, reason?: string }}
 */
function evaluateCreateStore(context = {}) {
  const kube = checkKubeConfig();
  if (!kube.allowed) return kube;

  const max = checkMaxStores();
  if (!max.allowed) return max;

  const ip = context.ip || 'unknown';
  const rate = checkRateLimit(ip);
  if (!rate.allowed) return rate;

  return { allowed: true };
}

module.exports = { evaluateCreateStore, checkMaxStores, checkRateLimit, checkKubeConfig };
