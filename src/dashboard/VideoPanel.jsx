import { useState } from 'react'

// Plays public/videos/R-001-normal.mp4 or R-001-thermal.mp4 for report R-001.
export default function VideoPanel({ report: r }) {
  const [view, setView] = useState('normal')
  const [missing, setMissing] = useState({})
  const file = `${r.id}-${view}.mp4`

  return (
    <section className="video" aria-label="Drone video">
      <div className="video-top">
        <h3>Drone video</h3>
        <div className="switch">
          {[['normal', 'Normal'], ['thermal', 'Thermal']].map(([key, label]) => (
            <button key={key} aria-pressed={view === key} onClick={() => setView(key)}>{label}</button>
          ))}
        </div>
      </div>
      {missing[view] ? (
        <div className="screen">
          <p>No {view} video for this report yet</p>
          <code>public/videos/{file}</code>
        </div>
      ) : (
        <video key={file} className="screen" src={`/videos/${file}`} controls muted autoPlay loop playsInline
          onError={() => setMissing((m) => ({ ...m, [view]: true }))} />
      )}
      <small>Simulated with recorded video.</small>
    </section>
  )
}
