/**
 * Urumi store platform – backend API.
 * Serves list/create/delete stores, activity, stats. Rate limit on create.
 */

const express = require('express');
const storesRouter = require('./routes/stores');
const { syncFromK8s } = require('./k8s-sync');
const audit = require('./audit-log');
const stores = require('./stores-memory');

const app = express();
const PORT = process.env.PORT || 4000;

// Rate limit: max 10 create requests per minute per IP
const createCountByIp = new Map();
const RATE_WINDOW_MS = 60 * 1000;
const RATE_MAX_CREATES = 10;

function rateLimitCreate(req, res, next) {
  if (req.method !== 'POST' || req.path !== '/') return next();
  const ip = req.ip || req.socket?.remoteAddress || 'unknown';
  const now = Date.now();
  let entry = createCountByIp.get(ip) || { count: 0, resetAt: now + RATE_WINDOW_MS };
  if (now > entry.resetAt) entry = { count: 0, resetAt: now + RATE_WINDOW_MS };
  entry.count++;
  createCountByIp.set(ip, entry);
  if (entry.count > RATE_MAX_CREATES) {
    return res.status(429).json({ error: 'Too many store creations; try again later' });
  }
  next();
}

app.use(express.json());
app.use((req, res, next) => {
  res.set('Access-Control-Allow-Origin', '*');
  res.set('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
  res.set('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});

app.use('/api/stores', rateLimitCreate, storesRouter);

app.get('/api/activity', (req, res) => {
  const limit = Math.min(parseInt(req.query.limit, 10) || 50, 100);
  res.json(audit.getRecent(limit));
});

app.get('/api/stats', (req, res) => {
  syncFromK8s();
  const list = stores.list();
  const ready = list.filter(s => s.status === 'Ready').length;
  const failed = list.filter(s => s.status === 'Failed').length;
  const provisioning = list.filter(s => s.status === 'Provisioning').length;
  res.json({ total: list.length, ready, failed, provisioning });
});

app.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

// Re-sync from K8s on startup so existing stores appear after restart
setImmediate(() => { try { syncFromK8s(); } catch (e) { /* kubectl may not be available */ } });

// Log cluster context at startup so "Open store" uses the same cluster
function logClusterContext() {
  const kc = process.env.KUBECONFIG;
  if (!kc) {
    console.warn('KUBECONFIG is not set — store create will fail. Set it before creating stores (e.g. $env:KUBECONFIG = "$env:USERPROFILE\\.kube\\config")');
    return;
  }
  try {
    const path = require('path');
    const env = { ...process.env, KUBECONFIG: path.isAbsolute(kc) ? kc : path.resolve(process.cwd(), kc) };
    const out = require('child_process').execSync('kubectl config current-context', { env, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] });
    console.log('Cluster context:', (out || '').trim(), '(store create/delete use this cluster)');
  } catch (e) {
    console.warn('Could not read cluster context:', e.message || e);
  }
}

app.listen(PORT, () => {
  console.log(`Urumi backend running at http://localhost:${PORT}`);
  logClusterContext();
});
