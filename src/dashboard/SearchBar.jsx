import { Jugnu } from './JugnuMarker'
import useSave from './useSave'

const LABELS = { suggested: 'Suggested search', approved: 'Search approved', done: 'Search finished' }
const time = (t) => new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })

// null means nobody has checked the count yet. Never show it as 0, and 0 never means nobody is there.
function result({ checked_count: seen }) {
  if (seen == null) return 'No checked people count yet.'
  if (seen === 0) return 'The drone saw nobody. People may still be there.'
  return `The drone saw ${seen} ${seen === 1 ? 'person' : 'people'}.`
}

// The drone search to decide on. Nothing is sent until a person presses Approve.
export default function SearchBar({ search: s }) {
  const { busy, problem, store } = useSave('searches', s.id)
  const waiting = s.state === 'suggested'

  return (
    <section className="search" aria-label="Drone search">
      <Jugnu state={s.state} />
      <div className="search-text" aria-live="polite">
        <p className="label">{LABELS[s.state]}{s.state === 'approved' && s.approved_at && ` at ${time(s.approved_at)}`}</p>
        <h3>{waiting ? `Send a drone to part ${s.part_number}` : `Drone search of part ${s.part_number}`}</h3>
        <p>{waiting ? s.reason : result(s)}</p>
        {problem && <p role="alert">{problem}</p>}
      </div>
      {waiting && (
        <div className="search-action">
          <button className="main" disabled={busy} onClick={() => store({ state: 'approved', approved_at: new Date().toISOString() })}>Approve</button>
          <small>Nothing is sent until you approve.</small>
        </div>
      )}
    </section>
  )
}
