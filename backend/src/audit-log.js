/**
 * In-memory audit log for store create/delete. Optional: persist to file or DB.
 * When onActivity is set (by index.js), also pushes to SSE listeners.
 */

const entries = [];
const MAX_ENTRIES = 500;
let onActivity = null;

function log(action, storeId, meta = {}) {
  const entry = {
    action,
    storeId,
    timestamp: new Date().toISOString(),
    ...meta,
  };
  entries.unshift(entry);
  if (entries.length > MAX_ENTRIES) entries.pop();
  if (onActivity) onActivity(entry);
}

function getRecent(limit = 50) {
  return entries.slice(0, limit);
}

function setOnActivity(cb) {
  onActivity = cb;
}

module.exports = { log, getRecent, setOnActivity };
