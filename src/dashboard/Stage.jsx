import { useState } from 'react'
import FloodTitle from './FloodTitle'
import Icon from './Icons'
import MapPanel from './MapPanel'
import SearchBar from './SearchBar'
import VideoPanel from './VideoPanel'
import { pickSearch } from './pickSearch'

const VIEWS = { map: 'Map', normal: 'Video', thermal: 'Thermal' }

// The large framed area: the road map, or the drone video of the newest search. The search is below it, one step at a time.
export default function Stage({ incident, floods, canClose, parts, reports, searches, onOpenReport }) {
  const [view, setView] = useState('map')
  // Finish the approved search first. A new suggestion waits, so it cannot replace a count that someone is typing.
  const search = pickSearch(searches, ['approved', 'suggested', 'done'])
  // A suggested search has no video, so then the last finished one can still be watched.
  const filmed = search?.state === 'suggested' ? pickSearch(searches.filter((s) => s.view === view && s.video_path), ['done']) : search
  const path = filmed?.view === view ? filmed.video_path : null

  return (
    <main className="stage">
      <header className="stage-head">
        <span className="tile"><Icon name="flood" size={24} /></span>
        <FloodTitle key={incident?.id} incident={incident} floods={floods} canClose={canClose} />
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
        {view !== 'map' && <VideoPanel key={`${view} ${path}`} path={path} part={filmed?.part_number} view={view} />}
      </div>
      {incident && (
        <SearchBar
          key={search?.id} search={search} parts={parts.map((p) => p.number).sort()} reports={reports} searches={searches}
          onVideo={() => setView(search.view)} onOpenReport={onOpenReport}
        />
      )}
    </main>
  )
}
