import { useEffect } from 'react'
import { DRAW } from './canvas/index.js'
import { onFrame, signal } from '../player/musicLevel.js'

const FALLBACK = { accent: [124, 92, 255], cyan: [45, 212, 255], pink: [255, 79, 216], green: [88, 255, 194] }
const STILL_AT = 2

let probe = null
/** Turns any CSS colour into [r, g, b] by letting a canvas parse it. */
function parseColor(value, fallback) {
  if (!value) return fallback
  probe ??= document.createElement('canvas').getContext('2d')
  probe.fillStyle = '#000'
  probe.fillStyle = value
  const parsed = probe.fillStyle
  if (parsed.startsWith('#')) {
    const n = parseInt(parsed.slice(1), 16)
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
  }
  const parts = parsed.match(/[\d.]+/g)
  return parts ? parts.slice(0, 3).map(Number) : fallback
}

function readColors(canvas, env) {
  const css = getComputedStyle(canvas)
  env.accent = parseColor(css.getPropertyValue('--c').trim() || css.getPropertyValue('--pf-accent').trim(), FALLBACK.accent)
  env.cyan = FALLBACK.cyan
  env.pink = FALLBACK.pink
  env.green = FALLBACK.green
  env.light = document.documentElement.dataset.themeTone === 'light'
}

const reducedMotion = () => Boolean(globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches)

/**
 * Runs the canvas draw `drawId` on the canvas in `ref`. The canvas follows its CSS size (at most
 * 2x device pixels), animates from the shared music loop while it is on screen, and with `still`
 * (or reduced motion) draws one frame. `colorKey` repaints when the accent changes; `shape` is the
 * avatar shape id, for draws that follow the outline. `maxDpr` caps the pixel density (page-sized
 * canvases use 1). Draws also get `env.light` on light theme tones.
 */
export function useProfileCanvas(ref, drawId, { still = false, colorKey = '', shape = 'circle', maxDpr = 2 } = {}) {
  useEffect(() => {
    const canvas = ref.current
    const draw = DRAW[drawId]
    if (!canvas || !draw) return undefined
    const g = canvas.getContext('2d')
    if (!g) return undefined
    const env = { ...FALLBACK, dpr: 1, shape, state: {} }
    const animate = !still && !reducedMotion()
    let colorsAt = -Infinity
    let visible = true
    let stop = null

    const paint = (seconds) => {
      if (canvas.width < 2) return
      if (Math.abs(seconds - colorsAt) > 0.5) {
        readColors(canvas, env)
        colorsAt = seconds
      }
      g.setTransform(1, 0, 0, 1, 0, 0)
      g.globalAlpha = 1
      g.globalCompositeOperation = 'source-over'
      g.clearRect(0, 0, canvas.width, canvas.height)
      draw(g, canvas.width, canvas.height, seconds, signal, env)
    }

    const sync = () => {
      const wanted = animate && visible
      if (wanted && !stop) stop = onFrame(paint)
      else if (!wanted && stop) {
        stop()
        stop = null
      }
    }

    const resize = new ResizeObserver(([entry]) => {
      const dpr = Math.min(maxDpr, globalThis.devicePixelRatio || 1)
      const width = Math.max(1, Math.round(entry.contentRect.width * dpr))
      const height = Math.max(1, Math.round(entry.contentRect.height * dpr))
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width
        canvas.height = height
      }
      env.dpr = dpr
      if (!animate) {
        colorsAt = -Infinity
        paint(STILL_AT)
      }
    })
    resize.observe(canvas)

    const onScreen = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
      sync()
    })
    onScreen.observe(canvas)
    sync()

    return () => {
      resize.disconnect()
      onScreen.disconnect()
      stop?.()
    }
  }, [ref, drawId, still, colorKey, shape, maxDpr])
}
