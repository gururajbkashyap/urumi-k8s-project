/**
 * External job queue (Redis + Bull).
 * When REDIS_URL is set, use Bull; otherwise returns null (fallback to in-memory/setImmediate).
 */

const REDIS_URL = process.env.REDIS_URL || process.env.REDIS_URI;
let queue = null;

function getQueue() {
  if (!REDIS_URL) return null;
  if (queue) return queue;

  try {
    const Queue = require('bull');
    queue = new Queue('urumi-provisioning', REDIS_URL, {
      defaultJobOptions: {
        attempts: 3,
        backoff: { type: 'exponential', delay: 5000 },
        removeOnComplete: 100,
        removeOnFail: 200,
      },
    });
    console.log('Job queue connected (Redis:', REDIS_URL.replace(/:[^:@]+@/, ':****@'), ')');
    return queue;
  } catch (err) {
    console.warn('Queue init failed:', err.message);
    return null;
  }
}

async function enqueueCreateStore(storeId, storeName, clusterId = null) {
  const q = getQueue();
  if (!q) return null;
  const job = await q.add('create-store', { storeId, storeName, clusterId });
  return job.id;
}

async function enqueueDeleteStore(storeId, clusterId = null) {
  const q = getQueue();
  if (!q) return null;
  const job = await q.add('delete-store', { storeId, clusterId });
  return job.id;
}

async function getJob(jobId) {
  const q = getQueue();
  if (!q) return null;
  const job = await q.getJob(jobId);
  return job ? { id: job.id, name: job.name, progress: job.progress(), data: job.data, finishedOn: job.finishedOn, failedReason: job.failedReason } : null;
}

function isQueueEnabled() {
  return !!REDIS_URL && !!getQueue();
}

async function getWaitingCount() {
  const q = getQueue();
  return q ? q.getWaitingCount() : 0;
}

module.exports = { getQueue, enqueueCreateStore, enqueueDeleteStore, getJob, getWaitingCount, isQueueEnabled };
