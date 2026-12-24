import { useMemo, useState } from 'react'
import { useCatalog } from '../CatalogContext.jsx'
import { totalMinutes } from '../catalogUtils.js'
import CatalogSkeleton from '../components/CatalogSkeleton.jsx'
import PlayButtons from '../components/PlayButtons.jsx'
import SearchField from '../components/SearchField.jsx'
import SongTable from '../components/SongTable.jsx'
import SortPicker from '../components/SortPicker.jsx'
import { useLanguage } from '../LanguageContext.jsx'
import { useSongVisibility } from '../menu/useSongVisibility.js'
import { newestFirst, orderSongs, searchSongs } from '../playlist/suggest.js'
import { useText } from '../text.js'
import { useSavedChoice } from '../useSavedChoice.js'
import '../library/library.css'
import '../playlist/playlist.css'

const TEXT = { newest: { hu: 'Legújabb', en: 'Newest', zh: '最新' } }

/** Every song in the catalog, newest first (the "All tracks" link on Home). */
export default function AllSongs() {
  const { catalog, status } = useCatalog()
  const { withoutAi, onlyAiText } = useSongVisibility()
  const { t } = useLanguage()
  const say = useText(TEXT)
  const [query, setQuery] = useState('')
  const [sort, setSort] = useSavedChoice('vawes-all-songs-sort', ['newest', 'title', 'artist', 'album', 'length'])

  const songs = useMemo(() => {
    const all = newestFirst(withoutAi(catalog.songs))
    return orderSongs(searchSongs(all, query, all.length), sort)
  }, [catalog.songs, query, sort, withoutAi])

  if (status === 'loading') return <CatalogSkeleton rows={8} />
  return (
    <div className="pp-page">
      <div className="page-head">
        <div>
          <h1>{t('allTracks')}</h1>
          <p className="meta">{t('tracks', songs.length, totalMinutes(songs))}</p>
        </div>
        <div className="pp-actions"><PlayButtons songs={songs} /></div>
      </div>
      <div className="lib-bar pp-bar">
        <SearchField value={query} onChange={setQuery} label={t('filterAllTracks')} />
        <SortPicker
          value={sort}
          onChange={setSort}
          options={[['newest', say('newest')], ['title', t('byName')], ['artist', t('byArtist')], ['album', t('album')], ['length', t('byLength')]]}
          label={t('sortBy')}
        />
      </div>
      {songs.length > 0 && <SongTable songs={songs} />}
      {songs.length === 0 && (query.trim()
        ? <p className="empty">{t('noResults')} <b>{query.trim()}</b>. {t('tryAgain')}</p>
        : <p className="empty">{catalog.songs.length ? onlyAiText : t('catalogEmpty')}</p>)}
    </div>
  )
}
