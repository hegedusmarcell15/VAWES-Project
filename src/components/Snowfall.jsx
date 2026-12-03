import { useEffect, useRef } from 'react'

// Lightweight canvas snowfall. Non-interactive, paused when the tab is hidden,
// and skipped entirely for people who prefer reduced motion.
export default function Snowfall() {
  const canvasRef = useRef(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return undefined
    const ctx = canvas.getContext('2d')
    if (!ctx) return undefined

    let width = 0
    let height = 0
    let frame = 0
    let last = 0
    const flakes = []

    const spawn = (anywhere) => ({
      x: Math.random() * width,
      y: anywhere ? Math.random() * height : -8,
      r: Math.random() * 2.2 + 0.8,
      speed: Math.random() * 30 + 22,
      phase: Math.random() * Math.PI * 2,
      sway: Math.random() * 16 + 6,
      alpha: Math.random() * 0.45 + 0.4,
    })

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      width = window.innerWidth
      height = window.innerHeight
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      const target = Math.round(Math.min(130, Math.max(45, width / 13)))
      while (flakes.length < target) flakes.push(spawn(true))
      flakes.length = target
    }

    const draw = (time) => {
      frame = window.requestAnimationFrame(draw)
      const dt = Math.min(0.05, (time - last) / 1000 || 0)
      last = time
      ctx.clearRect(0, 0, width, height)
      for (const flake of flakes) {
        flake.y += flake.speed * dt * (0.55 + flake.r / 3)
        flake.phase += dt * 0.9
        if (flake.y > height + 8) Object.assign(flake, spawn(false))
        ctx.beginPath()
        ctx.arc(flake.x + Math.sin(flake.phase) * flake.sway, flake.y, flake.r, 0, Math.PI * 2)
        ctx.fillStyle = `rgba(255,255,255,${flake.alpha})`
        ctx.fill()
      }
    }

    const onVisibility = () => {
      window.cancelAnimationFrame(frame)
      if (!document.hidden) {
        last = performance.now()
        frame = window.requestAnimationFrame(draw)
      }
    }

    resize()
    frame = window.requestAnimationFrame(draw)
    window.addEventListener('resize', resize)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      window.cancelAnimationFrame(frame)
      window.removeEventListener('resize', resize)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [])

  return <canvas ref={canvasRef} className="xmas-snow" aria-hidden="true" />
}
