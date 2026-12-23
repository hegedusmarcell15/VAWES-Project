import { lazy, Suspense, useCallback, useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { usePlayerActions, usePlayerState, usePlayerTime } from '../PlayerContext.jsx'
import { fmt } from '../catalogUtils.js'
import { useCatalog } from '../CatalogContext.jsx'
import Cover from './Cover.jsx'
import { useLanguage } from '../LanguageContext.jsx'
import Icon from './Icon.jsx'
import DevicesButton from '../devices/DevicesButton.jsx'
import RemixButton from '../remix/RemixButton.jsx'
import SidePanelButton from '../sidepanel/SidePanelButton.jsx'
import { isDesktop, showSidePanel, toggleSidePanel } from '../sidepanel/panelState.js'
import '../sidepanel/sidepanel.css'
import OffRecordButton from '../smart/OffRecordButton.jsx'
import { AlbumLink, ArtistLink } from './TrackLinks.jsx'
import SoundWave from './SoundWave.jsx'
import MiniPlayer from './MiniPlayer.jsx'
import { useText } from '../text.js'
import { toast } from '../toast.js'

const TEXT = {
  duck: { hu: 'D: halkabban', en: 'D: play quieter', zh: 'D：调低音量' },
  ducked: { hu: 'Most halkabban szól. Kattints ide, vagy nyomd meg a D billentyűt a rendes hangerőhöz.', en: 'Playing quieter. Click here or press D for the normal volume.', zh: '当前音量已调低。点击此处或按 D 键恢复正常音量。' },
}

// The full-screen player is downloaded the first time it is opened.
const NowPlaying = lazy(() => import('../nowplaying/NowPlaying.jsx'))

/** The times and the progress line. The only part of the bar that redraws while music plays. */
function PlayerProgress() {
  const { current, playing, duration } = usePlayerState()
  const { elapsed } = usePlayerTime()
  const { seek } = usePlayerActions()
  const total = duration || current.duration_sec
  const percent = duration ? Math.min(100, (elapsed / duration) * 100) : 0

  return (
    <>
      {/* Phone layout: a thin line along the bottom of the mini player shows the progress. */}
      <span className="m-progress" style={{ '--progress': `${percent}%` }} aria-hidden="true" />
      <div className="progress">
        <span>{fmt(elapsed)}</span>
        <div className={`timeline-shell ${playing ? 'is-playing' : ''}`} style={{ '--progress': `${percent}%` }}>
          <span className="timeline-glow" aria-hidden="true" />
          <input
            className="timeline"
            type="range"
            min="0"
            max={total}
            step="1"
            value={Math.min(elapsed, total)}
            onChange={(event) => seek(event.target.value)}
            aria-label={`${current.title} progress`}
          />
        </div>
        <span>{fmt(total)}</span>
      </div>
    </>
  )
}

export default function Player() {
  const { catalog, favorites, toggleFavorite } = useCatalog()
  const { current, playing, volume, muted, status, shuffle, repeat, queue, ducked } = usePlayerState()
  const { toggle, next, prev, changeVolume, toggleMute, toggleShuffle, cycleRepeat, toggleDuck } = usePlayerActions()
  const [playStyle, setPlayStyle] = useState(() => localStorage.getItem('vawes-play-style') ?? 'prism')
  const [panelOpen, setPanelOpen] = useState(false)
  const { t } = useLanguage()
  const say = useText(TEXT)
  const { pathname } = useLocation()
  const closePanel = useCallback(() => setPanelOpen(false), [])

  // Opening an artist or album page from the full-screen player closes it.
  useEffect(() => { setPanelOpen(false) }, [pathname])

  useEffect(() => {
    const updateStyle = (event) => setPlayStyle(event.detail)
    window.addEventListener('vawes-play-style-change', updateStyle)
    return () => window.removeEventListener('vawes-play-style-change', updateStyle)
  }, [])

  useEffect(() => {
    // On desktop the queue is in the side panel, on phones in the full-screen player.
    const openQueue = () => {
      if (!isDesktop()) {
        setPanelOpen((open) => !open)
      } else if (panelOpen) {
        setPanelOpen(false)
        showSidePanel('queue')
      } else {
        toggleSidePanel('queue')
      }
    }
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
  }, [current, favorites, panelOpen, t, toggleFavorite])

  useEffect(() => {
    if (!current) return undefined
    document.title = `${current.title} — ${current.artist} · VAWES`
    return () => {
      document.title = 'VAWES'
    }
  }, [current])

  if (!current) return null

  const silent = muted || volume === 0
  const quieter = ducked && !silent
  const muteLabel = silent ? t('unmute') : t('mute')
  const color = catalog.playlists.find((p) => String(p.id) === String(current.playlist))?.color ?? 'violet'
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
        <SoundWave playing={playing && !panelOpen} />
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
        <PlayerProgress />
        <div className="player-extras">
          <OffRecordButton />
          <RemixButton />
          <DevicesButton />
          <SidePanelButton />
        </div>
        <div className={`volume-control ${quieter ? 'is-ducked' : ''}`}>
          <button
            className={quieter ? 'is-ducked' : ''}
            aria-label={quieter ? say('ducked') : muteLabel}
            title={quieter ? say('ducked') : `${muteLabel} (M) · ${say('duck')}`}
            onClick={quieter ? toggleDuck : toggleMute}
          >
            <Icon name={silent ? 'volumeMuted' : 'volume'} />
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
      {panelOpen && (
        <Suspense fallback={null}>
          <NowPlaying onClose={closePanel} playStyle={playStyle} />
        </Suspense>
      )}
    </>
  )
}
