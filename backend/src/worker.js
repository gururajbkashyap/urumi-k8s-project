/**
 * Provisioning worker: consumes jobs from Redis queue and provisions stores.
 * Run: REDIS_URL=... KUBECONFIG=... node src/worker.js
 * Backend subscribes to event bus and updates store status on StoreReady/StoreFailed/StoreDeleted.
 */

const { provisionStore, deprovisionStore } = require('./orchestrator');
const queue = require('./queue');
const eventBus = require('./event-bus');
const metrics = require('./metrics');

const q = queue.getQueue();
if (!q) {
  console.error('REDIS_URL required. Set REDIS_URL to run the worker.');
  process.exit(1);
}

async function processCreateStore(job) {
  const { storeId, storeName, clusterId } = job.data;
  const start = Date.now();

  try {
    eventBus.publish('StoreProvisioningStarted', { storeId, storeName, clusterId });
    if (eventBus.isEnabled()) metrics.incEventsPublished('StoreProvisioningStarted');

    provisionStore(storeId, storeName, clusterId || null);

    const duration = (Date.now() - start) / 1000;
    metrics.observeProvisioningDuration(storeId, duration);
    eventBus.publish('StoreReady', { storeId, storeName, durationSeconds: duration });
    if (eventBus.isEnabled()) metrics.incEventsPublished('StoreReady');
  } catch (err) {
    metrics.incProvisioningFailures(storeId, err.message || 'unknown');
    eventBus.publish('StoreFailed', { storeId, storeName, error: err.message });
    if (eventBus.isEnabled()) metrics.incEventsPublished('StoreFailed');
    throw err;
  }
}

async function processDeleteStore(job) {
  const { storeId, clusterId } = job.data;

  try {
    deprovisionStore(storeId, clusterId || null);
    eventBus.publish('StoreDeleted', { storeId });
    if (eventBus.isEnabled()) metrics.incEventsPublished('StoreDeleted');
  } catch (err) {
    eventBus.publish('StoreDeleteFailed', { storeId, error: err.message });
    if (eventBus.isEnabled()) metrics.incEventsPublished('StoreDeleteFailed');
    throw err;
  }
}

q.process('create-store', async (job) => {
  await processCreateStore(job);
});

q.process('delete-store', async (job) => {
  await processDeleteStore(job);
});

q.on('completed', (job) => {
  console.log('Job completed:', job.name, job.id, job.data);
});

q.on('failed', (job, err) => {
  console.error('Job failed:', job?.name, job?.id, err.message);
});

async function updateQueueDepth() {
  const waiting = await q.getWaitingCount();
  metrics.setQueueDepth(waiting);
}

setInterval(updateQueueDepth, 5000);
updateQueueDepth();

console.log('Urumi provisioning worker started. Waiting for jobs...');
