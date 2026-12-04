import { useEffect, useRef } from 'react'
import { optionOf } from './catalog.js'
import ProfileCanvas from './ProfileCanvas.jsx'
import { Layers } from './ProfileAvatar.jsx'
import { watch } from '../player/musicLevel.js'

const NONE = { id: 'none' }

/**
 * The page background behind the profile: CSS layers (.pg-1..3) or a canvas, fading out towards
 * the bottom. The parent (.profile-page) must be position: relative with isolation: isolate.
 */
export default function ProfileBackdrop({ backdrop, still = false }) {
  const root = useRef(null)
  const option = optionOf('backdrop', backdrop) ?? NONE
  const music = !still && Boolean(option.music)

  useEffect(() => (music ? watch(root.current) : undefined), [music])

  if (option.id === 'none') return null
  return (
    <div ref={root} className="pg" data-backdrop={option.id} data-still={still ? '' : undefined} aria-hidden="true">
      <Layers prefix="pg-" count={option.layers} />
      {option.canvas && <ProfileCanvas className="pg-cv" draw={option.canvas} still={still} maxDpr={1} />}
    </div>
  )
}
