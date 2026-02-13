import './EmptyState.css'

export function EmptyState({ onCreate }) {
  return (
    <div className="empty-state">
      <div className="empty-state-icon">◇</div>
      <h2 className="empty-state-title">No stores yet</h2>
      <p className="empty-state-desc">
        Create your first store and get a full e‑commerce site in seconds.
        Choose WooCommerce or Medusa — we handle the rest.
      </p>
      <button type="button" className="btn btn-primary btn-lg" onClick={onCreate}>
        Create New Store
      </button>
    </div>
  )
}
