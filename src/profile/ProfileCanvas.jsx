import { useRef } from 'react'
import { useProfileCanvas } from './useProfileCanvas.js'

/** A decorative canvas running one draw from src/profile/canvas. */
export default function ProfileCanvas({ draw, still = false, colorKey = '', shape, maxDpr, className = '' }) {
  const ref = useRef(null)
  useProfileCanvas(ref, draw, { still, colorKey, shape, maxDpr })
  return <canvas ref={ref} className={className} aria-hidden="true" />
}
