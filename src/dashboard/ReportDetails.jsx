import PeopleCount from './PeopleCount'
import Decision from './Decision'
import { STATUSES, TYPES } from './decide'

const when = (t) => new Date(t).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

export default function ReportDetails({ report: r, onUpdate }) {
  const facts = [
    r.injured && 'Someone is injured',
    r.female_rescuer && 'Asked for a female rescuer',
    !r.location_clear && 'Exact location not known',
    r.hard_to_reach && 'Hard to reach',
  ].filter(Boolean)

  return (
    <main className="details">
      <div className="title">
        <div>
          <h2>{r.place || TYPES[r.type]}</h2>
          <p>{TYPES[r.type] || TYPES.other}, reported {when(r.created_at)} ({r.id})</p>
        </div>
        <span className={`status ${r.status}`}>{STATUSES[r.status]}</span>
      </div>
      <PeopleCount report={r} />
      {r.note && <p className="note">{r.note}</p>}
      {facts.length > 0 && <ul className="facts">{facts.map((f) => <li key={f}>{f}</li>)}</ul>}
      <Decision report={r} onUpdate={onUpdate} />
    </main>
  )
}
