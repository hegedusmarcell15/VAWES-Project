import { useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { fmt, shuffleSongs } from '../catalogUtils.js'
import { useCatalog } from '../CatalogContext.jsx'
import { usePlayerActions, usePlayerState } from '../PlayerContext.jsx'
import CatalogSkeleton from '../components/CatalogSkeleton.jsx'
import Cover from '../components/Cover.jsx'
import FavoriteButton from '../components/FavoriteButton.jsx'
import TrackMenu from '../components/TrackMenu.jsx'
import PlaylistPicker from '../components/PlaylistPicker.jsx'
import PlayingBars from '../components/PlayingBars.jsx'
import { AlbumLink, ArtistLink } from '../components/TrackLinks.jsx'
import { useLanguage } from '../LanguageContext.jsx'
import Icon from '../components/Icon.jsx'
import { useAuth } from '../AuthContext.jsx'

export default function Playlist() {
  const { id } = useParams()
  const { catalog, status, updatePlaylist, deletePlaylist, playlistError, setPlaylistCover, addToPlaylist, uploadPlaylistCover } = useCatalog()
  const { user } = useAuth()
  const { current, playing } = usePlayerState()
  const { play, playQueue } = usePlayerActions()
  const { t, playlistName } = useLanguage()
  const navigate = useNavigate()
  const [editing, setEditing] = useState(false)
  const [draftName, setDraftName] = useState('')
  const [draftCover, setDraftCover] = useState('')
  const [notice, setNotice] = useState('')
  const coverFileRef = useRef(null)
  const playlist = catalog.playlists.find((item) => String(item.id) === String(id))
  const songs = useMemo(() => playlist
    ? (playlist.song_ids ?? []).map((songId) => catalog.songs.find((song) => String(song.id) === String(songId))).filter(Boolean)
    : [], [catalog.songs, playlist])

  if (status === 'loading') return <CatalogSkeleton rows={8} />
  if (!playlist) return <p className="empty">{t('catalogEmpty')}</p>

  const startEditing = () => {
    setDraftName(playlist.name)
    setDraftCover(playlist.cover_url ?? '')
    setEditing(true)
    setNotice('')
  }
  const saveName = async (event) => {
    event.preventDefault()
    const name = draftName.trim()
    if (!name) {
      setNotice(t('playlistNameRequired'))
      return
    }
    try {
      await updatePlaylist(playlist.id, { name })
      setEditing(false)
      setNotice(t('playlistUpdated'))
    } catch (error) {
      setNotice(error.message)
    }
  }
  const saveCover = async () => {
    try {
      await setPlaylistCover(playlist.id, draftCover.trim())
      setNotice(t('playlistUpdated'))
    } catch (error) {
      setNotice(error.message)
    }
  }
  const clearCover = async () => {
    setDraftCover('')
    try {
      await setPlaylistCover(playlist.id, '')
      setNotice(t('playlistUpdated'))
    } catch (error) {
      setNotice(error.message)
    }
  }
  const uploadCover = async (file) => {
    if (!file) return
    try {
      const coverUrl = await uploadPlaylistCover(playlist.id, file)
      setDraftCover(coverUrl ?? '')
      setNotice(t('playlistUpdated'))
    } catch (error) {
      setNotice(error.message)
    }
  }
  const updateSongs = async (nextSongs) => {
    try {
      await updatePlaylist(playlist.id, { song_ids: nextSongs.map((song) => song.id) })
      setNotice(t('playlistUpdated'))
    } catch (error) {
      setNotice(error.message)
    }
  }
  const moveSong = (index, direction) => {
    const target = index + direction
    if (target < 0 || target >= songs.length) return
    const next = [...songs]
    ;[next[index], next[target]] = [next[target], next[index]]
    void updateSongs(next)
  }
  const isPersonal = Boolean(user && playlist.type === 'mine')
  const addSong = (songId) => {
    const song = catalog.songs.find((item) => String(item.id) === String(songId))
    if (song && !songs.some((item) => String(item.id) === String(song.id)))
      void updateSongs([...songs, song])
  }
  const handleDeletePlaylist = async () => {
    if (!window.confirm(t('playlistDeleteConfirm', playlist.name))) return
    try {
      await deletePlaylist(playlist.id)
      navigate('/konyvtar', { replace: true })
    } catch (error) {
      setNotice(error.message)
    }
  }

  return (
    <>
      <section className="playlist-header">
        <Cover color={playlist.color} size="big" image={playlist.cover_url} />
        <div className="playlist-heading-copy">
          <p className="meta">{t('playlist')}</p>
          {editing ? (
            <form className="rename-form" onSubmit={saveName}>
              <input className="field" value={draftName} maxLength="150" autoFocus aria-label={t('rename')} onChange={(event) => setDraftName(event.target.value)} />
              <button className="chip on" type="submit">{t('save')}</button>
              <button className="chip" type="button" onClick={() => setEditing(false)}>{t('cancel')}</button>
            </form>
          ) : <h1>{playlistName(playlist.id)}</h1>}
          <p className="meta">VAWES Ã‚Â· {t('tracks', songs.length, playlist.minutes)}</p>
          <div className="playlist-actions">
            <button className="chip on" type="button" disabled={!songs.length} onClick={() => playQueue(songs)}>{t('playAll')}</button>
            <button className="chip" type="button" disabled={!songs.length} onClick={() => playQueue(shuffleSongs(songs))}><Icon name="shuffle" size={15} />{t('shuffle')}</button>
            <button className="chip" type="button" onClick={startEditing}><Icon name="edit" size={15} />{t('playlistEdit')}</button>
            {isPersonal && <button className="chip" type="button" onClick={handleDeletePlaylist}>{t('deletePlaylist')}</button>}
          </div>
          {(notice || playlistError) && <p className="inline-notice" role="status">{notice || playlistError}</p>}
          {editing && isPersonal && (
            <div className="playlist-cover-editor">
              <label className="playlist-cover-url">
                <span>{t('playlistCover')}</span>
                <input className="field" type="url" value={draftCover} maxLength="500" placeholder={t('coverUrlPlaceholder')} onChange={(event) => setDraftCover(event.target.value)} />
              </label>
              <div className="playlist-cover-actions">
                <button className="chip on" type="button" onClick={saveCover}>{t('save')}</button>
                <button className="chip" type="button" onClick={clearCover}>{t('clearCover')}</button>
                <button className="chip playlist-cover-upload" type="button" onClick={() => coverFileRef.current?.click()}>
                  <Icon name="upload" size={14} />{t('uploadCover')}
                </button>
                <input
                  ref={coverFileRef}
                  className="playlist-cover-file-input"
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ''; void uploadCover(file) }}
                />
              </div>
            </div>
          )}
          {editing && isPersonal && (
            <PlaylistPicker
              songs={catalog.songs.filter((song) => !songs.some((item) => String(item.id) === String(song.id)))}
              onAdd={(songId) => { void addToPlaylist(playlist.id, songId).then(() => setNotice(t('playlistUpdated'))).catch((error) => setNotice(error.message)) }}
              label={t('addToPlaylist')}
              placeholder={t('search')}
              emptyLabel={t('catalogEmpty')}
            />
          )}
        </div>
      </section>
      {songs.length === 0 ? <p className="empty">{t('catalogEmpty')}</p> : (
        <table>
          <thead><tr><th>#</th><th>{t('title')}</th><th>{t('album')}</th><th>{t('duration')}</th><th /></tr></thead>
          <tbody>{songs.map((song, index) => (
            <tr key={song.id} className={`row ${current.id === song.id ? 'playing' : ''}`} onClick={() => play(song, songs)}>
              <td>{current.id === song.id ? <PlayingBars active={playing} /> : index + 1}</td>
              <td><span className="t">{song.title}<small className="result-artist"><ArtistLink id={song.artist_id}>{song.artist}</ArtistLink></small></span></td>
              <td><AlbumLink id={song.album_id}>{song.album}</AlbumLink></td>
              <td>{fmt(song.duration_sec)}</td>
              <td className="track-actions">
                <FavoriteButton song={song} />
                {!editing && <TrackMenu song={song} />}
                {editing && (
                  <>
                    <button className="icon-action" type="button" aria-label={`${t('moveUp')}: ${song.title}`} disabled={index === 0} onClick={(event) => { event.stopPropagation(); moveSong(index, -1) }}><Icon name="up" size={16} /></button>
                    <button className="icon-action" type="button" aria-label={`${t('moveDown')}: ${song.title}`} disabled={index === songs.length - 1} onClick={(event) => { event.stopPropagation(); moveSong(index, 1) }}><Icon name="down" size={16} /></button>
                    <button className="icon-action remove-track" type="button" aria-label={`${t('removeFromPlaylist')}: ${song.title}`} onClick={(event) => { event.stopPropagation(); updateSongs(songs.filter((item) => item.id !== song.id)) }}><Icon name="close" size={16} /></button>
                  </>
                )}
              </td>
            </tr>
          ))}</tbody>
        </table>
      )}
    </>
  )
}






