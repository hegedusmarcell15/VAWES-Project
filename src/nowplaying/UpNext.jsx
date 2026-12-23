import { memo, useRef, useState } from 'react'
import { fmt } from '../catalogUtils.js'
import { useCatalog } from '../CatalogContext.jsx'
import { useLanguage } from '../LanguageContext.jsx'
import { usePlayerActions, usePlayerState } from '../PlayerContext.jsx'
import Cover from '../components/Cover.jsx'
import Icon from '../components/Icon.jsx'
import { useSongDragProps } from '../drag/SongDrag.jsx'
import { useText } from '../text.js'

const PAGE = 60
const TEXT = {
  why: { hu: 'Miért ez a dal?', en: 'Why this song?', zh: '为什么播放这首歌？' },
  more: { hu: (n) => `Továbbiak mutatása (még ${n})`, en: (n) => `Show more (${n} left)`, zh: (n) => `显示更多（还有 ${n} 首）` },
}

/** For songs autoplay added: opens the explanation. */
export function WhyButton({ song }) {
  const say = useText(TEXT)
  return (
    <button
      className="np-queue-remove np-queue-why"
      type="button"
      aria-label={`${say('why')} ${song.title}`}
      title={say('why')}
      onClick={() => window.dispatchEvent(new CustomEvent('vawes-why-song', { detail: { song } }))}
    >
      ?
    </button>
  )
}

/**
 * The songs that play next. Click one to jump to it, drag to change the order.
 * `list` must differ between two queues that can be on the page together.
 */
function UpNext({ songs, list = 'queue' }) {
  const { t } = useLanguage()
  const say = useText(TEXT)
  const { catalog } = useCatalog()
  const { queue, reasons } = usePlayerState()
  const { jumpTo, removeFromQueue, clearUpcoming, shuffleUpcoming, reorderQueue } = usePlayerActions()
  const dragProps = useSongDragProps()
  // A queue can have thousands of songs, so only the first ones are drawn.
  const [limit, setLimit] = useState(PAGE)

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
        {songs.slice(0, limit).map((song, index) => (
          <li key={song.id} data-reorder-item className={reasons[String(song.id)] ? 'has-why' : undefined}>
            <button
              className="np-queue-song"
              type="button"
              onClick={() => jumpTo(song)}
              {...dragProps(song, { list, index, move: moveSong })}
            >
              <Cover color={colorOf(song)} size="sm" image={song.cover_url} />
              <span className="np-queue-name">
                <strong>{song.title}</strong>
                <small>{song.artist}</small>
              </span>
              <span className="np-queue-time">{fmt(song.duration_sec)}</span>
            </button>
            {reasons[String(song.id)] && <WhyButton song={song} />}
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
        {songs.length > limit && (
          <li className="np-queue-more">
            <button type="button" onClick={() => setLimit(limit + PAGE)}>{say('more', songs.length - limit)}</button>
          </li>
        )}
      </ol>
    </>
  )
}

export default memo(UpNext)
