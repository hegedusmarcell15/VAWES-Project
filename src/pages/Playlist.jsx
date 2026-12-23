import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { apiGet } from '../api/client.js'
import { fmt, shuffleSongs } from '../catalogUtils.js'
import { useCatalog } from '../CatalogContext.jsx'
import { usePlayerActions, usePlayerState } from '../PlayerContext.jsx'
import CatalogSkeleton from '../components/CatalogSkeleton.jsx'
import Cover from '../components/Cover.jsx'
import FavoriteButton from '../components/FavoriteButton.jsx'
import TrackMenu from '../components/TrackMenu.jsx'
import PlaylistPicker from '../components/PlaylistPicker.jsx'
import PlayingBars from '../components/PlayingBars.jsx'
import TrackTitle, { AlbumCell } from '../components/TrackTitle.jsx'
import { useLanguage } from '../LanguageContext.jsx'
import Icon from '../components/Icon.jsx'
import { useAuth } from '../AuthContext.jsx'
import { exportPlaylistJson, exportPlaylistText } from '../api/playlistIO.js'
import CollaboratorsPanel from '../components/CollaboratorsPanel.jsx'
import { useSongDragProps } from '../drag/SongDrag.jsx'
import { rememberPlayed } from '../library/libraryUtils.js'
import { ColumnsIcon, HistoryIcon } from '../library/icons.jsx'
import PlaylistHistory from '../history/PlaylistHistory.jsx'
import { useText } from '../text.js'
import { useSongVisibility } from '../menu/useSongVisibility.js'

const TEXT = {
  history: { hu: 'Előzmények', en: 'History', zh: '历史记录' },
  split: { hu: 'Két lista egymás mellett', en: 'Side by side', zh: '并排编辑' },
}

