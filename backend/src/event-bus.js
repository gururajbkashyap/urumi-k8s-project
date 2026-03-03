/**
 * Event bus (Redis pub/sub).
 * Publishes lifecycle events: StoreProvisioningStarted, StoreCreated, StoreReady, StoreFailed, StoreDeleted.
 * When REDIS_URL is not set, no-op.
 */

const REDIS_URL = process.env.REDIS_URL || process.env.REDIS_URI;
let publisher = null;
let subscriber = null;
const CHANNEL = 'urumi:events';

function getPublisher() {
  if (!REDIS_URL) return null;
  if (publisher) return publisher;
  try {
    const Redis = require('ioredis');
    publisher = new Redis(REDIS_URL, { maxRetriesPerRequest: 3 });
    return publisher;
  } catch (err) {
    console.warn('Event bus publisher init failed:', err.message);
    return null;
  }
}

function getSubscriber() {
  if (!REDIS_URL) return null;
  if (subscriber) return subscriber;
  try {
    const Redis = require('ioredis');
    subscriber = new Redis(REDIS_URL, { maxRetriesPerRequest: 3 });
    return subscriber;
  } catch (err) {
    console.warn('Event bus subscriber init failed:', err.message);
    return null;
  }
}

async function publish(event, payload) {
  const pub = getPublisher();
  if (!pub) return;
  try {
    const msg = JSON.stringify({ event, payload, ts: Date.now() });
    await pub.publish(CHANNEL, msg);
  } catch (err) {
    console.warn('Event publish failed:', event, err.message);
  }
}

function subscribe(callback) {
  const sub = getSubscriber();
  if (!sub) return () => {};
  sub.subscribe(CHANNEL);
  sub.on('message', (ch, message) => {
    try {
      const { event, payload } = JSON.parse(message);
      callback(event, payload);
    } catch (e) {
      console.warn('Event parse failed:', e.message);
    }
  });
  return () => sub.unsubscribe(CHANNEL);
}

function isEnabled() {
  return !!REDIS_URL;
}

module.exports = { publish, subscribe, getPublisher, getSubscriber, isEnabled };
