/**
 * In-memory job store for async create-from-prompt.
 * Job status: pending | running | completed | failed
 */

const jobs = new Map();
const JOB_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

function generateId() {
  return `job_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function create() {
  const id = generateId();
  const job = {
    id,
    status: 'pending',
    storeId: null,
    store: null,
    error: null,
    createdAt: Date.now(),
  };
  jobs.set(id, job);
  return job;
}

function get(id) {
  return jobs.get(id) || null;
}

function update(id, updates) {
  const job = jobs.get(id);
  if (!job) return null;
  Object.assign(job, updates);
  return job;
}

function prune() {
  const now = Date.now();
  for (const [k, j] of jobs.entries()) {
    if (now - j.createdAt >= JOB_TTL_MS) jobs.delete(k);
  }
}

module.exports = { create, get, update, prune, jobs };
