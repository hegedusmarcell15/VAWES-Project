const HEX_PATTERN = /^#[0-9a-f]{6}$/i

/**
 * Accepts `#abc`, `abcdef` or `#AABBCC` and returns a lowercase `#rrggbb`,
 * or null when the input cannot be read as a colour.
 */
export function normalizeHex(value) {
  if (typeof value !== 'string') return null
  let hex = value.trim().replace(/^#/, '')
  if (/^[0-9a-f]{3}$/i.test(hex)) hex = hex.split('').map((part) => part + part).join('')
  return HEX_PATTERN.test(`#${hex}`) ? `#${hex.toLowerCase()}` : null
}

export function hexToHsv(value) {
  const hex = normalizeHex(value) ?? '#000000'
  const number = Number.parseInt(hex.slice(1), 16)
  const r = ((number >> 16) & 255) / 255
  const g = ((number >> 8) & 255) / 255
  const b = (number & 255) / 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const delta = max - min

  let h = 0
  if (delta !== 0) {
    if (max === r) h = ((g - b) / delta) % 6
    else if (max === g) h = (b - r) / delta + 2
    else h = (r - g) / delta + 4
    h *= 60
    if (h < 0) h += 360
  }

  return { h, s: max === 0 ? 0 : delta / max, v: max }
}

export function hsvToHex(h, s, v) {
  const hue = ((h % 360) + 360) % 360
  const saturation = Math.min(1, Math.max(0, s))
  const value = Math.min(1, Math.max(0, v))
  const chroma = value * saturation
  const second = chroma * (1 - Math.abs(((hue / 60) % 2) - 1))
  const offset = value - chroma

  let r = 0
  let g = 0
  let b = 0
  if (hue < 60) [r, g, b] = [chroma, second, 0]
  else if (hue < 120) [r, g, b] = [second, chroma, 0]
  else if (hue < 180) [r, g, b] = [0, chroma, second]
  else if (hue < 240) [r, g, b] = [0, second, chroma]
  else if (hue < 300) [r, g, b] = [second, 0, chroma]
  else [r, g, b] = [chroma, 0, second]

  const channel = (part) => Math.round((part + offset) * 255).toString(16).padStart(2, '0')
  return `#${channel(r)}${channel(g)}${channel(b)}`
}
