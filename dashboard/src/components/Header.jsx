import './Header.css'

export function Header({ onCreate }) {
  return (
    <header className="header">
      <div className="header-inner">
        <div className="logo">
          <span className="logo-icon">◇</span>
          <span className="logo-text">Urumi Store Platform</span>
        </div>
        <button type="button" className="btn btn-primary" onClick={onCreate}>
          Create New Store
        </button>
      </div>
    </header>
  )
}
