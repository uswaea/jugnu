import { useEffect, useState } from 'react'
import L from 'leaflet'
import { CircleMarker, Marker, Polyline, useMap, useMapEvents } from 'react-leaflet'
import { placeLabels } from './placeLabels'

const LABEL = { w: 98, h: 32 }
// From dim to bright. The dimmest is still easy to see on the dark map: a low score never hides a part.
const COLOURS = [[154, 98, 32], [204, 111, 0], [242, 169, 0], [249, 230, 168]]

// 0 to 1 for a score of 0 to 100. The power keeps small scores apart from each other.
const strength = (score) => (Math.min(Math.max(Number(score) || 0, 0), 100) / 100) ** 0.7

export function lightOf(score) {
  const s = strength(score)
  const at = Math.min(s * (COLOURS.length - 1), COLOURS.length - 1.001)
  const [low, high] = [COLOURS[Math.floor(at)], COLOURS[Math.floor(at) + 1]]
  const colour = `rgb(${low.map((c, i) => Math.round(c + (high[i] - c) * (at % 1)))})`
  return { colour, weight: 4 + 12 * s, glow: 0.1 + 0.8 * s }
}

export const roadBounds = (parts) => parts.flatMap((p) => p.line)

export function fitRoad(map, parts, options) {
  const small = map.getSize().x < 480
  if (parts.length) map.fitBounds(roadBounds(parts), { padding: small ? [30, 56] : [84, 64], maxZoom: 13, ...options })
}

// The parts of the road. A higher score is brighter and thicker.
export default function Road({ parts, keyOpen }) {
  const map = useMap()
  const [, redraw] = useState({})
  const refresh = () => redraw({})
  useMapEvents({ zoomend: refresh, moveend: refresh, resize: refresh })

  // Show the whole road when it first loads. A new score must not move the map.
  const road = parts.map((p) => p.id).join()
  useEffect(() => {
    fitRoad(map, parts, { animate: false })
  }, [map, road])

  // Opening the sidebar changes the map's size, and Leaflet has to be told.
  // If the whole road was on the screen, keep it there.
  useEffect(() => {
    const watch = new ResizeObserver(() => {
      const whole = parts.length > 0 && map.getBounds().contains(roadBounds(parts))
      map.invalidateSize()
      if (whole) fitRoad(map, parts, { animate: false })
    })
    watch.observe(map.getContainer())
    return () => watch.disconnect()
  }, [map, road])

  const size = map.getSize()
  const small = size.x < 480 // phones hide the zoom buttons
  const taken = [
    { x: 0, y: 0, w: 64, h: small ? 104 : 184 }, // map buttons
    { x: size.x - 260, y: size.y - 24, w: 260, h: 24 }, // map credit
    keyOpen ? { x: size.x - 270, y: size.y - 194, w: 270, h: 194 } : { x: size.x - 124, y: size.y - 78, w: 124, h: 78 }, // map key
  ]
  const brightestFirst = [...parts].sort((a, b) => b.score - a.score)
  const pixels = brightestFirst.map((p) => ({ id: p.id, points: p.line.map((at) => map.latLngToContainerPoint(at)) }))
  const places = placeLabels(pixels, LABEL, size, taken)

  return (
    <>
      {parts.map((p) => {
        const { colour, weight, glow } = lightOf(p.score)
        return (
          <Polyline key={p.id} positions={p.line} interactive={false} className="part-glow" pathOptions={{ color: colour, weight: weight * 2.6, opacity: glow }} />
        )
      })}
      {/* Dim parts first, so a bright part is on top where two parts meet. */}
      {[...brightestFirst].reverse().map((p) => {
        const { colour, weight } = lightOf(p.score)
        return [
          <Polyline key={`${p.id}-edge`} positions={p.line} interactive={false} pathOptions={{ color: '#0a070d', weight: weight + 4, opacity: 0.85 }} />,
          <Polyline key={p.id} positions={p.line} interactive={false} className="part" pathOptions={{ color: colour, weight, opacity: 1 }} />,
        ]
      })}
      {/* A small ring where one part ends and the next begins */}
      {parts.slice(1).map((p) => (
        <CircleMarker key={p.id} center={p.line[0]} radius={4.5} interactive={false} pathOptions={{ color: '#f4f1f6', weight: 1.5, fillColor: '#0a070d', fillOpacity: 1 }} />
      ))}
      {parts.map((p) => (
        <Marker
          key={p.id}
          position={map.containerPointToLatLng([places[p.id].x, places[p.id].y])}
          interactive={false}
          keyboard={false}
          icon={L.divIcon({
            className: `part-label ${p.id === brightestFirst[0].id ? 'top' : ''}`,
            // Only numbers go into this HTML.
            html: `Part ${Number(p.number)}, ${Math.round(Number(p.score))}%`,
            iconSize: [LABEL.w, LABEL.h],
          })}
        />
      ))}
    </>
  )
}
