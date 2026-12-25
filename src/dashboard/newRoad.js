// Finds the road of a new incident area, and cuts it into 5 parts. Everything comes from OpenStreetMap, with free servers.
// They get only points on the map or a place to search for, never anything about a report.
const ROUTES = ['https://router.project-osrm.org/route/v1/driving/', 'https://routing.openstreetmap.de/routed-car/route/v1/driving/']
const PHOTON = ['https://photon.komoot.io/reverse']
const NEAREST = ['https://nominatim.openstreetmap.org/reverse']
const SEARCH = ['https://nominatim.openstreetmap.org/search']
const PARTS = 5
const SHORTEST = 2 // km
const LONGEST = 200 // km. A drone search needs small parts
const MOST_POINTS = 45 // for one part. More only makes the map slow
const MOST_PLACES = 18
const NEAR_ROAD = 1.2 // km from the road to a village that families may name
const RANK = { city: 0, town: 0, village: 1, suburb: 2, hamlet: 2, locality: 3 }

// Show the message of this error as it is.
export class RoadProblem extends Error {}

// Free servers are sometimes busy, so try the next one.
async function ask(servers, end, { signal, seconds, ...options }) {
  for (const server of servers) {
    try {
      const answer = await fetch(server + end, { ...options, signal: AbortSignal.any([signal, AbortSignal.timeout(seconds * 1000)]) })
      if (answer.ok || answer.status === 400) return await answer.json() // 400: there is no such road
    } catch (error) {
      if (signal.aborted) throw error
    }
  }
  throw new RoadProblem('The map service did not answer. Check the connection and try again.')
}

// [{ name, at }] for the words that were typed. The nearest ones to the middle of the map come first.
export async function searchPlaces(words, [west, south, east, north], signal) {
  const query = new URLSearchParams({ q: words, format: 'jsonv2', countrycodes: 'pk', limit: 5, 'accept-language': 'en', viewbox: [west, north, east, south].join() })
  const rows = await ask(SEARCH, `?${query}`, { signal, seconds: 10 })
  return rows.map((r) => ({ name: r.display_name, at: [Number(r.lat), Number(r.lon)] }))
}

// The road through these points, in this order: { line, km, parts }
export async function findRoad(points, signal) {
  const route = points.map(([lat, lng]) => `${lng.toFixed(5)},${lat.toFixed(5)}`).join(';')
  const found = await ask(ROUTES, `${route}?overview=full&geometries=geojson&continue_straight=false`, { signal, seconds: 12 })
  if (found.code !== 'Ok') throw new RoadProblem('There is no road between these points. Press Undo and try another point.')
  const far = found.waypoints.findIndex((w) => w.distance > 1500)
  if (far >= 0) throw new RoadProblem(`Point ${far + 1} is not on a road. Press Undo, zoom in, and press on the road.`)
  return makeRoad(found.routes[0].geometry.coordinates.map(([lng, lat]) => [lat, lng]))
}

export function makeRoad(line) {
  const km = distances(line)
  const total = km.at(-1)
  if (total < SHORTEST) throw new RoadProblem(`This road is shorter than ${SHORTEST} km. Press a point further away.`)
  if (total > LONGEST) throw new RoadProblem(`This road is ${Math.round(total)} km long. Choose only the incident area, at most ${LONGEST} km.`)
  const parts = Array.from({ length: PARTS }, (_, i) => {
    const [from, to] = [(total * i) / PARTS, (total * (i + 1)) / PARTS]
    const inside = line.filter((_, k) => km[k] > from && km[k] < to)
    // Both parts get the same point where they meet, so the road has no gap.
    return { start_km: tenth(from), end_km: tenth(to), line: simple([pointAt(line, km, from), ...inside, pointAt(line, km, to)]).map(short) }
  })
  return { line, km: tenth(total), parts }
}

// The places that families may name: { start, end, between: [{ name, km }] }. start and end are null if nobody knows them.
export async function findPlaces({ line, km }, signal) {
  const nodes = await fromPhoton(line, km, signal)
  return choosePlaces(nodes.length ? nodes : await fromNominatim(line, km, signal), line, km)
}

// One question for every 10 km, one after the other, because it refuses many at once.
async function fromPhoton(line, length, signal) {
  const km = distances(line)
  const stops = Math.min(8, Math.ceil(length / 10))
  const nodes = []
  for (let i = 0; i < stops; i++) {
    const [lat, lon] = pointAt(line, km, (km.at(-1) * (i + 0.5)) / stops)
    const query = new URLSearchParams({ lat, lon, radius: Math.ceil(length / stops / 2) + 1, limit: 50, lang: 'en' })
    try {
      const found = await ask(PHOTON, `?${query}&layer=city&layer=district&layer=locality`, { signal, seconds: 5 })
      nodes.push(...found.features.map(({ geometry: g, properties: p }) => ({ lon: g.coordinates[0], lat: g.coordinates[1], tags: { place: p.osm_value, name: p.name } })))
    } catch (error) {
      if (signal.aborted) throw error
      if (!nodes.length) break // not working today
    }
  }
  return nodes
}

