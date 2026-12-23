import { unaccounted } from './decide'

// One light per reported person: lit = seen, empty ring = still unaccounted for.
export default function PeopleCount({ report: r }) {
  const missing = unaccounted(r)
  const searched = r.people_seen != null
  const extra = searched && r.people_reported != null ? r.people_seen - r.people_reported : 0
  const lights = Math.min(r.people_reported || 0, 40)

  return (
    <section className="count" aria-label="People count">
      <div className="numbers">
        <div><b>{r.people_reported ?? '?'}</b><span>Reported</span></div>
        <div>{searched ? <b>{r.people_seen}</b> : <b className="none">Not searched yet</b>}<span>Seen by drone</span></div>
        <div className="missing">{missing === null ? <b className="none">Not known yet</b> : <b>{missing}</b>}<span>Unaccounted for</span></div>
      </div>
      <div className="lights" aria-hidden="true">
        {Array.from({ length: lights }, (_, i) => <i key={i} className={i < (r.people_seen ?? 0) ? 'lit' : ''} />)}
      </div>
      {extra > 0 && <p>The drone saw {extra} more than were reported. Check who else is there.</p>}
      {missing === 0 && extra <= 0 && <p>The AI can miss people or count someone twice. A rescuer must confirm.</p>}
    </section>
  )
}
