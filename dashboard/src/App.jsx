import { useState, useEffect, useCallback } from 'react'
import { StoreList } from './components/StoreList'
import { CreateStoreModal } from './components/CreateStoreModal'
import { CreateFromPromptModal } from './components/CreateFromPromptModal'
import { WooCommerceSetupModal } from './components/WooCommerceSetupModal'
import { Header } from './components/Header'
import { EmptyState } from './components/EmptyState'
import { ActivitySidebar } from './components/ActivitySidebar'
import { api } from './api'
import './App.css'

export default function App() {
  const [stores, setStores] = useState([])
  const [stats, setStats] = useState(null)
  const [activity, setActivity] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [createOpen, setCreateOpen] = useState(false)
  const [createFromPromptOpen, setCreateFromPromptOpen] = useState(false)
  const [setupApiKeysStoreId, setSetupApiKeysStoreId] = useState(null)

  const fetchStores = useCallback(async () => {
    try {
      setError(null)
      const [data, statsData, activityData] = await Promise.all([
        api.listStores(),
        api.getStats().catch(() => null),
        api.getActivity(20).catch(() => []),
      ])
      setStores(data)
      setStats(statsData)
      setActivity(activityData)
    } catch (e) {
      setError(e.message || 'Failed to load stores')
      setStores([])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchStores()
    const interval = setInterval(fetchStores, 8000)
    return () => clearInterval(interval)
  }, [fetchStores])

  useEffect(() => {
    const unsub = api.subscribeActivity((entry) => {
      setActivity((prev) => [entry, ...prev].slice(0, 50))
      fetchStores()
    })
    return unsub
  }, [fetchStores])

  const handleCreate = async (payload) => {
    await api.createStore(payload)
    setCreateOpen(false)
    fetchStores()
  }

  const handleDelete = async (id) => {
    if (!confirm('Delete this store and all its resources?')) return
    await api.deleteStore(id)
    fetchStores()
  }

  const handleCreateFromPrompt = async (prompt) => {
    const idempotencyKey = crypto.randomUUID?.() ?? `client-${Date.now()}-${Math.random().toString(36).slice(2)}`
    const data = await api.createStoreFromPrompt(prompt, idempotencyKey)
    fetchStores()
    return data
  }

  return (
    <div className="app">
      <Header
        onCreate={() => setCreateOpen(true)}
        onCreateFromPrompt={() => setCreateFromPromptOpen(true)}
      />
      <main className="main">
        {error && (
          <div className="banner banner-error">
            {error} — Is the backend running at port 4000?
          </div>
        )}
        {loading ? (
          <div className="loading">
            <div className="spinner" />
            <span>Loading stores…</span>
          </div>
        ) : stores.length === 0 ? (
          <EmptyState onCreate={() => setCreateOpen(true)} />
        ) : (
          <StoreList
            stores={stores}
            onDelete={handleDelete}
            onSetupApiKeys={(id) => setSetupApiKeysStoreId(id)}
          />
        )}
        <ActivitySidebar stats={stats} activity={activity} />
      </main>
      {createOpen && (
        <CreateStoreModal
          onClose={() => setCreateOpen(false)}
          onCreate={handleCreate}
        />
      )}
      {createFromPromptOpen && (
        <CreateFromPromptModal
          onClose={() => setCreateFromPromptOpen(false)}
          onCreate={handleCreateFromPrompt}
          onCreateAsync={api.createStoreFromPromptAsync}
          getJob={api.getJob}
          onRefresh={fetchStores}
        />
      )}
      {setupApiKeysStoreId && (
        <WooCommerceSetupModal
          storeId={setupApiKeysStoreId}
          onClose={() => setSetupApiKeysStoreId(null)}
        />
      )}
    </div>
  )
}
