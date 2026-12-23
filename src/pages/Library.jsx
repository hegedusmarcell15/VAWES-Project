import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { shuffleSongs } from '../catalogUtils.js'
import { useCatalog } from '../CatalogContext.jsx'
import { usePlayerActions, usePlayerState } from '../PlayerContext.jsx'
import CatalogSkeleton from '../components/CatalogSkeleton.jsx'
import Icon from '../components/Icon.jsx'
import SortPicker from '../components/SortPicker.jsx'
import { useLanguage } from '../LanguageContext.jsx'
import { useAuth } from '../AuthContext.jsx'
import { exportPlaylistJson, exportPlaylistText, importPlaylistJson } from '../api/playlistIO.js'
import { arrangeLibrary, isQueued, kindOf, loadLibrary, rememberPlayed, saveLibrary } from '../library/libraryUtils.js'
import PlaylistItem from '../library/PlaylistItem.jsx'
import PlaylistMenu from '../library/PlaylistMenu.jsx'
import PlaylistDialog from '../library/PlaylistDialog.jsx'
import { ColumnsIcon } from '../library/icons.jsx'
import { useText } from '../text.js'
import { toast } from '../toast.js'
import '../library/library.css'

const TEXT = {
  split: { hu: 'Két lista', en: 'Side by side', zh: '并排' },
  splitHint: { hu: 'Két lista egymás mellett: húzz át számokat egyikből a másikba', en: 'Two playlists side by side: drag songs from one to the other', zh: '并排打开两个歌单，在它们之间拖动歌曲' },
  moveIn: { hu: 'Áthozás Spotifyról', en: 'Bring from Spotify', zh: '从 Spotify 导入' },
}