// Slower, one place at a time, but it nearly always works. It allows one question a second.
async function fromNominatim(line, length, signal) {
  const km = distances(line)
  const stops = Math.min(10, Math.max(4, Math.ceil(length / 4)))
  const nodes = []
  for (let i = 0; i < stops; i++) {
    const [lat, lon] = pointAt(line, km, (km.at(-1) * i) / (stops - 1))
    // 14 finds the nearest village. The two ends are better known by their town, which 12 finds.
    const query = new URLSearchParams({ lat, lon, format: 'jsonv2', zoom: i % (stops - 1) ? 14 : 12, 'accept-language': 'en' })
    const place = await ask(NEAREST, `?${query}`, { signal, seconds: 6 })
    if (place.category === 'place') nodes.push({ lat: Number(place.lat), lon: Number(place.lon), tags: { place: place.type, name: place.name } })
    await new Promise((done) => setTimeout(done, 1100))
  }
  return nodes
}

export function choosePlaces(nodes, line, length) {
  const km = distances(line)
  const all = nodes
    .filter(({ tags }) => tags.name && tags.place in RANK)
    .map(({ lat, lon, tags }) => {
      const at = nearest([lat, lon], line, km)
      return { name: tags.name.trim(), km: Math.min(tenth(at.km), length), away: at.away, rank: RANK[tags.place] }
    })
    .filter((p) => p.away <= NEAR_ROAD)
    .sort((a, b) => a.rank - b.rank || a.km - b.km)
  const close = Math.min(2, length / 10)
  const clean = ({ rank: _, away: __, ...place }) => place
  const first = all.find((p) => p.km <= close)
  const last = all.find((p) => p.km >= length - close)
  const start = first ? { ...clean(first), km: 0 } : null
  const end = last ? { ...clean(last), km: length } : null
  const between = []
  for (const place of all) {
    const others = [start, end, ...between].filter(Boolean)
    // Two villages at the same place on the road, or with the same name, only make it harder to choose.
    if (between.length < MOST_PLACES && !others.some((o) => Math.abs(o.km - place.km) < Math.min(1, length / 40) || same(o.name, place.name))) between.push(place)
  }
  return { start, end, between: between.sort((a, b) => a.km - b.km).map(clean) }
}

export const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase()

// MATHS

const tenth = (n) => Math.round(n * 10) / 10
const short = (point) => point.map((n) => Math.round(n * 1e5) / 1e5)
const rad = Math.PI / 180

// km between two points on the earth
function apart([aLat, aLng], [bLat, bLng]) {
  const h = Math.sin(((bLat - aLat) * rad) / 2) ** 2 + Math.cos(aLat * rad) * Math.cos(bLat * rad) * Math.sin(((bLng - aLng) * rad) / 2) ** 2
  return 2 * 6371 * Math.asin(Math.sqrt(h))
}

// How many km along the road each point of the line is
function distances(line) {
  const km = [0]
  for (let i = 1; i < line.length; i++) km.push(km[i - 1] + apart(line[i - 1], line[i]))
  return km
}

function pointAt(line, km, at) {
  const i = Math.max(1, km.findIndex((k) => k >= at - 1e-9))
  const share = (at - km[i - 1]) / (km[i] - km[i - 1] || 1)
  return [0, 1].map((k) => line[i - 1][k] + (line[i][k] - line[i - 1][k]) * share)
}

// The nearest point of the piece a-b: how far away it is (km), and how much of the piece comes before it (0 to 1)
function toPiece(p, a, b) {
  const wide = Math.cos(p[0] * rad)
  const flat = ([lat, lng]) => [(lat - p[0]) * 111.2, (lng - p[1]) * 111.2 * wide]
  const [[ax, ay], [bx, by]] = [flat(a), flat(b)]
  const [dx, dy] = [bx - ax, by - ay]
  const share = Math.min(1, Math.max(0, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1)))
  return { away: Math.hypot(ax + dx * share, ay + dy * share), share }
}

function nearest(point, line, km) {
  let best = { away: Infinity, km: 0 }
  for (let i = 1; i < line.length; i++) {
    const { away, share } = toPiece(point, line[i - 1], line[i])
    if (away < best.away) best = { away, km: km[i - 1] + (km[i] - km[i - 1]) * share }
  }
  return best
}

// Fewer points, but the same road (Douglas-Peucker). It starts with 20 m of error and allows more only for a long road.
function simple(line) {
  for (let error = 0.02; ; error *= 1.5) {
    const kept = keep(line, error)
    if (kept.length <= MOST_POINTS) return kept
  }
}

function keep(line, error) {
  if (line.length < 3) return line
  let [far, at] = [0, 0]
  for (let i = 1; i < line.length - 1; i++) {
    const { away } = toPiece(line[i], line[0], line.at(-1))
    if (away > far) [far, at] = [away, i]
  }
  if (far <= error) return [line[0], line.at(-1)]
  return [...keep(line.slice(0, at + 1), error).slice(0, -1), ...keep(line.slice(at), error)]
}
