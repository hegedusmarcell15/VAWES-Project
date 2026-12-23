import { resolveCoverSrc } from '../components/Cover.jsx'
import Icon from '../components/Icon.jsx'

/** A playlist's picture: its photo, a 2x2 mosaic of song covers, or its colour with a note. */
export default function PlaylistArt({ color, covers, className = '' }) {
  return (
    <span className={`lib-art ${covers.length === 4 ? 'is-mosaic' : ''} ${className}`} style={{ '--c': `var(--${color}, var(--violet))` }} aria-hidden="true">
      {covers.length === 0 && <Icon name="music" size={44} strokeWidth={1.2} />}
      {covers.map((cover) => (
        <img
          key={cover}
          src={resolveCoverSrc(cover)}
          alt=""
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={(event) => { event.currentTarget.hidden = true }}
        />
      ))}
    </span>
  )
}
