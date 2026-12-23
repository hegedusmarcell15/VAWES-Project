import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal, flushSync } from 'react-dom'
import { useCatalog } from '../CatalogContext.jsx'
import { useLanguage } from '../LanguageContext.jsx'
import Cover from '../components/Cover.jsx'
import { inVisibleOrder } from '../menu/selection.js'
import { getSelection, idsIn, isSelected, rowsIn } from '../menu/selectionStore.js'
import { toast } from '../toast.js'
import { HOLD_MS, dragIntent, edgeScroll, hitTarget, reorderIndex, reorderShifts, springStep, tiltFor } from './songDrag.js'
import './drag.css'

/*
 * Dragging songs into playlists, the same way on every page. One drag at a time:
 *   press a row → (6 px, or a 350 ms hold on touch) → a card follows the pointer and a tray of your
 *   playlists slides in → drop on a playlist to add the song, anywhere else (or Esc) to cancel.
 * The card moves by transform from requestAnimationFrame, so rows never re-render mid-drag.
 *
 * Rows that can be reordered (playlist edit mode, the queue) pass `{ list, index, move }`. Dragging
 * one slides the other rows apart to show where it will land; dragging it left out of the list
 * opens the playlist tray instead.
 *
 * Dragging one of several selected songs (src/menu) takes all of them into a playlist.
 */

const DragContext = createContext(null)

// Where the pointer holds the card, from its top-left corner.
const GRAB = { x: 30, y: 26 }
const INTERACTIVE = 'button, a, input, select, textarea, label, [data-no-drag]'

// How far past a list's sides the pointer can go and still reorder it.
const REORDER_REACH = 40

const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false

function scrollParent(element) {
  for (let node = element?.parentElement; node && node !== document.body; node = node.parentElement) {
    const { overflowY } = getComputedStyle(node)
    if ((overflowY === 'auto' || overflowY === 'scroll') && node.scrollHeight > node.clientHeight) return node
  }
  return document.scrollingElement ?? document.documentElement
}

