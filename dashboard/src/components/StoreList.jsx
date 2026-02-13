import { StoreCard } from './StoreCard'
import './StoreList.css'

export function StoreList({ stores, onDelete }) {
  return (
    <section className="store-list">
      <h2 className="store-list-title">Your stores</h2>
      <ul className="store-grid">
        {stores.map((store) => (
          <li key={store.id}>
            <StoreCard store={store} onDelete={() => onDelete(store.id)} />
          </li>
        ))}
      </ul>
    </section>
  )
}
