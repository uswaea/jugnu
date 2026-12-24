import { useState } from 'react'

// Plays the video of the newest search that has one, from public/videos.
export default function VideoPanel({ searches, view }) {
  const [broken, setBroken] = useState(null)
  const search = searches.filter((s) => s.view === view && s.video_path).at(-1)
  const path = search?.video_path

  return (
    <section className="video" aria-label={`Drone video, ${view}`}>
      {!path || broken === path ? (
        <div className="no-video">
          <p>{path ? `The ${view} video of part ${search.part_number} did not open` : `No ${view} video yet`}</p>
        </div>
      ) : (
        <video key={path} src={`/videos/${path}`} controls muted autoPlay loop playsInline onError={() => setBroken(path)} />
      )}
      <small>Simulated with recorded video</small>
    </section>
  )
}