export function SongDragProvider({ children }) {
  const { catalog, addSongsToPlaylist } = useCatalog()
  const { t } = useLanguage()
  const [song, setSong] = useState(null)
  const [count, setCount] = useState(1)
  const [trayOpen, setTrayOpen] = useState(false)
  const cardRef = useRef(null)
  const targets = useRef(new Map())
  const press = useRef(null)
  const drag = useRef(null)
  // The latest functions, for handlers created once.
  const latest = useRef({})
  latest.current = { addSongsToPlaylist, t }

  const own = useMemo(() => catalog.playlists.filter((playlist) => playlist.type === 'mine'), [catalog.playlists])

  const setHover = useCallback((key) => {
    const current = drag.current
    if (!current || current.hover === key) return
    if (current.hover) targets.current.get(current.hover)?.el.removeAttribute('data-drop-hover')
    if (key) targets.current.get(key)?.el.setAttribute('data-drop-hover', '')
    current.hover = key
  }, [])

  // Slide the reorder rows to show the row at `to`.
  const shiftRows = useCallback((reorder, to) => {
    reorder.to = to
    reorder.shifts = reorderShifts(reorder.boxes, reorder.from, to)
    reorder.items.forEach((item, at) => {
      item.style.transform = reorder.shifts[at] ? `translate3d(0, ${reorder.shifts[at]}px, 0)` : ''
    })
  }, [])

  // closeAfter keeps the tray up a moment so the playlist's "added" pulse is seen.
  const finish = useCallback((closeAfter = 0) => {
    const current = drag.current
    if (!current) return
    cancelAnimationFrame(current.frame)
    current.reorder?.items.forEach((item) => { item.style.transform = '' })
    current.rows.forEach((row) => row.removeAttribute('data-dragging'))
    if (current.hover) targets.current.get(current.hover)?.el.removeAttribute('data-drop-hover')
    delete document.body.dataset.songDragging
    drag.current = null
    if (closeAfter > 0) setTimeout(() => { if (!drag.current) setSong(null) }, closeAfter)
    else setSong(null)
  }, [])

  const add = useCallback(async (songIds, playlistId) => {
    const { addSongsToPlaylist: addSongs, t: text } = latest.current
    try {
      // Added songs show their own message, with an Undo button.
      const added = await addSongs(playlistId, songIds)
      if (!added) toast(text('playlistAddDuplicate'), 'info')
    } catch (error) {
      toast(error.message, 'error')
    }
  }, [])

  // The card's last frame: fly into the playlist, or glide home and fade.
  const land = useCallback((to, done) => {
    const card = cardRef.current
    const current = drag.current
    if (current) current.landing = true
    if (!card || !current || reducedMotion()) { done(); return }
    cancelAnimationFrame(current.frame)
    const from = `translate3d(${current.pos.x}px, ${current.pos.y}px, 0)`
    const end = `translate3d(${to.x}px, ${to.y}px, 0) scale(${to.scale})`
    const duration = to.scale < 1 ? 340 : 260
    const motion = card.animate(
      [{ transform: from, opacity: 1 }, { transform: end, opacity: 0 }],
      { duration, easing: 'cubic-bezier(.22,.8,.3,1)', fill: 'forwards' },
    )
    // Animations pause in a hidden tab; the timer makes sure the drop still completes.
    let landed = false
    const once = () => { if (!landed) { landed = true; done() } }
    motion.onfinish = once
    motion.oncancel = once
    setTimeout(once, duration + 200)
  }, [])

  const drop = useCallback(() => {
    const current = drag.current
    if (!current || current.landing) return
    const key = current.hover
    const target = key ? targets.current.get(key) : null
    const reorder = current.reorder
    if (reorder && !target && reorder.to !== reorder.from) {
      // Into the gap the rows opened; the list then re-renders in its new order in the same frame.
      const scrolled = current.scroller.scrollTop - reorder.scroll0
      const y = reorder.boxes[reorder.from].top + reorder.shifts[reorder.from] - scrolled
      land({ x: reorder.left + 8, y, scale: 1 }, () => {
        reorder.items.forEach((item) => { item.style.transition = 'none'; item.style.transform = '' })
        flushSync(() => reorder.move(reorder.from, reorder.to))
        requestAnimationFrame(() => reorder.items.forEach((item) => { item.style.transition = '' }))
        finish()
      })
      return
    }
    if (reorder) shiftRows(reorder, reorder.from)
    if (!target) {
      // Back to where it came from.
      const rect = reorder
        ? { left: reorder.left, top: reorder.boxes[reorder.from].top - (current.scroller.scrollTop - reorder.scroll0) }
        : current.row?.getBoundingClientRect()
      land(rect ? { x: rect.left + 8, y: rect.top, scale: 0.96 } : { ...current.pos, scale: 0.9 }, () => finish())
      return
    }
    const rect = target.el.getBoundingClientRect()
    void add(current.songIds, target.playlistId)
    land({ x: rect.left + rect.width / 2 - GRAB.x * 0.3, y: rect.top + rect.height / 2 - GRAB.y * 0.3, scale: 0.25 }, () => {
      target.el.setAttribute('data-drop-done', '')
      setTimeout(() => target.el.removeAttribute('data-drop-done'), 650)
      finish(reducedMotion() ? 0 : 480)
    })
  }, [add, finish, land, shiftRows])

  const cancel = useCallback(() => {
    if (!drag.current || drag.current.landing) return
    setHover(null)
    if (drag.current.reorder) drag.current.reorder.to = drag.current.reorder.from
    drop()
  }, [drop, setHover])

  const frame = useCallback((time) => {
    const current = drag.current
    const card = cardRef.current
    if (!current || current.landing) return
    const dt = Math.min(0.05, Math.max(0.001, (time - (current.time ?? time)) / 1000 || 1 / 60))
    current.time = time

    // Reads first: what's under the pointer, and whether the list should scroll. Target boxes are
    // measured while the tray slides in and after a scroll or resize, not on every frame.
    if (!current.rects || time < current.measureUntil) {
      current.rects = []
      for (const [key, entry] of targets.current) {
        const rect = entry.el.getBoundingClientRect()
        if (rect.width && rect.height) current.rects.push({ id: key, rect })
      }
      current.trayRight = document.querySelector('.song-drag-tray')?.getBoundingClientRect().right ?? 0
    }
    setHover(hitTarget(current.rects, current.pointer.x, current.pointer.y))
    const reorder = current.reorder
    if (reorder) {
      const { x, y } = current.pointer
      // Left out of the list opens the tray; back past its right edge closes it.
      if (!current.tray && reorder.wide && x < reorder.left) {
        current.tray = true
        current.measureUntil = time + 400
        setTrayOpen(true)
      } else if (current.tray && !current.hover && x > Math.max(current.trayRight, reorder.left) + 16) {
        current.tray = false
        setTrayOpen(false)
      }
      const inList = !current.hover && x >= reorder.left - REORDER_REACH && x <= reorder.right + REORDER_REACH
      const scrolled = current.scroller.scrollTop - reorder.scroll0
      const to = inList ? reorderIndex(reorder.boxes, reorder.from, y + scrolled) : reorder.from
      if (to !== reorder.to) shiftRows(reorder, to)
    }
    const box = current.scroller === document.scrollingElement
      ? { top: 0, bottom: window.innerHeight }
      : current.scroller.getBoundingClientRect()
    const step = current.hover ? 0 : edgeScroll(current.pointer.y, box.top, box.bottom)
    if (step) current.scroller.scrollTop += step

    // Then writes: move the card.
    const goal = { x: current.pointer.x - GRAB.x, y: current.pointer.y - GRAB.y }
    current.pos = current.still ? { ...goal, vx: 0, vy: 0 } : springStep(current.pos, goal, dt)
    if (card) {
      card.style.transform = `translate3d(${current.pos.x}px, ${current.pos.y}px, 0)`
      card.style.setProperty('--tilt', `${current.still ? 0 : tiltFor(current.pos.vx)}deg`)
    }
    current.frame = requestAnimationFrame(frame)
  }, [setHover, shiftRows])

  const begin = useCallback((pending, x, y) => {
    const rect = pending.row.getBoundingClientRect()
    const start = { x: Math.min(x - GRAB.x, rect.left + 8), y: rect.top + (rect.height - 52) / 2 }
    // Pressing one of the selected songs takes all of them, and never reorders the list.
    const { ids, list } = getSelection()
    const group = ids.length > 1 && isSelected(pending.row)
    const songIds = group ? inVisibleOrder(ids, idsIn(list)) : [String(pending.song.id)]
    const rows = group ? rowsIn(list).filter((row) => ids.includes(row.dataset.songId)) : [pending.row]
    const reorder = pending.reorder && !group ? reorderState(pending.reorder, pending.row) : null
    drag.current = {
      songIds,
      row: pending.row,
      rows,
      scroller: scrollParent(pending.row),
      pointer: { x, y },
      pos: { ...start, vx: 0, vy: 0 },
      still: reducedMotion(),
      hover: null,
      frame: 0,
      rects: null,
      // The tray's slide-in lasts about 300 ms; keep measuring until it has settled.
      measureUntil: performance.now() + 400,
      reorder,
      tray: !reorder,
    }
    rows.forEach((row) => row.setAttribute('data-dragging', ''))
    document.body.dataset.songDragging = ''
    // The release after a drag must not also count as a click on the row.
    pending.swallowClick = true
    setTrayOpen(drag.current.tray)
    setCount(songIds.length)
    setSong(pending.song)
    drag.current.frame = requestAnimationFrame(frame)
  }, [frame])

  // Pointer, key and touch listeners for the press that is in progress.
  useEffect(() => {
    const onMove = (event) => {
      const pending = press.current
      if (drag.current) {
        drag.current.pointer = { x: event.clientX, y: event.clientY }
        return
      }
      if (!pending || event.pointerId !== pending.pointerId) return
      const intent = dragIntent({
        pointerType: pending.pointerType,
        dx: event.clientX - pending.x,
        dy: event.clientY - pending.y,
        heldMs: performance.now() - pending.at,
      })
      if (intent === 'cancel') { clearTimeout(pending.hold); press.current = null }
      if (intent === 'drag') { clearTimeout(pending.hold); begin(pending, event.clientX, event.clientY) }
    }
    const onUp = () => {
      const pending = press.current
      if (pending) clearTimeout(pending.hold)
      press.current = null
      if (!drag.current) return
      drop()
      if (pending?.swallowClick) {
        const stop = (event) => { event.stopPropagation(); event.preventDefault() }
        window.addEventListener('click', stop, { capture: true, once: true })
        setTimeout(() => window.removeEventListener('click', stop, { capture: true }), 0)
      }
    }
    const onCancel = () => {
      const pending = press.current
      if (pending) clearTimeout(pending.hold)
      press.current = null
      cancel()
    }
    const onKey = (event) => { if (event.key === 'Escape' && drag.current) cancel() }
    // Once a touch drag has started, the finger moves the card instead of scrolling the page.
    const onTouchMove = (event) => { if (drag.current) event.preventDefault() }
    const onMenu = (event) => { if (press.current?.pointerType === 'touch' || drag.current) event.preventDefault() }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onCancel)
    window.addEventListener('keydown', onKey)
    window.addEventListener('touchmove', onTouchMove, { passive: false })
    window.addEventListener('contextmenu', onMenu)
    const remeasure = () => { if (drag.current) drag.current.rects = null }
    window.addEventListener('scroll', remeasure, { capture: true, passive: true })
    window.addEventListener('resize', remeasure)
    return () => {
      window.removeEventListener('scroll', remeasure, { capture: true })
      window.removeEventListener('resize', remeasure)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onCancel)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('touchmove', onTouchMove)
      window.removeEventListener('contextmenu', onMenu)
    }
  }, [begin, cancel, drop])

  const controller = useMemo(() => ({
    press(event, pressed, reorder) {
      if (event.button !== 0 || drag.current) return
      const inner = event.target.closest?.(INTERACTIVE)
      if (inner && inner !== event.currentTarget && event.currentTarget.contains(inner)) return
      const pending = {
        song: pressed,
        reorder,
        row: event.currentTarget,
        pointerId: event.pointerId,
        pointerType: event.pointerType,
        x: event.clientX,
        y: event.clientY,
        at: performance.now(),
      }
      if (pending.pointerType === 'touch') {
        pending.hold = setTimeout(() => {
          if (press.current === pending && !drag.current) begin(pending, pending.x, pending.y)
        }, HOLD_MS)
      }
      press.current = pending
    },
    register(key, entry) {
      if (entry) targets.current.set(key, entry)
      else targets.current.delete(key)
      if (drag.current) drag.current.rects = null
    },
  }), [begin])

  return (
    <DragContext.Provider value={controller}>
      {children}
      {song && createPortal(
        <>
          {trayOpen && <PlaylistTray playlists={own} />}
          <div
            className="song-drag-card"
            ref={cardRef}
            aria-hidden="true"
            style={drag.current ? { transform: `translate3d(${drag.current.pos.x}px, ${drag.current.pos.y}px, 0)` } : undefined}
          >
            <div className="song-drag-card-inner glass">
              <Cover color="violet" size="sm" image={song.cover_url} />
              <span>
                <strong>{song.title}</strong>
                <small>{song.artist}</small>
              </span>
              {count > 1 && <b className="song-drag-count">{count}</b>}
            </div>
          </div>
        </>,
        document.body,
      )}
    </DragContext.Provider>
  )
}

