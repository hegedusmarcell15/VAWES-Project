import { useEffect, useRef } from 'react'

const TAU = Math.PI * 2

function readPalette(element) {
  const style = getComputedStyle(element)
  const read = (name, fallback) => style.getPropertyValue(name).trim() || fallback
  return {
    cyan: read('--cyan', '#2dd4ff'),
    violet: read('--violet', '#7c5cff'),
    pink: read('--pink', '#ff4fd8'),
  }
}

function toRgba(color, alpha) {
  const hex = color.replace('#', '')
  if (!/^[0-9a-f]{6}$/i.test(hex)) return color
  const value = Number.parseInt(hex, 16)
  return `rgba(${(value >> 16) & 255}, ${(value >> 8) & 255}, ${value & 255}, ${alpha})`
}

/**
 * A decorative liquid ribbon that flows behind the player while music is playing.
 * It is intentionally drawn from smooth harmonics rather than audio analysis so it
 * stays fluid on every browser and never tugs on the media element.
 */
export default function SoundWave({ playing }) {
  const canvasRef = useRef(null)
  const playingRef = useRef(playing)
  const paintRef = useRef(null)
  const startRef = useRef(null)
  playingRef.current = playing

  useEffect(() => {
    const canvas = canvasRef.current
    const context = canvas?.getContext('2d')
    if (!canvas || !context) return undefined

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
    let reduced = motionQuery.matches
    let palette = readPalette(canvas)
    let width = 0
    let height = 0
    let level = playingRef.current ? 1 : 0.16
    let phase = 0
    let frame = 0
    let lastTime = 0
    let running = false

    const paint = (delta, animate) => {
      if (!width || !height) return

      if (reduced) {
        level = playingRef.current ? 0.85 : 0.16
      } else if (animate) {
        const target = playingRef.current ? 1 : 0
        level += (target - level) * Math.min(1, delta * 0.006)
        phase += delta * 0.0011 * (0.3 + level)
      }

      context.clearRect(0, 0, width, height)
      const center = height * 0.62
      const amplitude = height * 0.3

      context.save()
      context.globalCompositeOperation = 'lighter'

      if (level > 0.02) {
        const glow = context.createRadialGradient(
          width / 2,
          center,
          0,
          width / 2,
          center,
          Math.max(width * 0.34, 120),
        )
        glow.addColorStop(0, toRgba(palette.cyan, 0.1 * level))
        glow.addColorStop(0.55, toRgba(palette.violet, 0.05 * level))
        glow.addColorStop(1, 'rgba(0,0,0,0)')
        context.fillStyle = glow
        context.fillRect(0, 0, width, height)
      }

      const layers = [
        { color: palette.violet, amp: 0.62, freq: 1.55, speed: 0.9, offset: 0.4, alpha: 0.3, line: 1.2 },
        { color: palette.cyan, amp: 1, freq: 1.05, speed: 1.25, offset: 2.2, alpha: 0.55, line: 1.7 },
        { color: palette.pink, amp: 0.42, freq: 2.35, speed: 0.72, offset: 4.1, alpha: 0.24, line: 1.1 },
      ]

      layers.forEach((layer, layerIndex) => {
        const points = []
        for (let x = 0; x <= width + 8; x += 8) {
          const nx = Math.min(1, x / width)
          const envelope = Math.pow(Math.sin(Math.PI * nx), 1.4)
          const primary = Math.sin(nx * TAU * layer.freq + phase * layer.speed + layer.offset)
          const harmonic = Math.sin(
            nx * TAU * layer.freq * 2.3 - phase * layer.speed * 1.6 + layer.offset * 1.7,
          ) * 0.3
          const drift = Math.sin(
            nx * TAU * layer.freq * 0.55 + phase * layer.speed * 0.4,
          ) * 0.18
          const y = center + (primary + harmonic + drift) * amplitude * layer.amp * envelope * level
          points.push([x, y])
        }

        if (layerIndex === 1) {
          const body = context.createLinearGradient(0, center - amplitude, 0, center + amplitude)
          body.addColorStop(0, toRgba(layer.color, 0))
          body.addColorStop(0.5, toRgba(layer.color, 0.16 * (0.3 + level * 0.7)))
          body.addColorStop(1, toRgba(layer.color, 0))
          context.beginPath()
          context.moveTo(0, center)
          for (const [x, y] of points) context.lineTo(x, y)
          context.lineTo(width, center)
          context.closePath()
          context.fillStyle = body
          context.fill()
        }

        // A wide faint line under a thin bright one looks like a glow and is much cheaper than shadowBlur.
        context.beginPath()
        points.forEach(([x, y]) => context.lineTo(x, y))
        context.strokeStyle = layer.color
        context.lineJoin = 'round'
        const alpha = layer.alpha * (0.35 + level * 0.65)
        context.globalAlpha = alpha * 0.25
        context.lineWidth = layer.line * 5
        context.stroke()
        context.globalAlpha = alpha
        context.lineWidth = layer.line
        context.stroke()
      })

      context.restore()
    }

    paintRef.current = () => paint(0, false)

    const resize = () => {
      const rect = canvas.getBoundingClientRect()
      if (!rect.width || !rect.height) {
        // Hidden (the phone layout has no wave), so there is nothing to draw.
        width = 0
        stop()
        return
      }
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      width = rect.width
      height = rect.height
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      context.setTransform(dpr, 0, 0, dpr, 0, 0)
      palette = readPalette(canvas)
      paint(0, false)
    }

    const tick = (time) => {
      if (!running) return
      // 30 frames a second is plenty for a slow wave.
      if (time - lastTime < 30) {
        frame = window.requestAnimationFrame(tick)
        return
      }
      const delta = lastTime ? Math.min(64, time - lastTime) : 16
      lastTime = time
      paint(delta, true)
      // Once a paused track has settled flat there is nothing left to animate.
      if (!playingRef.current && level < 0.005) {
        stop()
        return
      }
      frame = window.requestAnimationFrame(tick)
    }

    const start = () => {
      if (running || reduced || !width || document.hidden) return
      running = true
      lastTime = 0
      frame = window.requestAnimationFrame(tick)
    }

    const stop = () => {
      running = false
      window.cancelAnimationFrame(frame)
    }

    startRef.current = start

    const handleVisibility = () => {
      if (document.hidden) {
        stop()
      } else {
        resize()
        start()
      }
    }

    const handleMotion = () => {
      reduced = motionQuery.matches
      if (reduced) {
        stop()
        paint(0, false)
      } else {
        start()
      }
    }

    const resizeObserver = new ResizeObserver(() => {
      resize()
      start()
    })
    resizeObserver.observe(canvas)

    const themeObserver = new MutationObserver(() => {
      palette = readPalette(canvas)
      paint(0, false)
    })
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['style', 'data-theme'],
    })

    document.addEventListener('visibilitychange', handleVisibility)
    motionQuery.addEventListener?.('change', handleMotion)

    resize()
    start()

    return () => {
      stop()
      resizeObserver.disconnect()
      themeObserver.disconnect()
      document.removeEventListener('visibilitychange', handleVisibility)
      motionQuery.removeEventListener?.('change', handleMotion)
      paintRef.current = null
      startRef.current = null
    }
  }, [])

  useEffect(() => {
    paintRef.current?.()
    if (playing) startRef.current?.()
  }, [playing])

  return (
    <div className="player-wave" aria-hidden="true">
      <canvas ref={canvasRef} />
    </div>
  )
}
