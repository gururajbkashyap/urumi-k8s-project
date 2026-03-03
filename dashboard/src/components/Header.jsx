import './Header.css'

export function Header({ onCreate, onCreateFromPrompt }) {
  return (
    <header className="header">
      <div className="header-inner">
        <div className="logo">
          <span className="logo-icon">◇</span>
          <span className="logo-text">Urumi Store Platform</span>
        </div>
        <div className="header-actions">
          <button type="button" className="btn btn-ghost" onClick={onCreateFromPrompt}>
            Create from description
          </button>
          <button type="button" className="btn btn-primary" onClick={onCreate}>
            Create New Store
          </button>
        </div>
      </div>
    </header>
  )
}
