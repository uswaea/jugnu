import { useState } from 'react'
import Icon from './Icons'
import { lightOf } from './JugnuMarker'
import { STATUSES, TYPES, unaccounted } from './decide'

const nameOf = (r) => r.place || TYPES[r.type] || TYPES.other
const shortName = (r) => nameOf(r).replace(/,[^,]*$/, '') // "Near Madyan, Swat" becomes "Near Madyan"

// Closed: a slim strip with an icon and a short name. Open: the full list.
export default function ReportList({ reports, selected, open, onSelect, onClose }) {
  // The tab follows the open report (approving moves it to Assigned) until a person picks a tab.
  const current = `${selected?.id} ${selected?.status}`
  const [picked, setPicked] = useState(null)
  const tab = picked?.current === current ? picked.tab : selected?.status || 'new'
  const inStatus = (status) => reports.filter((r) => r.status === status)

  if (!open)
    return (
      <nav id="reports" className="rail" aria-label="Reports">
        {Object.entries(STATUSES).map(([status, label]) => inStatus(status).length > 0 && (
          <div key={status} role="group" aria-label={label}>
            <h2>{label} <span>{inStatus(status).length}</span></h2>
            {inStatus(status).map((r) => (
              <button key={r.id} aria-label={`${nameOf(r)}, ${label}`} aria-current={r.id === selected?.id} onClick={() => onSelect(r.id)}>
                <span className="tile"><Icon name={r.type} /><i className={`dot ${lightOf(r)}`} /></span>
                <span className="short">{shortName(r)}</span>
              </button>
            ))}
          </div>
        ))}
      </nav>
    )

  const shown = inStatus(tab)
  return (
    <>
      <button className="scrim" aria-label="Close reports" tabIndex={-1} onClick={onClose} />
      <nav id="reports" className="list" aria-label="Reports" onKeyDown={(e) => e.key === 'Escape' && onClose()}>
        <header>
          <h2 className="label">Reports</h2>
          <button className="icon-button" aria-label="Close reports" onClick={onClose}><Icon name="close" /></button>
        </header>
        <div className="segmented" role="group" aria-label="Status">
          {Object.entries(STATUSES).map(([status, label]) => (
            <button key={status} aria-pressed={tab === status} onClick={() => setPicked({ current, tab: status })}>
              {label} <span>{inStatus(status).length}</span>
            </button>
          ))}
        </div>
        <div className="columns label" aria-hidden="true"><span>Place</span><span>Unaccounted</span></div>
        <div className="rows">
          {shown.length === 0 && <p className="empty">No {STATUSES[tab].toLowerCase()} reports.</p>}
          {shown.map((r) => {
            const missing = unaccounted(r)
            const searched = r.people_seen != null
            return (
              <button key={r.id} className="row" aria-current={r.id === selected?.id} onClick={() => onSelect(r.id)}>
                <span className="tile"><Icon name={r.type} /><i className={`dot ${lightOf(r)}`} /></span>
                <span className="info">
                  <strong>{nameOf(r)}</strong>
                  <span>{r.people_reported ?? 'Unknown number'} reported{r.injured && <em>, injured</em>}</span>
                </span>
                {/* No search yet gets words, never a 0. */}
                {searched ? (
                  <b className={missing === 0 ? 'zero' : ''}>{missing ?? '?'}<span className="sr"> unaccounted for</span></b>
                ) : (
                  <small>Not searched yet</small>
                )}
              </button>
            )
          })}
        </div>
      </nav>
    </>
  )
}
