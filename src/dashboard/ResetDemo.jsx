import { useEffect, useRef, useState } from 'react'
import { supabase } from '../shared/supabase'
import { add, openFlood, save } from '../shared/useJugnu'
import Icon from './Icons'
import { isMerged, isMissing } from './people'
import { useAction } from './useSave'

// Starts the same flood again with an empty list. The app cannot delete anything, so the old flood is closed and kept.
async function startAgain({ id, name, places, ...old }, parts) {
  if (!supabase) return location.reload() // made-up data starts again with the page
  // A thousandth of a second later than the old one, because a dashboard where nobody chose a flood shows the newest open one.
  // Whole seconds would slowly change the road score. Times such as .010 are skipped: Supabase sends .01, which Python 3.10 cannot read.
  let time = Date.parse(old.started_at) + 1
  if (time % 10 === 0) time += 1
  const started_at = new Date(time).toISOString()
  // It stays closed, so nobody sees it, until its road is ready.
  const fresh = await add('incidents', { name, started_at, places, state: 'closed' })
  await Promise.all(parts.map(({ number, start_km, end_km, line }) => add('road_parts', { incident_id: fresh.id, number, start_km, end_km, line })))
  await save('incidents', fresh.id, { state: 'active' })
  try {
    await save('incidents', id, { state: 'closed' })
  } catch (error) {
    await save('incidents', fresh.id, { state: 'closed' }) // go back to the old one, such as when a family has just written
    throw error
  }
  await openFlood(fresh.id) // other roads can be flooded too, so say which one to show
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
            <p>The list is empty now. A running agent watches the new flood by itself.</p>
            <p>Make new private links. An old link still belongs to the old flood, and opens it again if a family writes.</p>
            <button className="main" autoFocus onClick={() => dialog.current.close()}>Close</button>
          </>
        ) : (
          <>
            <p>{incident.name} starts again with no reports, searches or agent steps, for everyone who has the dashboard open.</p>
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
