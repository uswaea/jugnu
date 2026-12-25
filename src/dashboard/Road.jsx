import { Fragment, useEffect, useState } from 'react'
import L from 'leaflet'
import { CircleMarker, Marker, Pane, Polyline, useMap, useMapEvents } from 'react-leaflet'
import JugnuMarker from './JugnuMarker'
import { pickSearch } from './pickSearch'
import { placeLabels } from './placeLabels'

const LABEL = { w: 98, h: 32 }
const STILL = { interactive: false, smoothFactor: 0.4 } // not clickable, and keep the curves
// From dim to bright. The dimmest is still easy to see on the dark map: a low score never hides a part.
const COLOURS = [[154, 98, 32], [204, 111, 0], [242, 169, 0], [249, 230, 168]]

// 0 to 1 for a score of 0 to 100. The power keeps small scores apart from each other.
const strength = (score) => (Math.min(Math.max(Number(score) || 0, 0), 100) / 100) ** 0.7

export function lightOf(score) {
  const s = strength(score)
  const at = Math.min(s * (COLOURS.length - 1), COLOURS.length - 1.001)
  const [low, high] = [COLOURS[Math.floor(at)], COLOURS[Math.floor(at) + 1]]
  const colour = `rgb(${low.map((c, i) => Math.round(c + (high[i] - c) * (at % 1)))})`
  return { colour, weight: 4 + 9 * s, strength: s }
}

export const roadBounds = (parts) => parts.flatMap((p) => p.line)

export function fitRoad(map, parts, options) {
  const small = map.getSize().x < 480
  if (parts.length) map.fitBounds(roadBounds(parts), { padding: small ? [30, 56] : [84, 46], maxZoom: 13, ...options })
}

// The parts of the road. A higher score is brighter and thicker.
export default function Road({ parts, searches, keyOpen }) {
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
  // If the whole road was on the screen, keep it there. A small change does not need a new zoom,
  // which would load every map tile again.
  useEffect(() => {
    const watch = new ResizeObserver(([{ contentRect: box }]) => {
      if (!box.width || !box.height) return // no room at all for a moment. Fitting the road now would lose it
      const whole = parts.length > 0 && map.getBounds().contains(roadBounds(parts))
      const before = map.getSize()
      map.invalidateSize()
      const now = map.getSize()
      const big = Math.abs(now.x - before.x) > 60 || Math.abs(now.y - before.y) > 60
      if (whole && (big || !map.getBounds().contains(roadBounds(parts)))) fitRoad(map, parts, { animate: false })
    })
    watch.observe(map.getContainer())
    return () => watch.disconnect()
  }, [map, road])

  const size = map.getSize()
  const small = size.x < 480 // phones hide the zoom buttons
  // One jugnu for each part with a search, in the middle of that part, so they never pile up.
  const wide = small ? 44 : 58
  const jugnus = parts.flatMap((p) => {
    const search = pickSearch(searches.filter((s) => s.part_number === p.number), ['approved', 'suggested', 'done'])
    return search ? [{ id: p.id, state: search.state, curve: p.curve, at: L.LineUtil.polylineCenter(p.curve, map.options.crs) }] : []
  })
  const taken = [
    { x: 0, y: 0, w: 64, h: small ? 104 : 184 }, // map buttons
    { x: size.x - 260, y: size.y - 24, w: 260, h: 24 }, // map credit
    keyOpen ? { x: size.x - 270, y: size.y - 194, w: 270, h: 194 } : { x: size.x - 124, y: size.y - 78, w: 124, h: 78 }, // map key
    ...jugnus.map(({ at }) => {
      const { x, y } = map.latLngToContainerPoint(at)
      return { x: x - wide / 2, y: y - wide / 2, w: wide, h: wide }
    }),
  ]
  const brightestFirst = [...parts].sort((a, b) => b.score - a.score)
  const dimFirst = [...brightestFirst].reverse()
  const equal = brightestFirst.length > 1 && brightestFirst[0].score - brightestFirst[1].score < 0.01 // then no part is the most likely
  const pixels = brightestFirst.map((p) => ({ id: p.id, points: p.curve.map((at) => map.latLngToContainerPoint(at)) }))
  const places = placeLabels(pixels, LABEL, size, taken)

  return (
    <>
      {/* Each layer has its own pane, so the moving light does not make the browser redraw the blurred glow. */}
      <Pane name="road-glow" style={{ zIndex: 390 }}>
        {dimFirst.map((p) => {
          const { colour, weight, strength: s } = lightOf(p.score)
          return (
            <Fragment key={p.id}>
              <Polyline positions={p.curve} {...STILL} className="part-shade" pathOptions={{ color: '#0a070d', weight: weight + 12, opacity: 0.75 }} />
              <Polyline positions={p.curve} {...STILL} className="part-wide" pathOptions={{ color: colour, weight: weight * 4, opacity: 0.12 + 0.88 * s }} />
              <Polyline positions={p.curve} {...STILL} className="part-near" pathOptions={{ color: colour, weight: weight * 1.7, opacity: 0.3 + 0.7 * s }} />
            </Fragment>
          )
        })}
      </Pane>
      {/* Dim parts first, so a bright part is on top where two parts meet. */}
      {dimFirst.map((p) => {
        const { colour, weight, strength: s } = lightOf(p.score)
        return (
          <Fragment key={p.id}>
            <Polyline positions={p.curve} {...STILL} className="part" pathOptions={{ color: colour, weight, opacity: 1 }} />
            {/* The hot middle of the light */}
            <Polyline positions={p.curve} {...STILL} pathOptions={{ color: '#fff3c9', weight: weight * 0.28, opacity: Math.min(1.4 * s, 1) }} />
          </Fragment>
        )
      })}
      {/* Light runs along the part to search: slowly while it waits, faster once a person approves. */}
      <Pane name="road-light" style={{ zIndex: 420 }}>
        {jugnus.filter((j) => j.state !== 'done').map((j) => (
          <Polyline key={`${j.id}-${j.state}`} positions={j.curve} {...STILL} className={`part-light ${j.state}`} pathOptions={{ color: '#ffffff', weight: 4.5, opacity: 0.95 }} />
        ))}
      </Pane>
      {/* A small ring where one part ends and the next begins */}
      <Pane name="road-joints" style={{ zIndex: 430 }}>
        {parts.slice(1).map((p) => (
          <CircleMarker key={p.id} center={p.line[0]} radius={3.5} interactive={false} pathOptions={{ color: '#f9e6a8', weight: 1.5, fillColor: '#0a070d', fillOpacity: 1 }} />
        ))}
      </Pane>
      {parts.map((p) => (
        <Marker
          key={p.id}
          position={map.containerPointToLatLng([places[p.id].x, places[p.id].y])}
          interactive={false}
          keyboard={false}
          icon={L.divIcon({
            className: `part-label ${p.id === brightestFirst[0].id && !equal ? 'top' : ''}`,
            // Only numbers go into this HTML.
            html: `Part ${Number(p.number)}, ${Math.round(Number(p.score))}%`,
            iconSize: [LABEL.w, LABEL.h],
          })}
        />
      ))}
      {jugnus.map((j) => <JugnuMarker key={j.id} state={j.state} at={j.at} size={wide} />)}
    </>
  )
}
