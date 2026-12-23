import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { useCatalog } from '../CatalogContext.jsx'
import { usePlayerState } from '../PlayerContext.jsx'
import { BlockingProvider } from './Blocking.jsx'
import SelectionBar from './SelectionBar.jsx'
import SongMenu from './SongMenu.jsx'
import { inVisibleOrder, selectClick } from './selection.js'
import { clearSelection, getSelection, idsIn, isSelected, listOf, openMenu, rowsIn, setSelection, useSelection } from './selectionStore.js'
import './menu.css'

const KINDS = { album: 'album', eloado: 'artist', lista: 'playlist' }
const TEXT_FIELDS = 'input, textarea, select, [contenteditable]'

/** { kind, id } for the address of an album, artist or playlist page. */
const collectionAt = (pathname) => {
  const match = pathname.match(/\/(album|eloado|lista)\/([^/]+)\/?$/)
  return match ? { kind: KINDS[match[1]], id: decodeURIComponent(match[2]) } : null
}

/** Right-click menus and selecting many songs. Both listen on the whole page, so every song has them. */
export default function SongMenus() {
  const { catalog } = useCatalog()
  const { current } = usePlayerState()
  const { pathname } = useLocation()
  const selection = useSelection()
  const [menu, setMenu] = useState(null)

  const songsById = useMemo(() => new Map(catalog.songs.map((song) => [String(song.id), song])), [catalog.songs])
  const latest = useRef({})
  const opened = useRef(0) // Every opened menu starts fresh, also at the same place.
  latest.current = { songsById, current, menu }

  const closeMenu = useCallback(() => {
    latest.current.menu?.onClose?.()
    setMenu(null)
  }, [])

  const selectedSongs = useMemo(
    () => inVisibleOrder(selection.ids, idsIn(selection.list)).map((id) => songsById.get(id)).filter(Boolean),
    [selection, songsById],
  )

  useEffect(() => {
    clearSelection()
    closeMenu()
  }, [closeMenu, pathname])

  useEffect(() => {
    const onOpen = (event) => {
      latest.current.menu?.onClose?.()
      const { target, at, onClose } = event.detail
      const { songsById: songs } = latest.current
      // Opened on a selected song: the menu is for all selected songs.
      if (target.kind === 'song' && isSelected(target.row)) {
        const ids = inVisibleOrder(getSelection().ids, idsIn(getSelection().list))
        const all = ids.map((id) => songs.get(id)).filter(Boolean)
        if (all.length) target.songs = all
      }
      setMenu({ key: ++opened.current, target, at, onClose })
    }

    const onContextMenu = (event) => {
      const { target } = event
      // Shift+right click keeps the browser's own menu. A long touch drags the song instead.
      if (event.defaultPrevented || event.shiftKey || event.pointerType === 'touch' || !target.closest) return
      if (target.closest(TEXT_FIELDS)) return
      const { songsById: songs, current: playing } = latest.current

      const row = target.closest('[data-song-id]')
      const link = target.closest('a[href]')
      const linked = link && link.origin === window.location.origin ? collectionAt(link.pathname) : null
      let found = null
      if (linked && !isSelected(row)) found = linked
      else if (link && !linked) return
      else if (row && songs.has(row.dataset.songId)) found = { kind: 'song', songs: [songs.get(row.dataset.songId)], row }
      else if (playing && target.closest('.player .track-info, .np-record.is-current, .np-name')) found = { kind: 'song', songs: [playing], fromPlayer: true }
      else if (target.closest(':is(.album-hero, .artist-hero, .playlist-header) .cover')) found = collectionAt(window.location.pathname)
      if (!found) return

      event.preventDefault()
      // The menu key of a keyboard has no pointer position.
      const keyboard = event.pointerType === '' || event.mozInputSource === 6
      const box = keyboard ? target.getBoundingClientRect() : null
      openMenu(found, { x: box ? box.left + 24 : event.clientX, y: box ? box.top + box.height / 2 : event.clientY, element: target, keyboard })
    }

    window.addEventListener('vawes-open-menu', onOpen)
    window.addEventListener('vawes-close-menu', closeMenu)
    document.addEventListener('contextmenu', onContextMenu)
    return () => {
      window.removeEventListener('vawes-open-menu', onOpen)
      window.removeEventListener('vawes-close-menu', closeMenu)
      document.removeEventListener('contextmenu', onContextMenu)
    }
  }, [closeMenu])

  // Ctrl/Cmd and Shift clicks, before the row's own click can play the song.
  useEffect(() => {
    const rowOf = (event) => {
      if (event.button !== 0 || !(event.ctrlKey || event.metaKey || event.shiftKey)) return null
      const row = event.target.closest?.('[data-song-id]')
      const inner = event.target.closest?.(`button, a, label, ${TEXT_FIELDS}`)
      return row && (!inner || inner === row || !row.contains(inner)) ? row : null
    }
    const onMouseDown = (event) => {
      // Shift+click would also mark the text between the two clicks.
      if (event.shiftKey && rowOf(event)) event.preventDefault()
    }
    const onClick = (event) => {
      const row = rowOf(event)
      if (!row) return
      event.preventDefault()
      event.stopPropagation()
      const list = listOf(row)
      const now = getSelection().list === list ? getSelection() : { ids: [], anchor: null }
      const next = selectClick(now, idsIn(list), row.dataset.songId, { shift: event.shiftKey, ctrl: event.ctrlKey || event.metaKey })
      setSelection({ ...next, list })
    }
    const onKeyDown = (event) => {
      const now = getSelection()
      if (!now.ids.length || event.defaultPrevented || event.target.closest?.(TEXT_FIELDS)) return
      if (event.key === 'Escape' && !('songDragging' in document.body.dataset)) clearSelection()
      if (event.key.toLowerCase() === 'a' && (event.ctrlKey || event.metaKey) && !event.shiftKey && !event.altKey) {
        event.preventDefault()
        setSelection({ ...now, ids: [...new Set([...now.ids, ...idsIn(now.list)])] })
      }
    }
    document.addEventListener('mousedown', onMouseDown, true)
    document.addEventListener('click', onClick, true)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onMouseDown, true)
      document.removeEventListener('click', onClick, true)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [])

  // Mark the selected rows directly on the page, so nothing has to be drawn again.
  useEffect(() => {
    const { ids, list } = selection
    if (!list) return undefined
    const selected = new Set(ids)
    const paint = () => {
      if (!list.isConnected) { clearSelection(); return }
      rowsIn(list).forEach((row) => row.toggleAttribute('data-selected', selected.has(row.dataset.songId)))
    }
    paint()
    // Filtering or sorting the list makes new rows.
    const observer = new MutationObserver(paint)
    observer.observe(list.closest('.content') ?? document.body, { childList: true, subtree: true })
    return () => {
      observer.disconnect()
      rowsIn(list).forEach((row) => row.removeAttribute('data-selected'))
    }
  }, [selection])

  return (
    <BlockingProvider>
      {selectedSongs.length > 0 && <SelectionBar songs={selectedSongs} inPage={Boolean(selection.list?.closest('.content'))} />}
      {menu && <SongMenu key={menu.key} target={menu.target} at={menu.at} onClose={closeMenu} />}
    </BlockingProvider>
  )
}
