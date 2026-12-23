import { Link } from 'react-router-dom'
import { useEffect, useRef, useState } from 'react'
import { fmt } from '../catalogUtils.js'
import heroHeadlines from '../hero-headlines.json'
import { usePlayerActions, usePlayerState } from '../PlayerContext.jsx'
import { useCatalog } from '../CatalogContext.jsx'
import Cover, { resolveCoverSrc } from '../components/Cover.jsx'
import FavoriteButton from '../components/FavoriteButton.jsx'
import PlayingBars from '../components/PlayingBars.jsx'
import { ArtistLink } from '../components/TrackLinks.jsx'
import CatalogSkeleton from '../components/CatalogSkeleton.jsx'
import { useLanguage } from '../LanguageContext.jsx'
import { useAuth } from '../AuthContext.jsx'
import Icon from '../components/Icon.jsx'
import { useSongDragProps } from '../drag/SongDrag.jsx'
import ChristmasBanner from '../christmas/ChristmasBanner.jsx'
import FriendsListening from '../components/FriendsListening.jsx'
import { clearRecentlyPlayed, fetchRecentlyPlayed } from '../api/client.js'
import { RECENT_EVENT, resolveRecentIds, resolveRecentSongs } from '../recentUtils.js'
import { useText } from '../text.js'
import { toast } from '../toast.js'

const CLEARED = {
  cleared: {
    hu: 'Előzmények törölve. Az éves összefoglalód megmarad, azt annak az oldalán törölheted.',
    en: 'History cleared. Your Wrapped totals are kept; you can delete them on the Wrapped page.',
    zh: '历史已清除。年度回顾的数据会保留，可在年度回顾页面删除。',
  },
}

function getGreeting(t) {
  const hour = new Date().getHours()
  if (hour < 12) return t('morning')
  if (hour < 18) return t('afternoon')
  if (hour < 22) return t('evening')
  return t('night')
}

function getHeadline(language) {
  const headlines = heroHeadlines[language] ?? heroHeadlines.hu
  const storageKey = `vawes-hero-headline-${language}`
  const previous = localStorage.getItem(storageKey)
  const available = headlines.filter((headline) => headline !== previous)
  const next = available[Math.floor(Math.random() * available.length)] ?? headlines[0]
  localStorage.setItem(storageKey, next)
  return next
}

