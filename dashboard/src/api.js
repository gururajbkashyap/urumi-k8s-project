const BASE = import.meta.env.VITE_API_URL || ''

async function request(path, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...options.headers }
  const res = await fetch(`${BASE}${path}`, {
    headers,
    ...options,
  })
  if (res.status === 204) return null
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error || res.statusText || 'Request failed')
  return data
}

export const api = {
  listStores: () => request('/api/stores'),
  createStore: (body) => request('/api/stores', { method: 'POST', body: JSON.stringify(body) }),
  createStoreFromPrompt: (prompt, idempotencyKey) =>
    request('/api/create-store-from-prompt', {
      method: 'POST',
      body: JSON.stringify({ prompt }),
      headers: idempotencyKey ? { 'X-Idempotency-Key': idempotencyKey } : {},
    }),
  createStoreFromPromptAsync: (prompt) =>
    request('/api/create-store-from-prompt?async=1', {
      method: 'POST',
      body: JSON.stringify({ prompt }),
    }),
  getJob: (jobId) => request(`/api/jobs/${jobId}`),
  deleteStore: (id) => request(`/api/stores/${id}`, { method: 'DELETE' }),
  getActivity: (limit = 30) => request(`/api/activity?limit=${limit}`),
  getStats: () => request('/api/stats'),
  getStoreWooCommerceSetup: (storeId) => request(`/api/stores/${storeId}/woocommerce-setup`),

  /** Subscribe to real-time activity stream (SSE). Returns unsubscribe function. */
  subscribeActivity: (onEvent) => {
    const url = `${BASE || ''}/api/activity/stream`
    const es = new EventSource(url)
    es.onmessage = (e) => {
      try {
        const data = JSON.parse(e.data)
        onEvent(data)
      } catch (_) {}
    }
    es.onerror = () => es.close()
    return () => es.close()
  },
}