export default function Playlist() {
  const { id } = useParams()
  const { catalog, status, updatePlaylist, deletePlaylist, playlistError, setPlaylistCover, addToPlaylist, removeSongsFromPlaylist, uploadPlaylistCover } = useCatalog()
  const dragProps = useSongDragProps()
  const { dimTitle } = useSongVisibility()
  const { user } = useAuth()
  const { current, playing } = usePlayerState()
  const { play, playQueue } = usePlayerActions()
  const { t } = useLanguage()
  const say = useText(TEXT)
  const navigate = useNavigate()
  const [editing, setEditing] = useState(false)
  const [draftName, setDraftName] = useState('')
  const [historyOpen, setHistoryOpen] = useState(false)
  const [notice, setNotice] = useState('')
  const coverFileRef = useRef(null)
  // The order just chosen, shown until the saved playlist comes back.
  const [order, setOrder] = useState(null)
  const localPlaylist = catalog.playlists.find((item) => String(item.id) === String(id))
  const hasLocal = Boolean(localPlaylist)  // Playlists that are not in the catalog (someone else's public playlist, opened
  // from their profile) are fetched on their own and shown read-only.
  const [remote, setRemote] = useState(null)
  const [remoteStatus, setRemoteStatus] = useState('idle') // idle | loading | ready | error
  useEffect(() => {
    if (status === 'loading' || hasLocal) {
      setRemote(null)
      setRemoteStatus('idle')
      return undefined
    }
    const controller = new AbortController()
    setRemoteStatus('loading')
    apiGet(`playlists/${encodeURIComponent(id)}`, { signal: controller.signal })
      .then((data) => { setRemote(data); setRemoteStatus('ready') })
      .catch(() => { if (!controller.signal.aborted) { setRemote(null); setRemoteStatus('error') } })
    return () => controller.abort()
  }, [id, status, hasLocal])
  const playlist = localPlaylist ?? remote
  const songs = useMemo(() => playlist
    ? (order ?? playlist.song_ids ?? []).map((songId) => catalog.songs.find((song) => String(song.id) === String(songId))).filter(Boolean)
    : [], [catalog.songs, playlist, order])

  if (status === 'loading' || (!playlist && remoteStatus !== 'error')) return <CatalogSkeleton rows={8} />
  if (!playlist) return <p className="empty">{t('catalogEmpty')}</p>

  const startEditing = () => {
    setDraftName(playlist.name)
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
      if (name !== playlist.name) await updatePlaylist(playlist.id, { name })
      setEditing(false)
      setNotice('')
    } catch (error) {
      setNotice(error.message)
    }
  }
  const removePhoto = async () => {
    try {
      await setPlaylistCover(playlist.id, '')
      setNotice(t('photoRemoved'))
    } catch (error) {
      setNotice(error.message)
    }
  }
  const uploadPhoto = async (file) => {
    if (!file) return
    try {
      await uploadPlaylistCover(playlist.id, file)
      setNotice(t('photoUpdated'))
    } catch (error) {
      setNotice(error.message)
    }
  }
  // The catalog shows a message with an Undo button when it's saved.
  const updateSongs = async (nextSongs, save = (ids) => updatePlaylist(playlist.id, { song_ids: ids })) => {
    const ids = nextSongs.map((song) => song.id)
    setOrder(ids)
    try {
      await save(ids)
      setNotice('')
    } catch (error) {
      setNotice(error.message)
    } finally {
      setOrder((shown) => (shown === ids ? null : shown))
    }
  }
  const moveSong = (index, direction) => {
    const target = index + direction
    if (target < 0 || target >= songs.length) return
    const next = [...songs]
    ;[next[index], next[target]] = [next[target], next[index]]
    void updateSongs(next)
  }

  // Drag reordering in edit mode: move the song at fromIndex to toIndex.
  const moveSongTo = (fromIndex, toIndex) => {
    if (toIndex < 0 || toIndex >= songs.length || fromIndex === toIndex) return
    const next = [...songs]
    const [moved] = next.splice(fromIndex, 1)
    next.splice(toIndex, 0, moved)
    void updateSongs(next)
  }

  // Playing from here also moves the playlist up in the Library.
  const playList = (list) => { playQueue(list); rememberPlayed(user?.id, playlist.id) }
  const playSong = (song) => { play(song, songs); rememberPlayed(user?.id, playlist.id) }

  const isOwner = Boolean(user && localPlaylist && playlist.type === 'mine' && playlist.is_owner !== false)
  const canEdit = Boolean(user && localPlaylist && playlist.type === 'mine' && playlist.can_edit !== false)
  const isPersonal = canEdit
  const addSong = (songId) => {
    const song = catalog.songs.find((item) => String(item.id) === String(songId))
    if (song && !songs.some((item) => String(item.id) === String(song.id)))
      void updateSongs([...songs, song])
  }
  const share = async () => {
    const url = `${import.meta.env.VITE_PUBLIC_ORIGIN || window.location.origin}/lista/${playlist.id}`
    try {
      if (navigator.share) { await navigator.share({ title: playlist.name, url }); return }
      await navigator.clipboard.writeText(url)
      setNotice(t('linkCopied'))
    } catch { /* user cancelled / clipboard blocked */ }
  }
  const togglePublic = async () => {
    try {
      await updatePlaylist(playlist.id, { is_public: !playlist.is_public })
      setNotice(t('playlistUpdated'))
    } catch (error) {
      setNotice(error.message)
    }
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
      <section className={`playlist-header ${editing ? 'is-editing' : ''}`}>
        {editing && isOwner ? (
          <div className="cover-edit">
            <button className="cover-edit-btn" type="button" aria-label={t('changePhoto')} onClick={() => coverFileRef.current?.click()}>
              <Cover color={playlist.color} size="big" image={playlist.cover_url} />
              <span className="cover-edit-label"><Icon name="upload" size={14} />{t('changePhoto')}</span>
            </button>
            {playlist.cover_url && <button className="cover-remove" type="button" onClick={removePhoto}>{t('removePhoto')}</button>}
            <input
              ref={coverFileRef}
              className="playlist-cover-file-input"
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ''; void uploadPhoto(file) }}
            />
          </div>
        ) : <Cover color={playlist.color} size="big" image={playlist.cover_url} />}
        <div className="playlist-heading-copy">
          <p className="meta">{t('playlist')}</p>
          {editing && isOwner ? (
            <>
              <form className="rename-form" onSubmit={saveName}>
                <input className="field" value={draftName} maxLength="150" autoFocus aria-label={t('rename')} onChange={(event) => setDraftName(event.target.value)} />
                <button className="chip on" type="submit">{t('done')}</button>
                <button className="chip" type="button" onClick={() => { setEditing(false); setNotice('') }}>{t('cancel')}</button>
              </form>
              <p className="edit-hint">{t('editHint')}</p>
            </>
          ) : <h1>{playlist.name}</h1>}
          <p className="meta">
            VAWES · {t('tracks', songs.length, playlist.minutes)}
            {isPersonal && (
              <span className="visibility-pill">
                <Icon name={playlist.is_public ? 'globe' : 'lock'} size={12} />
                {playlist.is_public ? t('visibilityPublic') : t('visibilityPrivate')}
              </span>
            )}
          </p>
          {!editing && (
            <div className="playlist-actions">
                <button className="chip" type="button" onClick={share} title={t('copyLink')}><Icon name="upload" size={15} />{t('copyLink')}</button>
              <button className="chip on" type="button" disabled={!songs.length} onClick={() => playList(songs)}>{t('playAll')}</button>
              <button className="chip" type="button" disabled={!songs.length} onClick={() => playList(shuffleSongs(songs))}><Icon name="shuffle" size={15} />{t('shuffle')}</button>
              {canEdit && <button className="chip" type="button" onClick={startEditing}><Icon name="edit" size={15} />{t('playlistEdit')}</button>}
              {canEdit && <button className="chip" type="button" onClick={() => setHistoryOpen(true)}><HistoryIcon size={15} />{say('history')}</button>}
              {canEdit && <Link className="chip" to={`/ket-lista?a=${encodeURIComponent(playlist.id)}`}><ColumnsIcon size={15} />{say('split')}</Link>}
              <button className="chip" type="button" disabled={!songs.length} onClick={() => exportPlaylistJson(playlist, songs)} title={t('exportJson')}><Icon name="download" size={15} />{t('exportJson')}</button>
              <button className="chip" type="button" disabled={!songs.length} onClick={() => exportPlaylistText(playlist, songs)} title={t('exportText')}><Icon name="download" size={15} />{t('exportText')}</button>
            </div>
          )}
          {(notice || playlistError) && <p className="inline-notice" role="status">{notice || playlistError}</p>}
          {editing && canEdit && (
            <>
              {isOwner && (
                <label className="visibility-toggle">
                  <input type="checkbox" role="switch" checked={Boolean(playlist.is_public)} onChange={togglePublic} />
                  <span className="visibility-switch" aria-hidden="true" />
                  <span className="visibility-copy">
                    <strong>{playlist.is_public ? t('visibilityPublic') : t('visibilityPrivate')}</strong>
                    <small>{playlist.is_public ? t('visibilityPublicHint') : t('visibilityPrivateHint')}</small>
                  </span>
                </label>
              )}
              <PlaylistPicker
                songs={catalog.songs.filter((song) => !songs.some((item) => String(item.id) === String(song.id)))}
                onAdd={(songId) => { void addToPlaylist(playlist.id, songId).then(() => setNotice('')).catch((error) => setNotice(error.message)) }}
                label={t('addToPlaylist')}
                placeholder={t('search')}
                emptyLabel={t('catalogEmpty')}
              />
              {isOwner && (
                <>
                  <CollaboratorsPanel playlistId={playlist.id} t={t} />
                  <button className="chip danger" type="button" onClick={handleDeletePlaylist}>{t('deletePlaylist')}</button>
                </>
              )}
            </>
          )}
        </div>
      </section>
      {historyOpen && canEdit && <PlaylistHistory playlist={playlist} onClose={() => setHistoryOpen(false)} />}
      {songs.length === 0 ? <p className="empty">{t('catalogEmpty')}</p> : (
        <table>
          <thead><tr><th className="col-index">#</th><th>{t('title')}</th><th className="col-album">{t('album')}</th><th>{t('duration')}</th><th /></tr></thead>
          <tbody>{songs.map((song, index) => (
            <tr
              key={song.id}
              className={`row ${current.id === song.id ? 'playing' : ''} ${dimTitle(song) ? 'is-dimmed' : ''}`}
              title={dimTitle(song)}
              onClick={() => playSong(song)}
              {...dragProps(song, editing ? { list: `playlist-${playlist.id}`, index, move: moveSongTo } : undefined)}
            >
              <td className="col-index">{current.id === song.id ? <PlayingBars active={playing} /> : (<><span className="idx-num">{index + 1}</span><span className="idx-play"><Icon name="play" size={13} /></span></>)}</td>
              <td><TrackTitle song={song} showBars={false} /></td>
              <td className="col-album"><AlbumCell song={song} /></td>
              <td>{fmt(song.duration_sec)}</td>
              <td className="track-actions">
                <FavoriteButton song={song} />
                {!editing && <TrackMenu song={song} />}
                {editing && (
                  <>
                    <button className="icon-action" type="button" aria-label={`${t('moveUp')}: ${song.title}`} disabled={index === 0} onClick={(event) => { event.stopPropagation(); moveSong(index, -1) }}><Icon name="up" size={16} /></button>
                    <button className="icon-action" type="button" aria-label={`${t('moveDown')}: ${song.title}`} disabled={index === songs.length - 1} onClick={(event) => { event.stopPropagation(); moveSong(index, 1) }}><Icon name="down" size={16} /></button>
                    <button className="icon-action remove-track" type="button" aria-label={`${t('removeFromPlaylist')}: ${song.title}`} onClick={(event) => { event.stopPropagation(); void updateSongs(songs.filter((item) => item.id !== song.id), () => removeSongsFromPlaylist(playlist.id, [song.id])) }}><Icon name="close" size={16} /></button>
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






