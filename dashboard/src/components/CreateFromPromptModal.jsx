import { useState } from 'react'
import './CreateStoreModal.css'

const PLACEHOLDER = 'e.g. Create a store named "My Shop" with products: Blue Widget $10, Red Widget $15'

export function CreateFromPromptModal({ onClose, onCreate, onCreateAsync, getJob, onRefresh }) {
  const [prompt, setPrompt] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState(null)
  const [runInBackground, setRunInBackground] = useState(false)
  const [progress, setProgress] = useState(null)

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError(null)
    setProgress(null)
    const text = prompt.trim()
    if (!text) {
      setError('Please enter a description.')
      return
    }
    setSubmitting(true)
    try {
      if (runInBackground && onCreateAsync && getJob) {
        const { jobId } = await onCreateAsync(text)
        setProgress('Creating store in background…')
        const poll = async () => {
          const job = await getJob(jobId)
          if (job.status === 'completed') {
            setProgress(null)
            setSubmitting(false)
            onRefresh?.()
            onClose()
            return
          }
          if (job.status === 'failed') {
            setProgress(null)
            setError(job.error || 'Store creation failed')
            setSubmitting(false)
            return
          }
          setTimeout(poll, 2000)
        }
        setTimeout(poll, 2000)
        return
      }
      await onCreate(text)
      setSubmitting(false)
      onClose()
    } catch (err) {
      setError(err.message || 'Failed to create store from description')
      setSubmitting(false)
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal create-from-prompt-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2 className="modal-title">Create store from description</h2>
          <button type="button" className="modal-close" onClick={onClose} aria-label="Close">
            ×
          </button>
        </div>
        <form onSubmit={handleSubmit} className="modal-form">
          <p className="modal-hint">
            Describe the store and optionally products with prices. With <strong>OPENAI_API_KEY</strong> set on the backend, we extract store name and products; otherwise we use a simple fallback. After the store is ready, products are created if you’ve added WooCommerce API keys (Store → Setup API keys).
          </p>
          {error && <p className="modal-error">{error}</p>}
          {progress && <p className="modal-hint">{progress}</p>}
          <label className="field">
            <span className="field-label">Description</span>
            <textarea
              className="field-input field-textarea"
              placeholder={PLACEHOLDER}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              rows={4}
              disabled={submitting}
              autoFocus
            />
          </label>
          {onCreateAsync && getJob && (
            <label className="field field-checkbox">
              <input
                type="checkbox"
                checked={runInBackground}
                onChange={(e) => setRunInBackground(e.target.checked)}
                disabled={submitting}
              />
              <span className="field-label">Run in background (return immediately, poll for result)</span>
            </label>
          )}
          <div className="modal-actions">
            <button type="button" className="btn btn-ghost" onClick={onClose} disabled={submitting}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? (progress || 'Creating store… (this may take a few minutes)') : 'Create store from description'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
