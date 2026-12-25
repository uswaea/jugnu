import { useEffect, useRef, useState } from 'react'
import { supabase } from '../shared/supabase'
import { add, save } from '../shared/useJugnu'
import Icon from './Icons'
import { useAction } from './useSave'

// Starts the same flood again with an empty list. The app cannot delete anything, so the old flood is closed and kept.
async function startAgain({ id, name, started_at }, parts) {
  if (!supabase) return location.reload() // made-up data starts again with the page
  // It stays closed, so nobody sees it, until its road is ready.
  const fresh = await add('incidents', { name, started_at, state: 'closed' })
  await Promise.all(parts.map(({ number, start_km, end_km, line }) => add('road_parts', { incident_id: fresh.id, number, start_km, end_km, line })))
  await save('incidents', fresh.id, { state: 'active' })
  try {
    await save('incidents', id, { state: 'closed' })
  } catch (error) {
    await save('incidents', fresh.id, { state: 'closed' }) // go back to the old one
    throw error
  }
  return true
}

export default function ResetDemo({ incident, parts, onClose }) {
  const { busy, problem, run } = useAction()
  const [done, setDone] = useState(false)
  const dialog = useRef(null)
  const cancel = useRef(null)

  useEffect(() => {
    if (!dialog.current.open) dialog.current.showModal()
    cancel.current.focus() // so that pressing Enter by accident resets nothing
  }, [])

  const reset = async () => {
    if (await run(() => startAgain(incident, parts))) setDone(true)
  }

  return (
    <dialog ref={dialog} className="new-link" aria-labelledby="reset-title" onClose={onClose}>
      <header>
        <h2 id="reset-title">{done ? 'The demo is reset' : 'Reset the demo?'}</h2>
        <button className="icon-button" aria-label="Close" onClick={() => dialog.current.close()}><Icon name="close" /></button>
      </header>
      <div className="reset">
        {done ? (
          <>
            <p>Now restart the agent on its laptop, or it keeps watching the old flood. Press Ctrl+C, then run:</p>
            <code>python -m agent.main</code>
            <button className="main" autoFocus onClick={() => dialog.current.close()}>Close</button>
          </>
        ) : (
          <>
            <p>The flood starts again with no reports, searches or agent steps, for everyone who has the dashboard open.</p>
            <p>Nothing is deleted. The old reports stay in the database.</p>
            {problem && <p role="alert">{problem}</p>}
            <div className="pair-buttons">
              <button ref={cancel} disabled={busy} onClick={() => dialog.current.close()}>Cancel</button>
              <button className="main" disabled={busy} onClick={reset}>{busy ? 'Resetting...' : 'Reset demo'}</button>
            </div>
          </>
        )}
      </div>
    </dialog>
  )
}
