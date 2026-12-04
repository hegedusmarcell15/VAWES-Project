import { useEffect, useRef } from 'react'
import { optionOf } from './catalog.js'
import { shapeMask } from './shapes.js'
import ProfileCanvas from './ProfileCanvas.jsx'
import { watch } from '../player/musicLevel.js'

const NONE = { id: 'none' }

/** Empty layer elements for profile.css to paint: <i class="pa-f1"><b/></i>, ... */
export function Layers({ prefix, count = 0 }) {
  return Array.from({ length: count }, (_, i) => <i key={i} className={`${prefix}${i + 1}`}><b /></i>)
}

/**
 * The avatar with its shape, frame, aura and extra (cat ears, ...). Everything inside is sized in em, so `size` (px) is
 * the whole scale; without it the avatar is var(--pf-size). `children` is the picture.
 */
export default function ProfileAvatar({ style, size, still = false, className = '', children }) {
  const root = useRef(null)
  const frame = optionOf('avatarFrame', style?.avatarFrame) ?? NONE
  const aura = optionOf('aura', style?.aura) ?? NONE
  const extra = optionOf('avatarExtra', style?.avatarExtra) ?? NONE
  const pickedShape = optionOf('avatarShape', style?.avatarShape) ? style.avatarShape : 'circle'
  const shape = frame.round ? 'circle' : pickedShape
  const music = !still && Boolean(frame.music || aura.music || extra.music)

  useEffect(() => (music ? watch(root.current) : undefined), [music])

  return (
    <div
      ref={root}
      className={`pa ${className}`.trim()}
      data-frame={frame.id}
      data-aura={aura.id}
      data-extra={extra.id}
      data-shape={shape}
      data-still={still ? '' : undefined}
      style={{ fontSize: size ? `${size}px` : undefined, '--pa-fill': shapeMask(shape) }}
    >
      {aura.layers > 0 && <div className="pa-aura"><Layers prefix="pa-a" count={aura.layers} /></div>}
      {aura.canvas && <ProfileCanvas className="pa-cv pa-cv-aura" draw={aura.canvas} still={still} colorKey={style?.accent} />}
      {extra.layers > 0 && <div className="pa-extra"><Layers prefix="pa-x" count={extra.layers} /></div>}
      <div className="pa-body">
        <span className="pa-gap" />
        <div className="pa-pic">{children}</div>
        <Layers prefix="pa-f" count={frame.layers} />
        {frame.canvas && <ProfileCanvas className="pa-cv pa-cv-frame" draw={frame.canvas} still={still} colorKey={style?.accent} shape={shape} />}
      </div>
    </div>
  )
}