/**
 * For lists: one hook call per page, then spread `dragProps(song)` on each row inside a map.
 * Reorderable rows add `{ list, index, move(from, to) }`; if the row sits inside a wrapper that
 * should slide with it, mark the wrapper `data-reorder-item`.
 */
export function useSongDragProps() {
  const controller = useContext(DragContext)
  return useCallback((song, reorder) => (controller ? {
    onPointerDown: (event) => controller.press(event, song, reorder),
    onDragStart: (event) => event.preventDefault(),
    'data-song-drag': '',
    'data-song-id': String(song.id),
    ...(reorder ? { 'data-reorder-list': reorder.list, 'data-reorder-index': reorder.index } : {}),
  } : {}), [controller])
}

// The rows of the list being reordered, measured once as they stand when the drag starts.
function reorderState({ list, move }, row) {
  const rows = [...document.querySelectorAll(`[data-reorder-list="${CSS.escape(list)}"]`)]
    .sort((a, b) => Number(a.dataset.reorderIndex) - Number(b.dataset.reorderIndex))
  const items = rows.map((element) => element.closest('[data-reorder-item]') ?? element)
  const rects = items.map((item) => item.getBoundingClientRect())
  const from = rows.indexOf(row)
  if (from < 0) return null
  return {
    items,
    boxes: rects.map(({ top, bottom }) => ({ top, bottom })),
    left: Math.min(...rects.map((rect) => rect.left)),
    right: Math.max(...rects.map((rect) => rect.right)),
    from,
    to: from,
    shifts: rects.map(() => 0),
    scroll0: scrollParent(row).scrollTop,
    move,
    wide: window.matchMedia('(min-width: 721px)').matches,
  }
}

