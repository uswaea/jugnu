import { useState } from 'react'

// Plays public/videos/R-001-normal.mp4 or R-001-thermal.mp4 for report R-001.
export default function VideoPanel({ report: r, view }) {
  const [missing, setMissing] = useState(false)
  const file = `${r.id}-${view}.mp4`

  return (
    <section className="video" aria-label={`Drone video, ${view}`}>
      {missing ? (
        <div className="no-video">
          <p>No {view} video for this report yet</p>
          <code>public/videos/{file}</code>
        </div>
      ) : (
        <video src={`/videos/${file}`} controls muted autoPlay loop playsInline onError={() => setMissing(true)} />
      )}
      <small>Simulated with recorded video</small>
    </section>
  )
}