export default function Library() {
  const { catalog, status, createPlaylist, updatePlaylist, deletePlaylist, playlistError } = useCatalog()
  const { user } = useAuth()
  const { queue, playing } = usePlayerState()
  const { playQueue, toggle, addToQueue } = usePlayerActions()
  const { t } = useLanguage()
  const say = useText(TEXT)
  const navigate = useNavigate()
  const userId = user?.id
  const [saved, setSaved] = useState(() => loadLibrary(userId))
  const [query, setQuery] = useState('')
  const [menu, setMenu] = useState(null) // { row, at }
  const [dialog, setDialog] = useState(null) // { mode, playlist }
  const closeMenu = useCallback(() => setMenu(null), [])
  const closeDialog = useCallback(() => setDialog(null), [])

  useEffect(() => { setSaved(loadLibrary(userId)) }, [userId])
  const change = (changes) => setSaved(saveLibrary(userId, changes))

  const songsById = useMemo(() => new Map(catalog.songs.map((song) => [String(song.id), song])), [catalog.songs])

  // Only offer the kinds of playlists this user really has.
  const count = (kind) => catalog.playlists.filter((playlist) => kindOf(playlist) === kind).length
  const kinds = [['mine', t('mine')], ['shared', t('libSharedTab')], ['vawes', 'VAWES']]
    .map(([key, label]) => ({ key, label, count: count(key) }))
    .filter((kind) => kind.count > 0)
  const filters = [{ key: 'all', label: t('all'), count: catalog.playlists.length }, ...kinds]
  const filter = kinds.some((kind) => kind.key === saved.filter) ? saved.filter : 'all'

  const rows = useMemo(() => arrangeLibrary({
    playlists: catalog.playlists, songsById, query, filter, sort: saved.sort, pinned: saved.pinned, played: saved.played,
  }), [catalog.playlists, songsById, query, filter, saved])

  if (status === 'loading') return <CatalogSkeleton rows={6} />

  const start = (row, songs) => {
    if (!songs.length) return
    playQueue(songs)
    setSaved(rememberPlayed(userId, row.playlist.id))
  }
  const playOrPause = (row) => (isQueued(row.songs, queue) ? toggle() : start(row, row.songs))

  const addAllToQueue = (songs) => {
    const added = songs.filter((song) => addToQueue(song)).length
    toast(added ? t('addedToQueue') : t('alreadyQueued'), added ? 'success' : 'info')
  }
  const togglePin = ({ playlist, pinned }) => {
    const id = String(playlist.id)
    change({ pinned: pinned ? saved.pinned.filter((item) => item !== id) : [...saved.pinned, id] })
  }
  const togglePublic = async (playlist) => {
    try {
      await updatePlaylist(playlist.id, { is_public: !playlist.is_public })
      toast(playlist.is_public ? t('libNowPrivate') : t('libNowPublic'))
    } catch (error) {
      toast(error.message, 'error')
    }
  }
  const copyLink = async ({ playlist, kind }) => {
    const origin = import.meta.env.VITE_PUBLIC_ORIGIN || window.location.origin
    try {
      await navigator.clipboard.writeText(`${origin}/lista/${playlist.id}`)
      const hidden = kind === 'mine' && !playlist.is_public
      toast(hidden ? t('libLinkPrivate') : t('linkCopied'), hidden ? 'info' : 'success')
    } catch {
      toast(t('libCopyFailed'), 'error')
    }
  }

  const menuItems = (row) => {
    const { playlist, songs, kind, pinned } = row
    const items = []
    if (songs.length) {
      items.push(
        { icon: 'play', label: t('play'), run: () => start(row, songs) },
        { icon: 'shuffle', label: t('shuffle'), run: () => start(row, shuffleSongs(songs)) },
        { icon: 'queue', label: t('addToQueue'), run: () => addAllToQueue(songs) },
      )
    }
    items.push({ icon: 'pin', label: pinned ? t('libUnpin') : t('libPin'), run: () => togglePin(row) })
    if (user && kind === 'mine') {
      items.push(
        { icon: 'edit', label: t('rename'), run: () => setDialog({ mode: 'rename', playlist }) },
        { icon: playlist.is_public ? 'lock' : 'globe', label: playlist.is_public ? t('makePrivate') : t('makePublic'), run: () => togglePublic(playlist) },
      )
    }
    items.push({ icon: 'external', label: t('copyLink'), run: () => copyLink(row) })
    if (songs.length) {
      items.push(
        { icon: 'download', label: t('exportJson'), run: () => exportPlaylistJson(playlist, songs) },
        { icon: 'text', label: t('exportText'), run: () => exportPlaylistText(playlist, songs) },
      )
    }
    if (user && kind === 'mine') {
      items.push({ icon: 'trash', label: t('deletePlaylist'), danger: true, run: () => setDialog({ mode: 'delete', playlist }) })
    }
    return items
  }

  const submitDialog = async (name) => {
    const { mode, playlist } = dialog
    if (mode === 'create') {
      const created = await createPlaylist(name)
      toast(t('playlistCreated'))
      navigate(`/lista/${created.id}`)
    } else if (mode === 'rename') {
      if (name !== playlist.name) await updatePlaylist(playlist.id, { name })
    } else {
      await deletePlaylist(playlist.id)
      toast(t('libDeleted'))
    }
  }
  const importFile = async (file) => {
    const result = await importPlaylistJson(await file.text(), catalog.songs, { createPlaylist, updatePlaylist })
    setQuery('')
    change({ filter: 'all' })
    toast(result.unmatched.length
      ? t('importDonePartial', result.matched, result.total, result.unmatched.length)
      : t('importDone', result.matched))
  }
  const showAll = () => {
    setQuery('')
    change({ filter: 'all' })
  }

  const newButton = user
    ? <button className="lib-button is-main" type="button" onClick={() => setDialog({ mode: 'create' })}><Icon name="plus" size={18} />{t('createPlaylist')}</button>
    : <Link className="lib-button is-main" to="/login">{t('authLogin')}</Link>

  return (
    <>
      <header className="page-head lib-head">
        <div>
          <h1>{t('library')}</h1>
          <p>{t('libraryCount', catalog.playlists.length)}</p>
        </div>
        <div className="lib-head-actions">
          {user && catalog.playlists.some((playlist) => kindOf(playlist) !== 'vawes') && (
            <Link className="lib-button is-split" to="/ket-lista" title={say('splitHint')}><ColumnsIcon />{say('split')}</Link>
          )}
          {user && <Link className="lib-button" to="/atkoltozes" title={say('moveIn')}><Icon name="download" size={18} />{say('moveIn')}</Link>}
          {newButton}
        </div>
      </header>
      {playlistError && <p className="inline-notice" role="status">{playlistError}</p>}

      {catalog.playlists.length > 0 && (
        <div className="lib-bar">
          <label className="lib-search">
            <Icon name="search" size={18} />
            <input
              type="text"
              value={query}
              placeholder={t('libSearch')}
              aria-label={t('libSearch')}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => { if (event.key === 'Escape') setQuery('') }}
            />
            {query && <button type="button" aria-label={t('libClear')} onClick={() => setQuery('')}><Icon name="close" size={16} /></button>}
          </label>
          {kinds.length > 1 && (
            <div className="lib-switch lib-filters" role="group" aria-label={t('libFilter')}>
              {filters.map((item) => (
                <button key={item.key} type="button" aria-pressed={filter === item.key} onClick={() => change({ filter: item.key })}>
                  {item.label}<small>{item.count}</small>
                </button>
              ))}
            </div>
          )}
          <SortPicker
            value={saved.sort}
            onChange={(sort) => change({ sort })}
            options={[['recent', t('libRecent')], ['added', t('libNewest')], ['name', t('byName')], ['length', t('byLength')]]}
            label={t('libSort')}
          />
          <div className="lib-switch" role="group" aria-label={t('libView')}>
            <button type="button" aria-pressed={saved.view === 'grid'} aria-label={t('libGrid')} title={t('libGrid')} onClick={() => change({ view: 'grid' })}><Icon name="grid" size={18} /></button>
            <button type="button" aria-pressed={saved.view === 'list'} aria-label={t('libList')} title={t('libList')} onClick={() => change({ view: 'list' })}><Icon name="list" size={18} /></button>
          </div>
        </div>
      )}

      <ul className={saved.view === 'list' ? 'lib-list' : 'lib-grid'}>
        {rows.map((row) => (
          <PlaylistItem
            key={row.playlist.id}
            row={row}
            active={isQueued(row.songs, queue)}
            playing={playing}
            onPlay={playOrPause}
            onMenu={(target, at) => setMenu({ row: target, at })}
          />
        ))}
      </ul>

      {rows.length === 0 && (
        <div className="lib-empty">
          <Icon name={catalog.playlists.length ? 'search' : 'library'} size={34} strokeWidth={1.3} />
          <p>{catalog.playlists.length ? t('libNothingFound') : t('noLibrary')}</p>
          {catalog.playlists.length > 0 && <button className="lib-button" type="button" onClick={showAll}>{t('libShowAll')}</button>}
        </div>
      )}

      {menu && <PlaylistMenu title={menu.row.playlist.name} items={menuItems(menu.row)} at={menu.at} onClose={closeMenu} />}
      {dialog && <PlaylistDialog mode={dialog.mode} playlist={dialog.playlist} onSubmit={submitDialog} onImport={importFile} onClose={closeDialog} />}
    </>
  )
}