/** A ref callback that makes an element a drop target for one playlist. */
export function useDropTarget(playlistId) {
  const controller = useContext(DragContext)
  const key = useRef(Symbol('drop-target'))
  return useCallback((element) => {
    controller?.register(key.current, element && playlistId != null ? { el: element, playlistId } : null)
  }, [controller, playlistId])
}

function PlaylistTray({ playlists }) {
  const { t, playlistName } = useLanguage()
  const [place, setPlace] = useState(null)

  // Beside the sidebar on wide screens; a sheet above the bottom bar on small ones.
  useEffect(() => {
    const sidebar = document.querySelector('.sidebar')
    const rect = sidebar?.getBoundingClientRect()
    const wide = window.matchMedia('(min-width: 721px)').matches
    setPlace(wide && rect ? { left: rect.right + 12, top: rect.top, maxHeight: rect.height } : null)
  }, [])

  return (
    <aside className={`song-drag-tray glass ${place ? '' : 'is-sheet'}`} style={place ?? undefined} aria-hidden="true">
      <p className="label">{t('dragAddTo')}</p>
      {playlists.length === 0 ? (
        <p className="song-drag-tray-empty">{t('dragNoPlaylists')}</p>
      ) : (
        <div className="song-drag-tray-list">
          {playlists.map((playlist) => <TrayItem key={playlist.id} playlist={playlist} name={playlistName(playlist.id)} />)}
        </div>
      )}
    </aside>
  )
}

function TrayItem({ playlist, name }) {
  const ref = useDropTarget(playlist.id)
  const count = (playlist.song_ids ?? []).length || playlist.tracks || 0
  return (
    <div className="song-drag-target" ref={ref}>
      <Cover color={playlist.color} size="xs" image={playlist.cover_url} />
      <span>
        <strong>{name}</strong>
        <small>{count}</small>
      </span>
    </div>
  )
}
