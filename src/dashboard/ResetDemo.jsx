import { useEffect, useRef, useState } from 'react'
import { supabase } from '../shared/supabase'
import { add, save } from '../shared/useJugnu'
import Icon from './Icons'
import { isMerged, isMissing } from './people'
import { useAction } from './useSave'

// Starts the same flood again with an empty list. The app cannot delete anything, so the old flood is closed and kept.
async function startAgain({ id, name, ...old }, parts) {
  if (!supabase) return location.reload() // made-up data starts again with the page
  // A thousandth of a second later than the old one, because the dashboard and the agent use the newest open flood.
  // Whole seconds would slowly change the road score. Times such as .010 are skipped: Supabase sends .01, which Python 3.10 cannot read.
  let time = Date.parse(old.started_at) + 1
  if (time % 10 === 0) time += 1
  const started_at = new Date(time).toISOString()
  // It stays closed, so nobody sees it, until its road is ready.
  const fresh = await add('incidents', { name, started_at, state: 'closed' })
  await Promise.all(parts.map(({ number, start_km, end_km, line }) => add('road_parts', { incident_id: fresh.id, number, start_km, end_km, line })))
  await save('incidents', fresh.id, { state: 'active' })
  try {
    await save('incidents', id, { state: 'closed' })
  } catch (error) {
    // The database keeps a flood open while a report is open. Nobody in the list is missing any more,
    // so this can only be a private link that nobody used. The new flood is shown either way.
    if (error.code === 'P0001') return true
    await save('incidents', fresh.id, { state: 'closed' }) // go back to the old one
    throw error
  }
  return true
}

export default function ResetDemo({ incident, parts, reports, onShowReport, onClose }) {
  const { busy, problem, run } = useAction()
  const [done, setDone] = useState(false)
  const dialog = useRef(null)
  const cancel = useRef(null)
  // The database never closes a flood while people are missing, so a person marks them first.
  const missing = supabase ? reports.filter((r) => isMissing(r) && !isMerged(r)) : []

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
            <p>One more step: the agent has to start again, or it will not see new reports.</p>
            <p>On the laptop that runs the agent, press Ctrl+C in its window, then type:</p>
            <code>python -m agent.main</code>
            <button className="main" autoFocus onClick={() => dialog.current.close()}>Close</button>
          </>
        ) : (
          <>
            <p>The flood starts again with no reports, searches or agent steps, for everyone who has the dashboard open.</p>
            <p>Nothing is deleted. The old reports stay in the database.</p>
            {missing.length > 0 && (
              <p role="alert">First mark everyone Found or Safe. {missing.length === 1 ? '1 report is' : `${missing.length} reports are`} still missing.</p>
            )}
            {problem && <p role="alert">{problem}</p>}
            <div className="pair-buttons">
              <button ref={cancel} disabled={busy} onClick={() => dialog.current.close()}>Cancel</button>
              {missing.length > 0 && !busy ? (
                <button className="main" onClick={() => { dialog.current.close(); onShowReport(missing[0].id) }}>Open reports</button>
              ) : (
                <button className="main" disabled={busy} onClick={reset}>{busy ? 'Resetting...' : 'Reset demo'}</button>
              )}
            </div>
          </>
        )}
      </div>
    </dialog>
  )
}
