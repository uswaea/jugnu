import { useEffect, useRef, useState } from 'react'
import { AttributionControl, CircleMarker, MapContainer, Polyline, TileLayer, Tooltip, useMapEvents } from 'react-leaflet'
import { startFlood, useJugnu } from '../shared/useJugnu'
import Icon from './Icons'
import { LAYERS } from './MapPanel'
import { toInput } from './ReportDetails'
import { RoadProblem, findPlaces, findRoad, same, searchPlaces } from './newRoad'
import { useAction } from './useSave'
import './NewFlood.css'

const NO_PLACES = { start: null, end: null, between: [] }
const problemOf = (error) => (error instanceof RoadProblem ? error.message : 'That did not work. Please try again.')

// A flood, a landslide or anything else has closed a road: press the start and the end of the area on the map,
// check the names and the time, and mark it. Then Jugnu starts to watch it.
export default function NewFlood({ onClose }) {
  const dialog = useRef(null)
  const [open, setOpen] = useState(false)
  const [points, setPoints] = useState([]) // what was pressed on the map: [lat, lng]
  const [road, setRoad] = useState(null) // from findRoad
  const [places, setPlaces] = useState(null) // from findPlaces. null while it is looking
  const [problem, setProblem] = useState('')
  const [tries, setTries] = useState(0)

  // The map measures its box when it starts, so it can only start when the window is open.
  useEffect(() => {
    if (!dialog.current.open) dialog.current.showModal()
    setOpen(true)
  }, [])

  // Every press looks for the road again. An older answer is thrown away.
  useEffect(() => {
    setRoad(null)
    setPlaces(null)
    setProblem('')
    if (points.length < 2) return
    const stop = new AbortController()
    findRoad(points, stop.signal)
      .then((found) => {
        if (stop.signal.aborted) return
        setRoad(found)
        // Without the names the road still works, and a person can type them.
        return findPlaces(found, stop.signal).catch(() => NO_PLACES).then((near) => !stop.signal.aborted && setPlaces(near))
      })
      .catch((error) => !stop.signal.aborted && setProblem(problemOf(error)))
    return () => stop.abort()
  }, [points, tries])

  return (
    <dialog ref={dialog} className="new-link new-flood" aria-labelledby="new-flood-title" onClose={onClose}>
      <header>
        <h2 id="new-flood-title">New incident area</h2>
        <button className="icon-button" aria-label="Close" onClick={() => dialog.current.close()}><Icon name="close" /></button>
      </header>
      <div className="new-flood-body">
        {open && <DrawRoad points={points} road={road} onPress={(at) => setPoints((before) => [...before, at])} />}
        <div className="flood-side">
          <div className="flood-steps">
            <p role="status">{!problem && nextStep(points, road)}</p>
            {problem && <p role="alert">{problem}</p>}
            {points.length > 0 && (
              <div className="flood-buttons">
                {problem && <button type="button" onClick={() => setTries(tries + 1)}>Try again</button>}
                <button type="button" onClick={() => setPoints(points.slice(0, -1))}>Undo</button>
                <button type="button" onClick={() => setPoints([])}>Start over</button>
              </div>
            )}
          </div>
          {road && <Details key={points.join()} road={road} places={places} onDone={() => dialog.current.close()} />}
        </div>
      </div>
    </dialog>
  )
}

function nextStep(points, road) {
  if (!points.length) return 'Press the road on the map where the incident area starts.'
  if (points.length === 1) return 'Now press where it ends.'
  if (!road) return 'Finding the road...'
  return `${road.km} km, cut into 5 parts of ${(road.km / 5).toFixed(1)} km. Is it the wrong road? Press Undo, press a point on the right road, then press the end again.`
}

