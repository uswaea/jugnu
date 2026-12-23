import { useEffect, useMemo, useRef } from 'react'
import L from 'leaflet'
import { CircleMarker, Marker, Polyline, Tooltip } from 'react-leaflet'

// What a jugnu's light means. It only flies after a person has approved a drone.
export const LIGHTS = {
  waiting: 'Waiting for approval',
  flying: 'Drone approved',
  team: 'Team only, no drone',
  done: 'Finished',
}

export function lightOf(r) {
  if (r.status === 'done') return 'done'
  if (r.status !== 'assigned') return 'waiting'
  return r.decision === 'team' ? 'team' : 'flying'
}

// A firefly drawn as a drone: four wings around one light.
export const jugnuSvg = (text = '') => `
  <svg viewBox="0 0 64 64" aria-hidden="true">
    <circle class="ring" cx="32" cy="32" r="29" />
    <g class="wings">
      <ellipse cx="15.5" cy="18" rx="12" ry="4.2" transform="rotate(40 15.5 18)" />
      <ellipse cx="48.5" cy="18" rx="12" ry="4.2" transform="rotate(-40 48.5 18)" />
      <ellipse cx="15.5" cy="46" rx="12" ry="4.2" transform="rotate(-40 15.5 46)" />
      <ellipse cx="48.5" cy="46" rx="12" ry="4.2" transform="rotate(40 48.5 46)" />
    </g>
    <circle class="body" cx="32" cy="32" r="13" />
    <text x="32" y="37.2" text-anchor="middle">${text}</text>
  </svg>`

const NAME_AT = { top: [0, -30], bottom: [0, 30], right: [34, 0], left: [-34, 0] }

export default function JugnuMarker({ report: r, at, moved, active, nameSide, onSelect }) {
  const light = lightOf(r)
  const count = Number(r.people_reported) || '?'
  const marker = useRef(null)
  // Keep the same icon between redraws, or its animation would restart each time.
  // Only numbers go into this HTML. Text typed by the public goes through Tooltip.
  const icon = useMemo(
    () =>
      L.divIcon({
        className: '',
        html: `<div class="jugnu ${light} ${active ? 'active' : ''}" style="--delay:-${(Number(r.id.slice(2)) * 0.7) % 4}s">${jugnuSvg(count)}</div>`,
        iconSize: [56, 56],
        iconAnchor: [28, 28],
      }),
    [light, count, active, r.id],
  )
  const real = [r.lat, r.lng]
  const name = r.place || r.id

  // Screen readers would otherwise only hear a number.
  useEffect(() => {
    marker.current?.getElement()?.setAttribute('aria-label', `${name}, ${count} reported. ${LIGHTS[light]}.`)
  }, [icon, name, count, light])

  return (
    <>
      {moved && (
        <>
          <Polyline positions={[real, at]} interactive={false} pathOptions={{ color: '#F9E6A8', weight: 1, opacity: 0.8, dashArray: '2 4' }} />
          <CircleMarker center={real} radius={3} interactive={false} pathOptions={{ stroke: false, fillColor: '#F9E6A8', fillOpacity: 1 }} />
        </>
      )}
      <Marker
        ref={marker}
        position={at}
        icon={icon}
        zIndexOffset={active ? 1000 : 0}
        eventHandlers={{ click: () => onSelect(r.id) }}
      >
        <Tooltip key={`${active}${nameSide}`} permanent={active} direction={nameSide} offset={NAME_AT[nameSide]} className="jugnu-name">
          <strong>{name}</strong>
          <span>{LIGHTS[light]}</span>
        </Tooltip>
      </Marker>
    </>
  )
}
