import { useMemo, useState } from 'react'
import { useParams } from 'react-router-dom'
import { albumsOfArtist } from '../albums.js'
import { findArtist, songsOfArtist } from '../artists.js'
import { useCatalog } from '../CatalogContext.jsx'
import { fmt, totalMinutes } from '../catalogUtils.js'
import AddToPlaylistButton from '../components/AddToPlaylistButton.jsx'
import CatalogSkeleton from '../components/CatalogSkeleton.jsx'
import PlayButtons from '../components/PlayButtons.jsx'
import SongTable from '../components/SongTable.jsx'
import { AlbumLink } from '../components/TrackLinks.jsx'
import { useLanguage } from '../LanguageContext.jsx'
import { coverOf, coversOf } from '../library/libraryUtils.js'
import PlaylistArt from '../library/PlaylistArt.jsx'
import { useSongVisibility } from '../menu/useSongVisibility.js'
import { newestFirst } from '../playlist/suggest.js'
import { useText } from '../text.js'
import '../library/library.css'
import '../playlist/playlist.css'

const TEXT = {
  songs: { hu: 'Számok, a legújabb elöl', en: 'Songs, newest first', zh: '歌曲（最新在前）' },
  all: { hu: (count) => `Mind a ${count} szám`, en: (count) => `All ${count} songs`, zh: (count) => `全部 ${count} 首歌曲` },
  less: { hu: 'Kevesebb', en: 'Show less', zh: '收起' },
}
const FIRST = 8

/** Every artist starts closed again. */
export default function Artist() {
  const { id } = useParams()
  return <ArtistPage key={id} id={id} />
}

function ArtistPage({ id }) {
  const { catalog, status } = useCatalog()
  const { withoutAi, onlyAiText } = useSongVisibility()
  const { t } = useLanguage()
  const say = useText(TEXT)
  const [showAll, setShowAll] = useState(false)
  const artist = useMemo(() => findArtist(catalog, id), [catalog, id])
  const all = useMemo(() => (artist
    ? newestFirst(songsOfArtist(catalog.songs, artist))
    : []), [artist, catalog.songs])

  if (status === 'loading') return <CatalogSkeleton rows={8} />
  if (!artist) return <p className="empty">{t(catalog.songs.length ? 'itemGone' : 'catalogEmpty')}</p>

  const songs = withoutAi(all)
  const albums = albumsOfArtist(catalog.albums, artist.name)

  return (
    <div className="pp-page">
      <section className="playlist-header pp-header">
        <PlaylistArt color="violet" covers={coversOf(artist, songs)} className="pp-art is-round" />
        <div className="playlist-heading-copy">
          <h1 className="pp-title">{artist.name}</h1>
          <p className="pp-meta">{t('tracks', songs.length, totalMinutes(songs))}</p>
          {artist.bio && <p className="pp-bio">{artist.bio}</p>}
          <div className="pp-actions"><PlayButtons songs={songs} /><AddToPlaylistButton songs={songs} /></div>
        </div>
      </section>
      <section className="search-section">
        <div className="section-heading">
          <h2>{say('songs')}</h2>
          {songs.length > FIRST && <button className="pa-all" type="button" onClick={() => setShowAll(!showAll)}>{showAll ? say('less') : say('all', songs.length)}</button>}
        </div>
        {songs.length > 0
          ? <SongTable songs={showAll ? songs : songs.slice(0, FIRST)} showArtist={songs.some((song) => song.artist !== artist.name)} />
          : <p className="empty">{all.length ? onlyAiText : t('catalogEmpty')}</p>}
      </section>
      {albums.length > 0 && (
        <section className="search-section pp-more">
          <h2>{t('discography')}</h2>
          <div className="pp-cards">
            {albums.map((album) => (
              <AlbumLink key={album.id} id={album.id}>
                <PlaylistArt color="violet" covers={coverOf(album, songs.filter((song) => song.album_id === album.id))} />
                <strong>{album.title}</strong><small>{fmt(album.duration_sec)}</small>
              </AlbumLink>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
