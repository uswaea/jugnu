import { useEffect } from 'react'
import L from 'leaflet'
import { MapContainer, Marker, TileLayer, useMap } from 'react-leaflet'

const pin = (r, active) =>
  L.divIcon({
    className: '',
    html: `<div class="pin ${r.status === 'done' ? 'done' : ''} ${active ? 'active' : ''}">${Number(r.people_reported) || '?'}</div>`,
    iconSize: [34, 34],
    iconAnchor: [17, 17],
  })

function MoveTo({ report }) {
  const map = useMap()
  useEffect(() => {
    if (report?.lat != null && report?.lng != null) map.panTo([report.lat, report.lng])
  }, [map, report?.id, report?.lat, report?.lng])
  return null
}

export default function MapPanel({ reports, selected, onSelect }) {
  return (
    <section className="map" aria-label="Map of reports">
      <MapContainer center={[35.5, 73.6]} zoom={7} className="leaf">
        <TileLayer
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        />
        {reports.filter((r) => r.lat != null && r.lng != null).map((r) => (
          <Marker
            key={r.id}
            position={[r.lat, r.lng]}
            icon={pin(r, r.id === selected?.id)}
            title={r.place}
            alt={r.place}
            zIndexOffset={r.id === selected?.id ? 1000 : 0}
            eventHandlers={{ click: () => onSelect(r.id) }}
          />
        ))}
        <MoveTo report={selected} />
      </MapContainer>
      <p>Each pin shows how many people were reported.</p>
    </section>
  )
}
