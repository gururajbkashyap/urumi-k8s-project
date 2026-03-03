/**
 * Multi-cluster registry.
 * Maps cluster IDs to KUBECONFIG paths. Default cluster uses env KUBECONFIG.
 * Config via CLUSTER_REGISTRY env: JSON array of { id, kubeconfig } or file path.
 * Example: CLUSTER_REGISTRY='[{"id":"primary","kubeconfig":"~/.kube/config"},{"id":"eu","kubeconfig":"~/.kube/config-eu"}]'
 */

const path = require('path');
const fs = require('fs');

let clusters = null;

function loadClusters() {
  if (clusters !== null) return clusters;

  const raw = process.env.CLUSTER_REGISTRY;
  clusters = [];

  if (raw) {
    try {
      let data;
      if (raw.startsWith('[') || raw.startsWith('{')) {
        data = JSON.parse(raw);
      } else if (fs.existsSync(raw)) {
        data = JSON.parse(fs.readFileSync(raw, 'utf8'));
      }
      if (Array.isArray(data)) {
        clusters = data.map((c) => {
          const kc = c.kubeconfig || '';
          const resolved = path.isAbsolute(kc) ? kc : path.resolve(process.cwd(), kc.replace(/^~/, process.env.HOME || process.env.USERPROFILE || ''));
          return { id: c.id || 'default', kubeconfig: resolved };
        });
      }
    } catch (e) {
      console.warn('Cluster registry parse failed:', e.message);
    }
  }

  if (clusters.length === 0 && process.env.KUBECONFIG) {
    const kc = process.env.KUBECONFIG;
    clusters = [{ id: 'default', kubeconfig: path.isAbsolute(kc) ? kc : path.resolve(process.cwd(), kc.replace(/^~/, process.env.HOME || process.env.USERPROFILE || '')) }];
  }

  return clusters;
}

function getCluster(clusterId) {
  const list = loadClusters();
  if (!clusterId || clusterId === 'default') return list[0] || null;
  return list.find((c) => c.id === clusterId) || list[0] || null;
}

function getKubeEnvForCluster(clusterId) {
  const cluster = getCluster(clusterId);
  if (!cluster) return process.env;
  return { ...process.env, KUBECONFIG: cluster.kubeconfig };
}

function listClusters() {
  return loadClusters();
}

function isMultiCluster() {
  return loadClusters().length > 1;
}

module.exports = { loadClusters, getCluster, getKubeEnvForCluster, listClusters, isMultiCluster };
