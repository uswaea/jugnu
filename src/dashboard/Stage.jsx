import { useState } from 'react'
import Icon from './Icons'
import MapPanel from './MapPanel'
import VideoPanel from './VideoPanel'
import { STATUSES, TYPES } from './decide'

const VIEWS = { map: 'Map', normal: 'Video', thermal: 'Thermal' }
const when = (t) => new Date(t).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

// "Near Madyan, Swat" reads as "Near Madyan / Swat"
function Place({ name }) {
  const cut = name.lastIndexOf(',')
  if (cut < 1) return name
  return <>{name.slice(0, cut)} <i>/</i> {name.slice(cut + 1).trim()}</>
}

// The large framed area: the jugnu map, or the drone video of the open report.
export default function Stage({ reports, selected: r, onSelect }) {
  const [view, setView] = useState('map')
  const type = TYPES[r?.type] || TYPES.other

  return (
    <main className="stage">
      <header className="stage-head">
        <span className="tile"><Icon name={r?.type} size={24} /></span>
        <div className="stage-title">
          <h2>{r ? <Place name={r.place || type} /> : 'No reports yet'}</h2>
          {r && (
            <ul>
              <li className={`state ${r.status}`}>{STATUSES[r.status]}</li>
              <li>{r.id}</li>
              <li>{type}</li>
              <li>{when(r.created_at)}</li>
            </ul>
          )}
        </div>
        {r && (
          <div className="segmented" role="group" aria-label="View">
            {Object.entries(VIEWS).map(([key, label]) => (
              <button key={key} aria-pressed={view === key} onClick={() => setView(key)}>{label}</button>
            ))}
          </div>
        )}
      </header>
      <div className="frame">
        {/* The map stays loaded behind the video, so it keeps its place. */}
        <section className="layer" aria-label="Map of reports" inert={view !== 'map'}>
          <MapPanel reports={reports} selected={r} onSelect={onSelect} />
        </section>
        {r && view !== 'map' && <VideoPanel key={`${r.id}-${view}`} report={r} view={view} />}
      </div>
    </main>
  )
}
