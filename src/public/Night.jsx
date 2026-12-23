import { useEffect, useRef } from 'react'
import { contours } from './terrain'

// The background of every public page: a dark map, fireflies, and one light that uncovers the map.
// The light follows the mouse or a finger. When nobody touches the screen it drifts by itself.
// It is only decoration: it never catches clicks, and it holds still for people who turn motion off.
const GOLD = '242, 169, 0'
const CREAM = '249, 230, 168'
const REST_AFTER = 30000 // phones stop drawing after this many ms without a touch, to save battery

function glowDot() {
  const dot = document.createElement('canvas')
  dot.width = dot.height = 64
  const g = dot.getContext('2d')
  const fade = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  fade.addColorStop(0, `rgba(${CREAM}, 1)`)
  fade.addColorStop(0.1, `rgba(${GOLD}, .9)`)
  fade.addColorStop(0.35, `rgba(${GOLD}, .22)`)
  fade.addColorStop(1, `rgba(${GOLD}, 0)`)
  g.fillStyle = fade
  g.fillRect(0, 0, 64, 64)
  return dot
}

export default function Night() {
  const mapRef = useRef(null)
  const liveRef = useRef(null)
  const lightRef = useRef(null)

  useEffect(() => {
    const map = mapRef.current, live = liveRef.current, light = lightRef.current
    const page = live.closest('.jugnu-page')
    const ctx = live.getContext('2d')
    const lit = document.createElement('canvas') // the same map in bright lines
    const spot = document.createElement('canvas') // the round piece of it under the light
    const spotCtx = spot.getContext('2d')
    const dot = glowDot()
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const phone = window.matchMedia('(pointer: coarse)').matches
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5)

    let w = 0, h = 0, reach = 0
    let flies = []
    let at = null // where the light is
    let aim = null // where the pointer is, or null when the light drifts
    let lastTouch = performance.now()
    let last = 0, frame = 0, resizeTimer = 0, letGo = 0

    const drawMap = (canvas, thin, strong, lines) => {
      canvas.width = w * dpr
      canvas.height = h * dpr
      const c = canvas.getContext('2d')
      c.scale(dpr, dpr)
      c.lineWidth = 1
      c.strokeStyle = thin
      c.stroke(lines.thin)
      c.strokeStyle = strong
      c.stroke(lines.strong)
    }

    const setUp = () => {
      w = window.innerWidth
      h = window.innerHeight
      reach = Math.min(320, Math.max(w, h) * 0.3)
      const lines = contours(w, h)
      drawMap(map, 'rgba(244, 241, 246, .045)', 'rgba(244, 241, 246, .085)', lines)
      drawMap(lit, `rgba(${GOLD}, .5)`, `rgba(${CREAM}, .85)`, lines)
      live.width = w * dpr
      live.height = h * dpr
      spot.width = spot.height = Math.round(reach * 2 * dpr)
      flies = Array.from({ length: Math.min(34, Math.round((w * h) / 26000)) }, () => ({
        x: Math.random() * w, y: Math.random() * h,
        turn: Math.random() * 6.28, speed: 7 + Math.random() * 11,
        size: 12 + Math.random() * 20, blink: Math.random() * 6.28, pace: 0.5 + Math.random() * 0.7,
      }))
      at ||= { x: w * 0.3, y: h * 0.4 }
    }

    const draw = (now, dt) => {
      const goal = aim || { x: w * (0.5 + 0.38 * Math.sin(now / 9000)), y: h * (0.5 + 0.36 * Math.sin(now / 6500 + 1)) }
      const ease = still ? 1 : 1 - Math.exp(-dt * (aim ? 9 : 1.2))
      at.x += (goal.x - at.x) * ease
      at.y += (goal.y - at.y) * ease

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, w, h)

      // Cut a soft circle out of the bright map
      const size = spot.width, half = size / 2
      spotCtx.globalCompositeOperation = 'copy'
      spotCtx.drawImage(lit, half - at.x * dpr, half - at.y * dpr)
      spotCtx.globalCompositeOperation = 'destination-in'
      const hole = spotCtx.createRadialGradient(half, half, 0, half, half, half)
      hole.addColorStop(0, 'rgba(0, 0, 0, .85)')
      hole.addColorStop(0.5, 'rgba(0, 0, 0, .35)')
      hole.addColorStop(1, 'rgba(0, 0, 0, 0)')
      spotCtx.fillStyle = hole
      spotCtx.fillRect(0, 0, size, size)
      ctx.globalAlpha = 1
      ctx.drawImage(spot, at.x - reach, at.y - reach, reach * 2, reach * 2)
      const haze = ctx.createRadialGradient(at.x, at.y, 0, at.x, at.y, reach)
      haze.addColorStop(0, `rgba(${GOLD}, .13)`)
      haze.addColorStop(1, `rgba(${GOLD}, 0)`)
      ctx.fillStyle = haze
      ctx.fillRect(at.x - reach, at.y - reach, reach * 2, reach * 2)

      for (const f of flies) {
        const dx = at.x - f.x, dy = at.y - f.y
        const near = Math.max(0, 1 - Math.hypot(dx, dy) / (reach * 1.1))
        if (!still) {
          f.turn += (Math.random() - 0.5) * dt * 3
          // Close to the light they come a little nearer, but never crowd it.
          const pull = near > 0 && near < 0.75 ? near * 0.12 : 0
          f.x = (f.x + (Math.cos(f.turn) * f.speed + dx * pull) * dt + w + 40) % (w + 40)
          f.y = (f.y + (Math.sin(f.turn) * f.speed + dy * pull) * dt + h + 40) % (h + 40)
        }
        const blink = still ? 0.6 : 0.5 + 0.5 * Math.sin((now / 1000) * f.pace + f.blink)
        ctx.globalAlpha = Math.min(1, 0.1 + 0.45 * blink + 0.5 * near)
        const s = f.size * (1 + near * 0.6)
        ctx.drawImage(dot, f.x - s / 2, f.y - s / 2, s, s)
      }

      light.style.transform = `translate(${at.x}px, ${at.y}px)`
      light.style.opacity = aim ? 1 : 0
      page.style.setProperty('--x', `${at.x.toFixed(1)}px`)
      page.style.setProperty('--y', `${at.y.toFixed(1)}px`)
      page.style.setProperty('--lean-x', ((at.x / w) * 2 - 1).toFixed(3))
      page.style.setProperty('--lean-y', ((at.y / h) * 2 - 1).toFixed(3))
    }

    const loop = (now) => {
      frame = 0
      if (phone && now - lastTouch > REST_AFTER) return
      frame = requestAnimationFrame(loop)
      if (phone && now - last < 30) return
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      draw(now, dt)
    }
    const wake = () => {
      lastTouch = performance.now()
      if (still) draw(0, 0)
      else if (!frame) frame = requestAnimationFrame(loop)
    }

    const follow = (e) => {
      clearTimeout(letGo)
      aim = { x: e.clientX, y: e.clientY }
      wake()
    }
    const release = (e) => {
      if (e.pointerType === 'mouse') return
      clearTimeout(letGo)
      letGo = setTimeout(() => { aim = null }, 1200)
    }
    const leave = () => { aim = null }
    const resize = () => {
      clearTimeout(resizeTimer)
      resizeTimer = setTimeout(() => { setUp(); wake() }, 150)
    }

    setUp()
    wake()
    window.addEventListener('pointermove', follow, { passive: true })
    window.addEventListener('pointerdown', follow, { passive: true })
    window.addEventListener('pointerup', release)
    window.addEventListener('pointercancel', release)
    document.documentElement.addEventListener('mouseleave', leave)
    window.addEventListener('resize', resize)
    return () => {
      cancelAnimationFrame(frame)
      clearTimeout(resizeTimer)
      clearTimeout(letGo)
      window.removeEventListener('pointermove', follow)
      window.removeEventListener('pointerdown', follow)
      window.removeEventListener('pointerup', release)
      window.removeEventListener('pointercancel', release)
      document.documentElement.removeEventListener('mouseleave', leave)
      window.removeEventListener('resize', resize)
    }
  }, [])

  return (
    <div className="night" aria-hidden="true">
      <canvas ref={mapRef} />
      <canvas ref={liveRef} />
      <i ref={lightRef} className="light" />
    </div>
  )
}
