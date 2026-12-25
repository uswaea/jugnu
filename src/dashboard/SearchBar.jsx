import { useRef, useState } from 'react'
import { Jugnu } from './JugnuMarker'
import useSave from './useSave'
import { whatNext } from './whatNext'
import { addVideo, problemWith } from './videos'

const CAMERAS = { thermal: 'Thermal', normal: 'Normal' }
const STEPS = { suggested: Decide, approved: Count, done: Result }

// The drone search, one step at a time: approve it, add its video, count the people.
// When nothing waits for approval, it says what brings the next search.
export default function SearchBar({ search, parts, reports, searches, onVideo, onOpenReport }) {
  const Step = STEPS[search?.state] || Nothing
  const next = search?.state === 'suggested' || search?.state === 'approved' ? null : whatNext(reports, searches)
  return (
    <section className="search" aria-label="Drone search">
      <Jugnu state={search?.state || 'done'} />
      <div className="search-step" aria-live="polite">
        <Step search={search} parts={parts} onVideo={onVideo} />
        {next && (
          <div className="search-next">
            <p className="label">Next search</p>
            <p>{next.text}</p>
          </div>
        )}
        {next?.report && <div className="search-buttons"><button onClick={() => onOpenReport(next.report.id)}>Open report</button></div>}
      </div>
    </section>
  )
}

function Text({ label, title, problem, children }) {
  return (
    <div className="search-text">
      <p className="label">{label}</p>
      <h3>{title}</h3>
      {children}
      {problem && <p role="alert">{problem}</p>}
    </div>
  )
}

// Step 1. Nothing is sent until a person presses Approve.
function Decide({ search: s, parts }) {
  const { busy, problem, store } = useSave('searches', s.id)
  const [picked, setPicked] = useState(null) // the part chosen with Change
  const [camera, setCamera] = useState(s.view) // the drone team may only have a normal camera
  const part = picked ?? s.part_number
  const view = picked ? camera : s.view

  // One save, because the database locks the part once a search is approved. It always sends the part
  // on the screen, even if the agent has just suggested another one.
  const approve = () =>
    store({ part_number: part, view, reason: part === s.part_number ? s.reason : 'Chosen by the control room', state: 'approved' })

  return (
    <>
      <Text label={picked ? 'Change the search' : 'Suggested search'} title={`Send a drone to part ${part}`} problem={problem}>
        <p>{!picked ? s.reason : view === 'normal' ? 'The AI only counts in thermal video. You will count this one yourself.' : 'Choose the road part and the camera.'}</p>
      </Text>
      <div className="search-action">
        <div className={`search-buttons ${picked ? 'two-rows' : ''}`}>
          {picked && (
            <div className="segmented" role="group" aria-label="Road part">
              {parts.map((n) => <button key={n} aria-label={`Part ${n}`} aria-pressed={n === part} onClick={() => setPicked(n)}>{n}</button>)}
            </div>
          )}
          {picked && (
            <div className="segmented" role="group" aria-label="Camera">
              {Object.entries(CAMERAS).map(([key, label]) => <button key={key} aria-pressed={key === view} onClick={() => setCamera(key)}>{label}</button>)}
            </div>
          )}
          <button className="main" disabled={busy} onClick={approve}>{picked ? `Approve part ${part}` : 'Approve'}</button>
          <button disabled={busy} onClick={() => setPicked(picked ? null : s.part_number)}>{picked ? 'Cancel' : 'Change'}</button>
        </div>
        <small>Nothing is sent until you approve.</small>
      </div>
    </>
  )
}

// Step 2. The AI counts the people in the video, and a person checks it or types the count.
function Count({ search: s, onVideo }) {
  const { busy, problem, store } = useSave('searches', s.id)
  const [adding, setAdding] = useState(false)
  const [badFile, setBadFile] = useState('')
  const [typed, setTyped] = useState(null) // null until a person types, so a late AI count never replaces it
  const picker = useRef(null)
  const count = typed ?? s.ai_count ?? ''
  // Clearing the box before the AI is done leaves room for its count. After that, empty stays empty.
  const type = (e) => setTyped(e.target.value === '' && s.ai_count == null ? null : e.target.value)

  const pickVideo = async (e) => {
    const file = e.target.files[0]
    e.target.value = '' // so the same file can be picked again
    if (!file) return
    const bad = problemWith(file)
    setBadFile(bad)
    if (bad) return
    setAdding(true)
    if (await store(async () => ({ video_path: await addVideo(s.id, file) }))) onVideo()
    setAdding(false)
  }

  const saveCount = (e) => {
    e.preventDefault()
    // An empty box means nobody has counted. Number('') would turn it into 0.
    if (count !== '') store({ checked_count: Number(count), state: 'done' })
  }
  // The drone could not fly, or the video shows too little. Without a count the scores stay the same, and Jugnu goes on.
  const giveUp = () => store({ state: 'done' })

  return (
    <>
      <Text label={`Search approved${s.approved_at ? ` at ${time(s.approved_at)}` : ''}`} title={`Drone search of part ${s.part_number}`} problem={badFile || problem}>
        <p>{adding ? 'Adding the video...' : progress(s)}</p>
      </Text>
      <form className="search-buttons two-rows" onSubmit={saveCount}>
        {!s.video_path && (
          <>
            <input ref={picker} type="file" accept="video/*" hidden onChange={pickVideo} />
            <button type="button" className="main" title="Up to 50 MB" disabled={busy} onClick={() => picker.current.click()}>Add video</button>
          </>
        )}
        <label>People seen<input type="number" inputMode="numeric" min="0" max="999" step="1" required value={count} onChange={type} /></label>
        <button className={s.video_path ? 'main' : ''} disabled={busy}>Save count</button>
        <button type="button" title="The drone could not fly, or the video shows too little. The scores stay the same." disabled={busy} onClick={giveUp}>No useful video</button>
      </form>
    </>
  )
}

// Before the first search
const Nothing = () => <Text label="Drone search" title="No search yet"><p>Nothing is sent until you approve.</p></Text>

// Step 3.
function Result({ search: s }) {
  return <Text label="Search finished" title={`Drone search of part ${s.part_number}`}><p>{result(s.checked_count)}</p></Text>
}

const time = (t) => new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })

// null means nobody has counted yet. Never show it as 0, and 0 never means nobody is there.
function progress({ ai_count: ai, video_path, view }) {
  if (ai === 0) return 'The AI saw nobody, but it can miss people. Check the video.'
  if (ai != null) return `The AI counted ${ai}. Check the video and correct it if needed.`
  if (video_path && view === 'normal') return 'The AI only counts in thermal video. Watch this one and type the count.'
  if (video_path) return 'Counting people... You can also type the count.'
  return `Not counted yet. Add the ${view === 'thermal' ? 'thermal ' : ''}video or type the count.`
}

function result(seen) {
  if (seen == null) return 'No useful video, so nobody was counted and the scores stayed the same.'
  if (seen === 0) return 'The drone saw nobody. People may still be there.'
  return `The drone saw ${seen} ${seen === 1 ? 'person' : 'people'}.`
}
