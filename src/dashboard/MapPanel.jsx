import { useEffect, useMemo, useState } from 'react'
import { AttributionControl, MapContainer, TileLayer, useMap, useMapEvents } from 'react-leaflet'
import Icon from './Icons'
import JugnuMarker, { LIGHTS } from './JugnuMarker'
import { labelSide, spread } from './spread'

const GAP = 84 // pixels between two jugnus
const FIT = { padding: [70, 58], maxZoom: 11 }
const LAYERS = {
  satellite: {
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Imagery &copy; Esri, Maxar, Earthstar Geographics',
    maxNativeZoom: 17,
  },
  roads: {
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  },
}
const located = (reports) => reports.filter((r) => r.lat != null && r.lng != null)
const pick = ({ x, y }) => ({ x, y })

function Jugnus({ reports, selected, onSelect }) {
  const map = useMap()
  const [, redraw] = useState({})
  const refresh = () => redraw({})
  useMapEvents({ zoomend: refresh, moveend: refresh, resize: refresh })
  const zoom = map.getZoom()

  const spots = useMemo(() => {
    const real = located(reports).map((r) => ({ id: r.id, ...pick(map.project([r.lat, r.lng], zoom)) }))
    return new Map(
      spread(real, GAP).map((p, i) => {
        const { lat, lng } = map.unproject([p.x, p.y], zoom)
        return [p.id, { at: [lat, lng], moved: Math.hypot(p.x - real[i].x, p.y - real[i].y) > 6 }]
      }),
    )
  }, [map, reports, zoom])

  // Move the map only when the opened report is out of view.
  useEffect(() => {
    if (selected?.lat != null && selected?.lng != null) map.panInside([selected.lat, selected.lng], { padding: [80, 80] })
  }, [map, selected?.id, selected?.lat, selected?.lng])

  // The sidebar opening or closing changes the map's size, and Leaflet has to be told.
  useEffect(() => {
    const watch = new ResizeObserver(() => map.invalidateSize())
    watch.observe(map.getContainer())
    return () => watch.disconnect()
  }, [map])

  const onScreen = [...spots].map(([id, spot]) => ({ id, ...pick(map.latLngToContainerPoint(spot.at)) }))
  const buttons = { x: 64, y: map.getSize().x < 480 ? 104 : 184 } // phones hide the zoom buttons
  const sideFor = (r) =>
    labelSide(onScreen.find((p) => p.id === r.id), onScreen.filter((p) => p.id !== r.id), Math.max((r.place || r.id).length * 8, 130) + 24, map.getSize(), buttons)

  return located(reports).map((r) => (
    <JugnuMarker key={r.id} report={r} {...spots.get(r.id)} nameSide={sideFor(r)} active={r.id === selected?.id} onSelect={onSelect} />
  ))
}

export default function MapPanel({ reports, selected, onSelect }) {
  const [map, setMap] = useState(null)
  const [layer, setLayer] = useState('satellite')
  const bounds = located(reports).map((r) => [r.lat, r.lng])
  const view = bounds.length ? { bounds, boundsOptions: FIT } : { center: [35.5, 73.6], zoom: 7 }
  const roads = layer === 'roads'

  return (
    <>
      <MapContainer ref={setMap} {...view} minZoom={5} zoomSnap={0.25} zoomControl={false} attributionControl={false} className="leaf">
        {/* Credit first, so it notices when the layer below is swapped. */}
        <AttributionControl prefix={false} />
        <TileLayer key={layer} className={layer} {...LAYERS[layer]} />
        <Jugnus reports={reports} selected={selected} onSelect={onSelect} />
      </MapContainer>
      <div className="tools">
        <button className="zoom" aria-label="Zoom in" title="Zoom in" onClick={() => map?.zoomIn()}><Icon name="plus" /></button>
        <button className="zoom" aria-label="Zoom out" title="Zoom out" onClick={() => map?.zoomOut()}><Icon name="minus" /></button>
        <button aria-label="Show all reports" title="Show all reports" disabled={!bounds.length} onClick={() => map?.fitBounds(bounds, FIT)}><Icon name="fit" /></button>
        <button aria-label="Roads and place names" title="Roads and place names" aria-pressed={roads} onClick={() => setLayer(roads ? 'satellite' : 'roads')}><Icon name="layers" /></button>
      </div>
      <details className="key">
        <summary>Map key</summary>
        <ul>
          {Object.entries(LIGHTS).map(([light, label]) => (
            <li key={light}><i className={`dot ${light}`} />{label}</li>
          ))}
        </ul>
        <p>Number: people reported.<br />Dotted line: leads to the exact spot.</p>
      </details>
    </>
  )
}
