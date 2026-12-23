// Moves map points apart until none are closer than `gap` pixels.
// Takes and returns [{ id, x, y }]. The same input always gives the same output,
// so jugnus do not jump around when the page redraws.
export function spread(points, gap) {
  const out = points.map((p) => ({ ...p }))
  for (let round = 0; round < 200; round++) {
    let moved = false
    for (let i = 0; i < out.length; i++) {
      for (let j = i + 1; j < out.length; j++) {
        const a = out[i]
        const b = out[j]
        let dx = b.x - a.x
        let dy = b.y - a.y
        let far = Math.hypot(dx, dy)
        if (far >= gap - 0.5) continue
        if (far < 0.01) {
          // Exactly the same place: pick a direction from the order in the list.
          dx = Math.cos(j)
          dy = Math.sin(j)
          far = 1
        }
        const push = (gap - Math.hypot(b.x - a.x, b.y - a.y)) / 2
        a.x -= (dx / far) * push
        a.y -= (dy / far) * push
        b.x += (dx / far) * push
        b.y += (dy / far) * push
        moved = true
      }
    }
    if (!moved) break
  }
  return out
}

// Picks the side of a jugnu where its name covers the fewest other jugnus
// and stays inside the map, away from the buttons in its top left corner.
// `size` is the map and `buttons` is that corner, all in pixels.
export function labelSide(spot, others, labelWidth, size, buttons) {
  const h = 50
  const boxes = {
    top: [spot.x - labelWidth / 2, spot.y - 36 - h],
    bottom: [spot.x - labelWidth / 2, spot.y + 36],
    right: [spot.x + 40, spot.y - h / 2],
    left: [spot.x - 40 - labelWidth, spot.y - h / 2],
  }
  const cost = ([x, y]) => {
    const covered = others.filter((o) => o.x + 26 > x && o.x - 26 < x + labelWidth && o.y + 26 > y && o.y - 26 < y + h).length
    const outside = (x < buttons.x && y < buttons.y) || x < 0 || y < 0 || x + labelWidth > size.x || y + h > size.y
    return covered + (outside ? 10 : 0)
  }
  return Object.keys(boxes).reduce((best, side) => (cost(boxes[side]) < cost(boxes[best]) ? side : best), 'top')
}
