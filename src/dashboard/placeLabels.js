// Finds a free place for each road label, in pixels on the map.
// roads: [{ id, points: [{ x, y }] }], the most important first. It gets the first choice.
// taken: boxes the labels must not cover, such as the map buttons: [{ x, y, w, h }]
// Gives { id: { x, y } }, the middle of each label.
const STEP = 8 // pixels between two checked points on the road
const AWAY = 16 // space between the road and a label

export function placeLabels(roads, { w, h }, size, taken) {
  const inView = (p) => p.x >= 0 && p.y >= 0 && p.x <= size.x && p.y <= size.y
  const dots = new Map(roads.map((r) => [r.id, along(r.points)]))
  const allDots = [...dots.values()].flat().filter(inView)
  const boxes = [...taken]
  const places = {}

  for (const { id } of roads) {
    // When zoomed in, put the label next to the piece of road that is on the screen.
    const seen = dots.get(id).filter(inView)
    const line = seen.length ? seen : dots.get(id)
    let best = null
    for (const share of [0.5, 0.35, 0.65, 0.2, 0.8]) {
      const at = line[Math.floor((line.length - 1) * share)]
      for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0], [0.8, -1], [0.8, 1], [-0.8, -1], [-0.8, 1]]) {
        const x = at.x + dx * (w / 2 + AWAY)
        const y = at.y + dy * (h / 2 + AWAY)
        const box = { x: x - w / 2, y: y - h / 2, w, h }
        const outside = box.x < 4 || box.y < 4 || box.x + w > size.x - 4 || box.y + h > size.y - 4
        const cost =
          (outside ? 200 : 0) +
          100 * boxes.filter((b) => b.x < box.x + w + 6 && b.x + b.w > box.x - 6 && b.y < box.y + h + 6 && b.y + b.h > box.y - 6).length +
          allDots.filter((p) => p.x > box.x - 6 && p.x < box.x + w + 6 && p.y > box.y - 6 && p.y < box.y + h + 6).length
        if (!best || cost < best.cost) best = { cost, x, y, box }
      }
    }
    boxes.push(best.box)
    places[id] = { x: best.x, y: best.y }
  }
  return places
}

function along(points) {
  const out = [points[0]]
  points.slice(1).forEach((b, i) => {
    const a = points[i]
    const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / STEP))
    for (let s = 1; s <= steps; s++) out.push({ x: a.x + ((b.x - a.x) * s) / steps, y: a.y + ((b.y - a.y) * s) / steps })
  })
  return out
}
