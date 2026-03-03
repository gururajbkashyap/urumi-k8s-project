/**
 * Urumi store platform – backend API.
 * Serves list/create/delete stores, activity, stats.
 * Policy engine handles rate limits and quotas.
 * When REDIS_URL is set: event bus subscriber updates store status; /metrics exposed.
 */

const express = require('express');
const storesRouter = require('./routes/stores');
const promptRouter = require('./routes/prompt');
const jobsRouter = require('./routes/jobs');
const { syncFromK8s } = require('./k8s-sync');
const audit = require('./audit-log');
const stores = require('./stores-memory');
const eventBus = require('./event-bus');
const metrics = require('./metrics');
const queue = require('./queue');
const clusterRegistry = require('./cluster-registry');

const app = express();
const PORT = process.env.PORT || 4000;

app.use(express.json());
app.use((req, res, next) => {
  res.set('Access-Control-Allow-Origin', '*');
  res.set('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
  res.set('Access-Control-Allow-Headers', 'Content-Type, X-Idempotency-Key');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});

app.use('/api/stores', storesRouter);
app.use('/api/create-store-from-prompt', promptRouter);
app.use('/api/jobs', jobsRouter);

app.get('/api/activity', (req, res) => {
  const limit = Math.min(parseInt(req.query.limit, 10) || 50, 100);
  res.json(audit.getRecent(limit));
});

/** Server-Sent Events for real-time activity push */
const activityListeners = new Set();
audit.setOnActivity((entry) => {
  activityListeners.forEach((res) => {
    try {
      res.write(`data: ${JSON.stringify(entry)}\n\n`);
    } catch (_) {}
  });
});

app.get('/api/activity/stream', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();
  activityListeners.add(res);
  req.on('close', () => activityListeners.delete(res));
});

app.get('/api/stats', async (req, res) => {
  syncFromK8s();
  const list = stores.list();
  const ready = list.filter((s) => s.status === 'Ready').length;
  const failed = list.filter((s) => s.status === 'Failed').length;
  const provisioning = list.filter((s) => s.status === 'Provisioning' || s.status === 'Deleting').length;
  const stats = { total: list.length, ready, failed, provisioning };
  metrics.setStoresActive(stats);
  if (queue.isQueueEnabled()) {
    const depth = await queue.getWaitingCount();
    metrics.setQueueDepth(depth);
  }
  res.json(stats);
});

app.get('/metrics', async (req, res) => {
  res.set('Content-Type', metrics.getContentType());
  res.send(await metrics.getMetrics());
});

app.get('/api/clusters', (req, res) => {
  const clusters = clusterRegistry.listClusters().map((c) => ({ id: c.id, kubeconfig: c.kubeconfig ? '***' : null }));
  res.json({ clusters, multiCluster: clusterRegistry.isMultiCluster() });
});

app.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

/** Event bus subscriber: update store status when workers emit events */
if (eventBus.isEnabled()) {
  eventBus.subscribe((event, payload) => {
    if (event === 'StoreReady') {
      stores.update(payload.storeId, { status: 'Ready' });
      audit.log('store_ready', payload.storeId, payload);
    } else if (event === 'StoreFailed') {
      stores.update(payload.storeId, { status: 'Failed' });
      audit.log('store_failed', payload.storeId, payload);
    } else if (event === 'StoreDeleted') {
      stores.remove(payload.storeId);
      audit.log('store_deleted', payload.storeId, payload);
    }
  });
  console.log('Event bus subscriber connected');
}

// Re-sync from K8s on startup
setImmediate(() => { try { syncFromK8s(); } catch (e) { /* kubectl may not be available */ } });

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
