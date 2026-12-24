import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../AuthContext.jsx'
import { useCatalog } from '../CatalogContext.jsx'
import { totalMinutes } from '../catalogUtils.js'
import AddToPlaylistButton from '../components/AddToPlaylistButton.jsx'
import CatalogSkeleton from '../components/CatalogSkeleton.jsx'
import Icon from '../components/Icon.jsx'
import PlayButtons from '../components/PlayButtons.jsx'
import SearchField from '../components/SearchField.jsx'
import SongTable from '../components/SongTable.jsx'
import SortPicker from '../components/SortPicker.jsx'
import { useLanguage } from '../LanguageContext.jsx'
import { orderSongs, searchSongs } from '../playlist/suggest.js'
import { useSavedChoice } from '../useSavedChoice.js'
import '../library/library.css'
import '../playlist/playlist.css'

export default function Favorites() {
  const { user } = useAuth()
  const { catalog, favorites, favoriteError, status } = useCatalog()
  const { t } = useLanguage()
  const [query, setQuery] = useState('')
  const [sort, setSort] = useSavedChoice('vawes-favorites-sort', ['added', 'title', 'artist', 'length'])

  const all = useMemo(() => {
    const liked = new Set(favorites.map(String))
    return catalog.songs.filter((song) => liked.has(String(song.id)))
  }, [catalog.songs, favorites])
  const songs = useMemo(() => orderSongs(searchSongs(all, query, all.length), sort), [all, query, sort])

  if (status === 'loading') return <CatalogSkeleton rows={6} />
  return (
    <div className="pp-page">
      <div className="page-head">
        <div>
          <h1>{t('favorites')}</h1>
          {all.length > 0 && <p className="meta">{t('tracks', all.length, totalMinutes(all))}</p>}
        </div>
        {all.length > 0 && <div className="pp-actions"><PlayButtons songs={songs} /><AddToPlaylistButton songs={songs} /></div>}
      </div>
      {favoriteError && <p className="catalog-offline" role="alert">{favoriteError}</p>}
      {!user && <p className="empty">{t('signInToSave')} <Link to="/login">{t('authLogin')}</Link></p>}
      {user && all.length === 0 && (
        <div className="lib-empty">
          <Icon name="heart" size={44} strokeWidth={1.2} />
          <p>{t('noFavorites')}</p>
          <Link className="lib-button is-main" to="/dalok">{t('allTracks')}</Link>
        </div>
      )}
      {user && all.length > 0 && (
        <>
          <div className="lib-bar pp-bar">
            <SearchField value={query} onChange={setQuery} label={t('filterTracks')} />
            <SortPicker
              value={sort}
              onChange={setSort}
              options={[['added', t('sortAdded')], ['title', t('byName')], ['artist', t('byArtist')], ['length', t('byLength')]]}
              label={t('sortBy')}
            />
          </div>
          {songs.length === 0
            ? <p className="empty">{t('noResults')} <b>{query.trim()}</b>. {t('tryAgain')}</p>
            : <SongTable songs={songs} />}
        </>
      )}
    </div>
  )
}
