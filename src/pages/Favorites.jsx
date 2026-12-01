import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { fmt, norm, shuffleSongs, totalMinutes } from '../catalogUtils.js'
import { useCatalog } from '../CatalogContext.jsx'
import { usePlayerActions, usePlayerState } from '../PlayerContext.jsx'
import CatalogSkeleton from '../components/CatalogSkeleton.jsx'
import FavoriteButton from '../components/FavoriteButton.jsx'
import PlayingBars from '../components/PlayingBars.jsx'
import SortPicker from '../components/SortPicker.jsx'
import TrackMenu from '../components/TrackMenu.jsx'
import { AlbumLink, ArtistLink } from '../components/TrackLinks.jsx'
import { useLanguage } from '../LanguageContext.jsx'
import { useAuth } from '../AuthContext.jsx'
import Icon from '../components/Icon.jsx'

export default function Favorites() {
  const { user } = useAuth()
  const { catalog, favorites, favoriteError, status } = useCatalog()
  const { current, playing } = usePlayerState()
  const { play, playQueue } = usePlayerActions()
  const { t } = useLanguage()
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState(() => {
    try {
      const saved = localStorage.getItem('vawes-favorites-sort')
      return ['added', 'name', 'artist', 'length'].includes(saved) ? saved : 'added'
    } catch {
      return 'added'
    }
  })
  useEffect(() => {
    try {
      localStorage.setItem('vawes-favorites-sort', sort)
    } catch {
      // Sorting preference is a convenience, not a requirement.
    }
  }, [sort])
  const allSongs = useMemo(() => catalog.songs.filter((song) => favorites.some((id) => String(id) === String(song.id))), [catalog.songs, favorites])
  const songs = useMemo(() => {
    const needle = norm(query.trim())
    return allSongs
      .filter((song) => !needle || [song.title, song.artist, song.album].some((field) => norm(field).includes(needle)))
      .sort((a, b) =>
        sort === 'name' ? a.title.localeCompare(b.title, 'hu')
          : sort === 'artist' ? String(a.artist).localeCompare(String(b.artist), 'hu')
            : sort === 'length' ? b.duration_sec - a.duration_sec
              : 0)
  }, [allSongs, query, sort])
  const minutes = totalMinutes(songs)

  if (status === 'loading') return <CatalogSkeleton rows={6} />
  return (
    <>
      <div className="page-head">
        <div>
          <h1>{t('favorites')}</h1>
          {songs.length > 0 && <p className="meta">{t('tracks', songs.length, minutes)}</p>}
        </div>
        {songs.length > 0 && (
          <div className="library-heading-actions">
            <button className="chip on" type="button" onClick={() => playQueue(songs)}>{t('playAll')}</button>
            <button className="chip" type="button" onClick={() => playQueue(shuffleSongs(songs))}><Icon name="shuffle" size={15} />{t('shuffle')}</button>
          </div>
        )}
      </div>
      {favoriteError && <p className="catalog-offline" role="alert">{favoriteError}</p>}
      {!user ? <p className="empty">{t('signInToSave')} <Link to="/login">{t('authLogin')}</Link></p> : allSongs.length === 0 ? <p className="empty">{t('noFavorites')}</p> : (
        <>
          <div className="tools">
            <input
              className="field"
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t('filterTracks')}
              aria-label={t('filterTracks')}
            />
            <SortPicker
              value={sort}
              onChange={setSort}
              options={[['added', t('sortAdded')], ['name', t('byName')], ['artist', t('byArtist')], ['length', t('byLength')]]}
              label={t('sortBy')}
            />
          </div>
          {songs.length === 0 ? <p className="empty">{t('noResults')} <b>{query.trim()}</b>. {t('tryAgain')}</p> : (
            <table>
              <thead><tr><th>{t('title')}</th><th>{t('album')}</th><th>{t('duration')}</th><th /></tr></thead>
              <tbody>{songs.map((song) => (
                <tr key={song.id} className={`row ${current.id === song.id ? 'playing' : ''}`} onClick={() => play(song, songs)}>
                  <td><span className="t"><span className="title-with-bars">{current.id === song.id && <PlayingBars active={playing} />}{song.title}</span><small className="result-artist"><ArtistLink id={song.artist_id}>{song.artist}</ArtistLink></small></span></td>
                  <td><AlbumLink id={song.album_id}>{song.album}</AlbumLink></td>
                  <td>{fmt(song.duration_sec)}</td>
                  <td className="track-actions"><FavoriteButton song={song} /><TrackMenu song={song} /></td>
                </tr>
              ))}</tbody>
            </table>
          )}
        </>
      )}
    </>
  )
}
