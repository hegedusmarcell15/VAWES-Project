import { useCatalog } from '../CatalogContext.jsx'
import AiLabel from '../smart/AiLabel.jsx'
import Cover from './Cover.jsx'
import PlayingBars from './PlayingBars.jsx'
import { AlbumLink, ArtistLink } from './TrackLinks.jsx'

// Title cell for song tables: cover art, title (with the animated bars while it
// plays) and the artist underneath. Keeps every track list looking the same.
export default function TrackTitle({ song, active = false, playing = false, showBars = true, showArtist = true }) {
  const { catalog } = useCatalog()
  const playlist = catalog.playlists.find((item) => String(item.id) === String(song.playlist))
  return (
    <div className="t-cell">
      <span className="cover-ring"><Cover color={playlist?.color ?? 'violet'} size="sm" image={song.cover_url} /></span>
      <span className="t">
        <span className="title-with-bars">{active && showBars && <PlayingBars active={playing} />}{song.title}<AiLabel song={song} /></span>
        {showArtist && <small className="result-artist"><ArtistLink id={song.artist_id}>{song.artist}</ArtistLink></small>}
      </span>
    </div>
  )
}

// Album link, or a quiet dash for songs that have no album.
export function AlbumCell({ song }) {
  if (!song.album) return <span className="empty-dash" aria-label="—">—</span>
  return <AlbumLink id={song.album_id}>{song.album}</AlbumLink>
}
