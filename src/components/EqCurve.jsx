import { EQ_LIMIT } from '../player/eq.js'

/** Draws the equalizer as one smooth line: bass on the left, treble on the right. */
export default function EqCurve({ eq }) {
  // 0 dB is the middle (y = 50). A louder band moves the line up.
  const height = (value) => 50 - (value / EQ_LIMIT) * 40
  const bass = height(eq.bass)
  const mid = height(eq.mid)
  const treble = height(eq.treble)
  const line = `M0,${bass} L60,${bass} C130,${bass} 130,${mid} 200,${mid} C270,${mid} 270,${treble} 340,${treble} L400,${treble}`

  return (
    <svg className="eq-curve" viewBox="0 0 400 100" preserveAspectRatio="none" aria-hidden="true">
      <path className="eq-curve-fill" d={`${line} L400,100 L0,100 Z`} />
      <path className="eq-curve-zero" d="M0,50 L400,50" />
      <path className="eq-curve-line" d={line} />
    </svg>
  )
}
