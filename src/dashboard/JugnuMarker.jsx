import { useMemo } from 'react'
import L from 'leaflet'
import { Marker } from 'react-leaflet'

// A jugnu is a drone search. It only flies after a person has approved it.
const LIGHTS = { suggested: 'waiting', approved: 'flying', done: 'done' }

// A firefly drawn as a drone: four wings around one light. The map needs it as text.
// Never put anything typed by a person in here.
const DRAWING = `
  <svg viewBox="0 0 64 64" aria-hidden="true">
    <circle class="pulse" cx="32" cy="32" r="29" />
    <circle class="ring" cx="32" cy="32" r="29" />
    <g class="wings">
      <ellipse cx="15.5" cy="18" rx="12" ry="4.2" transform="rotate(40 15.5 18)" />
      <ellipse cx="48.5" cy="18" rx="12" ry="4.2" transform="rotate(-40 48.5 18)" />
      <ellipse cx="15.5" cy="46" rx="12" ry="4.2" transform="rotate(-40 15.5 46)" />
      <ellipse cx="48.5" cy="46" rx="12" ry="4.2" transform="rotate(40 48.5 46)" />
    </g>
    <circle class="body" cx="32" cy="32" r="12" />
    <circle class="light" cx="32" cy="32" r="6.5" />
  </svg>`

// The jugnu on its own, for use outside the map.
export const Jugnu = ({ state }) => <span className={`jugnu ${LIGHTS[state]}`} dangerouslySetInnerHTML={{ __html: DRAWING }} />

export default function JugnuMarker({ state, at, size }) {
  // Keep the same icon between redraws, or its animation would restart each time.
  const icon = useMemo(
    () => L.divIcon({ className: '', html: `<span class="jugnu on-map ${LIGHTS[state]}">${DRAWING}</span>`, iconSize: [size, size] }),
    [state, size],
  )
  return <Marker position={at} icon={icon} interactive={false} keyboard={false} zIndexOffset={1000} />
}
