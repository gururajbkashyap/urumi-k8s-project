import './StoreCard.css'

const STATUS_CONFIG = {
  Provisioning: { label: 'Provisioning', class: 'status-provisioning', icon: '⋯' },
  Ready: { label: 'Ready', class: 'status-ready', icon: '✓' },
  Failed: { label: 'Failed', class: 'status-failed', icon: '!' },
}

const TYPE_LABELS = {
  woocommerce: 'WooCommerce',
  medusa: 'Medusa',
}

export function StoreCard({ store, onDelete, onSetupApiKeys }) {
  const config = STATUS_CONFIG[store.status] || STATUS_CONFIG.Provisioning
  const typeLabel = TYPE_LABELS[store.type] || store.type

  return (
    <article className="store-card">
      <div className="store-card-header">
        <span className={`store-status ${config.class}`}>
          <span className="store-status-icon">{config.icon}</span>
          {config.label}
        </span>
        <span className="store-type">{typeLabel}</span>
      </div>
      <h3 className="store-name">{store.name}</h3>
      <p className="store-id" title={store.id}>
        <code>{store.id}</code>
      </p>
      {store.status === 'Ready' && store.storeUrl ? (
        <a
          href={store.storeUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="store-url"
        >
          {store.storeUrl}
        </a>
      ) : store.storeUrl ? (
        <p className="store-url-placeholder" title={store.storeUrl}>{store.storeUrl}</p>
      ) : (
        <p className="store-url-placeholder">URL will appear when ready</p>
      )}
      <p className="store-date">
        Created {formatDate(store.createdAt)}
      </p>
      <div className="store-card-actions">
        {store.status === 'Ready' && store.storeUrl && (
          <>
            <a
              href={store.storeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-ghost btn-sm"
            >
              Open store
            </a>
            {onSetupApiKeys && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => onSetupApiKeys(store.id)}>
                Setup API keys
              </button>
            )}
          </>
        )}
        <button type="button" className="btn btn-danger btn-sm" onClick={onDelete}>
          Delete
        </button>
      </div>
    </article>
  )
}

function formatDate(iso) {
  const d = new Date(iso)
  const now = new Date()
  const diff = now - d
  if (diff < 60000) return 'just now'
  if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`
  if (diff < 86400000) return `${Math.floor(diff / 3600000)}h ago`
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
}
