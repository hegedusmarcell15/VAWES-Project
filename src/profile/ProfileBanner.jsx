import { useEffect, useRef } from 'react'
import { optionOf } from './catalog.js'
import ProfileCanvas from './ProfileCanvas.jsx'
import { Layers } from './ProfileAvatar.jsx'
import { watch } from '../player/musicLevel.js'

const NONE = { id: 'none' }

/**
 * The profile banner with its border and effect. `children` (the picture and the upload buttons)
 * come first; profile.css stacks the sky dimming, the effect and the border above the picture and
 * keeps the upload buttons on top. `as` lets swatches render a <div> instead of a <header>.
 */
export default function ProfileBanner({ style, still = false, className = '', as: Tag = 'header', children }) {
  const root = useRef(null)
  const border = optionOf('bannerFrame', style?.bannerFrame) ?? NONE
  const fx = optionOf('bannerEffect', style?.bannerEffect) ?? NONE
  const music = !still && Boolean(border.music || fx.music)

  useEffect(() => (music ? watch(root.current) : undefined), [music])

  return (
    <Tag
      ref={root}
      className={`profile-banner pb ${className}`.trim()}
      data-border={border.id}
      data-fx={fx.id}
      data-still={still ? '' : undefined}
    >
      {children}
      {(fx.music || fx.canvas) && <span className="pb-sky" />}
      {(fx.layers > 0 || fx.canvas) && (
        <div className="pb-fx">
          <Layers prefix="pb-x" count={fx.layers} />
          {fx.canvas && <ProfileCanvas className="pb-cv" draw={fx.canvas} still={still} colorKey={style?.accent} />}
        </div>
      )}
      {(border.layers > 0 || border.canvas) && (
        <div className="pb-bd">
          <Layers prefix="pb-b" count={border.layers} />
          {border.canvas && <ProfileCanvas className="pb-cv" draw={border.canvas} still={still} colorKey={style?.accent} />}
        </div>
      )}
    </Tag>
  )
}
