import { useState } from 'react'
import './CreateStoreModal.css'

export function CreateStoreModal({ onClose, onCreate }) {
  const [name, setName] = useState('')
  const [type, setType] = useState('woocommerce')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState(null)

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError(null)
    setSubmitting(true)
    try {
      await onCreate({ name: name.trim() || undefined, type })
      onClose()
    } catch (err) {
      setError(err.message || 'Failed to create store')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2 className="modal-title">Create New Store</h2>
          <button type="button" className="modal-close" onClick={onClose} aria-label="Close">
            ×
          </button>
        </div>
        <form onSubmit={handleSubmit} className="modal-form">
          {error && <p className="modal-error">{error}</p>}
          <label className="field">
            <span className="field-label">Store name (optional)</span>
            <input
              type="text"
              className="field-input"
              placeholder="My Awesome Store"
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoFocus
            />
          </label>
          <label className="field">
            <span className="field-label">Store type</span>
            <div className="type-options">
              <label className="type-option">
                <input
                  type="radio"
                  name="type"
                  value="woocommerce"
                  checked={type === 'woocommerce'}
                  onChange={() => setType('woocommerce')}
                />
                <span className="type-option-label">WooCommerce</span>
                <span className="type-option-desc">WordPress + WooCommerce</span>
              </label>
              <label className="type-option">
                <input
                  type="radio"
                  name="type"
                  value="medusa"
                  checked={type === 'medusa'}
                  onChange={() => setType('medusa')}
                />
                <span className="type-option-label">Medusa</span>
                <span className="type-option-desc">MedusaJS storefront</span>
              </label>
            </div>
          </label>
          <div className="modal-actions">
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? 'Creating…' : 'Create Store'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
