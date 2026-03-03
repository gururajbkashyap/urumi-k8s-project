/**
 * Prometheus metrics and SLO instrumentation.
 */

const { Registry, Counter, Histogram, Gauge } = require('prom-client');

const register = new Registry();
register.setDefaultLabels({ app: 'urumi-backend' });

const provisioningDuration = new Histogram({
  name: 'provisioning_duration_seconds',
  help: 'Time from job start to store ready',
  labelNames: ['store_id'],
  registers: [register],
});

const provisioningFailures = new Counter({
  name: 'provisioning_failures_total',
  help: 'Total provisioning failures',
  labelNames: ['store_id', 'reason'],
  registers: [register],
});

const storesActive = new Gauge({
  name: 'stores_active',
  help: 'Current count of stores by status',
  labelNames: ['status'],
  registers: [register],
});

const queueDepth = new Gauge({
  name: 'queue_depth',
  help: 'Pending jobs in provisioning queue',
  registers: [register],
});

const rateLimitHits = new Counter({
  name: 'rate_limit_hits_total',
  help: 'Rate limit violations by IP',
  labelNames: ['ip'],
  registers: [register],
});

const eventsPublished = new Counter({
  name: 'events_published_total',
  help: 'Events published to event bus',
  labelNames: ['event'],
  registers: [register],
});

function observeProvisioningDuration(storeId, seconds) {
  provisioningDuration.observe({ store_id: storeId }, seconds);
}

function incProvisioningFailures(storeId, reason = 'unknown') {
  provisioningFailures.inc({ store_id: storeId, reason });
}

function setStoresActive(stats) {
  storesActive.set({ status: 'Ready' }, stats.ready || 0);
  storesActive.set({ status: 'Failed' }, stats.failed || 0);
  storesActive.set({ status: 'Provisioning' }, stats.provisioning || 0);
  storesActive.set({ status: 'total' }, stats.total || 0);
}

function setQueueDepth(count) {
  queueDepth.set(count);
}

function incRateLimitHits(ip) {
  rateLimitHits.inc({ ip: ip || 'unknown' });
}

function incEventsPublished(event) {
  eventsPublished.inc({ event });
}

function getContentType() {
  return register.contentType;
}

function getMetrics() {
  return register.metrics();
}

module.exports = {
  register,
  provisioningDuration,
  provisioningFailures,
  storesActive,
  queueDepth,
  rateLimitHits,
  eventsPublished,
  observeProvisioningDuration,
  incProvisioningFailures,
  setStoresActive,
  setQueueDepth,
  incRateLimitHits,
  incEventsPublished,
  getContentType,
  getMetrics,
};
