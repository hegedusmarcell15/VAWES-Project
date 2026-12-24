import { useMemo, useState } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import { importPlaylistJson } from '../api/playlistIO.js'
import { useAuth } from '../AuthContext.jsx'
import { useCatalog } from '../CatalogContext.jsx'
import Cover from '../components/Cover.jsx'
import Icon from '../components/Icon.jsx'
import { useDropTarget } from '../drag/SongDrag.jsx'
import { useLanguage } from '../LanguageContext.jsx'
import { toast } from '../toast.js'
import { coversOf, kindOf, loadLibrary, songsOf } from './libraryUtils.js'
import PlaylistDialog from './PlaylistDialog.jsx'
import './library.css'

const KINDS = ['mine', 'shared', 'vawes']

/** Every playlist in the sidebar: the pinned ones first, then your own, then the ones by VAWES. */
export default function SidebarPlaylists() {
  const { catalog, createPlaylist, updatePlaylist } = useCatalog()
  const { user } = useAuth()
  const { t } = useLanguage()
  const navigate = useNavigate()
  const [creating, setCreating] = useState(false)

  const songsById = useMemo(() => new Map(catalog.songs.map((song) => [String(song.id), song])), [catalog.songs])
  const { pinned } = loadLibrary(user?.id)
  const place = (playlist) => (pinned.includes(String(playlist.id)) ? -1 : KINDS.indexOf(kindOf(playlist)))
  const playlists = [...catalog.playlists].sort((a, b) => place(a) - place(b))

  const create = async (name) => {
    const created = await createPlaylist(name)
    navigate(`/lista/${created.id}`)
  }
  const importFile = async (file) => {
    const result = await importPlaylistJson(await file.text(), catalog.songs, { createPlaylist, updatePlaylist })
    toast(result.unmatched.length
      ? t('importDonePartial', result.matched, result.total, result.unmatched.length)
      : t('importDone', result.matched))
  }

  return (
    <>
      <div className="side-lists-head">
        <p className="label">{t('playlists')}</p>
        {user && <button type="button" title={t('createPlaylist')} aria-label={t('createPlaylist')} onClick={() => setCreating(true)}><Icon name="plus" size={17} /></button>}
      </div>
      <div className="side-lists">
        {playlists.map((playlist) => <SidebarPlaylist key={playlist.id} playlist={playlist} cover={coversOf(playlist, songsOf(playlist, songsById))[0]} />)}
      </div>
      {creating && <PlaylistDialog mode="create" onSubmit={create} onImport={importFile} onClose={() => setCreating(false)} />}
    </>
  )
}

/** One playlist. Songs can be dropped on your own ones. */
function SidebarPlaylist({ playlist, cover }) {
  const dropRef = useDropTarget(playlist.type === 'mine' ? playlist.id : null)
  return (
    <NavLink ref={dropRef} className="pl-item" to={`/lista/${playlist.id}`} title={playlist.name}>
      <Cover color={playlist.color} size="xs" image={cover} /><span>{playlist.name}</span>
    </NavLink>
  )
}
