import { useId } from 'react'
import { FRAME_ART, GEAR_ART } from '../avatarArt.js'

// Draws the illustrated frame + accessory around an avatar. Render it twice:
// layer="back" before the avatar (ears, horns, wings, flames sit behind it) and
// layer="front" after it. Gradient ids are made unique per instance and per part,
// so several avatars, and a frame + accessory pair, never share a definition.
export default function AvatarGear({ frame = 'none', gear = 'none', layer = 'front' }) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const framePart = FRAME_ART[frame]?.[layer]
  const gearPart = GEAR_ART[gear]?.[layer]
  if (!framePart && !gearPart) return null
  const html =
    (framePart ? framePart.replaceAll('__ID__', `${uid}${layer}f-`) : '') +
    (gearPart ? gearPart.replaceAll('__ID__', `${uid}${layer}g-`) : '')
  return (
    <svg
      className={`pf-deco pf-deco-${layer}`}
      viewBox="0 0 160 170"
      aria-hidden="true"
      focusable="false"
      dangerouslySetInnerHTML={{ __html: html }}
    />
  )
}
