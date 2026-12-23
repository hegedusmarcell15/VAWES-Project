import { useState } from 'react'
import { norm } from '../catalogUtils.js'
import { useCatalog } from '../CatalogContext.jsx'
import { useLanguage } from '../LanguageContext.jsx'
import Icon from '../components/Icon.jsx'
import { useText } from '../text.js'
import { toast } from '../toast.js'
import { MenuItem } from './Menu.jsx'

const TEXT = {
  placeholder: { hu: 'Keresés vagy új lista neve', en: 'Find or name a new playlist', zh: '搜索或输入新列表名称' },
  create: { hu: (name) => `Új lista: ${name}`, en: (name) => `New playlist: ${name}`, zh: (name) => `新建列表：${name}` },
  none: { hu: 'Írj be egy nevet az első listádhoz.', en: 'Type a name to make your first playlist.', zh: '输入名称，创建你的第一个播放列表。' },
  allThere: { hu: 'Ezek a számok már a listán vannak.', en: 'These songs are already in the playlist.', zh: '这些歌曲已在播放列表中。' },
}

export const isEditable = (playlist) => playlist?.type === 'mine' && playlist.can_edit !== false

/** The "Add to playlist" page of the menu. */
export default function PlaylistChoice({ songs, onClose }) {
  const { catalog, addSongsToPlaylist, createPlaylist } = useCatalog()
  const { t } = useLanguage()
  const say = useText(TEXT)
  const [query, setQuery] = useState('')

  const own = catalog.playlists.filter(isEditable)
  const name = query.trim()
  const shown = own.filter((playlist) => norm(playlist.name).includes(norm(name)))
  const isNew = name && !own.some((playlist) => norm(playlist.name) === norm(name))
  const ids = songs.map((song) => String(song.id))

  const addTo = async (playlistId) => {
    onClose()
    try {
      // Without an id: a new playlist with the typed name.
      const target = playlistId ?? (await createPlaylist(name)).id
      const added = await addSongsToPlaylist(target, ids)
      if (!added) toast(ids.length > 1 ? say('allThere') : t('playlistAddDuplicate'), 'info')
    } catch (error) {
      toast(error.message, 'error')
    }
  }

  return (
    <>
      <label className="sm-search">
        <Icon name="search" size={16} />
        <input
          type="text"
          value={query}
          maxLength="150"
          placeholder={say('placeholder')}
          aria-label={say('placeholder')}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== 'Enter' || !name || event.nativeEvent.isComposing) return
            event.preventDefault()
            void addTo(shown[0]?.id)
          }}
        />
      </label>
      <div className={`sm-playlists ${name ? 'has-query' : ''}`}>
        {shown.map((playlist) => {
          const inside = new Set((playlist.song_ids ?? []).map(String))
          return (
            <MenuItem
              key={playlist.id}
              icon={ids.every((id) => inside.has(id)) ? 'check' : 'music'}
              label={playlist.name}
              hint={inside.size}
              onClick={() => addTo(playlist.id)}
            />
          )
        })}
        {isNew && <MenuItem icon="plus" label={say('create', name)} onClick={() => addTo()} />}
        {!own.length && !name && <p className="sm-empty">{say('none')}</p>}
      </div>
    </>
  )
}
