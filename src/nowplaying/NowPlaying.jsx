import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useAuth } from '../AuthContext.jsx'
import { useCatalog } from '../CatalogContext.jsx'
import { useLanguage } from '../LanguageContext.jsx'
import { usePlayerActions, usePlayerState } from '../PlayerContext.jsx'
import { useTheme } from '../ThemeContext.jsx'
import { Snow } from '../christmas/ChristmasScene.jsx'
import { resolveCoverSrc } from '../components/Cover.jsx'
import CoverBlur from '../components/CoverBlur.jsx'
import Dropdown from '../components/Dropdown.jsx'
import FavoriteButton from '../components/FavoriteButton.jsx'
import Icon from '../components/Icon.jsx'
import SoundWave from '../components/SoundWave.jsx'
import { AlbumLink, ArtistLink } from '../components/TrackLinks.jsx'
import DevicesButton from '../devices/DevicesButton.jsx'
import { useDevices } from '../devices/DevicesProvider.jsx'
import { TEXT as DEVICE_TEXT } from '../devices/text.js'
import RemixButton from '../remix/RemixButton.jsx'
import { useText } from '../text.js'
import { toast } from '../toast.js'
import LyricsPanel from './LyricsPanel.jsx'
import SeekBar, { SleepTime } from './SeekBar.jsx'
import Shelf from './Shelf.jsx'
import { sleeveColors } from './Sleeve.jsx'
import UpNext from './UpNext.jsx'
import useThrowCover from './useThrowCover.js'
import './nowplaying.css'

const SPEEDS = [0.75, 1, 1.25, 1.5]
const VIEW_KEY = 'vawes-now-playing-view'

/** Shuffle, previous, play, next, repeat. */
function Controls({ playStyle }) {
  const { t } = useLanguage()
  const { playing, shuffle, repeat } = usePlayerState()
  const { toggle, next, prev, toggleShuffle, cycleRepeat } = usePlayerActions()
  const repeatLabel = repeat === 'one' ? t('repeatOne') : repeat === 'all' ? t('repeatAll') : t('repeatOff')

  return (
    <div className="np-controls">
      <button type="button" className={shuffle ? 'is-active' : ''} aria-label={t('shuffle')} aria-pressed={shuffle} onClick={toggleShuffle}>
        <Icon name="shuffle" size={20} />
      </button>
      <button type="button" className="np-skip" aria-label={t('previous')} onClick={prev}>
        <Icon name="previous" size={28} />
      </button>
      <button type="button" className={`np-play play-style-${playStyle} ${playing ? 'is-playing' : ''}`} aria-label={playing ? t('pause') : t('play')} onClick={toggle}>
        <Icon name={playing ? 'pause' : 'play'} size={28} />
      </button>
      <button type="button" className="np-skip" aria-label={t('next')} onClick={next}>
        <Icon name="next" size={28} />
      </button>
      <button type="button" className={repeat !== 'off' ? 'is-active' : ''} aria-label={repeatLabel} title={repeatLabel} aria-pressed={repeat !== 'off'} onClick={cycleRepeat}>
        <Icon name={repeat === 'one' ? 'repeatOne' : 'repeat'} size={20} />
      </button>
    </div>
  )
}

function Volume() {
  const { t } = useLanguage()
  const { volume, muted } = usePlayerState()
  const { changeVolume, toggleMute } = usePlayerActions()
  const silent = muted || volume === 0

  return (
    <div className="np-volume">
      <button type="button" aria-label={silent ? t('unmute') : t('mute')} onClick={toggleMute}>
        <Icon name={silent ? 'volumeMuted' : 'volume'} size={20} />
      </button>
      <input
        type="range"
        min="0"
        max="1"
        step="0.01"
        value={muted ? 0 : volume}
        style={{ '--fill': `${muted ? 0 : volume * 100}%` }}
        aria-label={t('volume')}
        onChange={(event) => changeVolume(event.target.value)}
      />
    </div>
  )
}

function SpeedButton() {
  const { t } = useLanguage()
  const { speed: normalSpeed, remix } = usePlayerState()
  const { setSpeed, setRemix } = usePlayerActions()
  // A remix has its own speed. The button shows and changes the one you hear.
  const speed = remix?.speed ?? normalSpeed
  const nextSpeed = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length]
  const change = () => (remix ? setRemix({ ...remix, speed: nextSpeed }) : setSpeed(nextSpeed))

  return (
    <button type="button" className="np-speed" aria-label={`${t('playbackSpeed')}: ${speed}×`} title={t('playbackSpeed')} onClick={change}>
      {speed}×
    </button>
  )
}

function AddToPlaylist({ song }) {
  const { user } = useAuth()
  const { catalog, addSongsToPlaylist } = useCatalog()
  const { t, playlistName } = useLanguage()
  const playlists = catalog.playlists.filter((playlist) => playlist.type === 'mine')

  const addSong = async (playlistId) => {
    const playlist = playlists.find((item) => String(item.id) === String(playlistId))
    const songIds = (playlist.song_ids ?? []).map(String)
    if (songIds.includes(String(song.id))) {
      toast(t('playlistAddDuplicate'), 'info')
      return
    }
    try {
      await addSongsToPlaylist(playlist.id, [song.id])
    } catch (error) {
      toast(error.message, 'error')
    }
  }

  if (!user || playlists.length === 0) return null
  return (
    <Dropdown
      className="np-add"
      value=""
      onChange={addSong}
      placeholder={t('addToPlaylist')}
      ariaLabel={t('addToPlaylist')}
      options={playlists.map((playlist) => ({ value: playlist.id, label: playlistName(playlist.id) }))}
    />
  )
}

