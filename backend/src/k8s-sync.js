/**
 * Re-sync store list from Kubernetes namespaces (store-*).
 * Restores store list after backend restart so dashboard shows existing stores.
 */

const { execSync } = require('child_process');
const stores = require('./stores-memory');

const STORE_NS_PREFIX = 'store-';

function getEnv() {
  const env = { ...process.env };
  if (process.env.KUBECONFIG) env.KUBECONFIG = process.env.KUBECONFIG;
  return env;
}

function listStoreNamespaces() {
  try {
    const out = execSync('kubectl get namespaces -o json', { env: getEnv(), encoding: 'utf8', shell: true });
    const data = JSON.parse(out);
    const items = (data.items || []).filter(ns => (ns.metadata?.name || '').startsWith(STORE_NS_PREFIX));
    return items.map(ns => ({
      id: ns.metadata.name,
      createdAt: ns.metadata.creationTimestamp || new Date().toISOString(),
    }));
  } catch (e) {
    return [];
  }
}

/**
 * Ensure in-memory store list includes any store-* namespace that exists in the cluster.
 * Does not remove in-memory entries; only adds/updates for namespaces present in K8s.
 */
function syncFromK8s() {
  const namespaces = listStoreNamespaces();
  for (const { id, createdAt } of namespaces) {
    const existing = stores.get(id);
    if (!existing) {
      const { getStoreUrl } = require('./orchestrator');
      stores.addFromK8s({ id, createdAt, storeUrl: getStoreUrl(id) });
    } else if (existing.status === 'Provisioning' && existing.storeUrl) {
      stores.update(id, { status: 'Ready' });
    }
  }
}

module.exports = { syncFromK8s, listStoreNamespaces };
