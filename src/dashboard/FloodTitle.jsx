import { useState } from 'react'
import { openFlood } from '../shared/useJugnu'
import useSave from './useSave'

const when = (t) => new Date(t).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

// Which flood is on the screen. With more than one, the name is a list to choose from.
// A flood can only be closed when nobody on it is missing. The database checks this too.
export default function FloodTitle({ incident, floods, canClose }) {
  const { busy, problem, store } = useSave('incidents', incident?.id)
  const [sure, setSure] = useState(false)
  if (!incident) return <div className="stage-title"><h2>No flood yet</h2><p>Press New flood when a road floods.</p></div>

  const closed = incident.state === 'closed'
  const waiting = floods.filter((f) => f.id !== incident.id && f.needsYou)
  return (
    <div className="stage-title">
      {floods.length > 1 ? (
        <h2>
          <select aria-label="Flood on the screen" value={incident.id} onChange={(e) => openFlood(e.target.value)}>
            {floods.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
          </select>
        </h2>
      ) : <h2>{incident.name}</h2>}
      {sure && canClose ? (
        <p>
          Jugnu will stop watching this road. <button disabled={busy} onClick={() => store({ state: 'closed' })}>Close it</button>
          <button disabled={busy} onClick={() => setSure(false)}>Keep it open</button>
        </p>
      ) : (
        <p>
          Started {when(incident.started_at)}{closed && '. Closed.'}
          {closed && <button disabled={busy} onClick={() => store({ state: 'active' })}>Open again</button>}
          {!closed && canClose && <button onClick={() => setSure(true)}>Close this flood</button>}
        </p>
      )}
      {problem && <p role="alert">{problem}</p>}
      {waiting.map((f) => <p key={f.id} className="elsewhere"><button onClick={() => openFlood(f.id)}>{f.name} needs you</button></p>)}
    </div>
  )
}
