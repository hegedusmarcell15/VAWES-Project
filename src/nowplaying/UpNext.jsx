import { memo, useRef } from 'react'
import { fmt } from '../catalogUtils.js'
import { useCatalog } from '../CatalogContext.jsx'
import { useLanguage } from '../LanguageContext.jsx'
import { usePlayerActions, usePlayerState } from '../PlayerContext.jsx'
import Cover from '../components/Cover.jsx'
import Icon from '../components/Icon.jsx'
import { useSongDragProps } from '../drag/SongDrag.jsx'

/** The songs that play next. Click one to jump to it, drag to change the order. */
function UpNext({ songs }) {
  const { t } = useLanguage()
  const { catalog } = useCatalog()
  const { queue } = usePlayerState()
  const { jumpTo, removeFromQueue, clearUpcoming, shuffleUpcoming, reorderQueue } = usePlayerActions()
  const dragProps = useSongDragProps()

  // Songs before the first upcoming one. A ref, because a drag can end a few renders later.
  const playedCount = useRef(0)
  playedCount.current = queue.length - songs.length

  const moveSong = (from, to) => reorderQueue(playedCount.current + from, playedCount.current + to)
  const colorOf = (song) => catalog.playlists.find((playlist) => String(playlist.id) === String(song.playlist))?.color

  if (songs.length === 0) return <p className="np-empty">{t('queueEmpty')}</p>

  return (
    <>
      <div className="np-queue-actions">
        {songs.length > 1 && (
          <button type="button" onClick={shuffleUpcoming}><Icon name="shuffle" size={15} />{t('shuffleQueue')}</button>
        )}
        <button type="button" onClick={clearUpcoming}><Icon name="close" size={15} />{t('clearUpcoming')}</button>
      </div>

      <ol className="np-queue">
        {songs.map((song, index) => (
          <li key={song.id} data-reorder-item>
            <button
              className="np-queue-song"
              type="button"
              onClick={() => jumpTo(song)}
              {...dragProps(song, { list: 'queue', index, move: moveSong })}
            >
              <Cover color={colorOf(song)} size="sm" image={song.cover_url} />
              <span className="np-queue-name">
                <strong>{song.title}</strong>
                <small>{song.artist}</small>
              </span>
              <span className="np-queue-time">{fmt(song.duration_sec)}</span>
            </button>
            <button
              className="np-queue-remove"
              type="button"
              aria-label={`${t('removeFromQueue')}: ${song.title}`}
              onClick={() => removeFromQueue(song.id)}
            >
              <Icon name="close" size={16} />
            </button>
          </li>
        ))}
      </ol>
    </>
  )
}

export default memo(UpNext)
