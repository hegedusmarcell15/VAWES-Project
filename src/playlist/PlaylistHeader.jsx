import { useRef, useState } from 'react'
import Icon from '../components/Icon.jsx'
import PlayButtons from '../components/PlayButtons.jsx'
import { useLanguage } from '../LanguageContext.jsx'
import { coversOf } from '../library/libraryUtils.js'
import PlaylistArt from '../library/PlaylistArt.jsx'
import PlaylistMenu from '../library/PlaylistMenu.jsx'
import { useText } from '../text.js'

const TEXT = {
  addSongs: { hu: 'Számok hozzáadása', en: 'Add songs', zh: '添加歌曲' },
  rename: { hu: 'Kattints az átnevezéshez', en: 'Click to rename', zh: '点击重命名' },
  onlyMe: { hu: 'Privát: csak te látod', en: 'Private: only you can see it', zh: '私密：仅自己可见' },
  everyone: { hu: 'Nyilvános: bárki láthatja', en: 'Public: anyone can see it', zh: '公开：所有人可见' },
  who: { hu: 'Ki láthatja?', en: 'Who can see it?', zh: '谁可以看到？' },
  shared: { hu: 'Közös lista', en: 'Shared playlist', zh: '共享列表' },
  more: { hu: 'További lehetőségek', en: 'More options', zh: '更多选项' },
}

/** The name. The owner clicks on it to change it; Enter saves, Escape doesn't. */
function Title({ name, canRename, onRename }) {
  const say = useText(TEXT)
  const [typing, setTyping] = useState(false)
  const done = useRef(false)

  if (!canRename) return <h1 className="pp-title">{name}</h1>
  if (!typing) {
    return (
      <h1 className="pp-title">
        <button type="button" title={say('rename')} onClick={() => { done.current = false; setTyping(true) }}>
          <span>{name}</span><Icon name="edit" size={18} />
        </button>
      </h1>
    )
  }
  // Closing the box also takes the focus away, so this could run twice.
  const finish = (value) => {
    if (done.current) return
    done.current = true
    setTyping(false)
    const next = value.trim()
    if (next && next !== name) onRename(next)
  }
  return (
    <input
      className="pp-title-input"
      defaultValue={name}
      maxLength="150"
      autoFocus
      aria-label={say('rename')}
      onFocus={(event) => event.target.select()}
      onBlur={(event) => finish(event.target.value)}
      onKeyDown={(event) => {
        event.stopPropagation()
        if (event.key === 'Escape') finish(name)
        if (event.key === 'Enter' && !event.nativeEvent.isComposing) finish(event.target.value)
      }}
    />
  )
}

/** The top of the playlist page. `menuItems` is what the "..." button shows. */
export default function PlaylistHeader({ playlist, songs, playable, minutes, isOwner, canEdit, adding, menuItems, fileRef, onRename, onPicture, onPublic, onStart, onAdd, onShare }) {
  const { t } = useLanguage()
  const say = useText(TEXT)
  const count = songs.length
  const [menu, setMenu] = useState(null) // { items, at, title }

  const openMenu = (title, items) => (event) => {
    const button = event.currentTarget
    const box = button.getBoundingClientRect()
    setMenu({ title, items, at: { x: box.right, y: box.bottom + 6, button } })
  }
  const whoItems = [
    { icon: playlist.is_public ? 'lock' : 'check', label: say('onlyMe'), run: () => onPublic(false) },
    { icon: playlist.is_public ? 'check' : 'globe', label: say('everyone'), run: () => onPublic(true) },
  ]
  const picture = <PlaylistArt color={playlist.color} covers={coversOf(playlist, songs)} className="pp-art" />

  return (
    <section className="playlist-header pp-header">
      {isOwner ? (
        <div className="cover-edit">
          <button className="cover-edit-btn" type="button" aria-label={t('changePhoto')} onClick={() => fileRef.current?.click()}>
            {picture}
            <span className="cover-edit-label"><Icon name="upload" size={14} />{t('changePhoto')}</span>
          </button>
          <input
            ref={fileRef}
            className="playlist-cover-file-input"
            type="file"
            tabIndex="-1"
            accept="image/png,image/jpeg,image/webp,image/gif"
            onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ''; if (file) onPicture(file) }}
          />
        </div>
      ) : picture}
      <div className="playlist-heading-copy">
        <Title name={playlist.name} canRename={isOwner} onRename={onRename} />
        <p className="pp-meta">
          <span>{t('tracks', count, minutes)}</span>
          {isOwner && (
            <button className="pp-who" type="button" aria-haspopup="menu" title={say('who')} onClick={openMenu(say('who'), whoItems)}>
              <Icon name={playlist.is_public ? 'globe' : 'lock'} size={13} />
              {playlist.is_public ? t('visibilityPublic') : t('visibilityPrivate')}
              <Icon name="down" size={12} />
            </button>
          )}
          {canEdit && !isOwner && <span className="pp-shared"><Icon name="users" size={13} />{say('shared')}</span>}
        </p>
        <div className="pp-actions">
          <PlayButtons songs={playable} onStart={onStart} />
          {canEdit && <button className="lib-button" type="button" aria-expanded={adding} onClick={onAdd}><Icon name="plus" size={17} />{say('addSongs')}</button>}
          <button className="lib-button is-icon" type="button" aria-label={t('copyLink')} title={t('copyLink')} onClick={onShare}><Icon name="external" size={18} /></button>
          {menuItems.length > 0 && <button className="lib-button is-icon" type="button" aria-haspopup="menu" aria-label={say('more')} title={say('more')} onClick={openMenu(playlist.name, menuItems)}><Icon name="more" size={18} /></button>}
        </div>
      </div>
      {menu && <PlaylistMenu title={menu.title} items={menu.items} at={menu.at} onClose={() => setMenu(null)} />}
    </section>
  )
}
