/**
 * In-memory audit log for store create/delete. Optional: persist to file or DB.
 */

const entries = [];
const MAX_ENTRIES = 500;

function log(action, storeId, meta = {}) {
  entries.unshift({
    action,
    storeId,
    timestamp: new Date().toISOString(),
    ...meta,
  });
  if (entries.length > MAX_ENTRIES) entries.pop();
}

function getRecent(limit = 50) {
  return entries.slice(0, limit);
}

module.exports = { log, getRecent };
