import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { apiGet } from '../api/client.js'
import { exportPlaylistJson, exportPlaylistText } from '../api/playlistIO.js'
import { useAuth } from '../AuthContext.jsx'
import { useCatalog } from '../CatalogContext.jsx'
import CatalogSkeleton from '../components/CatalogSkeleton.jsx'
import CollaboratorsPanel from '../components/CollaboratorsPanel.jsx'
import Icon from '../components/Icon.jsx'
import Modal from '../components/Modal.jsx'
import SearchField from '../components/SearchField.jsx'
import SongTable from '../components/SongTable.jsx'
import SortPicker from '../components/SortPicker.jsx'
import PlaylistHistory from '../history/PlaylistHistory.jsx'
import { useLanguage } from '../LanguageContext.jsx'
import { ColumnsIcon, HistoryIcon } from '../library/icons.jsx'
import { rememberPlayed } from '../library/libraryUtils.js'
import PlaylistDialog from '../library/PlaylistDialog.jsx'
import { usePlayerActions } from '../PlayerContext.jsx'
import AddSongs from '../playlist/AddSongs.jsx'
import PlaylistHeader from '../playlist/PlaylistHeader.jsx'
import { orderSongs, searchSongs } from '../playlist/suggest.js'
import { useText } from '../text.js'
import { toast } from '../toast.js'
import '../library/library.css'
import '../playlist/playlist.css'

const TEXT = {
  history: { hu: 'Előzmények', en: 'History', zh: '历史记录' },
  split: { hu: 'Két lista egymás mellett', en: 'Side by side', zh: '并排编辑' },
  people: { hu: 'Közös szerkesztés', en: 'Edit together', zh: '共同编辑' },
  arrange: { hu: 'Átrendezés nyilakkal', en: 'Reorder with arrows', zh: '用箭头调整顺序' },
  dragHint: { hu: 'Húzd a számokat a kívánt sorrendbe.', en: 'Drag the songs into the order you like.', zh: '拖动歌曲即可调整顺序。' },
  search: { hu: 'Keresés a listában', en: 'Search in the playlist', zh: '在列表中搜索' },
  sort: { hu: 'Rendezés', en: 'Sort by', zh: '排序' },
  own: { hu: 'Saját sorrend', en: 'Playlist order', zh: '列表顺序' },
  artist: { hu: 'Előadó', en: 'Artist', zh: '艺人' },
  keep: { hu: 'Sorrend mentése', en: 'Keep this order', zh: '保存此顺序' },
  noMatch: { hu: 'Ebben a listában nincs ilyen szám.', en: 'No song like that in this playlist.', zh: '列表中没有这样的歌曲。' },
  emptyMine: { hu: 'Ez a lista még üres. Válassz fent pár számot.', en: 'This playlist is still empty. Pick a few songs above.', zh: '列表还是空的，在上方挑几首歌吧。' },
  emptyOther: { hu: 'Ezen a listán még nincsenek számok.', en: 'There are no songs in this playlist yet.', zh: '此列表中还没有歌曲。' },
  saveFile: { hu: 'Mentés fájlba (visszatölthető)', en: 'Save as a file (can be imported)', zh: '保存为文件（可再导入）' },
  saveText: { hu: 'Mentés szövegként', en: 'Save as text', zh: '保存为文本' },
  isPublic: { hu: 'A lista mostantól nyilvános.', en: 'The playlist is public now.', zh: '列表现已公开。' },
  isPrivate: { hu: 'A listát mostantól csak te látod.', en: 'Only you can see the playlist now.', zh: '现在只有你能看到此列表。' },
}

// From this many songs, searching and sorting are worth the space.
const LONG_LIST = 8

/** Every playlist starts fresh: no leftover search or open panel from the one before. */
export default function Playlist() {
  const { id } = useParams()
  return <PlaylistPage key={id} id={id} />
}

/** The playlist, or somebody else's public one from the server. */
function usePlaylist(id) {
  const { catalog, status } = useCatalog()
  const local = catalog.playlists.find((item) => String(item.id) === String(id))
  const known = Boolean(local)
  const [remote, setRemote] = useState(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    if (status === 'loading' || known) return undefined
    const controller = new AbortController()
    setFailed(false)
    apiGet(`playlists/${encodeURIComponent(id)}`, { signal: controller.signal })
      .then(setRemote)
      .catch(() => { if (!controller.signal.aborted) setFailed(true) })
    return () => controller.abort()
  }, [id, status, known])

  const playlist = local ?? remote
  return { playlist, isLocal: known, loading: status === 'loading' || (!playlist && !failed) }
}