function DrawRoad({ points, road, onPress }) {
  const { road_parts } = useJugnu()
  const [map, setMap] = useState(null)
  const [satellite, setSatellite] = useState(false)
  const [near] = useState(() => road_parts.flatMap((p) => p.line)) // start near the road on the screen, or in the north of Pakistan
  const layer = satellite ? 'satellite' : 'roads'

  useEffect(() => {
    if (map && road) map.fitBounds(road.line, { paddingTopLeft: [70, 110], paddingBottomRight: [50, 50], maxZoom: 14 })
  }, [map, road])

  // The window can change its size, such as when a phone is turned
  useEffect(() => {
    if (!map) return
    const watch = new ResizeObserver(() => map.invalidateSize())
    watch.observe(map.getContainer())
    return () => watch.disconnect()
  }, [map])

  return (
    <div className="draw">
      <MapContainer ref={setMap} {...(near.length ? { bounds: near } : { center: [35, 73], zoom: 8 })} minZoom={5} zoomControl={false} attributionControl={false} className="leaf">
        <AttributionControl prefix={false} />
        <TileLayer key={layer} className={layer} {...LAYERS[layer]} />
        <Press onPress={onPress} />
        {road?.parts.map((p, i) => (
          <Polyline key={i} positions={p.line} interactive={false} pathOptions={{ color: i % 2 ? '#cc6f00' : '#f2a900', weight: 6 }} />
        ))}
        {points.map((at, i) => (
          <CircleMarker key={i} center={at} radius={7} interactive={false} pathOptions={{ color: '#0a070d', weight: 2, fillColor: '#f9e6a8', fillOpacity: 1 }}>
            {(i === 0 || i === points.length - 1) && <Tooltip permanent direction="top" offset={[0, -8]} className="point-name">{i ? 'End' : 'Start'}</Tooltip>}
          </CircleMarker>
        ))}
      </MapContainer>
      <FindPlace map={map} />
      <div className="tools">
        <button type="button" aria-label="Zoom in" title="Zoom in" onClick={() => map?.zoomIn()}><Icon name="plus" /></button>
        <button type="button" aria-label="Zoom out" title="Zoom out" onClick={() => map?.zoomOut()}><Icon name="minus" /></button>
        <button type="button" aria-label="Satellite picture" title="Satellite picture" aria-pressed={satellite} onClick={() => setSatellite(!satellite)}><Icon name="layers" /></button>
      </div>
    </div>
  )
}

function Press({ onPress }) {
  useMapEvents({ click: ({ latlng: { lat, lng } }) => onPress([lat, lng]) })
  return null
}

// Moves the map to a place. It never chooses the road by itself, because many places in Pakistan have the same name.
function FindPlace({ map }) {
  const [words, setWords] = useState('')
  const [found, setFound] = useState(null)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const looking = useRef(null)
  useEffect(() => () => looking.current?.abort(), [])

  const search = async (e) => {
    e.preventDefault()
    looking.current = new AbortController()
    setBusy(true)
    setProblem('')
    setFound(null)
    const view = map.getBounds()
    try {
      setFound(await searchPlaces(words.trim(), [view.getWest(), view.getSouth(), view.getEast(), view.getNorth()], looking.current.signal))
    } catch (error) {
      setProblem(problemOf(error))
    }
    setBusy(false)
  }
  const go = (place) => {
    map.setView(place.at, 13)
    setFound(null)
  }

  return (
    <form className="find-place" onSubmit={search}>
      <input type="search" aria-label="Find a place on the map" placeholder="Find a place, such as Kalam" required maxLength={100} value={words} onChange={(e) => setWords(e.target.value)} />
      <button disabled={busy || !map}>{busy ? 'Finding...' : 'Find'}</button>
      {(found || problem) && (
        <ul aria-label="Places found">
          {found?.map((place, i) => <li key={i}><button type="button" onClick={() => go(place)}>{place.name}</button></li>)}
          {(problem || !found.length) && <li><p role="status">{problem || 'Nothing found. Try another spelling, or move the map yourself.'}</p></li>}
        </ul>
      )}
    </form>
  )
}

