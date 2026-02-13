/**
 * API routes for stores: list, create, delete.
 * Create/delete trigger K8s provisioning (WooCommerce via Helm).
 */

const express = require('express');
const stores = require('../stores-memory');
const { provisionStore, deprovisionStore, getStoreUrl } = require('../orchestrator');
const { syncFromK8s } = require('../k8s-sync');
const audit = require('../audit-log');

const router = express.Router();
const MAX_STORES = parseInt(process.env.MAX_STORES || '20', 10);

router.get('/', (req, res) => {
  try {
    syncFromK8s();
    const list = stores.list();
    res.json(list);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/', (req, res) => {
  try {
    if (!process.env.KUBECONFIG) {
      return res.status(503).json({
        error: 'KUBECONFIG not set. Start the backend with KUBECONFIG (e.g. $env:KUBECONFIG = "$env:USERPROFILE\\.kube\\config") so stores are created in your cluster.',
      });
    }
    if (stores.list().length >= MAX_STORES) {
      return res.status(429).json({ error: `Maximum stores (${MAX_STORES}) reached` });
    }
    const { name, type } = req.body || {};
    const allowedTypes = ['woocommerce', 'medusa'];
    const storeType = allowedTypes.includes(type) ? type : 'woocommerce';
    const store = stores.add({ name: name || undefined, type: storeType });
    const storeUrl = storeType === 'woocommerce' ? getStoreUrl(store.id) : null;
    stores.update(store.id, { storeUrl });
    audit.log('create', store.id, { name: store.name, type: storeType });
    console.log('Create store:', store.id, '→ provisioning in background (KUBECONFIG=', !!process.env.KUBECONFIG, ')');

    if (storeType === 'woocommerce') {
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

router.delete('/:id', (req, res) => {
  try {
    const { id } = req.params;
    const store = stores.get(id);
    if (!store) return res.status(404).json({ error: 'Store not found' });

    if (store.type === 'woocommerce') {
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

module.exports = router;
