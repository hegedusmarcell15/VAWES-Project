import { useMemo, useRef, useState } from 'react'
import { fmt } from '../catalogUtils.js'
import { useCatalog } from '../CatalogContext.jsx'
import Cover from '../components/Cover.jsx'
import Icon from '../components/Icon.jsx'
import SearchField from '../components/SearchField.jsx'
import { useLanguage } from '../LanguageContext.jsx'
import { usePlayerActions, usePlayerState } from '../PlayerContext.jsx'
import { usePrefs } from '../prefs/PrefsContext.jsx'
import { resolveRecentIds } from '../recentUtils.js'
import { useText } from '../text.js'
import { toast } from '../toast.js'
import { searchSongs, suggestSongs } from './suggest.js'

const TEXT = {
  title: { hu: 'Számok hozzáadása', en: 'Add songs', zh: '添加歌曲' },
  search: { hu: 'Keress számot, előadót vagy albumot', en: 'Search for a song, artist or album', zh: '搜索歌曲、艺人或专辑' },
  suggested: { hu: 'Ajánlott', en: 'Suggested', zh: '推荐' },
  liked: { hu: 'Kedvencek', en: 'Favorites', zh: '收藏' },
  recent: { hu: 'Nemrég hallgatott', en: 'Recent', zh: '最近播放' },
  nothing: { hu: (text) => `Nincs találat erre: ${text}`, en: (text) => `Nothing found for ${text}`, zh: (text) => `未找到：${text}` },
  noLiked: { hu: 'Még nincs kedvenc számod.', en: 'You have no favorites yet.', zh: '还没有收藏的歌曲。' },
  noRecent: { hu: 'Még nem hallgattál semmit.', en: 'You have not listened to anything yet.', zh: '还没有播放记录。' },
  noSongs: { hu: 'Nincs több szám, amit ajánlani tudnánk.', en: 'There are no more songs to suggest.', zh: '没有更多可推荐的歌曲。' },
  all: { hu: (count) => `Mind a ${count} hozzáadása`, en: (count) => `Add all ${count}`, zh: (count) => `全部添加（${count} 首）` },
  add: { hu: 'Hozzáadás', en: 'Add', zh: '添加' },
  added: { hu: 'A listán van. Kattints az eltávolításhoz.', en: 'In the playlist. Click to remove.', zh: '已在列表中，点击可移除。' },
  listen: { hu: 'Belehallgatás', en: 'Listen', zh: '试听' },
}

/** The panel on the playlist page where you pick songs. It stays open, so you can add many. */
export default function AddSongs({ songs, onAdd, onRemove, onClose }) {
  const { catalog, favorites } = useCatalog()
  const { isHidden } = usePrefs()
  const { recent, current, playing } = usePlayerState()
  const { play, toggle } = usePlayerActions()
  const { t } = useLanguage()
  const say = useText(TEXT)
  const [query, setQuery] = useState('')
  const [tab, setTab] = useState('suggested')
  const searchRef = useRef(null)
  // Saves go one after the other, so two quick clicks can't overwrite each other.
  const line = useRef(Promise.resolve())

  const lists = useMemo(() => {
    const wanted = catalog.songs.filter((song) => !isHidden(song))
    const likedIds = new Set(favorites.map(String))
    const liked = wanted.filter((song) => likedIds.has(String(song.id)))
    return { suggested: suggestSongs(songs, wanted, liked), liked, recent: resolveRecentIds(recent, wanted, 30) }
    // Only made once: a song you add must stay where it is, with a check mark.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const searching = query.trim() !== ''
  const shown = searching ? searchSongs(catalog.songs, query) : lists[tab]
  const inside = new Set(songs.map((song) => String(song.id)))
  const isIn = (song) => inside.has(String(song.id))
  const missing = shown.filter((song) => !isIn(song))

  const save = (work) => {
    line.current = line.current.then(work).catch((error) => toast(error.message, 'error'))
  }
  const change = (song) => save(() => (isIn(song) ? onRemove([song.id]) : onAdd([song.id])))
  const listen = (song) => { if (song.id === current?.id) toggle(); else play(song, shown) }

  const onKeyDown = (event) => {
    if (event.key !== 'Escape') return
    event.stopPropagation()
    if (searching) { setQuery(''); searchRef.current.focus() } else onClose()
  }
  // Enter adds the first song that isn't in the list yet.
  const onSearchKey = (event) => {
    if (event.key !== 'Enter' || event.nativeEvent.isComposing || !searching || !missing.length) return
    event.preventDefault()
    change(missing[0])
    event.target.select()
  }

  const empty = searching ? say('nothing', query.trim()) : say({ suggested: 'noSongs', liked: 'noLiked', recent: 'noRecent' }[tab])

  return (
    <section className="pa-panel" aria-label={say('title')} onKeyDown={onKeyDown}>
      <div className="pa-top">
        <SearchField value={query} onChange={setQuery} label={say('search')} inputRef={searchRef} autoFocus onKeyDown={onSearchKey} />
        <button className="lib-button is-main" type="button" onClick={onClose}>{t('done')}</button>
      </div>
      <div className="pa-tabs">
        {!searching && (
          <div className="lib-switch">
            {['suggested', 'liked', 'recent'].map((name) => (
              <button key={name} type="button" aria-pressed={tab === name} onClick={() => setTab(name)}>{say(name)}</button>
            ))}
          </div>
        )}
        {missing.length > 1 && (searching || tab !== 'suggested') && (
          <button className="pa-all" type="button" onClick={() => save(() => onAdd(missing.map((song) => song.id)))}>
            <Icon name="plus" size={15} />{say('all', missing.length)}
          </button>
        )}
      </div>
      {shown.length === 0 ? <p className="pa-empty">{empty}</p> : (
        <ul className="pa-list">
          {shown.map((song) => {
            const added = isIn(song)
            const isPlaying = playing && song.id === current?.id
            return (
              <li key={song.id} className={added ? 'is-added' : ''}>
                <button className="pa-listen" type="button" aria-label={`${say('listen')}: ${song.title}`} onClick={() => listen(song)}>
                  <Cover color={song.color} size="sm" image={song.cover_url} />
                  <span><Icon name={isPlaying ? 'pause' : 'play'} size={15} /></span>
                </button>
                <button className="pa-add" type="button" aria-pressed={added} title={say(added ? 'added' : 'add')} onClick={() => change(song)}>
                  <span className="pa-name"><strong>{song.title}</strong><small>{song.artist}</small></span>
                  <span className="pa-time">{fmt(song.duration_sec)}</span>
                  <span className="pa-mark"><Icon name={added ? 'check' : 'plus'} size={17} /></span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