function PlaylistPage({ id }) {
  const { catalog, updatePlaylist, deletePlaylist, setPlaylistCover, addSongsToPlaylist, removeSongsFromPlaylist, uploadPlaylistCover } = useCatalog()
  const { playlist, isLocal, loading } = usePlaylist(id)
  const { user } = useAuth()
  const { play } = usePlayerActions()
  const { t } = useLanguage()
  const say = useText(TEXT)
  const navigate = useNavigate()
  const fileRef = useRef(null)
  const [adding, setAdding] = useState(false)
  const [arranging, setArranging] = useState(false)
  const [open, setOpen] = useState('') // 'history', 'people' or 'delete'
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState('own')
  // The order just chosen, shown until the saved playlist comes back.
  const [order, setOrder] = useState(null)

  const isMine = Boolean(user && isLocal && playlist?.type === 'mine')
  const isOwner = isMine && playlist.is_owner !== false
  const canEdit = isMine && playlist.can_edit !== false
  const isEmpty = playlist && !playlist.song_ids?.length

  const songs = useMemo(() => {
    const byId = new Map(catalog.songs.map((song) => [String(song.id), song]))
    return (order ?? playlist?.song_ids ?? []).map((songId) => byId.get(String(songId))).filter(Boolean)
  }, [catalog.songs, playlist, order])

  // A new playlist needs songs first, so the panel is already open.
  useEffect(() => {
    if (canEdit && isEmpty) setAdding(true)
  }, [canEdit, isEmpty])

  if (loading) return <CatalogSkeleton rows={8} />
  if (!playlist) return <p className="empty">{t(catalog.songs.length ? 'itemGone' : 'catalogEmpty')}</p>

  const isLong = songs.length >= LONG_LIST
  const searched = isLong && query.trim() !== ''
  const sorted = isLong && sort !== 'own'
  const shown = orderSongs(searched ? searchSongs(songs, query, songs.length) : songs, isLong ? sort : 'own')
  // Moving a song only makes sense while the whole list is there in its own order.
  const canMove = canEdit && !searched && !sorted

  // Runs a change, and shows a message if it fails. The catalog itself shows the Undo button.
  const attempt = async (work, message) => {
    try {
      await work()
      if (message) toast(message)
    } catch (error) {
      toast(error.message, 'error')
    }
  }
  const saveOrder = (nextSongs) => attempt(async () => {
    const ids = nextSongs.map((song) => song.id)
    setOrder(ids)
    try {
      await updatePlaylist(playlist.id, { song_ids: ids })
    } finally {
      setOrder((shownOrder) => (shownOrder === ids ? null : shownOrder))
    }
  })
  const moveSong = (from, to) => {
    if (to < 0 || to >= songs.length || from === to) return
    const next = [...songs]
    next.splice(to, 0, ...next.splice(from, 1))
    void saveOrder(next)
  }

  // Playing from here also moves the playlist up in the Library.
  const remember = () => rememberPlayed(user?.id, playlist.id)
  const playSong = (song) => { play(song, shown); remember() }

  const share = async () => {
    const url = `${import.meta.env.VITE_PUBLIC_ORIGIN || window.location.origin}/lista/${playlist.id}`
    try {
      await navigator.clipboard.writeText(url)
      const hidden = isMine && !playlist.is_public
      toast(t(hidden ? 'libLinkPrivate' : 'linkCopied'), hidden ? 'info' : 'success')
    } catch {
      toast(t('libCopyFailed'), 'error')
    }
  }
  const setPublic = (isPublic) => {
    if (isPublic === Boolean(playlist.is_public)) return
    void attempt(() => updatePlaylist(playlist.id, { is_public: isPublic }), say(isPublic ? 'isPublic' : 'isPrivate'))
  }

  const menuItems = []
  if (isOwner) {
    menuItems.push({ icon: 'users', label: say('people'), run: () => setOpen('people') })
    if (playlist.cover_url) menuItems.push({ icon: 'close', label: t('removePhoto'), run: () => attempt(() => setPlaylistCover(playlist.id, ''), t('photoRemoved')) })
  }
  if (canEdit) {
    if (songs.length > 1) menuItems.push({ icon: 'up', label: say('arrange'), run: () => { setQuery(''); setSort('own'); setArranging(true) } })
    menuItems.push({ icon: <ColumnsIcon size={16} />, label: say('split'), run: () => navigate(`/ket-lista?a=${encodeURIComponent(playlist.id)}`) })
    menuItems.push({ icon: <HistoryIcon size={16} />, label: say('history'), run: () => setOpen('history') })
  }
  if (songs.length) {
    menuItems.push({ icon: 'download', label: say('saveFile'), run: () => exportPlaylistJson(playlist, songs) })
    menuItems.push({ icon: 'text', label: say('saveText'), run: () => exportPlaylistText(playlist, songs) })
  }
  if (isOwner) menuItems.push({ icon: 'trash', label: t('deletePlaylist'), danger: true, run: () => setOpen('delete') })

  return (
    <div className="pp-page">
      <PlaylistHeader
        playlist={playlist}
        songs={songs}
        playable={shown.length ? shown : songs}
        minutes={playlist.minutes}
        isOwner={isOwner}
        canEdit={canEdit}
        adding={adding}
        menuItems={menuItems}
        fileRef={fileRef}
        onRename={(name) => attempt(() => updatePlaylist(playlist.id, { name }))}
        onPicture={(file) => attempt(() => uploadPlaylistCover(playlist.id, file), t('photoUpdated'))}
        onPublic={setPublic}
        onStart={remember}
        onAdd={() => setAdding(!adding)}
        onShare={share}
      />

      {adding && canEdit && (
        <AddSongs
          songs={songs}
          onAdd={(ids) => addSongsToPlaylist(playlist.id, ids)}
          onRemove={(ids) => removeSongsFromPlaylist(playlist.id, ids)}
          onClose={() => setAdding(false)}
        />
      )}

      {isLong && !arranging && (
        <div className="lib-bar pp-bar">
          <SearchField value={query} onChange={setQuery} label={say('search')} />
          {canEdit && sorted && !searched && <button className="lib-button" type="button" onClick={() => { void saveOrder(shown); setSort('own') }}><Icon name="check" size={16} />{say('keep')}</button>}
          <SortPicker
            value={sort}
            onChange={setSort}
            label={say('sort')}
            options={[['own', say('own')], ['title', t('title')], ['artist', say('artist')], ['album', t('album')], ['length', t('duration')]]}
          />
        </div>
      )}
      {arranging && canEdit && (
        <div className="pp-arranging">
          <p>{say('dragHint')}</p>
          <button className="lib-button is-main" type="button" onClick={() => setArranging(false)}>{t('done')}</button>
        </div>
      )}

      {songs.length === 0 && <p className="empty">{say(canEdit ? 'emptyMine' : 'emptyOther')}</p>}
      {songs.length > 0 && shown.length === 0 && <p className="empty">{say('noMatch')}</p>}
      {shown.length > 0 && (
        <SongTable
          songs={shown}
          onPlay={playSong}
          reorder={canMove ? (index) => ({ list: `playlist-${playlist.id}`, index, move: moveSong }) : undefined}
          extra={canEdit ? (song) => (
            <button className="icon-action pp-remove" type="button" title={t('removeFromPlaylist')} aria-label={`${t('removeFromPlaylist')}: ${song.title}`} onClick={() => attempt(() => removeSongsFromPlaylist(playlist.id, [song.id]))}><Icon name="close" size={16} /></button>
          ) : undefined}
          actions={arranging && canMove ? (song, index) => (
            <>
              <button className="icon-action" type="button" aria-label={`${t('moveUp')}: ${song.title}`} disabled={index === 0} onClick={() => moveSong(index, index - 1)}><Icon name="up" size={17} /></button>
              <button className="icon-action" type="button" aria-label={`${t('moveDown')}: ${song.title}`} disabled={index === songs.length - 1} onClick={() => moveSong(index, index + 1)}><Icon name="down" size={17} /></button>
            </>
          ) : undefined}
        />
      )}
      {canMove && !arranging && songs.length > 1 && <p className="pp-hint">{say('dragHint')}</p>}

      {open === 'history' && <PlaylistHistory playlist={playlist} onClose={() => setOpen('')} />}
      {open === 'people' && <Modal title={say('people')} className="pp-people" onClose={() => setOpen('')}><CollaboratorsPanel playlistId={playlist.id} t={t} /></Modal>}
      {open === 'delete' && (
        <PlaylistDialog
          mode="delete"
          playlist={playlist}
          onClose={() => setOpen('')}
          onSubmit={async () => {
            await deletePlaylist(playlist.id)
            toast(t('libDeleted'))
            navigate('/konyvtar', { replace: true })
          }}
        />
      )}
    </div>
  )
}
