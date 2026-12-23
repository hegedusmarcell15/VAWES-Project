import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { fmt } from '../catalogUtils.js'
import { useCatalog } from '../CatalogContext.jsx'
import { usePlayerActions, usePlayerState } from '../PlayerContext.jsx'
import CatalogSkeleton from '../components/CatalogSkeleton.jsx'
import Cover from '../components/Cover.jsx'
import FavoriteButton from '../components/FavoriteButton.jsx'
import TrackMenu from '../components/TrackMenu.jsx'
import Dropdown from '../components/Dropdown.jsx'
import PlayingBars from '../components/PlayingBars.jsx'
import { ArtistLink } from '../components/TrackLinks.jsx'
import { useLanguage } from '../LanguageContext.jsx'
import Icon from '../components/Icon.jsx'
import { useSongDragProps } from '../drag/SongDrag.jsx'
import { useSongVisibility } from '../menu/useSongVisibility.js'

export default function Album() {
  const { id } = useParams()
  const { catalog, status, addSongsToPlaylist } = useCatalog()
  const dragProps = useSongDragProps()
  const { withoutAi, dimTitle, onlyAiText } = useSongVisibility()
  const { current, playing } = usePlayerState()
  const { play, playQueue } = usePlayerActions()
  const { t, playlistName } = useLanguage()
  const [selectedPlaylist, setSelectedPlaylist] = useState('')
  const [notice, setNotice] = useState('')
  const album = catalog.albums.find((item) => String(item.id) === String(id))
  const allTracks = useMemo(() => album
    ? catalog.songs.filter((song) => String(song.album_id) === String(album.id))
    : [], [album, catalog.songs])
  const tracks = withoutAi(allTracks)
  const artist = album
    ? catalog.artists.find((item) => String(item.id) === String(album.artist_id))
    : null

  if (status === 'loading') return <CatalogSkeleton rows={7} />
  if (!album) return <p className="empty">{t('catalogEmpty')}</p>

  const addAlbumToPlaylist = async () => {
    try {
      const added = await addSongsToPlaylist(selectedPlaylist, tracks.map((song) => song.id))
      // Added songs show their own message, with an Undo button.
      setNotice(added ? '' : t('playlistAddDuplicate'))
    } catch (error) {
      setNotice(error.message)
    }
  }
  const duration = tracks.reduce((total, song) => total + song.duration_sec, 0) || album.duration_sec

  return (
    <>
      <section className="album-hero">
        <Cover color="violet" size="big" image={album.cover_url} />
        <div>
          <p className="meta">{t('album')}</p>
          <h1>{album.title}</h1>
          <p className="meta">{artist
            ? <ArtistLink id={artist.id}>{artist.name}</ArtistLink>
            : <ArtistLink id={album.artist_id}>{album.artist}</ArtistLink>} · {t('tracks', tracks.length || album.tracks, Math.ceil(duration / 60))}</p>
          <div className="album-actions">
            <button className="chip on" type="button" onClick={() => playQueue(tracks)}>{t('playAll')}</button>
            <Dropdown
              ariaLabel={t('choosePlaylist')}
              placeholder={t('choosePlaylist')}
              value={selectedPlaylist}
              onChange={setSelectedPlaylist}
              options={[{ value: '', label: t('choosePlaylist') }, ...catalog.playlists.map((playlist) => ({ value: playlist.id, label: playlistName(playlist.id) }))]}
            />
            <button className="chip" type="button" disabled={!selectedPlaylist} onClick={addAlbumToPlaylist}>{t('addToPlaylist')}</button>
          </div>
          {notice && <p className="inline-notice" role="status">{notice}</p>}
        </div>
      </section>
      <section className="search-section">
        <h2>{t('albumTracks')}</h2>
        {tracks.length === 0 ? <p className="empty">{allTracks.length ? onlyAiText : t('catalogEmpty')}</p> : (
          <table className="album-tracks">
            <thead><tr><th className="col-index">#</th><th>{t('title')}</th><th>{t('duration')}</th><th /></tr></thead>
            <tbody>{tracks.map((song, index) => (
              <tr
                key={song.id}
                className={`row ${current.id === song.id ? 'playing' : ''} ${dimTitle(song) ? 'is-dimmed' : ''}`}
                title={dimTitle(song)}
                {...dragProps(song)}
                onClick={() => play(song, tracks)}
              >
                <td className="col-index">{current.id === song.id ? <PlayingBars active={playing} /> : (<><span className="idx-num">{index + 1}</span><span className="idx-play"><Icon name="play" size={13} /></span></>)}</td>
                <td>{song.title}</td>
                <td>{fmt(song.duration_sec)}</td>
                <td><FavoriteButton song={song} /><TrackMenu song={song} /></td>
              </tr>
            ))}</tbody>
          </table>
        )}
      </section>
      {artist && <p className="meta"><Link className="text-link" to={`/eloado/${artist.id}`}>{artist.name}</Link></p>}
    </>
  )
}

