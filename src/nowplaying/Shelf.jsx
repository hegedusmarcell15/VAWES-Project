import { useRef } from 'react'
import { useLanguage } from '../LanguageContext.jsx'
import { usePlayerActions, usePlayerState } from '../PlayerContext.jsx'
import Cover from '../components/Cover.jsx'
import Sleeve from './Sleeve.jsx'

const SHOWN_NEXT = 8

/**
 * The covers standing on the progress bar: the playing song first, then the next ones.
 * Every cover knows its place (--place). When the song changes the places change, and CSS slides them.
 * On the phone you can swipe to the next or previous song.
 */
export default function Shelf({ upcoming }) {
  const { t } = useLanguage()
  const { current, playing, queue } = usePlayerState()
  const { toggle, jumpTo, next, prev } = usePlayerActions()
  const shelfRef = useRef(null)
  const touchStart = useRef(0)

  // The song before this one stays on the page, so it can slide out to the left.
  const before = queue[queue.length - upcoming.length - 2]
  const songs = [before, current, ...upcoming.slice(0, SHOWN_NEXT)].filter(Boolean)
  const first = before ? -1 : 0

  const onTouchMove = (event) => {
    const moved = event.touches[0].clientX - touchStart.current
    shelfRef.current.style.transform = `translateX(${moved}px)`
  }
  const onTouchEnd = (event) => {
    const moved = event.changedTouches[0].clientX - touchStart.current
    shelfRef.current.style.transform = ''
    if (moved < -60) next()
    if (moved > 60) prev()
  }

  return (
    <div
      className="np-shelf"
      ref={shelfRef}
      onTouchStart={(event) => { touchStart.current = event.touches[0].clientX }}
      onTouchMove={onTouchMove}
      onTouchEnd={onTouchEnd}
    >
      {songs.map((song, index) => {
        const place = first + index
        const isCurrent = place === 0
        return (
          <button
            key={song.id}
            type="button"
            className={`np-record ${isCurrent ? 'is-current' : ''} ${place < 0 ? 'is-past' : ''}`}
            style={{ '--place': place }}
            aria-label={isCurrent ? (playing ? t('pause') : t('play')) : `${song.title} – ${song.artist}`}
            aria-hidden={place < 0}
            tabIndex={place < 0 ? -1 : 0}
            onClick={() => (isCurrent ? toggle() : jumpTo(song))}
          >
            {song.cover_url ? <Cover size="big" image={song.cover_url} /> : <Sleeve song={song} />}
            <span className="np-record-name">
              <strong>{song.title}</strong>
              <small>{song.artist}</small>
            </span>
          </button>
        )
      })}
    </div>
  )
}
