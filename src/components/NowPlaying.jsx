import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { COLORS, fmt, fmtClock } from '../catalogUtils.js'
import { useCatalog } from '../CatalogContext.jsx'
import { usePlayerActions, usePlayerState } from '../PlayerContext.jsx'
import { useAuth } from '../AuthContext.jsx'
import { useLanguage } from '../LanguageContext.jsx'
import Cover, { resolveCoverSrc } from './Cover.jsx'
import FavoriteButton from './FavoriteButton.jsx'
import Icon from './Icon.jsx'
import { AlbumLink, ArtistLink } from './TrackLinks.jsx'
import { toast } from '../toast.js'
import Dropdown from './Dropdown.jsx'
import { useSongDragProps } from '../drag/SongDrag.jsx'
import LyricsPanel from './LyricsPanel.jsx'

const SPEEDS = [0.75, 1, 1.25, 1.5]

export default function NowPlaying({ open, onClose, playStyle = 'prism' }) {
  const { catalog, updatePlaylist } = useCatalog()
  const { user } = useAuth()
  const { t, playlistName } = useLanguage()
  const { current, playing, elapsed, duration, volume, muted, shuffle, repeat, queue, speed, sleepRemaining } = usePlayerState()
  const swipeStart = useRef(0)
  const {
    toggle, seek, next, prev, changeVolume, toggleMute, toggleShuffle, cycleRepeat,
    setSpeed, jumpTo, removeFromQueue, clearUpcoming, shuffleUpcoming, reorderQueue,
  } = usePlayerActions()
  const closeRef = useRef(null)
  const dragProps = useSongDragProps()
  // The queue as it is now, for a reorder that was started a few renders ago.
  const latestQueue = useRef(null)
  latestQueue.current = { queue, current }
  const [lyricsOpen, setLyricsOpen] = useState(false)

  useEffect(() => {
    if (!open) return undefined
    closeRef.current?.focus()
    const onKey = (event) => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose, open])

  const upcoming = useMemo(() => {
    if (!queue.length) return []
    const index = current ? queue.findIndex((song) => String(song.id) === String(current.id)) : -1
    return index >= 0 ? queue.slice(index + 1) : queue
  }, [current, queue])

  const personalPlaylists = useMemo(
    () => catalog.playlists.filter((playlist) => playlist.type === 'mine'),
    [catalog.playlists],
  )

  if (!open || !current) return null

  const color = catalog.playlists.find((playlist) => String(playlist.id) === String(current.playlist))?.color ?? 'violet'
  const total = duration || current.duration_sec || 0
  const repeatLabel = repeat === 'one' ? t('repeatOne') : repeat === 'all' ? t('repeatAll') : t('repeatOff')

  const cycleSpeed = () => {
    const index = SPEEDS.indexOf(speed)
    setSpeed(SPEEDS[(index + 1) % SPEEDS.length])
  }

  const addToPlaylist = async (playlistId) => {
    const playlist = catalog.playlists.find((item) => String(item.id) === String(playlistId))
    if (!playlist) return
    const ids = (playlist.song_ids ?? []).map(String)
    if (ids.includes(String(current.id))) {
      toast(t('playlistAddDuplicate'), 'info')
      return
    }
    try {
      await updatePlaylist(playlist.id, { song_ids: [...ids, current.id] })
      toast(t('playlistAddSuccess'))
    } catch (error) {
      toast(error.message, 'error')
    }
  }

  const moveUpcoming = (fromIndex, toIndex) => {
    // upcoming is a slice of queue starting after the current track, so map
    // the relative index back to an absolute queue index.
    const { queue: nowQueue, current: nowCurrent } = latestQueue.current
    const activeIndex = nowCurrent ? nowQueue.findIndex((song) => String(song.id) === String(nowCurrent.id)) : -1
    const offset = activeIndex >= 0 ? activeIndex + 1 : 0
    reorderQueue(offset + fromIndex, offset + toIndex)
  }

  const coverSrc = current.cover_url ? resolveCoverSrc(current.cover_url) : ''
  const progress = total ? Math.min(100, (Math.min(elapsed, total) / total) * 100) : 0
  const volumeLevel = muted ? 0 : volume * 100
  const accent = `var(--${COLORS[color] ? color : 'violet'}, ${COLORS[color] ?? COLORS.violet})`

  return createPortal(
    <div
      className="np-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <section className="np-panel glass" role="dialog" aria-modal="true" aria-labelledby="np-title" style={{ '--np-accent': accent }}>
        {/* Soft blurred copy of the cover tints the whole panel */}
        <div className="np-ambient" aria-hidden="true" style={coverSrc ? { backgroundImage: `url(${JSON.stringify(coverSrc)})` } : undefined} />
        <div className="np-scroll">
          {/* Phone layout: grab handle. Tap it or swipe down on it to close. */}
          <button
            className="m-grabber m-only"
            type="button"
            aria-label={t('close')}
            onClick={onClose}
            onTouchStart={(event) => { swipeStart.current = event.touches[0].clientY }}
            onTouchEnd={(event) => {
              if (event.changedTouches[0].clientY - swipeStart.current > 60) onClose()
            }}
          ><span /></button>
          <div className="np-head">
            <p className={`np-eyebrow ${playing ? 'is-playing' : ''}`}><span className="np-live" aria-hidden="true" />{t('nowPlaying')}</p>
            <button ref={closeRef} className="appearance-close" type="button" aria-label={t('close')} onClick={onClose}>
              <Icon name="close" size={17} />
            </button>
          </div>

          <div className="np-main">
            <div className={`np-art ${playing ? 'is-playing' : ''}`}>
              <Cover color={color} size="big" image={current.cover_url} />
            </div>
            <div className="np-info">
              <div className="np-titlebar">
                <div className="np-titlecopy">
                  <h2 id="np-title" className="np-title">{current.title}</h2>
                  <p className="np-artist"><ArtistLink id={current.artist_id}>{current.artist}</ArtistLink></p>
                  {current.album && <p className="np-album"><AlbumLink id={current.album_id}>{current.album}</AlbumLink></p>}
                </div>
                <FavoriteButton song={current} className="np-fav m-only" />
              </div>

              <div className="np-progress">
                <span>{fmt(elapsed)}</span>
                <input
                  className="np-range"
                  type="range"
                  min="0"
                  max={total || 1}
                  step="1"
                  value={Math.min(elapsed, total)}
                  style={{ '--fill': `${progress}%` }}
                  aria-label={`${current.title} progress`}
                  onChange={(event) => seek(event.target.value)}
                />
                <span>{fmt(total)}</span>
              </div>

              <div className="np-controls">
                <button type="button" className={shuffle ? 'is-active' : ''} aria-label={t('shuffle')} aria-pressed={shuffle} onClick={toggleShuffle}>
                  <Icon name="shuffle" />
                </button>
                <button type="button" aria-label={t('previous')} onClick={prev}><Icon name="previous" /></button>
                <button type="button" className={`np-play play-style-${playStyle} ${playing ? 'is-playing' : ''}`} aria-label={playing ? t('pause') : t('play')} onClick={toggle}>
                  <Icon name={playing ? 'pause' : 'play'} size={20} />
                </button>
                <button type="button" aria-label={t('next')} onClick={next}><Icon name="next" /></button>
                <button type="button" className={repeat !== 'off' ? 'is-active' : ''} aria-label={repeatLabel} title={repeatLabel} aria-pressed={repeat !== 'off'} onClick={cycleRepeat}>
                  <Icon name={repeat === 'one' ? 'repeatOne' : 'repeat'} />
                </button>
              </div>

              <div className="np-tools">
                <button type="button" className="np-tool" onClick={cycleSpeed} aria-label={t('playbackSpeed')} title={t('playbackSpeed')}>{speed}×</button>
                <FavoriteButton song={current} className="np-fav np-fav-tools" />
                <label className="np-volume">
                  <button type="button" aria-label={muted || volume === 0 ? t('unmute') : t('mute')} onClick={toggleMute}>
                    <Icon name={muted || volume === 0 ? 'volumeMuted' : 'volume'} size={17} />
                  </button>
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.01"
                    value={muted ? 0 : volume}
                    style={{ '--fill': `${volumeLevel}%` }}
                    aria-label={t('volume')}
                    onChange={(event) => changeVolume(event.target.value)}
                  />
                </label>
                {sleepRemaining > 0 && <span className="np-sleep">{t('sleepEndsIn')} {fmtClock(sleepRemaining)}</span>}
                <button type="button" className="np-tool" onClick={() => setLyricsOpen((open) => !open)} aria-label={t('lyrics')} title={t('lyrics')}>
                  <Icon name="text" size={17} />
                </button>
              </div>

              {user && personalPlaylists.length > 0 && (
                <div className="np-add">
                  <span><Icon name="plus" size={14} />{t('addToPlaylist')}</span>
                  <Dropdown
                    value=""
                    onChange={addToPlaylist}
                    placeholder={t('choosePlaylist')}
                    ariaLabel={t('addToPlaylist')}
                    options={personalPlaylists.map((playlist) => ({ value: playlist.id, label: playlistName(playlist.id) }))}
                  />
                </div>
              )}
              {lyricsOpen && (
                <LyricsPanel song={current} elapsed={elapsed} playing={playing} />
              )}
            </div>
          </div>

          <div className="np-queue">
            <div className="np-queue-head">
              <h3>{t('upNext')}{upcoming.length > 0 && <span className="np-count">{upcoming.length}</span>}</h3>
              <div className="np-queue-actions">
                {upcoming.length > 1 && (
                  <button className="np-queue-action" type="button" onClick={shuffleUpcoming} title={t('shuffleQueue')} aria-label={t('shuffleQueue')}>
                    <Icon name="shuffle" size={14} /><span>{t('shuffleQueue')}</span>
                  </button>
                )}
                {upcoming.length > 0 && (
                  <button className="np-queue-action is-danger" type="button" onClick={clearUpcoming}>
                    <Icon name="close" size={13} /><span>{t('clearUpcoming')}</span>
                  </button>
                )}
              </div>
            </div>
            {upcoming.length === 0 ? (
              <p className="np-queue-empty">{t('queueEmpty')}</p>
            ) : (
              <ol className="np-queue-list">
                {upcoming.map((song, index) => {
                  const songColor = catalog.playlists.find((playlist) => String(playlist.id) === String(song.playlist))?.color ?? 'violet'
                  return (
                    <li key={`${song.id}-${index}`} data-reorder-item>
                      <button
                        className="np-queue-row"
                        type="button"
                        onClick={() => jumpTo(song)}
                        {...dragProps(song, { list: 'queue', index, move: moveUpcoming })}
                      >
                        <span className="np-queue-index"><b>{String(index + 1).padStart(2, '0')}</b><Icon name="play" size={12} /></span>
                        <Cover color={songColor} size="sm" image={song.cover_url} />
                        <span className="np-queue-copy">
                          <strong>{song.title}</strong>
                          <small>{song.artist}</small>
                        </span>
                        <span className="np-queue-time">{fmt(song.duration_sec)}</span>
                      </button>
                      <button
                        className="icon-action np-queue-remove"
                        type="button"
                        aria-label={`${t('removeFromQueue')}: ${song.title}`}
                        onClick={() => removeFromQueue(song.id)}
                      >
                        <Icon name="close" size={14} />
                      </button>
                    </li>
                  )
                })}
              </ol>
            )}
          </div>
        </div>
      </section>
    </div>,
    document.body,
  )
}
