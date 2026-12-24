import { useState } from 'react'
import Icon from './Icons'
import MapPanel from './MapPanel'
import SearchBar from './SearchBar'
import VideoPanel from './VideoPanel'
import { pickSearch } from './pickSearch'

const VIEWS = { map: 'Map', normal: 'Video', thermal: 'Thermal' }
const when = (t) => new Date(t).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

// The large framed area: the road map, or the drone video of the newest search. The search to approve is below it.
export default function Stage({ incident, parts, searches }) {
  const [view, setView] = useState('map')
  // A search that waits for approval always comes first.
  const search = pickSearch(searches, ['suggested', 'approved', 'done'])

  return (
    <main className="stage">
      <header className="stage-head">
        <span className="tile"><Icon name="flood" size={24} /></span>
        <div className="stage-title">
          <h2>{incident?.name || 'No incident yet'}</h2>
          {incident && <p>Started {when(incident.started_at)}</p>}
        </div>
        <div className="segmented" role="group" aria-label="View">
          {Object.entries(VIEWS).map(([key, label]) => (
            <button key={key} aria-pressed={view === key} onClick={() => setView(key)}>{label}</button>
          ))}
        </div>
      </header>
      <div className="frame">
        {/* The map stays loaded behind the video, so it keeps its place. */}
        <section className="layer" aria-label="Map of the road" inert={view !== 'map'}>
          <MapPanel parts={parts} searches={searches} />
        </section>
        {view !== 'map' && <VideoPanel key={view} searches={searches} view={view} />}
      </div>
      {search && <SearchBar key={search.id} search={search} />}
    </main>
  )
}
