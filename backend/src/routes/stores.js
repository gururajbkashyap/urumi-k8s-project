/**
 * API routes for stores: list, create, delete.
 * When REDIS_URL is set: create/delete are enqueued; workers process them.
 * Otherwise: create/delete run in-process (setImmediate / sync).
 */

const express = require('express');
const stores = require('../stores-memory');
const storeCredentials = require('../store-credentials');
const { provisionStore, deprovisionStore, getStoreUrl } = require('../orchestrator');
const { syncFromK8s } = require('../k8s-sync');
const audit = require('../audit-log');
const policyEngine = require('../policy-engine');
const queue = require('../queue');
const eventBus = require('../event-bus');

const router = express.Router();

router.get('/', (req, res) => {
  try {
    syncFromK8s();
    const list = stores.list();
    res.json(list);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/', async (req, res) => {
  try {
    const policy = policyEngine.evaluateCreateStore({ ip: req.ip || req.socket?.remoteAddress });
    if (!policy.allowed) {
      return res.status(policy.reason?.includes('Maximum') ? 429 : policy.reason?.includes('KUBECONFIG') ? 503 : 429).json({ error: policy.reason });
    }

    const { name, type, clusterId } = req.body || {};
    const allowedTypes = ['woocommerce', 'medusa'];
    const storeType = allowedTypes.includes(type) ? type : 'woocommerce';
    const store = stores.add({ name: name || undefined, type: storeType });
    const storeUrl = storeType === 'woocommerce' ? getStoreUrl(store.id) : null;
    stores.update(store.id, { storeUrl });
    audit.log('create', store.id, { name: store.name, type: storeType });
    console.log('Create store:', store.id, '→', queue.isQueueEnabled() ? 'enqueued' : 'provisioning in background');

    if (storeType === 'woocommerce') {
      if (queue.isQueueEnabled()) {
        const jobId = await queue.enqueueCreateStore(store.id, store.name, clusterId || null);
        eventBus.publish('StoreProvisioningStarted', { storeId: store.id, storeName: store.name, clusterId });
        return res.status(201).json({ ...stores.get(store.id), jobId });
      }
      setImmediate(() => {
        console.log('Provisioning store:', store.id, '(helm install...)');
        try {
          provisionStore(store.id, store.name);
          stores.update(store.id, { status: 'Ready' });
          console.log('Provisioned OK:', store.id);
        } catch (err) {
          console.error('Provision failed:', store.id, err.message || err);
          stores.update(store.id, { status: 'Failed' });
        }
      });
    }

    res.status(201).json(stores.get(store.id));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const store = stores.get(id);
    if (!store) return res.status(404).json({ error: 'Store not found' });

    if (store.type === 'woocommerce') {
      if (queue.isQueueEnabled()) {
        const { clusterId } = req.body || {};
        stores.update(id, { status: 'Deleting' });
        audit.log('delete', id, { name: store.name });
        const jobId = await queue.enqueueDeleteStore(id, clusterId || null);
        return res.status(202).json({ message: 'Delete enqueued', jobId, storeId: id });
      }
      try {
        deprovisionStore(id);
      } catch (err) {
        console.error('Deprovision failed:', id, err);
        return res.status(500).json({ error: err.message || 'Cleanup failed' });
      }
    }

    audit.log('delete', id, { name: store.name });
    stores.remove(id);
    res.status(204).send();
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/:id', (req, res) => {
  const store = stores.get(req.params.id);
  if (!store) return res.status(404).json({ error: 'Store not found' });
  res.json(store);
});

/** GET /api/stores/:id/woocommerce-setup – instructions and URLs for adding WooCommerce API keys */
router.get('/:id/woocommerce-setup', (req, res) => {
  const store = stores.get(req.params.id);
  if (!store) return res.status(404).json({ error: 'Store not found' });
  const baseUrl = getStoreUrl(req.params.id);
  const storeUrl = baseUrl || '';
  const wpAdminUrl = baseUrl ? `${baseUrl.replace(/\/$/, '')}/wp-admin` : '';
  res.json({
    storeId: req.params.id,
    storeUrl,
    wpAdminUrl,
    credentialsEndpoint: `POST /api/stores/${req.params.id}/credentials`,
    instructions: 'In WordPress: WooCommerce → Settings → Advanced → REST API → Add key (Read/Write). Then POST consumerKey and consumerSecret to the credentials endpoint.',
  });
});

router.post('/:id/credentials', (req, res) => {
  try {
    const { id } = req.params;
    const store = stores.get(id);
    if (!store) return res.status(404).json({ error: 'Store not found' });
    const { consumerKey, consumerSecret } = req.body || {};
    if (!consumerKey || !consumerSecret) {
      return res.status(400).json({
        error: 'consumerKey and consumerSecret are required. Create keys in WooCommerce → Settings → Advanced → REST API.',
      });
    }
    storeCredentials.set(id, { consumerKey, consumerSecret });
    res.status(204).send();
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
