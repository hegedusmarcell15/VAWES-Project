import { optionOf } from './catalog.js'
import { FRAME_PATHS } from './frames.js'
import { shapeMask } from './shapes.js'

/**
 * The avatar with its shape and frame. Everything inside is sized in em, so `size` (px) is the
 * whole scale; without it the avatar is var(--pf-size). `children` is the picture. `playing`
 * moves the frames that follow the music (vinyl and sound bars).
 */
export default function ProfileAvatar({ style, size, playing = false, className = '', children }) {
  const frame = optionOf('avatarFrame', style?.avatarFrame) ?? { id: 'none' }
  const shape = frame.round ? 'circle' : style?.avatarShape ?? 'circle'
  const paths = FRAME_PATHS[frame.id] ?? []

  return (
    <div
      className={`pa ${className}`.trim()}
      data-frame={frame.id}
      data-playing={playing ? '' : undefined}
      style={{ fontSize: size ? `${size}px` : undefined, '--pa-fill': shapeMask(shape) }}
    >
      <div className="pa-pic">{children}</div>
      {/* Layers around the picture for profile.css to paint and move: pa-f1, pa-f2, ... */}
      {paths.map((path, i) => (
        <svg key={path} className={`pa-f pa-f${i + 1}`} viewBox="0 0 100 100" aria-hidden="true"><path d={path} /></svg>
      ))}
      {Array.from({ length: frame.layers ?? 0 }, (_, i) => <i key={i} className={`pa-f pa-f${i + 1}`} />)}
    </div>
  )
}