/** The full-screen player. It is only on the page while it is open. */
export default function NowPlaying({ onClose, playStyle }) {
  const { t } = useLanguage()
  const { christmas } = useTheme()
  const { current, playing, queue } = usePlayerState()
  // What stands next to the cover: 'covers', 'lyrics' or 'queue'.
  const [view, setView] = useState(() => localStorage.getItem(VIEW_KEY) ?? 'covers')
  const windowRef = useRef(null)
  const touchStart = useRef(0)
  const say = useText(DEVICE_TEXT)
  const { online, throwSong } = useDevices()
  const canThrow = online.length > 0
  const { showHint, ...throwTouches } = useThrowCover({ enabled: canThrow, flies: online.length === 1, onThrow: () => throwSong(current) })

  // Focus the window (not a button), so Space still plays and pauses.
  useEffect(() => {
    const focusedBefore = document.activeElement
    windowRef.current.focus()
    return () => focusedBefore?.focus?.()
  }, [])

  useEffect(() => {
    const onKey = (event) => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  const upcoming = useMemo(() => {
    const index = queue.findIndex((song) => String(song.id) === String(current.id))
    return queue.slice(index + 1)
  }, [current, queue])

  // Pressing the button of the open view goes back to the covers.
  const toggleView = (name) => {
    const nextView = view === name ? 'covers' : name
    setView(nextView)
    localStorage.setItem(VIEW_KEY, nextView)
  }

  // Phone: the window follows the finger down, and closes if it was pulled far enough.
  const onTouchMove = (event) => {
    const moved = Math.max(0, event.touches[0].clientY - touchStart.current)
    windowRef.current.style.transform = `translateY(${moved}px)`
  }
  const onTouchEnd = (event) => {
    const moved = event.changedTouches[0].clientY - touchStart.current
    if (moved > 90) onClose()
    else windowRef.current.style.transform = ''
  }

  const coverSrc = resolveCoverSrc(current.cover_url)

  return createPortal(
    <section className={`np view-${view} ${playing ? 'is-playing' : ''} ${canThrow ? 'can-throw' : ''}`} role="dialog" aria-modal="true" aria-labelledby="np-title" tabIndex={-1} ref={windowRef}>
      <div className="np-light" style={{ backgroundColor: coverSrc ? undefined : sleeveColors(current)[0] }} aria-hidden="true">
        {coverSrc && <CoverBlur key={coverSrc} src={coverSrc} calm />}
        {christmas && <Snow />}
      </div>

      <div className="np-stage">
        <header
          className="np-top"
          onTouchStart={(event) => { touchStart.current = event.touches[0].clientY }}
          onTouchMove={onTouchMove}
          onTouchEnd={onTouchEnd}
        >
          <p>
            {t('nowPlaying')}
            {showHint && view === 'covers' && <small className="np-throw-hint">{online.length === 1 ? say('flick', online[0].name) : say('flickMany')}</small>}
          </p>
          <div className="np-top-buttons">
            <RemixButton className="" />
            <DevicesButton className="" />
            <button type="button" aria-label={t('close')} title={t('close')} onClick={onClose}><Icon name="down" size={24} /></button>
          </div>
        </header>

        {/* Phone: flick the cover up to play the song on another device. */}
        <div className="np-throw" {...throwTouches}><Shelf upcoming={upcoming} /></div>
        {view === 'lyrics' && <div className="np-view glass"><LyricsPanel song={current} /></div>}
        {view === 'queue' && <div className="np-view glass"><UpNext songs={upcoming} /></div>}
      </div>

      <SeekBar />

      <div className="np-deck glass">
        <SoundWave playing={playing} />
        <div className="np-name">
          <h2 id="np-title" className={current.title.length > 16 ? 'is-long' : ''}>{current.title}</h2>
          <p>
            <ArtistLink id={current.artist_id}>{current.artist}</ArtistLink>
            {current.album && <span className="np-album"><AlbumLink id={current.album_id}>{current.album}</AlbumLink></span>}
          </p>
        </div>
        <FavoriteButton song={current} className="np-favorite" />
        <Controls playStyle={playStyle} />
        <div className="np-tools">
          <SleepTime />
          <SpeedButton />
          <AddToPlaylist song={current} />
          <button type="button" className="np-view-button" aria-pressed={view === 'lyrics'} onClick={() => toggleView('lyrics')}>
            <Icon name="text" size={18} />{t('lyrics')}
          </button>
          <button type="button" className="np-view-button" aria-pressed={view === 'queue'} onClick={() => toggleView('queue')}>
            <Icon name="queue" size={18} />{t('queue')}
          </button>
          <Volume />
        </div>
      </div>
    </section>,
    document.body,
  )
}
