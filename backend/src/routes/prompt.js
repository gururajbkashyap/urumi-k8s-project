/**
 * Create store from a text prompt (Round 2 – Gen AI orchestration).
 * POST body: { prompt }. Optional header: X-Idempotency-Key.
 * Query: ?async=1 to return 202 with jobId and process in background; poll GET /api/jobs/:jobId for status.
 */

const express = require('express');
const stores = require('../stores-memory');
const storeCredentials = require('../store-credentials');
const jobs = require('../jobs');
const { provisionStore, getStoreUrl } = require('../orchestrator');
const { createProducts } = require('../woocommerce-api');
const audit = require('../audit-log');
const { extractStoreAndProducts } = require('../gen-ai');
const { validateAiResponse } = require('../validate-ai-response');

const router = express.Router();
const MAX_STORES = parseInt(process.env.MAX_STORES || '20', 10);
const POLL_INTERVAL_MS = 5000;
const WAIT_TIMEOUT_MS = 5 * 60 * 1000; // 5 minutes
const IDEMPOTENCY_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

const idempotencyCache = new Map();

function pruneIdempotencyCache() {
  const now = Date.now();
  const toDelete = [];
  for (const [key, entry] of idempotencyCache.entries()) {
    if (now - entry.createdAt >= IDEMPOTENCY_TTL_MS) toDelete.push(key);
  }
  toDelete.forEach((k) => idempotencyCache.delete(k));
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Fallback when no OpenAI key: extract store name from prompt, no products. */
function fallbackExtract(prompt) {
  if (!prompt || typeof prompt !== 'string') return { storeName: 'Store from description', products: [] };
  const trimmed = prompt.trim();
  const named = trimmed.match(/(?:store\s+)(?:named|called)\s+([^\s,.]+)/i);
  if (named) return { storeName: named[1], products: [] };
  const createNamed = trimmed.match(/create\s+(?:a\s+)?store\s+(?:named|called)?\s*["']?([a-zA-Z0-9-_]+)["']?/i);
  if (createNamed) return { storeName: createNamed[1], products: [] };
  return { storeName: 'Store from description', products: [] };
}

/** Get store base URL (no trailing slash). */
function getStoreBaseUrl(storeId) {
  const url = getStoreUrl(storeId);
  return url ? url.replace(/\/$/, '') : '';
}

/**
 * Execute create-from-prompt flow (create store, wait for Ready, create products).
 * @param {{ storeName: string, products: Array<{ name: string, price: number }> }} parsed
 * @returns {Promise<{ statusCode: number, body: object }>}
 */
async function executeCreateFromPrompt(parsed) {
  const { storeName, products } = parsed;
  const store = stores.add({ name: storeName, type: 'woocommerce' });
  const storeUrl = getStoreUrl(store.id);
  stores.update(store.id, { storeUrl });
  audit.log('create', store.id, { name: store.name, type: 'woocommerce', fromPrompt: true, productCount: products.length });
  console.log('Create from prompt:', store.id, 'name=', storeName, 'products=', products.length);

  setImmediate(() => {
    console.log('Provisioning store (from prompt):', store.id, '(helm install...)');
    try {
      provisionStore(store.id, store.name);
      stores.update(store.id, { status: 'Ready' });
      console.log('Provisioned OK:', store.id);
    } catch (err) {
      console.error('Provision failed:', store.id, err.message || err);
      stores.update(store.id, { status: 'Failed' });
    }
  });

  const deadline = Date.now() + WAIT_TIMEOUT_MS;
  while (Date.now() < deadline) {
    await sleep(POLL_INTERVAL_MS);
    const current = stores.get(store.id);
    if (!current) break;
    if (current.status === 'Ready') {
      const baseUrl = getStoreBaseUrl(store.id);
      const creds = storeCredentials.get(store.id);
      if (creds && products.length > 0 && baseUrl) {
        try {
          const result = await createProducts(baseUrl, creds, products);
          console.log('WooCommerce products:', store.id, 'created=', result.created, 'failed=', result.failed.length);
          if (result.failed.length > 0) console.warn('Product creation failures:', result.failed);
        } catch (err) {
          console.error('WooCommerce product creation error:', store.id, err.message);
        }
      } else if (products.length > 0 && !creds) {
        console.log('No API credentials for store', store.id, '- skipping product creation. Add via POST /api/stores/:id/credentials');
      }
      const response = stores.get(store.id);
      const body = response ? { ...response, productsRequested: products.length } : current;
      return { statusCode: 200, body };
    }
    if (current.status === 'Failed') {
      return { statusCode: 500, body: { error: 'Store provisioning failed', storeId: store.id, store: current } };
    }
  }

  const final = stores.get(store.id);
  return {
    statusCode: 202,
    body: {
      message: 'Store is still being created. Check the store list for status.',
      store: final || store,
    },
  };
}

router.post('/', async (req, res) => {
  const idempotencyKey = req.get('X-Idempotency-Key')?.trim();
  const asyncMode = req.query.async === '1' || req.query.async === 'true';

  if (idempotencyKey && !asyncMode) {
    pruneIdempotencyCache();
    const cached = idempotencyCache.get(idempotencyKey);
    if (cached && Date.now() - cached.createdAt < IDEMPOTENCY_TTL_MS) {
      return res.status(cached.statusCode).json(cached.body);
    }
  }

  try {
    if (!process.env.KUBECONFIG) {
      return res.status(503).json({
        error: 'KUBECONFIG not set. Start the backend with KUBECONFIG so stores can be created.',
      });
    }
    if (stores.list().length >= MAX_STORES) {
      return res.status(429).json({ error: `Maximum stores (${MAX_STORES}) reached` });
    }

    const { prompt } = req.body || {};
    const promptStr = typeof prompt === 'string' ? prompt : '';

    let parsed;
    try {
      const aiResult = await extractStoreAndProducts(promptStr);
      if (aiResult) {
        parsed = validateAiResponse(aiResult);
      } else {
        parsed = fallbackExtract(promptStr);
        parsed = validateAiResponse(parsed);
      }
    } catch (err) {
      const status = err.message && err.message.includes('Invalid AI response') ? 400 : 500;
      const body = { error: err.message || 'Failed to parse prompt' };
      if (idempotencyKey && !asyncMode) idempotencyCache.set(idempotencyKey, { statusCode: status, body, createdAt: Date.now() });
      return res.status(status).json(body);
    }

    if (asyncMode) {
      const job = jobs.create();
      jobs.update(job.id, { status: 'running' });
      res.status(202).json({
        jobId: job.id,
        message: 'Create-from-prompt started. Poll GET /api/jobs/' + job.id + ' for status.',
      });
      executeCreateFromPrompt(parsed)
        .then((result) => {
          const completed = result.statusCode >= 200 && result.statusCode < 300;
          const storeData = result.body?.store ?? result.body;
          jobs.update(job.id, {
            status: completed ? 'completed' : 'failed',
            storeId: storeData?.id ?? result.body?.storeId,
            store: storeData,
            error: result.body?.error || null,
          });
        })
        .catch((err) => {
          jobs.update(job.id, { status: 'failed', error: err.message || String(err) });
        });
      return;
    }

    const result = await executeCreateFromPrompt(parsed);
    if (idempotencyKey) idempotencyCache.set(idempotencyKey, { statusCode: result.statusCode, body: result.body, createdAt: Date.now() });
    res.status(result.statusCode).json(result.body);
  } catch (err) {
    const body = { error: err.message };
    if (idempotencyKey && !asyncMode) idempotencyCache.set(idempotencyKey, { statusCode: 500, body, createdAt: Date.now() });
    res.status(500).json(body);
  }
});

module.exports = router;
