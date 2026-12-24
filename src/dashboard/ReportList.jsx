import { useState } from 'react'
import { save } from '../shared/useJugnu'
import Icon from './Icons'
import { NOT_KNOWN, isMissing } from './people'

const TABS = { missing: 'Missing', found: 'Found', safe: 'Safe' }
const tabOf = (r) => (isMissing(r) ? 'missing' : r.state)
const nameOf = (r) => r.people || 'Name not known yet'
const when = (t) => new Date(t).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

// Closed: a slim strip with an icon and a name. Open: the full list.
export default function ReportList({ reports, selected, open, onOpen, onMark, onClose }) {
  // The tab follows the open report (Found moves it to Found) until a person picks a tab.
  const current = `${selected?.id} ${selected?.state}`
  const [picked, setPicked] = useState(null)
  const tab = picked?.current === current ? picked.tab : selected ? tabOf(selected) : 'missing'
  const inTab = (key) => reports.filter((r) => tabOf(r) === key)

  if (!open)
    return (
      <nav id="reports" className="rail" aria-label="Reports">
        {Object.entries(TABS).map(([key, label]) => inTab(key).length > 0 && (
          <div key={key} role="group" aria-label={label}>
            <h2>{label} <span>{inTab(key).length}</span></h2>
            {inTab(key).map((r) => (
              <button key={r.id} aria-label={`${nameOf(r)}, ${label}`} aria-current={r.id === selected?.id} onClick={() => onOpen(r.id)}>
                <span className="tile"><Icon name={r.people_count === 1 ? 'person' : 'people'} /></span>
                <span className="short" dir="auto">{nameOf(r)}</span>
              </button>
            ))}
          </div>
        ))}
      </nav>
    )

  return (
    <>
      <button className="scrim" aria-label="Close reports" tabIndex={-1} onClick={onClose} />
      <nav id="reports" className="list" aria-label="Reports" onKeyDown={(e) => e.key === 'Escape' && onClose()}>
        <header>
          <h2 className="label">Reports</h2>
          <button className="icon-button" aria-label="Close reports" onClick={onClose}><Icon name="close" /></button>
        </header>
        <div className="segmented" role="group" aria-label="Show">
          {Object.entries(TABS).map(([key, label]) => (
            <button key={key} aria-pressed={tab === key} onClick={() => setPicked({ current, tab: key })}>
              {label} <span>{inTab(key).length}</span>
            </button>
          ))}
        </div>
        <div className="columns label" aria-hidden="true"><span>Who</span><span>How many</span></div>
        <div className="rows">
          {inTab(tab).length === 0 && <p className="empty">No reports here yet.</p>}
          {inTab(tab).map((r) => <Row key={r.id} report={r} active={r.id === selected?.id} onOpen={onOpen} onMark={onMark} />)}
        </div>
      </nav>
    </>
  )
}

function Row({ report: r, active, onOpen, onMark }) {
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')

  const mark = async (state) => {
    onMark(r.id) // open it, so the list and the card show the change
    setBusy(true)
    setProblem('')
    try {
      // Pressing the lit button again takes it back.
      await save('reports', r.id, { state: r.state === state ? 'open' : state })
    } catch {
      setProblem('Not saved. Check the connection and try again.')
    }
    setBusy(false)
  }

  return (
    <article className="row" data-active={active}>
      <div className="who">
        <button aria-current={active} onClick={() => onOpen(r.id)} dir="auto">{nameOf(r)}</button>
        {/* null means nobody knows yet. Never show it as 0. */}
        {r.people_count == null ? <small>{NOT_KNOWN}</small> : <b className={isMissing(r) ? '' : 'calm'}>{r.people_count}<span className="sr"> {r.people_count === 1 ? 'person' : 'people'}</span></b>}
      </div>
      <dl>
        <dt>Vehicle</dt><dd dir="auto">{r.vehicle || NOT_KNOWN}</dd>
        <dt>Last place</dt><dd dir="auto">{r.last_place || NOT_KNOWN}</dd>
        <dt>Last contact</dt><dd>{r.last_time ? when(r.last_time) : NOT_KNOWN}</dd>
      </dl>
      {r.same_as && <p>Same people as another report. Counted once.</p>}
      <div className="marks" role="group" aria-label={`Mark ${nameOf(r)} as`}>
        <button disabled={busy} aria-pressed={r.state === 'found'} onClick={() => mark('found')}>Found</button>
        <button disabled={busy} aria-pressed={r.state === 'safe'} onClick={() => mark('safe')}>Safe</button>
      </div>
      {problem && <p role="alert">{problem}</p>}
    </article>
  )
}
