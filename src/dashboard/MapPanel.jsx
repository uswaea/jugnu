import { useMemo, useState } from 'react'
import { AttributionControl, MapContainer, TileLayer } from 'react-leaflet'
import Icon from './Icons'
import Road, { fitRoad } from './Road'
import { smooth } from './smooth'

export const LAYERS = {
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

export default function MapPanel({ parts: rows, searches }) {
  const [map, setMap] = useState(null)
  const [layer, setLayer] = useState('satellite')
  const [keyOpen, setKeyOpen] = useState(false)
  const roads = layer === 'roads'
  const parts = useMemo(() => rows.map((p) => ({ ...p, curve: smooth(p.line) })).sort((a, b) => a.number - b.number), [rows])

  return (
    <>
      {/* The road moves the map to itself. This view is only for when there is no road yet. */}
      <MapContainer ref={setMap} center={[35.5, 73.6]} zoom={7} minZoom={5} zoomSnap={0.25} zoomControl={false} attributionControl={false} className="leaf">
        {/* Credit first, so it notices when the layer below is swapped. */}
        <AttributionControl prefix={false} />
        <TileLayer key={layer} className={layer} {...LAYERS[layer]} />
        {parts.length > 0 && <Road parts={parts} searches={searches} keyOpen={keyOpen} />}
      </MapContainer>
      <div className="tools">
        <button className="zoom" aria-label="Zoom in" title="Zoom in" onClick={() => map?.zoomIn()}><Icon name="plus" /></button>
        <button className="zoom" aria-label="Zoom out" title="Zoom out" onClick={() => map?.zoomOut()}><Icon name="minus" /></button>
        <button aria-label="Show the whole road" title="Show the whole road" disabled={!parts.length} onClick={() => map && fitRoad(map, parts)}><Icon name="fit" /></button>
        <button aria-label="Roads and place names" title="Roads and place names" aria-pressed={roads} onClick={() => setLayer(roads ? 'satellite' : 'roads')}><Icon name="layers" /></button>
      </div>
      <details className="key" onToggle={(e) => setKeyOpen(e.currentTarget.open)}>
        <summary>Map key</summary>
        <div className="scale"><i /><span>Less likely</span><span>More likely</span></div>
        <p>How likely the missing people are in each part. A low number does not mean nobody is there.</p>
      </details>
    </>
  )
}
