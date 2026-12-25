import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { apiGet } from '../api/client.js'
import { songsOfArtist } from '../artists.js'
import { useCatalog } from '../CatalogContext.jsx'
import { norm } from '../catalogUtils.js'
import CatalogSkeleton from '../components/CatalogSkeleton.jsx'
import { resolveCoverSrc } from '../components/Cover.jsx'
import SearchField from '../components/SearchField.jsx'
import SongTable from '../components/SongTable.jsx'
import { AlbumLink, ArtistLink } from '../components/TrackLinks.jsx'
import { useLanguage } from '../LanguageContext.jsx'
import { coverOf, coversOf, songsOf } from '../library/libraryUtils.js'
import PlaylistArt from '../library/PlaylistArt.jsx'
import { useSongVisibility } from '../menu/useSongVisibility.js'
import { usePlayerActions } from '../PlayerContext.jsx'
import { searchSongs } from '../playlist/suggest.js'
import BlockedLabel from '../smart/BlockedLabel.jsx'
import LyricResults from '../smart/LyricResults.jsx'
import { isLyricQuery } from '../smart/lyricSearch.js'
import { useLyricSearch } from '../smart/useLyricSearch.js'
import { useText } from '../text.js'
import '../library/library.css'
import '../playlist/playlist.css'

const TEXT = {
  users: { hu: 'Felhasználók', en: 'Users', zh: '用户' },
  followers: { hu: (count) => `${count} követő`, en: (count) => `${count} followers`, zh: (count) => `${count} 位粉丝` },
  following: { hu: 'Követed', en: 'Following', zh: '已关注' },
  hint: { hu: 'Írd be valakinek a nevét.', en: 'Type someone’s name.', zh: '输入用户名进行搜索。' },
  all: { hu: (count) => `Mind a ${count} szám`, en: (count) => `All ${count} songs`, zh: (count) => `全部 ${count} 首歌曲` },
  less: { hu: 'Kevesebb', en: 'Show less', zh: '收起' },
}

const RECENT_KEY = 'vawes-recent-searches'
const FIRST_SONGS = 8
const CARDS = 6

function readRecentSearches() {
  try {
    const saved = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]')
    return Array.isArray(saved) ? saved.filter((value) => typeof value === 'string').slice(0, 8) : []
  } catch {
    return []
  }
}

/** One group of results, with its title. Nothing at all when it's empty. */
function Cards({ title, items, children }) {
  if (!items.length) return null
  return (
    <section className="search-section">
      <h2>{title}</h2>
      <div className="pp-cards">{items.map(children)}</div>
    </section>
  )
}

