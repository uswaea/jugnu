import { useState } from 'react'
import Icon from './Icons'
import { NOT_KNOWN, isMerged, isMissing } from './people'
import useSave from './useSave'

const TABS = { missing: 'Missing', found: 'Found', safe: 'Safe' }
const tabOf = (r) => (isMissing(r) ? 'missing' : r.state)
const nameOf = (r) => r.people || 'Name not known yet'
const when = (t) => new Date(t).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

// Closed: a slim strip with an icon and a name. Open: the full list.
export default function ReportList({ reports, selected, open, onOpen, onMark, onClose }) {
  // The tab follows the open report until a person picks a tab, or marks someone in it.
  const [picked, setPicked] = useState(null) // { id, tab, kept }: for the report that was open then
  if (picked && !open) setPicked(null)
  const now = picked?.id === selected?.id ? picked : null
  const tab = now ? now.tab : selected ? tabOf(selected) : 'missing'
  const inTab = (key) => reports.filter((r) => tabOf(r) === key)
  // A report that was just marked stays in its place until the tab changes. If the next one moved up,
  // a second press could mark the wrong family.
  const rows = reports.filter((r) => tabOf(r) === tab || now?.kept?.includes(r.id))
  const markHere = (id) => {
    setPicked({ id, tab, kept: [...(now?.kept || []), id] })
    onMark(id)
  }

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
            <button key={key} aria-pressed={tab === key} onClick={() => setPicked({ id: selected?.id, tab: key })}>
              {label} <span>{inTab(key).length}</span>
            </button>
          ))}
        </div>
        <div className="columns label" aria-hidden="true"><span>Who</span><span>How many</span></div>
        <div className="rows">
          {rows.length === 0 && <p className="empty">No reports here yet.</p>}
          {rows.map((r) => <Row key={r.id} report={r} active={r.id === selected?.id} onOpen={onOpen} onMark={markHere} />)}
        </div>
      </nav>
    </>
  )
}

function Row({ report: r, active, onOpen, onMark }) {
  const { busy, problem, store } = useSave('reports', r.id)
  const [marking, setMarking] = useState('')
  const mark = (state) => {
    if (r.state === state) return // a second press must not take it back. "Still missing" does that
    setMarking(state)
    onMark(r.id) // open it, so the card shows the change too
    store({ state })
  }
  const markButton = (state, label) => (
    <button disabled={busy} aria-pressed={state === 'open' ? undefined : r.state === state} onClick={() => mark(state)}>{busy && marking === state ? 'Saving...' : label}</button>
  )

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
      {r.same_as && <p>{isMerged(r) ? 'Same people as another report. Counted once.' : 'Maybe the same people as another report. Pressing Confirmed merges them.'}</p>}
      <div className="marks" role="group" aria-label={`Mark ${nameOf(r)} as`}>
        {markButton('found', 'Found')}
        {markButton('safe', 'Safe')}
        {!isMissing(r) && markButton('open', 'Still missing')}
      </div>
      {problem && <p role="alert">{problem}</p>}
    </article>
  )
}
