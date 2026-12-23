import { useEffect, useMemo, useState } from 'react'
import { fmt, norm, shuffleSongs, totalMinutes } from '../catalogUtils.js'
import { useCatalog } from '../CatalogContext.jsx'
import { usePlayerActions, usePlayerState } from '../PlayerContext.jsx'
import CatalogSkeleton from '../components/CatalogSkeleton.jsx'
import FavoriteButton from '../components/FavoriteButton.jsx'
import SortPicker from '../components/SortPicker.jsx'
import TrackMenu from '../components/TrackMenu.jsx'
import TrackTitle, { AlbumCell } from '../components/TrackTitle.jsx'
import { useLanguage } from '../LanguageContext.jsx'
import Icon from '../components/Icon.jsx'
import { useSongDragProps } from '../drag/SongDrag.jsx'
import { useSongVisibility } from '../menu/useSongVisibility.js'

const SORTS = ['newest', 'name', 'artist', 'length']
const NEWEST = { hu: 'Legújabb', en: 'Newest', zh: '最新' }
const SORT_KEY = 'vawes-all-songs-sort'

const uploadedAt = (song) => {
  const parsed = Date.parse(song.uploaded_at ?? song.UploadedAt ?? '')
  return Number.isFinite(parsed) ? parsed : 0
}

/** Every song in the catalog, newest first (the "All tracks" link on Home). */
export default function AllSongs() {
  const { catalog, status } = useCatalog()
  const dragProps = useSongDragProps()
  const { withoutAi, dimTitle, onlyAiText } = useSongVisibility()
  const { current, playing } = usePlayerState()
  const { play, playQueue } = usePlayerActions()
  const { t, language } = useLanguage()
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState(() => {
    try {
      const saved = localStorage.getItem(SORT_KEY)
      return SORTS.includes(saved) ? saved : 'newest'
    } catch {
      return 'newest'
    }
  })
  useEffect(() => {
    try {
      localStorage.setItem(SORT_KEY, sort)
    } catch {
      // Sorting preference is a convenience, not a requirement.
    }
  }, [sort])

  const songs = useMemo(() => {
    const needle = norm(query.trim())
    return withoutAi(catalog.songs)
      .filter((song) => !needle || [song.title, song.artist, song.album].some((field) => norm(field).includes(needle)))
      .sort((a, b) =>
        sort === 'name' ? a.title.localeCompare(b.title, 'hu')
          : sort === 'artist' ? String(a.artist).localeCompare(String(b.artist), 'hu')
            : sort === 'length' ? b.duration_sec - a.duration_sec
              : uploadedAt(b) - uploadedAt(a))
  }, [catalog.songs, query, sort, withoutAi])

  if (status === 'loading') return <CatalogSkeleton rows={8} />
  return (
    <>
      <div className="page-head">
        <div>
          <h1>{t('allTracks')}</h1>
          <p className="meta">{t('tracks', songs.length, totalMinutes(songs))}</p>
        </div>
        {songs.length > 0 && (
          <div className="library-heading-actions">
            <button className="chip on" type="button" onClick={() => playQueue(songs)}>{t('playAll')}</button>
            <button className="chip" type="button" onClick={() => playQueue(shuffleSongs(songs))}><Icon name="shuffle" size={15} />{t('shuffle')}</button>
          </div>
        )}
      </div>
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
          options={[['newest', NEWEST[language] ?? NEWEST.en], ['name', t('byName')], ['artist', t('byArtist')], ['length', t('byLength')]]}
          label={t('sortBy')}
        />
      </div>
      {songs.length === 0 && !query.trim() && catalog.songs.length > 0 ? <p className="empty">{onlyAiText}</p> : songs.length === 0 ? <p className="empty">{t('noResults')} <b>{query.trim()}</b>. {t('tryAgain')}</p> : (
        <table>
          <thead><tr><th>{t('title')}</th><th className="col-album">{t('album')}</th><th>{t('duration')}</th><th /></tr></thead>
          <tbody>{songs.map((song) => (
            <tr key={song.id} {...dragProps(song)} className={`row ${current.id === song.id ? 'playing' : ''} ${dimTitle(song) ? 'is-dimmed' : ''}`} title={dimTitle(song)} onClick={() => play(song, songs)}>
              <td><TrackTitle song={song} active={current.id === song.id} playing={playing} /></td>
              <td className="col-album"><AlbumCell song={song} /></td>
              <td>{fmt(song.duration_sec)}</td>
              <td className="track-actions"><FavoriteButton song={song} /><TrackMenu song={song} /></td>
            </tr>
          ))}</tbody>
        </table>
      )}
    </>
  )
}
