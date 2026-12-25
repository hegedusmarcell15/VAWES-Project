import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { useCatalog } from '../CatalogContext.jsx'
import { useLanguage } from '../LanguageContext.jsx'
import { usePlayerActions, usePlayerState } from '../PlayerContext.jsx'
import Cover from '../components/Cover.jsx'
import Icon from '../components/Icon.jsx'
import { usePrefs } from '../prefs/PrefsContext.jsx'
import { resolveRecentIds } from '../recentUtils.js'
import { useText } from '../text.js'
import { toast } from '../toast.js'
import { buildIndex, searchIndex } from './search.js'
import './quicksearch.css'

const TEXT = {
  title: { hu: 'Gyorskereső', en: 'Quick search', zh: '快速搜索' },
  placeholder: { hu: 'Dal, előadó, album, lista…', en: 'Song, artist, album, playlist…', zh: '歌曲、艺人、专辑、歌单…' },
  recent: { hu: 'Legutóbb hallgatott', en: 'Recently played', zh: '最近播放' },
  goTo: { hu: 'Ugrás ide', en: 'Go to', zh: '前往' },
  nothing: { hu: (text) => `Nincs találat erre: „${text}”`, en: (text) => `Nothing found for “${text}”`, zh: (text) => `没有找到“${text}”` },
  song: { hu: 'Dal', en: 'Song', zh: '歌曲' },
  artist: { hu: 'Előadó', en: 'Artist', zh: '艺人' },
  album: { hu: 'Album', en: 'Album', zh: '专辑' },
  playlist: { hu: 'Lista', en: 'Playlist', zh: '歌单' },
  page: { hu: 'Oldal', en: 'Page', zh: '页面' },
  hintPlay: { hu: 'lejátszás vagy megnyitás', en: 'play or open', zh: '播放或打开' },
  hintNext: { hu: 'dal következőnek', en: 'play song next', zh: '下一首播放' },
  allSongs: { hu: 'Összes dal', en: 'All songs', zh: '全部歌曲' },
  wrapped: { hu: 'Éves összefoglaló', en: 'Your year in music', zh: '年度音乐回顾' },
  split: { hu: 'Két lista egymás mellett', en: 'Two playlists side by side', zh: '并排编辑两个歌单' },
  moveIn: { hu: 'Listák áthozása Spotifyról', en: 'Bring playlists from Spotify', zh: '从 Spotify 导入歌单' },
  settings: { hu: 'Beállítások és billentyűk', en: 'Settings and shortcuts', zh: '设置与快捷键' },
}

/** Ctrl+K (Cmd+K on a Mac) opens a search window anywhere, also from inside a text field. */
export default function QuickSearch() {
  const [open, setOpen] = useState(false)

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key.toLowerCase() !== 'k' || !(event.ctrlKey || event.metaKey) || event.shiftKey || event.altKey) return
      event.preventDefault()
      if (!event.repeat) setOpen((value) => !value)
    }
    const onOpen = () => setOpen(true)
    // "capture", because open windows keep their key presses to themselves.
    window.addEventListener('keydown', onKeyDown, true)
    window.addEventListener('vawes-quick-search', onOpen)
    return () => {
      window.removeEventListener('keydown', onKeyDown, true)
      window.removeEventListener('vawes-quick-search', onOpen)
    }
  }, [])

  return open ? <Palette onClose={() => setOpen(false)} /> : null
}

