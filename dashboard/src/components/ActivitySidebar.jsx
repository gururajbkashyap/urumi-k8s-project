import './ActivitySidebar.css'

export function ActivitySidebar({ stats, activity }) {
  return (
    <aside className="activity-sidebar">
      {stats && (
        <section className="activity-section">
          <h3 className="activity-title">Stats</h3>
          <ul className="activity-stats">
            <li><span className="activity-stat-value">{stats.total}</span> total</li>
            <li><span className="activity-stat-value activity-stat-ready">{stats.ready}</span> ready</li>
            <li><span className="activity-stat-value activity-stat-provisioning">{stats.provisioning}</span> provisioning</li>
            <li><span className="activity-stat-value activity-stat-failed">{stats.failed}</span> failed</li>
          </ul>
        </section>
      )}
      <section className="activity-section">
        <h3 className="activity-title">Recent activity</h3>
        <ul className="activity-list">
          {(!activity || activity.length === 0) && <li className="activity-empty">No activity yet</li>}
          {activity?.map((entry, i) => (
            <li key={i} className="activity-item">
              <span className={`activity-action activity-action-${entry.action}`}>{entry.action}</span>
              <span className="activity-store">{entry.storeId}</span>
              <span className="activity-time">{formatTime(entry.timestamp)}</span>
            </li>
          ))}
        </ul>
      </section>
    </aside>
  )
}

function formatTime(iso) {
  const d = new Date(iso)
  const now = new Date()
  const diff = now - d
  if (diff < 60000) return 'just now'
  if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`
  if (diff < 86400000) return `${Math.floor(diff / 3600000)}h ago`
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
}
