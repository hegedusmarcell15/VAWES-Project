import { useMemo } from 'react'
import { useParams } from 'react-router-dom'
import { albumsOfArtist, findAlbum } from '../albums.js'
import { artistNames } from '../artists.js'
import { useCatalog } from '../CatalogContext.jsx'
import AddToPlaylistButton from '../components/AddToPlaylistButton.jsx'
import CatalogSkeleton from '../components/CatalogSkeleton.jsx'
import PlayButtons from '../components/PlayButtons.jsx'
import SongTable from '../components/SongTable.jsx'
import { AlbumLink, ArtistLinks } from '../components/TrackLinks.jsx'
import { useLanguage } from '../LanguageContext.jsx'
import { coverOf } from '../library/libraryUtils.js'
import PlaylistArt from '../library/PlaylistArt.jsx'
import { useSongVisibility } from '../menu/useSongVisibility.js'
import { useText } from '../text.js'
import '../library/library.css'
import '../playlist/playlist.css'

const TEXT = { more: { hu: (name) => `Még több tőle: ${name}`, en: (name) => `More by ${name}`, zh: (name) => `${name} 的更多专辑` } }

export default function Album() {
  const { id } = useParams()
  const { catalog, status } = useCatalog()
  const { withoutAi, onlyAiText } = useSongVisibility()
  const { t } = useLanguage()
  const say = useText(TEXT)
  const album = findAlbum(catalog, id)
  const all = useMemo(() => catalog.songs.filter((song) => album && song.album_id === album.id), [album, catalog.songs])
  const songs = withoutAi(all)

  if (status === 'loading') return <CatalogSkeleton rows={7} />
  if (!album) return <p className="empty">{t(catalog.songs.length ? 'itemGone' : 'catalogEmpty')}</p>

  const artistName = album.artist
  const mainArtist = artistNames(artistName)[0]
  const others = albumsOfArtist(catalog.albums, mainArtist).filter((item) => item.id !== album.id).slice(0, 6)
  const seconds = songs.reduce((total, song) => total + song.duration_sec, 0) || album.duration_sec

  return (
    <div className="pp-page">
      <section className="playlist-header pp-header">
        <PlaylistArt color="violet" covers={coverOf(album, songs)} className="pp-art" />
        <div className="playlist-heading-copy">
          <h1 className="pp-title">{album.title}</h1>
          <p className="pp-meta">
            <span><ArtistLinks artist={artistName} /></span>
            <span>{t('tracks', songs.length || album.tracks, Math.ceil(seconds / 60))}</span>
          </p>
          <div className="pp-actions"><PlayButtons songs={songs} /><AddToPlaylistButton songs={songs} /></div>
        </div>
      </section>
      {songs.length > 0
        ? <SongTable songs={songs} showAlbum={false} showArtist={songs.some((song) => song.artist !== artistName)} />
        : <p className="empty">{all.length ? onlyAiText : t('catalogEmpty')}</p>}
      {others.length > 0 && (
        <section className="search-section pp-more">
          <h2>{say('more', mainArtist)}</h2>
          <div className="pp-cards">
            {others.map((item) => (
              <AlbumLink key={item.id} id={item.id}>
                <PlaylistArt color="violet" covers={coverOf(item, catalog.songs.filter((song) => song.album_id === item.id))} />
                <strong>{item.title}</strong>
              </AlbumLink>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
