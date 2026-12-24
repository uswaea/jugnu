import { useEffect, useState } from 'react'
import { isDemoClip, videoUrl } from './videos'

// Plays one drone video. path is the search's video_path, or null if there is no video yet.
export default function VideoPanel({ path, part, view }) {
  const [video, setVideo] = useState({}) // {} while opening, then { url } or { broken: true }
  const [tries, setTries] = useState(0)

  useEffect(() => {
    let open = true
    if (path) videoUrl(path).then((url) => open && setVideo({ url }), () => open && setVideo({ broken: true }))
    return () => { open = false }
  }, [path, tries])

  // Also gets a new link, because the old one stops working after an hour.
  const again = () => {
    setVideo({})
    setTries(tries + 1)
  }

  return (
    <section className="video" aria-label="Drone video">
      {video.url && <video src={video.url} controls muted autoPlay loop playsInline onError={() => setVideo({ broken: true })} />}
      {!video.url && (
        <div className="no-video">
          <p>{!path ? `No ${view === 'thermal' ? 'thermal ' : ''}video yet` : video.broken ? 'The video did not open' : 'Opening the video...'}</p>
          {video.broken && isDemoClip(path) && <small>This demo clip has to be in public/videos on this computer.</small>}
          {video.broken && <button onClick={again}>Try again</button>}
        </div>
      )}
      <small>{path && `Part ${part}. `}Simulated with recorded video</small>
    </section>
  )
}
