// Draws the height lines of a made-up mountain area, like a hiking map.
const hash = (x, y) => {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453
  return n - Math.floor(n)
}
const smooth = (t) => t * t * (3 - 2 * t)
function noise(x, y) {
  const x0 = Math.floor(x), y0 = Math.floor(y)
  const u = smooth(x - x0), v = smooth(y - y0)
  const top = hash(x0, y0) * (1 - u) + hash(x0 + 1, y0) * u
  const low = hash(x0, y0 + 1) * (1 - u) + hash(x0 + 1, y0 + 1) * u
  return top * (1 - v) + low * v
}
const height = (x, y) => noise(x / 300 + 7, y / 300 + 3) + 0.4 * noise(x / 130, y / 130) + 0.12 * noise(x / 55, y / 55)

const CELL = 10
const LEVELS = 20

// Gives two paths: thin lines, and every fifth line, which maps draw stronger.
export function contours(width, height_) {
  const cols = Math.ceil(width / CELL) + 1, rows = Math.ceil(height_ / CELL) + 1
  const h = new Float32Array(cols * rows)
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) h[r * cols + c] = height(c * CELL, r * CELL)

  const thin = new Path2D(), strong = new Path2D()
  for (let l = 1; l < LEVELS; l++) {
    const level = (l / LEVELS) * 1.52
    const path = l % 5 === 0 ? strong : thin
    for (let r = 0; r < rows - 1; r++) {
      for (let c = 0; c < cols - 1; c++) {
        const corners = [[c, r], [c + 1, r], [c + 1, r + 1], [c, r + 1]]
        const cuts = []
        for (let i = 0; i < 4; i++) {
          const [ax, ay] = corners[i], [bx, by] = corners[(i + 1) % 4]
          const a = h[ay * cols + ax], b = h[by * cols + bx]
          if (a > level === b > level) continue
          const t = (level - a) / (b - a)
          cuts.push([(ax + (bx - ax) * t) * CELL, (ay + (by - ay) * t) * CELL])
        }
        for (let i = 0; i + 1 < cuts.length; i += 2) {
          path.moveTo(...cuts[i])
          path.lineTo(...cuts[i + 1])
        }
      }
    }
  }
  return { thin, strong }
}
