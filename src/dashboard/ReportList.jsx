import { STATUSES, TYPES, unaccounted } from './decide'

function summary(r) {
  const missing = unaccounted(r)
  if (missing === null) return `${r.people_reported ?? 'Unknown number'} reported, not searched yet`
  return `${r.people_reported} reported, ${missing} unaccounted for`
}

export default function ReportList({ reports, selectedId, onSelect }) {
  return (
    <nav className="list" aria-label="Reports">
      {Object.entries(STATUSES).map(([status, label]) => {
        const group = reports.filter((r) => r.status === status)
        if (!group.length) return null
        return (
          <section key={status}>
            <h2>{label} <span>{group.length}</span></h2>
            {group.map((r) => (
              <button key={r.id} className="row" aria-current={r.id === selectedId} onClick={() => onSelect(r.id)}>
                <strong>{r.place || TYPES[r.type]}</strong>
                <span>{summary(r)}</span>
                {r.injured && <em>Injured</em>}
              </button>
            ))}
          </section>
        )
      })}
    </nav>
  )
}
