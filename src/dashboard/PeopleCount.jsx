import Icon from './Icons'
import { unaccounted } from './decide'

// One light per reported person: lit = seen, empty = still unaccounted for.
export default function PeopleCount({ report: r }) {
  const missing = unaccounted(r)
  const searched = r.people_seen != null
  const extra = searched && r.people_reported != null ? r.people_seen - r.people_reported : 0
  const lights = Math.min(r.people_reported || 0, 40)

  return (
    <section className="block" aria-label="People count">
      <div className="hero">
        <h3 className="label">Unaccounted for</h3>
        {missing === null ? <b className="none">Not known yet</b> : <b className={missing === 0 ? 'zero' : ''}>{missing}</b>}
      </div>
      <div className="lights" aria-hidden="true">
        {Array.from({ length: lights }, (_, i) => <i key={i} className={i < (r.people_seen ?? 0) ? 'lit' : ''} />)}
      </div>
      <dl className="pair">
        <div><dt><Icon name="people" />Reported</dt><dd>{r.people_reported ?? 'Not known'}</dd></div>
        <div><dt><Icon name="eye" />Seen by drone</dt><dd>{searched ? r.people_seen : <span className="chip">Not searched yet</span>}</dd></div>
      </dl>
      {extra > 0 && <p className="caution">The drone saw {extra} more than were reported. Check who else is there.</p>}
      {missing === 0 && extra <= 0 && <p className="caution">The AI can miss people or count someone twice. A rescuer must confirm.</p>}
    </section>
  )
}
