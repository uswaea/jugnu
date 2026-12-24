// Turns the corners of a line into curves (a Catmull-Rom spline).
// Every point of the real road stays on the line, so the road does not move.
const BETWEEN = 8 // extra points for each piece

export function smooth(line) {
  if (line.length < 3) return line
  const out = [line[0]]
  for (let i = 0; i < line.length - 1; i++) {
    const [a, b, c, d] = [line[i - 1] || line[i], line[i], line[i + 1], line[i + 2] || line[i + 1]]
    for (let step = 1; step <= BETWEEN; step++) {
      const t = step / BETWEEN
      out.push([0, 1].map((k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3)))
    }
  }
  return out
}
