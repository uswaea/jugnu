import { useEffect, useRef } from 'react'
import { contours } from '../public/terrain'

// The login's night scene (src/public/Night.jsx), made calm enough to work in front of all day.
// The light stays behind the map and the drone video: there, bright means "more likely here" and a glowing dot is a drone.
// The map is drawn once. After that the browser only slides finished layers around, and nothing runs while the mouse is still.
const GOLD = '242, 169, 0'
const CREAM = '249, 230, 168'
const REACH = 320 // how far the light uncovers the map, in pixels. The same as .lamp in dashboard.css
const EDGE = 260 // how far away a card's edge still catches the light
const HOME = { x: 0.42, y: 0.16 } // where the light rests when there is no mouse

const OPEN = '.dash, .top, .stage, .stage-head, .stage-title, .side, .rail' // the empty places, without words or buttons

// Fireflies: where they start, in % of the screen. They sit in the gaps between the cards, away from names, icons and the missing count.
const FLIES = [[39, 16], [46, 20], [53, 14], [73, 32], [73, 66], [98, 24], [98, 52], [98, 86], [20, 82], [43, 83], [64, 82], [14, 97], [34, 98], [56, 97], [80, 98], [91, 97]].map(([left, top], i) => ({
  '--left': `${left}%`,
  '--top': `${top}%`,
  '--dx': `${((i * 29) % 80) - 40}px`,
  '--dy': `${((i * 17) % 40) - 20}px`,
  '--size': `${14 + ((i * 7) % 12)}px`,
  '--time': `${16 + ((i * 5) % 13)}s`,
}))

export default function Backdrop() {
  const mapRef = useRef(null)
  const litRef = useRef(null) // the same map in bright lines
  const lampRef = useRef(null)
  const glowRef = useRef(null)

  useEffect(() => {
    const map = mapRef.current, lit = litRef.current, lamp = lampRef.current, glow = glowRef.current
    const page = map.closest('.dash')
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5)

    let w = 0, h = 0, at = null, aim = null, last = 0, frame = 0, timer = 0

    const drawMap = (canvas, thin, strong, lines) => {
      canvas.width = w * dpr
      canvas.height = h * dpr
      canvas.style.width = `${w}px`
      canvas.style.height = `${h}px`
      const c = canvas.getContext('2d')
      c.scale(dpr, dpr)
      c.strokeStyle = thin
      c.stroke(lines.thin)
      c.strokeStyle = strong
      c.stroke(lines.strong)
    }

    const draw = () => {
      lamp.style.transform = glow.style.transform = `translate(${at.x}px, ${at.y}px)`
      // The bright map moves the other way, so it stays in place under the round light.
      lit.style.transform = `translate(${REACH - at.x}px, ${REACH - at.y}px)`
      for (const card of page.querySelectorAll('.frame, .search, .side-body')) {
        const box = card.getBoundingClientRect()
        const near = at.x > box.left - EDGE && at.x < box.right + EDGE && at.y > box.top - EDGE && at.y < box.bottom + EDGE
        card.style.setProperty('--light-x', near ? `${Math.round(at.x - box.left)}px` : '-999px')
        card.style.setProperty('--light-y', near ? `${Math.round(at.y - box.top)}px` : '-999px')
      }
    }

    const step = (now) => {
      const goal = aim || { x: w * HOME.x, y: h * HOME.y }
      const ease = still ? 1 : 1 - Math.exp(-Math.min(0.05, (now - last) / 1000) * (aim ? 14 : 3))
      last = now
      const dx = goal.x - at.x, dy = goal.y - at.y
      const there = Math.hypot(dx, dy) < 0.5
      at = there ? goal : { x: at.x + dx * ease, y: at.y + dy * ease }
      draw()
      frame = there ? 0 : requestAnimationFrame(step)
    }
    const go = () => {
      if (frame) return
      last = performance.now()
      frame = requestAnimationFrame(step)
    }

    const setUp = () => {
      w = window.innerWidth
      h = window.innerHeight
      const lines = contours(w, h)
      drawMap(map, 'rgba(244, 241, 246, .05)', 'rgba(244, 241, 246, .1)', lines)
      drawMap(lit, `rgba(${GOLD}, .5)`, `rgba(${CREAM}, .8)`, lines)
      at ||= { x: w * HOME.x, y: h * HOME.y }
      draw()
      go()
    }

    // Only for a mouse or a pen. On a phone a finger covers its own light, and scrolls the page.
    const follow = (e) => {
      if (e.pointerType === 'touch') return
      aim = { x: e.clientX, y: e.clientY }
      page.classList.add('lit')
      page.classList.toggle('open', e.target.matches?.(OPEN) ?? false) // the small bright dot never sits on a word
      go()
    }
    const leave = () => {
      aim = null
      page.classList.remove('lit')
      go()
    }
    // Phones change the height a little while scrolling. The map is already drawn for that.
    const resize = () => {
      clearTimeout(timer)
      timer = setTimeout(() => {
        if (window.innerWidth !== w || window.innerHeight > h) setUp()
      }, 150)
    }

    setUp()
    window.addEventListener('pointermove', follow, { passive: true })
    document.documentElement.addEventListener('mouseleave', leave)
    window.addEventListener('resize', resize)
    return () => {
      cancelAnimationFrame(frame)
      clearTimeout(timer)
      window.removeEventListener('pointermove', follow)
      document.documentElement.removeEventListener('mouseleave', leave)
      window.removeEventListener('resize', resize)
    }
  }, [])

  return (
    <>
      <div className="night" aria-hidden="true">
        <canvas ref={mapRef} />
        {FLIES.map((fly, i) => <i key={i} className="fly" style={fly} />)}
        <div ref={lampRef} className="lamp"><div><canvas ref={litRef} /></div><i /></div>
      </div>
      <i ref={glowRef} className="glow" aria-hidden="true" />
    </>
  )
}
