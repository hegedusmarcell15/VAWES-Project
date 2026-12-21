import { useEffect, useState } from 'react'
import { usePlayerActions, usePlayerState } from '../PlayerContext.jsx'
import { fmt } from '../catalogUtils.js'
import { useCatalog } from '../CatalogContext.jsx'
import Cover from './Cover.jsx'
import { useLanguage } from '../LanguageContext.jsx'
import Icon from './Icon.jsx'
import { AlbumLink, ArtistLink } from './TrackLinks.jsx'
import SoundWave from './SoundWave.jsx'
import NowPlaying from './NowPlaying.jsx'
import MiniPlayer from './MiniPlayer.jsx'
import { toast } from '../toast.js'

export default function Player() {
  const { catalog, favorites, toggleFavorite } = useCatalog()
  const { current, playing, elapsed, duration, volume, muted, status, shuffle, repeat, queue } = usePlayerState()
  const { toggle, seek, next, prev, changeVolume, toggleMute, toggleShuffle, cycleRepeat } = usePlayerActions()
  const [playStyle, setPlayStyle] = useState(() => localStorage.getItem('vawes-play-style') ?? 'prism')
  const [panelOpen, setPanelOpen] = useState(false)
  const { t } = useLanguage()

  useEffect(() => {
    const updateStyle = (event) => setPlayStyle(event.detail)
    window.addEventListener('vawes-play-style-change', updateStyle)
    return () => window.removeEventListener('vawes-play-style-change', updateStyle)
  }, [])

  useEffect(() => {
    const openQueue = () => setPanelOpen((open) => !open)
    const toggleFavoriteCurrent = () => {
      if (!current) return
      const isFavorite = favorites.some((id) => String(id) === String(current.id))
      void toggleFavorite(current.id).then((ok) => {
        if (ok) toast(isFavorite ? t('removedFromFavorites') : t('addedToFavorites'))
      })
    }
    window.addEventListener('vawes-open-queue', openQueue)
    window.addEventListener('vawes-toggle-favorite', toggleFavoriteCurrent)
    return () => {
      window.removeEventListener('vawes-open-queue', openQueue)
      window.removeEventListener('vawes-toggle-favorite', toggleFavoriteCurrent)
    }
  }, [current, favorites, t, toggleFavorite])

  useEffect(() => {
    if (!current) return undefined
    document.title = `${current.title} — ${current.artist} · VAWES`
    return () => {
      document.title = 'VAWES'
    }
  }, [current])

  if (!current) return null

  const color = catalog.playlists.find((p) => String(p.id) === String(current.playlist))?.color ?? 'violet'
  const pct = duration ? Math.min(100, (elapsed / duration) * 100) : 0
  const repeatLabel = repeat === 'one' ? t('repeatOne') : repeat === 'all' ? t('repeatAll') : t('repeatOff')
  const playbackMessage = status === 'loading'
    ? t('audioLoading')
    : status === 'unavailable'
      ? t('audioUnavailable')
      : status === 'error'
        ? t('audioError')
        : ''
  const queueIndex = queue.findIndex((song) => String(song.id) === String(current.id))
  const upcomingCount = queueIndex >= 0 ? queue.length - queueIndex - 1 : queue.length

  return (
    <>
      <footer className="player glass">
        <SoundWave playing={playing} />
        {/* Phone layout: a thin line along the bottom of the mini player shows the progress. */}
        <span className="m-progress" style={{ '--progress': `${pct}%` }} aria-hidden="true" />
        <button
          className="track-info"
          type="button"
          aria-label={`${t('openNowPlaying')}: ${current.title}`}
          title={t('openNowPlaying')}
          onClick={() => setPanelOpen(true)}
        >
          <Cover color={color} size="sm" image={current.cover_url} />
          <div>
            <p>{current.title}</p>
            <p className="muted">
              <ArtistLink id={current.artist_id}>{current.artist}</ArtistLink>
              {' · '}
              <AlbumLink id={current.album_id}>{current.album}</AlbumLink>
            </p>
            {playbackMessage && <p className="player-message" role="status">{playbackMessage}</p>}
          </div>
          <span className="track-info-open" aria-hidden="true"><Icon name="up" size={14} /></span>
        </button>
        <div className="controls">
          <button aria-label={t('shuffle')} aria-pressed={shuffle} className={`ctl-shuffle ${shuffle ? 'is-active' : ''}`} onClick={toggleShuffle}><Icon name="shuffle" /></button>
          <button className="ctl-prev" aria-label={t('previous')} onClick={prev}><Icon name="previous" /></button>
          <button id="playBtn" className={`play-style-${playStyle} ${playing ? 'is-playing' : ''}`} aria-label={playing ? t('pause') : t('play')} onClick={toggle}><Icon name={playing ? 'pause' : 'play'} size={15} /></button>
          <button aria-label={t('next')} onClick={next}><Icon name="next" /></button>
          <button aria-label={repeatLabel} title={repeatLabel} aria-pressed={repeat !== 'off'} className={`ctl-repeat ${repeat !== 'off' ? 'is-active' : ''}`} onClick={cycleRepeat}><Icon name={repeat === 'one' ? 'repeatOne' : 'repeat'} /></button>
          <button
            aria-label={`${t('queue')}${upcomingCount ? ` (${upcomingCount})` : ''}`}
            title={t('queue')}
            className={panelOpen ? 'is-active queue-button' : 'queue-button'}
            onClick={() => setPanelOpen(true)}
          >
            <Icon name="queue" />
            {upcomingCount > 0 && <span className="queue-badge">{upcomingCount > 99 ? '99+' : upcomingCount}</span>}
          </button>
          <MiniPlayer />
        </div>
        <div className="progress">
          <span>{fmt(elapsed)}</span>
          <div className={`timeline-shell ${playing ? 'is-playing' : ''}`} style={{ '--progress': `${pct}%` }}>
            <span className="timeline-glow" aria-hidden="true" />
            <input
              className="timeline"
              type="range"
              min="0"
              max={duration || current.duration_sec}
              step="1"
              value={Math.min(elapsed, duration || current.duration_sec)}
              onChange={(event) => seek(event.target.value)}
              aria-label={`${current.title} progress`}
            />
          </div>
          <span>{fmt(duration || current.duration_sec)}</span>
        </div>
        <div className="volume-control">
          <button aria-label={muted || volume === 0 ? t('unmute') : t('mute')} onClick={toggleMute}>
            <Icon name={muted || volume === 0 ? 'volumeMuted' : 'volume'} />
          </button>
          <input
            type="range"
            min="0"
            max="1"
            step="0.01"
            value={muted ? 0 : volume}
            aria-label={t('volume')}
            onChange={(event) => changeVolume(event.target.value)}
          />
        </div>
      </footer>
      <NowPlaying open={panelOpen} onClose={() => setPanelOpen(false)} playStyle={playStyle} />
    </>
  )
}
