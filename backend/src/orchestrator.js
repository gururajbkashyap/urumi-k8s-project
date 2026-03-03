/**
 * Kubernetes-native store provisioning: Helm install/uninstall per store.
 * Requires: helm and kubectl in PATH, KUBECONFIG set (or in-cluster config).
 * Supports multi-cluster via cluster-registry when clusterId is provided.
 */

const { execSync, spawnSync } = require('child_process');
const path = require('path');
const crypto = require('crypto');
const { getKubeEnvForCluster } = require('./cluster-registry');

const REPO_ROOT = path.resolve(__dirname, '../..');
const CHART_PATH = path.join(REPO_ROOT, 'charts/store');
const VALUES_LOCAL = path.join(REPO_ROOT, 'charts/store/values-local.yaml');
// Use 127-0-0-1.nip.io so nip.io resolves to 127.0.0.1 (dotted form is misparsed as 1.127.0.0)
const BASE_HOST = process.env.STORE_BASE_HOST || '127-0-0-1.nip.io';
const SCHEME = process.env.STORE_SCHEME || 'http';

function getKubeEnv(clusterId) {
  return getKubeEnvForCluster(clusterId) || { ...process.env };
}

function randomPassword() {
  if (process.env.STORE_DEMO_PASSWORD) return process.env.STORE_DEMO_PASSWORD;
  return crypto.randomBytes(12).toString('base64').replace(/[+/=]/g, '').slice(0, 20);
}

function getStoreUrl(storeId) {
  return `${SCHEME}://${storeId}.${BASE_HOST}`;
}

/**
 * Provision a WooCommerce store: create namespace and Helm release.
 * @param {string} storeId - Store id (used as namespace and release name)
 * @param {string} storeName - Display name
 * @param {string} [clusterId] - Cluster ID from cluster registry (optional)
 * @returns {{ storeUrl: string }}
 */
function provisionStore(storeId, storeName, clusterId = null) {
  const storeUrl = getStoreUrl(storeId);
  const hostname = `${storeId}.${BASE_HOST}`;
  const wordpressPassword = randomPassword();
  const mariadbRoot = randomPassword();
  const mariadbPassword = randomPassword();

  const args = [
    'install',
    storeId,
    CHART_PATH,
    '--namespace', storeId,
    '--create-namespace',
    '-f', VALUES_LOCAL,
    '--set', `wordpress.ingress.hostname=${hostname}`,
    '--set', `wordpress.wordpressPassword=${wordpressPassword}`,
    '--set', `wordpress.mariadb.auth.rootPassword=${mariadbRoot}`,
    '--set', `wordpress.mariadb.auth.password=${mariadbPassword}`,
    '--set', `wordpress.wordpressBlogName=${storeName || storeId}`,
  ];

  const env = getKubeEnv(clusterId);
  const execOpts = { env, encoding: 'utf8', shell: true, cwd: REPO_ROOT };

  console.log('Helm install', storeId, '...');
  const helmResult = spawnSync('helm', args, {
    ...execOpts,
    stdio: ['inherit', 'pipe', 'pipe'],
  });
  const out = (helmResult.stdout && helmResult.stdout.toString()) || '';
  const errOut = (helmResult.stderr && helmResult.stderr.toString()) || '';
  if (out) console.log(out);
  if (errOut) console.error(errOut);
  if (helmResult.status !== 0) {
    throw new Error(errOut || out || `Helm exited with code ${helmResult.status}`);
  }

  // Verify namespace exists
  try {
    execSync(`kubectl get namespace ${storeId}`, { ...execOpts, stdio: 'pipe' });
  } catch (e) {
    console.error('Verify failed: namespace', storeId, 'not found after helm install');
    throw new Error('Namespace not found after install');
  }

  // Verify ingress exists (so "Open store" will work)
  try {
    const ingressOut = execSync(`kubectl get ingress -n ${storeId} -o name`, { ...execOpts, stdio: 'pipe' });
    if (!ingressOut || !ingressOut.trim()) {
      console.error('Verify failed: no Ingress in namespace', storeId);
      throw new Error('No Ingress found after install');
    }
  } catch (e) {
    if (e.message && e.message.includes('No Ingress')) throw e;
    console.error('Verify failed: could not list ingress in', storeId, e.message || e);
    throw new Error('Ingress check failed after install');
  }

  return { storeUrl };
}

/**
 * Deprovision: uninstall Helm release and delete namespace.
 * @param {string} storeId
 * @param {string} [clusterId] - Cluster ID from cluster registry (optional)
 */
function deprovisionStore(storeId, clusterId = null) {
  const env = getKubeEnv(clusterId);

  try {
    execSync(`helm uninstall ${storeId} --namespace ${storeId}`, { env, stdio: 'pipe', shell: true });
  } catch (e) {
    // Release might already be gone
  }
  execSync(`kubectl delete namespace ${storeId} --ignore-not-found --timeout=120s`, { env, stdio: 'pipe', shell: true });
}

module.exports = { provisionStore, deprovisionStore, getStoreUrl };