function DiscoverHome() {
  const { catalog, status } = useCatalog()
  const dragProps = useSongDragProps()
  const { current, playing, recent } = usePlayerState()
  const { play, toggle, clearRecent } = usePlayerActions()
  const say = useText(CLEARED)
  const { user } = useAuth()
  const { language, t, playlistName } = useLanguage()
  const displayName = user?.username ?? t('account')
  const [headline, setHeadline] = useState(() => getHeadline(language))
  const headlineLanguage = useRef(language)
  const [apiRecent, setApiRecent] = useState([])
  const [apiRecentStatus, setApiRecentStatus] = useState('idle') // idle | loading | ready | error
  useEffect(() => {
    if (headlineLanguage.current === language) return
    headlineLanguage.current = language
    setHeadline(getHeadline(language))
  }, [language])

  // Persisted history from the API; refreshed whenever a new play is recorded.
  const [recentTick, setRecentTick] = useState(0)
  useEffect(() => {
    const bump = () => setRecentTick((n) => n + 1)
    window.addEventListener(RECENT_EVENT, bump)
    return () => window.removeEventListener(RECENT_EVENT, bump)
  }, [])
  useEffect(() => {
    if (!user) return
    let active = true
    setApiRecentStatus('loading')
    // Fetch extra rows: repeats of the same song are collapsed below.
    fetchRecentlyPlayed(undefined, { page: 1, pageSize: 40 })
      .then((result) => {
        if (!active) return
        setApiRecent(result.items ?? [])
        setApiRecentStatus('ready')
      })
      .catch(() => {
        if (!active) return
        setApiRecentStatus('error')
      })
    return () => { active = false }
  }, [user, recentTick])

  const handleClearRecent = async () => {
    clearRecent()
    setApiRecent([])
    try {
      await clearRecentlyPlayed()
      toast(say('cleared'), 'info')
    } catch {
      // Local history is already cleared; the server copy is best-effort.
    }
  }

  const avatar = user?.avatarUrl ? resolveCoverSrc(user.avatarUrl) : (user ? (localStorage.getItem('vawes-avatar') ?? '') : '')
  const releaseTime = (song) => {
    const parsed = Date.parse(song.uploaded_at ?? song.UploadedAt ?? '')
    return Number.isFinite(parsed) ? parsed : 0
  }
  const releases = [...catalog.songs]
    .sort((a, b) => releaseTime(b) - releaseTime(a))
    .slice(0, 5)
  const featured = catalog.playlists.slice(0, 4)
  const picks = catalog.playlists.slice(0, 8)
  // Prefer the server history; fall back to the player's local list (signed out / API down).
  const recentSongs = apiRecentStatus === 'ready' && apiRecent.length > 0
    ? resolveRecentSongs(apiRecent, catalog.songs, 6)
    : resolveRecentIds(recent, catalog.songs, 6)
  if (status === 'loading') return <CatalogSkeleton rows={5} />

  return (
    <div className="discover">
      {/* Phone layout: big page title (the avatar button comes from Layout). */}
      <div className="page-head m-only"><h1>{t('home')}</h1></div>

      {/* Phone layout: large swipeable cards, one per playlist. */}
      {picks.length > 0 && (
        <section className="discover-section m-only m-picks-section">
          <h2 className="m-section-title">{t('curated')}</h2>
          <div className="m-picks">
            {picks.map((playlist) => (
              <Link key={playlist.id} className="m-pick" to={`/lista/${playlist.id}`} style={{ '--c': `var(--${playlist.color})` }}>
                {playlist.cover_url && <img src={resolveCoverSrc(playlist.cover_url)} alt="" loading="lazy" decoding="async" />}
                <span className="m-pick-copy">
                  <small>{t('playlists')}</small>
                  <strong>{playlistName(playlist.id)}</strong>
                  <span>{t('tracks', playlist.tracks, playlist.minutes)}</span>
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}

      <section className="welcome">
        <div className="hero-copy">
          <p className="greeting" aria-label={`${getGreeting(t)}, ${displayName}`}>
            <span>{getGreeting(t)}, {displayName}</span>
          </p>
          <p className="eyebrow">{t('discovery')}</p>
          <h1><span className="hero-line">{headline}</span></h1>
          <p className="welcome-copy">{t('welcome')}</p>
        </div>
        <div className={`welcome-orb ${avatar ? 'has-avatar' : ''}`} aria-hidden="true">
          {avatar ? <img src={avatar} alt="" /> : <span />}
        </div>
      </section>

      <ChristmasBanner />

      <FriendsListening />

      <section className="discover-section home-releases">
        <div className="section-heading">
          <div>
            <p className="eyebrow">{t('latest')}</p>
            <h2>{t('releases')}</h2>
          </div>
          <Link className="text-link" to="/dalok">{t('allTracks')} <Icon name="arrowRight" size={14} /></Link>
        </div>
        {status === 'ready' && releases.length === 0
          ? <p className="empty">{t('catalogEmpty')}</p>
          : <div className="release-list">
          {releases.map((song, index) => {
            const playlist = catalog.playlists.find((p) => String(p.id) === String(song.playlist))
            return (
              <div key={song.id} className={`release ${current.id === song.id ? 'active' : ''}`} {...dragProps(song)}>
                {current.id === song.id
                  ? <PlayingBars active={playing} className="release-bars" />
                  : <span className="release-number">{String(index + 1).padStart(2, '0')}</span>}
                <Cover color={playlist?.color ?? 'violet'} size="sm" image={song.cover_url} />
                <span className="release-copy">
                  <strong><button className="text-button" type="button" onClick={() => play(song)}>{song.title}</button></strong>
                  <small><ArtistLink id={song.artist_id}>{song.artist}</ArtistLink></small>
                </span>
                <span className="release-duration">{fmt(song.duration_sec)}</span>
                <FavoriteButton song={song} />
                <button className="release-play" type="button" aria-label={`${current.id === song.id && playing ? t('pause') : t('play')}: ${song.title}`} onClick={() => (current.id === song.id && playing ? toggle() : play(song))}><Icon name={current.id === song.id && playing ? 'pause' : 'play'} size={13} /></button>
              </div>
            )
          })}
          </div>}
      </section>

      {recentSongs.length > 0 && (
        <section className="discover-section home-recent">
          <div className="section-heading">
            <div>
              <p className="eyebrow">{t('forYou')}</p>
              <h2>{t('recent')}</h2>
            </div>
            <button className="text-button recent-clear" type="button" onClick={handleClearRecent}>{t('clearRecent')}</button>
          </div>
          <div className="recent-row">
            {recentSongs.map((song) => {
              const playlist = catalog.playlists.find((p) => String(p.id) === String(song.playlist))
              return (
                <button key={song.id} type="button" className={`recent-card ${current.id === song.id ? 'active' : ''}`} onClick={() => play(song, recentSongs)} {...dragProps(song)}>
                  <Cover color={playlist?.color ?? 'violet'} size="md" image={song.cover_url} />
                  <strong>{song.title}</strong>
                  <small>{song.artist}</small>
                </button>
              )
            })}
          </div>
        </section>
      )}

      <section className="discover-section home-moods">
        <div className="section-heading">
          <div>
            <p className="eyebrow">{t('curated')}</p>
            <h2>{t('moods')}</h2>
          </div>
          <Link className="text-link" to="/konyvtar">{t('playerLibrary')} <Icon name="arrowRight" size={14} /></Link>
        </div>
        <div className="mood-row">
          {featured.map((playlist) => (
            <Link key={playlist.id} className="mood-card" to={`/lista/${playlist.id}`}>
              <span className="mood-art" style={{ '--c': `var(--${playlist.color})` }}>
                {playlist.cover_url && <img src={resolveCoverSrc(playlist.cover_url)} alt="" loading="lazy" decoding="async" />}
              </span>
              <span><strong>{playlistName(playlist.id)}</strong><small>{t('tracks', playlist.tracks, playlist.minutes)}</small></span>
              <span className="mood-arrow"><Icon name="external" size={15} /></span>
            </Link>
          ))}
        </div>
      </section>
    </div>
  )
}

export default function Home() {
  return <DiscoverHome />
}
