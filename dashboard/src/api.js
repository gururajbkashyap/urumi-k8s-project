const BASE = import.meta.env.VITE_API_URL || ''

async function request(path, options = {}) {
  const res = await fetch(`${BASE}${path}`, {
    headers: { 'Content-Type': 'application/json', ...options.headers },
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
  deleteStore: (id) => request(`/api/stores/${id}`, { method: 'DELETE' }),
  getActivity: (limit = 30) => request(`/api/activity?limit=${limit}`),
  getStats: () => request('/api/stats'),
}