function Palette({ onClose }) {
  const say = useText(TEXT)
  const { t, playlistName } = useLanguage()
  const { catalog } = useCatalog()
  const { isHidden } = usePrefs()
  const { recent } = usePlayerState()
  const { play, playNext } = usePlayerActions()
  const navigate = useNavigate()
  const [text, setText] = useState('')
  const [active, setActive] = useState(0)
  const dialogRef = useRef(null)
  const listRef = useRef(null)

  useEffect(() => {
    const dialog = dialogRef.current
    dialog.showModal()
    return () => dialog.close()
  }, [])

  // `extra` has the words of every language, so "settings" also works in Hungarian.
  const pages = useMemo(() => [
    { name: t('home'), icon: 'home', to: '/', extra: 'home főoldal kezdőlap' },
    { name: t('library'), icon: 'library', to: '/konyvtar', extra: 'library könyvtár listák playlists' },
    { name: t('favorites'), icon: 'heart', to: '/kedvencek', extra: 'liked songs favorites kedvencek' },
    { name: say('allSongs'), icon: 'music', to: '/dalok', extra: 'all songs összes dal' },
    { name: say('wrapped'), icon: 'disc', to: '/wrapped', extra: 'wrapped éves összefoglaló összegzés statisztika stats' },
    { name: say('split'), icon: 'list', to: '/ket-lista', extra: 'two playlists két lista' },
    { name: say('moveIn'), icon: 'download', to: '/atkoltozes', extra: 'move in import átköltözés spotify' },
    { name: say('settings'), icon: 'settings', event: 'vawes-shortcuts', extra: 'settings preferences beállítások shortcuts' },
  ].map((page) => ({ kind: 'page', name: page.name, extra: page.extra, item: page })), [say, t])

  const index = useMemo(() => buildIndex([
    ...catalog.songs.filter((song) => !isHidden(song))
      .map((song) => ({ kind: 'song', name: song.title, extra: `${song.artist} ${song.album ?? ''}`, item: song })),
    ...catalog.singleArtists.map((artist) => ({ kind: 'artist', name: artist.name, extra: '', item: artist })),
    ...catalog.albums.map((album) => ({ kind: 'album', name: album.title, extra: album.artist, item: album })),
    ...catalog.playlists.map((playlist) => ({ kind: 'playlist', name: playlistName(playlist.id), extra: '', item: playlist })),
    ...pages,
  ]), [catalog, isHidden, pages, playlistName])

  const recentSongs = useMemo(() => resolveRecentIds(recent, catalog.songs, 12)
    .filter((song) => !isHidden(song))
    .slice(0, 8)
    .map((song) => ({ kind: 'song', name: song.title, item: song })), [catalog.songs, isHidden, recent])

  const typed = text.trim()
  const start = recentSongs.length ? recentSongs : pages
  const results = useMemo(() => (typed ? searchIndex(index, typed) : start), [index, start, typed])
  const selected = Math.min(active, results.length - 1)

  useEffect(() => {
    listRef.current?.children[selected]?.scrollIntoView({ block: 'nearest' })
  }, [selected, results])

  const choose = ({ kind, item }, asNext) => {
    onClose()
    if (kind === 'song' && asNext) {
      playNext(item)
      toast(t('playingNext'))
    } else if (kind === 'song') play(item, [item]) // Similar songs follow by themselves.
    else if (kind === 'artist') navigate(`/eloado/${encodeURIComponent(item.id)}`)
    else if (kind === 'album') navigate(`/album/${encodeURIComponent(item.id)}`)
    else if (kind === 'playlist') navigate(`/lista/${encodeURIComponent(item.id)}`)
    else if (item.event) window.dispatchEvent(new CustomEvent(item.event))
    else navigate(item.to)
  }

  const onKeyDown = (event) => {
    // The player listens for keys too.
    event.stopPropagation()
    // While Chinese text is being composed, Enter and the arrows belong to the keyboard.
    if (event.nativeEvent.isComposing || !results.length) return
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      const step = event.key === 'ArrowDown' ? 1 : -1
      setActive((selected + step + results.length) % results.length)
    } else if (event.key === 'Enter') {
      event.preventDefault()
      choose(results[selected], event.shiftKey)
    }
  }

  return createPortal(
    <dialog
      ref={dialogRef}
      className="qs"
      aria-label={say('title')}
      onCancel={(event) => { event.preventDefault(); onClose() }}
      onMouseDown={(event) => { if (event.target === dialogRef.current) onClose() }}
      onKeyDown={onKeyDown}
    >
      <div className="qs-box">
        <div className="qs-field">
          <Icon name="search" size={20} />
          <input
            type="text"
            role="combobox"
            aria-label={say('title')}
            aria-expanded={results.length > 0}
            aria-controls="qs-list"
            aria-autocomplete="list"
            aria-activedescendant={results.length ? `qs-option-${selected}` : undefined}
            autoComplete="off"
            spellCheck="false"
            autoFocus
            placeholder={say('placeholder')}
            value={text}
            onChange={(event) => { setText(event.target.value); setActive(0) }}
          />
          <button type="button" aria-label={t('close')} onClick={onClose}><Icon name="close" size={18} /></button>
        </div>

        {!typed && <p className="qs-label">{recentSongs.length ? say('recent') : say('goTo')}</p>}
        <ul className="qs-list" id="qs-list" role="listbox" aria-label={say('title')} ref={listRef}>
          {results.map((entry, position) => (
            <li
              key={`${entry.kind}-${entry.item.id ?? entry.name}`}
              id={`qs-option-${position}`}
              role="option"
              aria-selected={position === selected}
              onMouseMove={() => { if (position !== selected) setActive(position) }}
              onMouseDown={(event) => event.preventDefault()}
              onClick={(event) => choose(entry, event.shiftKey)}
            >
              <Picture entry={entry} />
              <span className="qs-name">
                <strong>{entry.name}</strong>
                {entry.item.artist && <small>{entry.item.artist}</small>}
              </span>
              <span className="qs-kind">{say(entry.kind)}</span>
            </li>
          ))}
        </ul>
        {typed && results.length === 0 && <p className="qs-nothing" role="status">{say('nothing', typed)}</p>}

        <p className="qs-hints" aria-hidden="true">
          <span><kbd>Enter</kbd> {say('hintPlay')}</span>
          <span><kbd>Shift</kbd> <kbd>Enter</kbd> {say('hintNext')}</span>
        </p>
      </div>
    </dialog>,
    document.body,
  )
}

function Picture({ entry: { kind, item } }) {
  if (kind === 'page') return <span className="qs-icon"><Icon name={item.icon} size={18} /></span>
  const image = item.cover_url
  if (kind === 'artist' && !image) return <span className="qs-icon"><Icon name="user" size={18} /></span>
  return <Cover size="xs" color={item.color} image={image} />
}
