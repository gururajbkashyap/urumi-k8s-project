import { useState, useEffect } from 'react'
import { api } from '../api'
import './CreateStoreModal.css'

export function WooCommerceSetupModal({ storeId, onClose }) {
  const [info, setInfo] = useState(null)
  const [error, setError] = useState(null)

  useEffect(() => {
    let cancelled = false
    api.getStoreWooCommerceSetup(storeId)
      .then((data) => { if (!cancelled) setInfo(data) })
      .catch((e) => { if (!cancelled) setError(e.message) })
    return () => { cancelled = true }
  }, [storeId])

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2 className="modal-title">WooCommerce API keys</h2>
          <button type="button" className="modal-close" onClick={onClose} aria-label="Close">×</button>
        </div>
        <div className="modal-form">
          {error && <p className="modal-error">{error}</p>}
          {info && (
            <>
              <p className="modal-hint">{info.instructions}</p>
              <p className="field">
                <strong>Store:</strong>{' '}
                <a href={info.storeUrl} target="_blank" rel="noopener noreferrer">{info.storeUrl}</a>
              </p>
              <p className="field">
                <strong>WordPress admin:</strong>{' '}
                <a href={info.wpAdminUrl} target="_blank" rel="noopener noreferrer">{info.wpAdminUrl}</a>
              </p>
              <p className="modal-hint">
                Then send keys to: <code>POST {info.credentialsEndpoint}</code> with body{' '}
                <code>{'{"consumerKey":"...","consumerSecret":"..."}'}</code>
              </p>
            </>
          )}
          {!info && !error && <p className="modal-hint">Loading…</p>}
          <div className="modal-actions">
            <button type="button" className="btn btn-primary" onClick={onClose}>Close</button>
          </div>
        </div>
      </div>
    </div>
  )
}
