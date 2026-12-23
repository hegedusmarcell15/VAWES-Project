import { mixHex, relativeLuminance } from '../theme.js'
import { hexToHsv } from '../colorUtils.js'

// The story is coloured by the covers of your own top songs; the theme fills in when they are missing.

const DARK = '#050505'
const LIGHT = '#ffffff'

export function contrast(first, second) {
  const [low, high] = [relativeLuminance(first), relativeLuminance(second)].sort((a, b) => a - b)
  return (high + 0.05) / (low + 0.05)
}

/** Black or white, whichever reads better on this colour. */
export const inkOn = (hex) => (contrast(hex, LIGHT) >= contrast(hex, DARK) ? LIGHT : DARK)

const toHex = (channels) => `#${channels.map((value) => Math.round(value).toString(16).padStart(2, '0')).join('')}`

/** The strongest colour of an image (flat RGBA array), or null when it is nearly black and white. */
export function mainColour(pixels) {
  const buckets = Array.from({ length: 12 }, () => ({ weight: 0, r: 0, g: 0, b: 0 }))
  let all = 0
  for (let index = 0; index + 3 < pixels.length; index += 4) {
    if (pixels[index + 3] < 128) continue
    all += 1
    const [r, g, b] = [pixels[index], pixels[index + 1], pixels[index + 2]]
    const { h, s, v } = hexToHsv(toHex([r, g, b]))
    if (s < 0.25 || v < 0.2) continue
    const bucket = buckets[Math.floor(h / 30) % 12]
    const weight = s * v
    bucket.weight += weight
    bucket.r += r * weight
    bucket.g += g * weight
    bucket.b += b * weight
  }
  const best = buckets.reduce((winner, bucket) => (bucket.weight > winner.weight ? bucket : winner))
  if (!all || best.weight / all < 0.03) return null
  return toHex([best.r, best.g, best.b].map((value) => value / best.weight))
}

const channels = (hex) => [1, 3, 5].map((start) => Number.parseInt(hex.slice(start, start + 2), 16))
const distance = (first, second) => {
  const b = channels(second)
  return Math.hypot(...channels(first).map((value, index) => value - b[index]))
}

/** Clearly different colours: the covers first, then the theme until there are at least four. */
export function storyPalette(coverColours, themeColours) {
  const palette = []
  const add = (colour) => {
    if (colour && palette.every((other) => distance(colour, other) > 60)) palette.push(colour)
  }
  coverColours.forEach(add)
  for (const colour of themeColours) if (palette.length < 4) add(colour)
  // A very plain theme (all greys) may leave only one colour: add a dark and a light version of it.
  if (palette.length < 2) {
    const base = palette[0] ?? '#7c5cff'
    return [base, mixHex(base, DARK, 0.45), mixHex(base, LIGHT, 0.45)]
  }
  return palette
}

/** Flat colours of screen number `index`: the background, a second strong colour, and readable text on both. */
export function slideColours(palette, index) {
  const background = palette[index % palette.length]
  const second = palette[(index + 1) % palette.length]
  // Two colours of the same lightness would melt together, so the second one is pushed away.
  const pop = contrast(background, second) >= 1.7 ? second : mixHex(second, inkOn(background), 0.4)
  return { background, ink: inkOn(background), pop, popInk: inkOn(pop) }
}
