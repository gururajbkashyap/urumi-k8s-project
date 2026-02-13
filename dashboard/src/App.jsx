import { useState, useEffect, useCallback } from 'react'
import { StoreList } from './components/StoreList'
import { CreateStoreModal } from './components/CreateStoreModal'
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

  return (
    <div className="app">
      <Header onCreate={() => setCreateOpen(true)} />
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
          <StoreList stores={stores} onDelete={handleDelete} />
        )}
        <ActivitySidebar stats={stats} activity={activity} />
      </main>
      {createOpen && (
        <CreateStoreModal
          onClose={() => setCreateOpen(false)}
          onCreate={handleCreate}
        />
      )}
    </div>
  )
}
