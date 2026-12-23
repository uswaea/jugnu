import { useState } from 'react'
import { CHOICES, decide, unaccounted } from './decide'

export default function Decision({ report: r, onUpdate }) {
  const { choice: suggested, reason } = decide(r)
  const [picked, setPicked] = useState(null)
  const [changing, setChanging] = useState(false)
  const [closing, setClosing] = useState(false)
  const [seen, setSeen] = useState('')

  if (r.status === 'done')
    return (
      <section className="decision">
        <p className="label">Mission finished</p>
        <h3>{CHOICES[r.decision] || 'No action recorded'}</h3>
      </section>
    )

  if (r.status === 'assigned') {
    const missing = unaccounted(r)
    const droneSent = r.decision !== 'team'
    const saveCount = (e) => {
      e.preventDefault()
      // A new count can change the plan, so a person must approve again.
      onUpdate({ people_seen: Number(seen), status: 'new', decision: null })
    }
    return (
      <section className="decision">
        <p className="label">Approved</p>
        <h3>{CHOICES[r.decision]}</h3>
        {droneSent && (
          <form className="seen" onSubmit={saveCount}>
            <label htmlFor="seen">{r.people_seen == null ? 'People seen in the drone video' : 'New total seen after this search'}</label>
            <input id="seen" type="number" min="0" max="999" step="1" required value={seen} onChange={(e) => setSeen(e.target.value)} />
            <button className="main">Save count</button>
          </form>
        )}
        {closing ? (
          <>
            <p className="warn">
              {missing === null
                ? 'There is no drone count for this report. Has the team found everyone?'
                : missing > 0
                  ? `${missing} ${missing === 1 ? 'person is' : 'people are'} still unaccounted for. Finish anyway?`
                  : 'Has a rescuer confirmed that everyone was found?'}
            </p>
            <div className="actions">
              <button onClick={() => onUpdate({ status: 'done' })}>Yes, finish mission</button>
              <button className="main" onClick={() => setClosing(false)}>Keep it open</button>
            </div>
          </>
        ) : (
          <div className="actions"><button onClick={() => setClosing(true)}>Finish mission</button></div>
        )}
      </section>
    )
  }

  const choice = picked || suggested
  return (
    <section className="decision">
      <p className="label">{choice === suggested ? 'Suggested' : 'Your choice'}</p>
      <h3>{CHOICES[choice]}</h3>
      <p>{choice === suggested ? reason : `Jugnu suggested: ${CHOICES[suggested]}.`}</p>
      {changing && (
        <fieldset>
          <legend>Choose another action</legend>
          {Object.entries(CHOICES).map(([key, label]) => (
            <label key={key}>
              <input type="radio" name="choice" checked={choice === key} onChange={() => setPicked(key)} /> {label}
            </label>
          ))}
        </fieldset>
      )}
      <div className="actions">
        <button className="main" onClick={() => { onUpdate({ status: 'assigned', decision: choice }); setChanging(false); setPicked(null) }}>Approve</button>
        {!changing && <button onClick={() => setChanging(true)}>Change</button>}
      </div>
      <small>Nothing is sent until you approve.</small>
    </section>
  )
}