export default function Search() {
  const { catalog, status } = useCatalog()
  const { withoutAi } = useSongVisibility()
  const { play } = usePlayerActions()
  const { t } = useLanguage()
  const say = useText(TEXT)
  const [searchParams] = useSearchParams()
  const [typed, setTyped] = useState('')
  const [text, setText] = useState('') // what is typed, once the typing stops
  const [onlyUsers, setOnlyUsers] = useState(Boolean(searchParams.get('people')))
  const [showAll, setShowAll] = useState(false)
  const [recent, setRecent] = useState(readRecentSearches)
  const [users, setUsers] = useState([])
  const inputRef = useRef(null)
  const query = norm(text)

  useEffect(() => {
    const timer = window.setTimeout(() => { setText(typed.trim()); setShowAll(false) }, 200)
    return () => window.clearTimeout(timer)
  }, [typed])

  useEffect(() => {
    const focusSearch = () => inputRef.current?.focus()
    window.addEventListener('vawes-focus-search-input', focusSearch)
    return () => window.removeEventListener('vawes-focus-search-input', focusSearch)
  }, [])

  // Remember a search after two quiet seconds, so half-typed words don't end up in the list.
  useEffect(() => {
    if (text.length < 2 || onlyUsers) return undefined
    const timer = window.setTimeout(() => {
      setRecent((current) => {
        const next = [text, ...current.filter((item) => norm(item) !== norm(text))].slice(0, 8)
        localStorage.setItem(RECENT_KEY, JSON.stringify(next))
        return next
      })
    }, 2000)
    return () => window.clearTimeout(timer)
  }, [text, onlyUsers])

  // Users come from the server, the catalog only holds music.
  useEffect(() => {
    if (!onlyUsers && !text) {
      setUsers([])
      return undefined
    }
    const controller = new AbortController()
    apiGet(`profiles?search=${encodeURIComponent(text)}&pageSize=${onlyUsers ? 30 : CARDS}`, { signal: controller.signal })
      .then((data) => setUsers(data.items ?? []))
      .catch(() => { if (!controller.signal.aborted) setUsers([]) })
    return () => controller.abort()
  }, [text, onlyUsers])

  const songsById = useMemo(() => new Map(catalog.songs.map((song) => [String(song.id), song])), [catalog.songs])
  const results = useMemo(() => {
    if (onlyUsers || !query) return { songs: [], artists: [], albums: [], playlists: [] }
    const has = (value) => norm(value ?? '').includes(query)
    return {
      songs: searchSongs(withoutAi(catalog.songs), text, 100),
      artists: catalog.singleArtists.filter((artist) => has(artist.name)).slice(0, CARDS),
      albums: catalog.albums.filter((album) => has(album.title) || has(album.artist)).slice(0, CARDS),
      playlists: catalog.playlists.filter((playlist) => has(playlist.name)).slice(0, CARDS),
    }
  }, [catalog, onlyUsers, query, text, withoutAi])

  // A longer text may be a line from a song. Only then, and only without other results, are new lyrics looked up.
  const found = results.songs.length + results.artists.length + results.albums.length + results.playlists.length
  const longText = isLyricQuery(text)
  const lyrics = useLyricSearch(text, {
    enabled: status !== 'loading' && !onlyUsers && query.length >= 4 && (longText || results.songs.length <= 2),
    lookUp: longText && found === 0,
  })

  if (status === 'loading') return <CatalogSkeleton rows={7} />

  const nothing = found === 0 && users.length === 0 && lyrics.matches.length === 0

  const artistCard = (artist) => (
    <ArtistLink key={artist.id} id={artist.id}>
      <PlaylistArt color="violet" covers={coverOf(artist, songsOfArtist(catalog.songs, artist))} className="is-round" />
      <strong>{artist.name}</strong>
    </ArtistLink>
  )
  const albumCard = (album) => (
    <AlbumLink key={album.id} id={album.id}>
      <PlaylistArt color="violet" covers={coverOf(album, catalog.songs.filter((song) => song.album_id === album.id))} />
      <strong>{album.title}</strong><small>{album.artist}</small>
    </AlbumLink>
  )
  const playlistCard = (playlist) => (
    <Link key={playlist.id} to={`/lista/${encodeURIComponent(playlist.id)}`}>
      <PlaylistArt color={playlist.color} covers={coversOf(playlist, songsOf(playlist, songsById))} />
      <strong>{playlist.name}</strong><small>{t('tracks', playlist.tracks, playlist.minutes)}</small>
    </Link>
  )
  const userCard = (person) => (
    <Link key={person.id} to={`/u/${person.id}`}>
      <span className="user-result-avatar">
        {person.avatarUrl
          ? <img src={resolveCoverSrc(person.avatarUrl)} alt="" loading="lazy" referrerPolicy="no-referrer" />
          : <span aria-hidden="true">{(person.username ?? '?').trim().charAt(0).toUpperCase()}</span>}
      </span>
      <strong>{person.username}</strong>
      <small>{person.isFollowing ? say('following') : say('followers', person.followers)}</small>
    </Link>
  )
  const clearRecent = () => {
    setRecent([])
    localStorage.removeItem(RECENT_KEY)
  }

  return (
    <div className="pp-page">
      {/* Phone layout: big page title like the other tabs. */}
      <div className="page-head m-only"><h1>{t('search')}</h1></div>
      <div className="lib-bar pp-search">
        <SearchField value={typed} onChange={setTyped} label={t('searchPlaceholder')} inputRef={inputRef} />
        <div className="lib-switch">
          <button type="button" aria-pressed={!onlyUsers} onClick={() => setOnlyUsers(false)}>{t('all')}</button>
          <button type="button" aria-pressed={onlyUsers} onClick={() => setOnlyUsers(true)}>{say('users')}</button>
        </div>
      </div>

      {!text && !onlyUsers && (
        <>
          {recent.length > 0 && (
            <section className="search-section">
              <div className="section-heading">
                <h2>{t('recentSearches')}</h2>
                <button className="pa-all" type="button" onClick={clearRecent}>{t('clearRecent')}</button>
              </div>
              <div className="recent-searches">
                {recent.map((item) => <button className="chip" key={item} type="button" onClick={() => setTyped(item)}>{item}</button>)}
              </div>
            </section>
          )}
          <Cards title={t('artistsGroup')} items={catalog.singleArtists.slice(0, 12)}>{artistCard}</Cards>
          <Cards title={t('albumsGroup')} items={catalog.albums.slice(-12).reverse()}>{albumCard}</Cards>
          <Cards title={t('playlistsGroup')} items={catalog.playlists.slice(0, 12)}>{playlistCard}</Cards>
        </>
      )}

      {onlyUsers && (users.length > 0
        ? <Cards title={say('users')} items={users}>{userCard}</Cards>
        : <p className="empty">{text ? <>{t('noResults')} <b>{text}</b>. {t('tryAgain')}</> : say('hint')}</p>)}

      {text && !onlyUsers && (
        <>
          {nothing && <p className="empty">{t('noResults')} <b>{text}</b>. {t('tryAgain')}</p>}
          {results.songs.length > 0 && (
            <section className="search-section">
              <div className="section-heading">
                <h2>{t('songsGroup')}</h2>
                {results.songs.length > FIRST_SONGS && (
                  <button className="pa-all" type="button" onClick={() => setShowAll(!showAll)}>{showAll ? say('less') : say('all', results.songs.length)}</button>
                )}
              </div>
              <SongTable
                songs={showAll ? results.songs : results.songs.slice(0, FIRST_SONGS)}
                onPlay={(song) => play(song)}
                label={(song) => <BlockedLabel song={song} />}
              />
            </section>
          )}
          <LyricResults lyrics={lyrics} query={text} />
          <Cards title={t('artistsGroup')} items={results.artists}>{artistCard}</Cards>
          <Cards title={t('albumsGroup')} items={results.albums}>{albumCard}</Cards>
          <Cards title={t('playlistsGroup')} items={results.playlists}>{playlistCard}</Cards>
          <Cards title={say('users')} items={users}>{userCard}</Cards>
        </>
      )}
    </div>
  )
}
