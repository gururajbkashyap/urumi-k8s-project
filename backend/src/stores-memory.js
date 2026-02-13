/**
 * In-memory store list. Replace with K8s-based list when orchestrator is wired.
 * Each store: { id, name, type, status, storeUrl, createdAt }.
 */

const stores = new Map();

function generateId() {
  return `store-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function list() {
  return Array.from(stores.values()).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

function get(id) {
  return stores.get(id) ?? null;
}

function add({ name, type }) {
  const id = generateId();
  const createdAt = new Date().toISOString();
  const store = {
    id,
    name: name || id,
    type: type || 'woocommerce',
    status: 'Provisioning',
    storeUrl: null,
    createdAt,
  };
  stores.set(id, store);
  return store;
}

/** Add store from K8s sync (after backend restart). */
function addFromK8s({ id, createdAt, storeUrl }) {
  const store = {
    id,
    name: id,
    type: 'woocommerce',
    status: 'Ready',
    storeUrl: storeUrl || null,
    createdAt: createdAt || new Date().toISOString(),
  };
  stores.set(id, store);
  return store;
}

function update(id, updates) {
  const store = stores.get(id);
  if (!store) return null;
  Object.assign(store, updates);
  return store;
}

function remove(id) {
  return stores.delete(id);
}

module.exports = { list, get, add, addFromK8s, update, remove };
