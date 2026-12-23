import { resolveCoverSrc } from '../components/Cover.jsx'
import { mainColour } from './colours.js'

/**
 * Loads a cover that may be drawn on a canvas, or gives null. crossOrigin makes the browser refuse
 * pictures from sites that don't allow it, so the canvas can always be saved afterwards.
 */
export function loadCover(url, timeout = 5000) {
  if (!url) return Promise.resolve(null)
  return new Promise((resolve) => {
    const image = new Image()
    const timer = window.setTimeout(() => resolve(null), timeout)
    const finish = (result) => {
      window.clearTimeout(timer)
      resolve(result)
    }
    image.crossOrigin = 'anonymous'
    image.referrerPolicy = 'no-referrer'
    image.onload = () => finish(image)
    image.onerror = () => finish(null)
    image.src = resolveCoverSrc(url)
  })
}

export async function coverColour(url) {
  const image = await loadCover(url, 1800)
  if (!image) return null
  try {
    const canvas = document.createElement('canvas')
    canvas.width = 24
    canvas.height = 24
    const context = canvas.getContext('2d', { willReadFrequently: true })
    context.drawImage(image, 0, 0, 24, 24)
    return mainColour(context.getImageData(0, 0, 24, 24).data)
  } catch {
    return null
  }
}
