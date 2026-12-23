// The drawn avatar frames, as SVG paths in a 100x100 box. Each path is one layer; profile.css
// moves the whole layer, so nothing has to be redrawn while it animates.

const point = (angle, radius) => {
  const x = 50 + radius * Math.sin(angle)
  const y = 50 - radius * Math.cos(angle)
  return `${x.toFixed(2)} ${y.toFixed(2)}`
}

/** A circle whose edge goes up and down like water. */
export function waveRing(waves, radius, height) {
  const points = []
  for (let i = 0; i < 180; i += 1) {
    const angle = (i / 180) * 2 * Math.PI
    points.push(point(angle, radius + height * Math.sin(angle * waves)))
  }
  return `M${points.join('L')}Z`
}

/** Sound bars standing around the avatar. `shift` gives every layer different bar heights. */
export function barRing(shift) {
  const bars = []
  for (let i = 0; i < 60; i += 1) {
    const angle = (i / 60) * 2 * Math.PI
    const loud = Math.abs(Math.sin(angle * 3 + shift) * Math.cos(angle * 5 - shift))
    bars.push(`M${point(angle, 40)}L${point(angle, 41.5 + loud * 7.5)}`)
  }
  return bars.join('')
}

export const FRAME_PATHS = {
  tide: [waveRing(7, 46.5, 2.6), waveRing(9, 45, 2.2), waveRing(6, 43.5, 1.8)],
  waveform: [barRing(0), barRing(1.1), barRing(2.3)],
}