// The names of the road, and when it happened. What is typed here wins over what the map service says later.
function Details({ road, places, onDone }) {
  const { busy, problem, run } = useAction()
  const [typed, setTyped] = useState({}) // start, end, name and time, once they are typed
  const [added, setAdded] = useState([])
  const [removed, setRemoved] = useState([])
  const [extra, setExtra] = useState({ name: '', km: '' })
  const [now] = useState(() => toInput('last_time', Date.now()))
  const set = (field) => (e) => setTyped({ ...typed, [field]: e.target.value })

  const start = typed.start ?? places?.start?.name ?? ''
  const end = typed.end ?? places?.end?.name ?? ''
  const name = typed.name ?? (start.trim() && end.trim() ? `${start.trim()} to ${end.trim()} incident` : '')
  const time = typed.time ?? now
  // A name that a person typed for an end, or added, can also be on the list that the map service found.
  const taken = (place) => [start, end, ...added.map((a) => a.name)].some((other) => same(other, place.name))
  const between = [...(places?.between ?? []).filter((p) => !removed.includes(p.name) && !taken(p)), ...added].sort((a, b) => a.km - b.km)
  const wrong = same(start, end) && start.trim() ? 'The start and the end need different names.' : ''
  const extraWrong = extra.name.trim() && [start, end, ...between.map((p) => p.name)].some((other) => same(other, extra.name)) ? 'This name is already on the list.' : ''

  const add = () => {
    setAdded([...added, { name: extra.name.trim(), km: Number(extra.km) }])
    setExtra({ name: '', km: '' })
  }
  const canAdd = extra.name.trim() && extra.km !== '' && Number(extra.km) >= 0 && Number(extra.km) <= road.km && !extraWrong
  // Enter in the small boxes adds the place. It must not mark the area yet.
  const onEnter = (e) => {
    if (e.key !== 'Enter') return
    e.preventDefault()
    if (canAdd) add()
  }
  const remove = (place) => (added.includes(place) ? setAdded(added.filter((a) => a !== place)) : setRemoved([...removed, place.name]))

  const submit = async (e) => {
    e.preventDefault()
    if (wrong) return
    const flood = {
      name: name.trim(), started_at: new Date(time).toISOString(), parts: road.parts,
      places: [{ name: start.trim(), km: 0 }, ...between, { name: end.trim(), km: road.km }],
    }
    if (await run(() => startFlood(flood))) onDone()
  }

  return (
    <form onSubmit={submit}>
      <div className="two-boxes">
        <label>Name of the start<input dir="auto" required maxLength={60} value={start} onChange={set('start')} /></label>
        <label>Name of the end<input dir="auto" required maxLength={60} value={end} onChange={set('end')} /></label>
      </div>
      <label>Name of the incident<input dir="auto" required maxLength={100} value={name} onChange={set('name')} /></label>
      <label>When did it happen?<input type="datetime-local" required max={toInput('last_time', Date.now())} value={time} onChange={set('time')} /></label>

      <fieldset>
        <legend>Places on the road</legend>
        <p>Families will name these. Jugnu uses them to find the right part.</p>
        <ul className="between">
          {between.map((p) => (
            <li key={p.name}><span dir="auto">{p.name}</span><small>km {p.km}</small><button type="button" className="icon-button" aria-label={`Remove ${p.name}`} onClick={() => remove(p)}><Icon name="close" size={16} /></button></li>
          ))}
        </ul>
        {!places && <p role="status">Looking for places on this road...</p>}
        {places && !between.length && <p>No places found. Add the ones you know.</p>}
        <div className="add-place">
          <input dir="auto" aria-label="Name of another place" placeholder="Another place" maxLength={60} value={extra.name} onChange={(e) => setExtra({ ...extra, name: e.target.value })} onKeyDown={onEnter} />
          <input type="number" aria-label="Its km from the start" placeholder="km" min={0} max={road.km} step="any" value={extra.km} onChange={(e) => setExtra({ ...extra, km: e.target.value })} onKeyDown={onEnter} />
          <button type="button" disabled={!canAdd} onClick={add}>Add</button>
        </div>
        {extraWrong && <p role="alert">{extraWrong}</p>}
      </fieldset>

      {(wrong || problem) && <p role="alert">{wrong || problem}</p>}
      <button className="main" disabled={busy || !places}>{places ? 'Mark the incident area' : 'Looking for places...'}</button>
    </form>
  )
}
