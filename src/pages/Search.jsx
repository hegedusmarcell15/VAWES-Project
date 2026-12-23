import { Link, useSearchParams } from 'react-router-dom'
import { useEffect, useMemo, useRef, useState } from 'react'
import { apiGet } from '../api/client.js'
import { resolveCoverSrc } from '../components/Cover.jsx'
import { fmt, norm } from '../catalogUtils.js'
import { usePlayerActions, usePlayerState } from '../PlayerContext.jsx'
import { useCatalog } from '../CatalogContext.jsx'
import Cover from '../components/Cover.jsx'
import CatalogSkeleton from '../components/CatalogSkeleton.jsx'
import FavoriteButton from '../components/FavoriteButton.jsx'
import TrackMenu from '../components/TrackMenu.jsx'
import TrackTitle, { AlbumCell } from '../components/TrackTitle.jsx'
import { AlbumLink, ArtistLink } from '../components/TrackLinks.jsx'
import { useLanguage } from '../LanguageContext.jsx'
import Icon from '../components/Icon.jsx'
import { useSongDragProps } from '../drag/SongDrag.jsx'
import { usePrefs } from '../prefs/PrefsContext.jsx'
import AiLabel from '../smart/AiLabel.jsx'
import BlockedLabel from '../smart/BlockedLabel.jsx'
import LyricResults from '../smart/LyricResults.jsx'
import { useLyricSearch } from '../smart/useLyricSearch.js'
import { isLyricQuery } from '../smart/lyricSearch.js'

const RECENT_KEY = 'vawes-recent-searches'
const PEOPLE = 'people'
const PEOPLE_TEXT = {
  chip: { hu: 'Felhasználók', en: 'Users', zh: '用户' },
  group: { hu: 'Felhasználók', en: 'Users', zh: '用户' },
  followers: { hu: 'követő', en: 'followers', zh: '粉丝' },
  following: { hu: 'Követed', en: 'Following', zh: '已关注' },
  hint: { hu: 'Írd be valakinek a nevét.', en: 'Type someone’s name.', zh: '输入用户名进行搜索。' },
}
const people = (key, language) => PEOPLE_TEXT[key]?.[language] ?? PEOPLE_TEXT[key].en

function readRecentSearches() {
  try {
    const saved = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]')
    return Array.isArray(saved) ? saved.filter((value) => typeof value === 'string').slice(0, 8) : []
  } catch {
    return []
  }
}

function matches(value, query) {
  return norm(value).includes(query)
}

export default function Search() {
  const { catalog, status } = useCatalog()
  const dragProps = useSongDragProps()
  const [q, setQ] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState('')
  const [searchParams] = useSearchParams()
  const [chip, setChip] = useState(() => (searchParams.get('people') ? PEOPLE : 'all'))
  const [recent, setRecent] = useState(readRecentSearches)
  const [users, setUsers] = useState([])
  const searchInputRef = useRef(null)
  const { current, playing } = usePlayerState()
  const { play } = usePlayerActions()
  const { t, playlistName, language } = useLanguage()
  const { prefs, isHidden } = usePrefs()
  const term = q.trim()
  const query = norm(debouncedQuery)
  const active = query !== '' || chip !== 'all'
  const chips = [
    { id: 'all', name: t('all') },
    { id: PEOPLE, name: people('chip', language) },
    ...catalog.playlists.slice(0, 4).map((p) => ({ ...p, name: playlistName(p.id) })),
  ]

  // Users come from the API (the catalog only holds music).
  useEffect(() => {
    // The Users chip lists everyone (newest search first); "All" adds a few matching users to results.
    const wantUsers = chip === PEOPLE || (chip === 'all' && debouncedQuery !== '')
    if (!wantUsers) {
      setUsers([])
      return undefined
    }
    const controller = new AbortController()
    const size = chip === PEOPLE ? 30 : 6
    apiGet(`profiles?search=${encodeURIComponent(debouncedQuery)}&pageSize=${size}`, { signal: controller.signal })
      .then((data) => setUsers(data.items ?? []))
      .catch(() => { if (!controller.signal.aborted) setUsers([]) })
    return () => controller.abort()
  }, [chip, debouncedQuery])

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQuery(q.trim()), 250)
    return () => window.clearTimeout(timer)
  }, [q])

  useEffect(() => {
    const focusSearch = () => searchInputRef.current?.focus()
    window.addEventListener('vawes-focus-search-input', focusSearch)
    return () => window.removeEventListener('vawes-focus-search-input', focusSearch)
  }, [])

  useEffect(() => {
    if (!query || query !== norm(term)) return
    const next = [term, ...recent.filter((item) => norm(item) !== query)].slice(0, 8)
    setRecent(next)
    localStorage.setItem(RECENT_KEY, JSON.stringify(next))
  }, [query, term])

  const results = useMemo(() => {
    if (chip === PEOPLE) return { songs: [], artists: [], albums: [], playlists: [] }
    const songs = catalog.songs.filter((song) => {
      if (prefs.hideAi && song.is_ai) return false
      if (chip !== 'all') {
        const selected = catalog.playlists.find((playlist) => String(playlist.id) === String(chip))
        if (!(selected?.song_ids ?? []).some((id) => String(id) === String(song.id))) return false
      }
      return !query || [song.title, song.artist, song.album].some((field) => matches(field, query))
    })
    const artists = query ? catalog.artists.filter((artist) => matches(artist.name, query)) : []
    const albums = query
      ? catalog.albums.filter((album) => [album.title, album.artist].some((field) => matches(field, query)))
      : []
    const playlists = query ? catalog.playlists.filter((playlist) => matches(playlist.name, query)) : []
    return { songs: songs.slice(0, 10), artists: artists.slice(0, 6), albums: albums.slice(0, 6), playlists: playlists.slice(0, 6) }
  }, [catalog, chip, prefs.hideAi, query])

  // A longer text may be a line from a song. Only then, and only without other results, are new lyrics looked up.
  const found = results.songs.length + results.artists.length + results.albums.length + results.playlists.length
  const longText = isLyricQuery(debouncedQuery)
  const lyrics = useLyricSearch(debouncedQuery, {
    enabled: status !== 'loading' && chip === 'all' && query.length >= 4 && (longText || results.songs.length <= 2),
    lookUp: longText && found === 0,
  })

  if (status === 'loading') return <CatalogSkeleton rows={7} />

  const hasResults = users.length > 0 || lyrics.matches.length > 0 || Object.values(results).some((group) => group.length > 0)
  const usersSection = users.length > 0 && (
    <section className="search-section">
      <h2>{people('group', language)}</h2>
      <div className="entity-grid user-results">
        {users.map((person) => (
          <Link key={person.id} className="entity-card glass user-result" to={`/u/${person.id}`}>
            <span className="user-result-avatar">
              {person.avatarUrl
                ? <img src={resolveCoverSrc(person.avatarUrl)} alt="" loading="lazy" referrerPolicy="no-referrer" />
                : <span aria-hidden="true">{(person.username ?? '?').trim().charAt(0).toUpperCase()}</span>}
            </span>
            <strong>{person.username}</strong>
            <small>{person.isFollowing ? people('following', language) : `${person.followers} ${people('followers', language)}`}</small>
          </Link>
        ))}
      </div>
    </section>
  )
  const clearRecent = () => {
    setRecent([])
    localStorage.removeItem(RECENT_KEY)
  }

  return (
    <>
      {/* Phone layout: big page title like the other tabs. */}
      <div className="page-head m-only"><h1>{t('search')}</h1></div>
      <div className={`search-box ${term ? 'has-text' : ''}`}>
        <button className="ico" type="button" aria-label={t('search')} onClick={() => searchInputRef.current?.focus()}><Icon name="search" size={18} /></button>
        <input ref={searchInputRef} type="search" value={q} onChange={(event) => setQ(event.target.value)} autoComplete="off"
          placeholder={t('searchPlaceholder')} aria-label={t('search')} />
        {term && <button className="clear" aria-label={t('clear')} onClick={() => setQ('')}><Icon name="close" size={15} /></button>}
      </div>

      <div className="chips">
        {chips.map((item) => (
          <button key={item.id} className={`chip ${chip === item.id ? 'on' : ''}`} onClick={() => setChip(item.id)}>{item.name}</button>
        ))}
      </div>

      {!active ? (
        <>
          {recent.length > 0 && (
            <section className="search-section">
              <div className="section-heading">
                <h2>{t('recentSearches')}</h2>
                <button className="text-button" type="button" onClick={clearRecent}>{t('clearRecent')}</button>
              </div>
              <div className="recent-searches">
                {recent.map((item) => <button className="chip" key={item} type="button" onClick={() => setQ(item)}>{item}</button>)}
              </div>
            </section>
          )}
          <section className="search-section">
            <h2>{t('browseMoods')}</h2>
            <div className="tiles">
              {catalog.playlists.slice(0, 12).map((playlist) => (
                <button key={playlist.id} className="tile" style={{ '--c': `var(--${playlist.color})` }} onClick={() => setChip(playlist.id)}>
                  {playlistName(playlist.id)}
                </button>
              ))}
            </div>
          </section>
        </>
      ) : !hasResults ? (
        chip === PEOPLE && !term
          ? <p className="empty">{people('hint', language)}</p>
          : (
            <>
              <p className="empty">{t('noResults')} <b>{term}</b>. {t('tryAgain')}</p>
              <LyricResults lyrics={lyrics} query={debouncedQuery} />
            </>
          )
      ) : (
        <div className="search-results">
          {chip === PEOPLE && usersSection}
          {results.songs.length > 0 && (
            <section className="search-section">
              <h2>{t('songsGroup')}</h2>
              <table>
                <thead><tr><th>{t('title')}</th><th className="col-album">{t('album')}</th><th>{t('duration')}</th><th /></tr></thead>
                <tbody>
                  {results.songs.map((song) => {
                    return (
                      <tr
                        key={song.id}
                        className={`row ${current.id === song.id ? 'playing' : ''} ${isHidden(song) ? 'smart-dimmed' : ''}`}
                        {...dragProps(song)}
                        onClick={() => play(song)}
                      >
                        <td>
                          <div className="smart-title">
                            <TrackTitle song={song} active={current.id === song.id} playing={playing} />
                            <AiLabel song={song} />
                            <BlockedLabel song={song} />
                          </div>
                        </td>
                        <td className="col-album"><AlbumCell song={song} /></td>
                        <td>{fmt(song.duration_sec)}</td>
                        <td><FavoriteButton song={song} /><TrackMenu song={song} /></td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </section>
          )}
          <LyricResults lyrics={lyrics} query={debouncedQuery} />
          {chip !== PEOPLE && usersSection}
          {results.artists.length > 0 && (
            <section className="search-section">
              <h2>{t('artistsGroup')}</h2>
              <div className="entity-grid">
                {results.artists.map((artist) => (
                  <ArtistLink key={artist.id} id={artist.id}>
                    <span className="entity-card glass">
                      <Cover color="violet" size="big" image={artist.cover_url} />
                      <strong>{artist.name}</strong><small>{t('artist')}</small>
                    </span>
                  </ArtistLink>
                ))}
              </div>
            </section>
          )}
          {results.albums.length > 0 && (
            <section className="search-section">
              <h2>{t('albumsGroup')}</h2>
              <div className="entity-grid">
                {results.albums.map((album) => (
                  <AlbumLink key={album.id} id={album.id}>
                    <span className="entity-card glass">
                      <Cover color="violet" size="big" image={album.cover_url} />
                      <strong>{album.title}</strong><small>{album.artist}</small>
                    </span>
                  </AlbumLink>
                ))}
              </div>
            </section>
          )}
          {results.playlists.length > 0 && (
            <section className="search-section">
              <h2>{t('playlistsGroup')}</h2>
              <div className="entity-grid">
                {results.playlists.map((playlist) => (
                  <Link key={playlist.id} className="entity-card glass" to={`/lista/${encodeURIComponent(playlist.id)}`}>
                    <Cover color={playlist.color} size="big" image={playlist.cover_url} />
                    <strong>{playlistName(playlist.id)}</strong><small>{t('tracks', playlist.tracks, playlist.minutes)}</small>
                  </Link>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </>
  )
}
