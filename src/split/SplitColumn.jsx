import { memo, useMemo, useRef, useState } from 'react'
import { fmt } from '../catalogUtils.js'
import Cover from '../components/Cover.jsx'
import Dropdown from '../components/Dropdown.jsx'
import Icon from '../components/Icon.jsx'
import { useText } from '../text.js'
import { clickSelection } from './splitUtils.js'

const TEXT = {
  first: { hu: 'Első lista', en: 'First playlist', zh: '第一个歌单' },
  second: { hu: 'Második lista', en: 'Second playlist', zh: '第二个歌单' },
  choose: { hu: 'Válassz listát', en: 'Choose a playlist', zh: '选择歌单' },
  count: { hu: (count) => `${count} szám`, en: (count) => `${count} ${count === 1 ? 'song' : 'songs'}`, zh: (count) => `${count} 首歌` },
  selected: { hu: (count) => `${count} kijelölve`, en: (count) => `${count} selected`, zh: (count) => `已选 ${count} 首` },
  readOnly: { hu: 'Innen csak másolni lehet.', en: 'You can only copy from here.', zh: '只能从这里复制。' },
  filter: { hu: 'Szűrés cím vagy előadó szerint', en: 'Filter by title or artist', zh: '按歌名或艺人筛选' },
  clear: { hu: 'Szűrő törlése', en: 'Clear the filter', zh: '清除筛选' },
  all: { hu: 'Mind', en: 'Select all', zh: '全选' },
  unselect: { hu: 'Egyik sem', en: 'Select none', zh: '取消选择' },
  up: { hu: 'A kijelöltek feljebb', en: 'Move the selected songs up', zh: '上移所选歌曲' },
  down: { hu: 'A kijelöltek lejjebb', en: 'Move the selected songs down', zh: '下移所选歌曲' },
  both: { hu: 'Mindkettőben', en: 'In both', zh: '两边都有' },
  empty: { hu: 'Ez a lista még üres. Húzz ide számokat.', en: 'This playlist is empty. Drag songs here.', zh: '歌单是空的，把歌曲拖到这里。' },
  emptyLiked: { hu: 'Még nincs kedvenc számod.', en: 'You have no liked songs yet.', zh: '你还没有收藏的歌曲。' },
  noMatch: { hu: 'Nincs ilyen szám ebben a listában.', en: 'No song like that in this playlist.', zh: '歌单中没有这样的歌曲。' },
}

const SplitRow = memo(function SplitRow({ song, selected, both, place, focusable }) {
  return (
    <li className={`split-row ${selected ? 'is-selected' : ''} ${place ? `is-drop-${place}` : ''}`} data-row={song.id} draggable>
      {/* A button, not an <input>: Ctrl+Z is left alone inside inputs, and here it has to work. */}
      <button className="split-check" type="button" role="checkbox" aria-checked={selected} aria-label={`${song.title}, ${song.artist}`} tabIndex={focusable ? 0 : -1}>
        <Icon name="check" size={14} strokeWidth={2.6} />
      </button>
      <Cover size="sm" image={song.cover_url} />
      <span className="split-song"><strong>{song.title}</strong><small>{song.artist}</small></span>
      {both && <span className="split-both" title={both}><Icon name="library" size={16} /><span className="sr-only">{both}</span></span>}
      <span className="split-time">{fmt(song.duration_sec)}</span>
    </li>
  )
})

/** The small picture under the pointer when several songs are dragged. */
function showCount(event, label) {
  const badge = document.createElement('div')
  badge.className = 'split-badge'
  badge.textContent = label
  document.body.append(badge)
  event.dataTransfer.setDragImage(badge, -8, -8)
  setTimeout(() => badge.remove(), 0)
}

/** One of the two lists: picker, filter and songs. `column` is { side, list, ids, shown, picked }. */
export default function SplitColumn({ column, otherIds, options, query, selected, dragging, dropEffect, onChoose, onQuery, onSelect, onStep, onDrop }) {
  const say = useText(TEXT)
  const { side, list, ids, shown, picked } = column
  const [place, setPlace] = useState(null) // where a dragged song would land: { id, after }
  const [current, setCurrent] = useState(null) // the row the Tab key stops at
  const from = useRef(null) // where a Shift selection starts
  const other = useMemo(() => new Set(otherIds), [otherIds])
  const label = say(side === 'a' ? 'first' : 'second')

  if (!list) {
    return (
      <section className="split-column" aria-label={label}>
        <h2>{say('choose')}</h2>
        <ul className="split-choices">
          {options.map((option) => (
            <li key={option.id}><button type="button" onClick={() => onChoose(option.id)}><strong>{option.name}</strong><small>{say('count', option.ids.length)}</small></button></li>
          ))}
        </ul>
      </section>
    )
  }

  const shownIds = shown.map((song) => String(song.id))
  const tabStop = shownIds.includes(current) ? current : shownIds[0]
  const allPicked = shownIds.length > 0 && picked.length === shownIds.length

  const onClick = (event) => {
    const id = event.target.closest('[data-row]')?.dataset.row
    if (!id) return
    const toggle = event.ctrlKey || event.metaKey || Boolean(event.target.closest('.split-check'))
    onSelect(clickSelection(shownIds, new Set(picked), id, { toggle, range: event.shiftKey, from: from.current }))
    if (!event.shiftKey) from.current = id
    setCurrent(id)
    event.currentTarget.querySelector(`[data-row="${CSS.escape(id)}"] .split-check`)?.focus({ preventScroll: true })
  }

  const onKeyDown = (event) => {
    if (event.key === ' ' || event.key === 'Enter') {
      event.stopPropagation() // not play/pause
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      event.stopPropagation()
      const id = shownIds[shownIds.indexOf(tabStop) + (event.key === 'ArrowDown' ? 1 : -1)]
      if (!id) return
      setCurrent(id)
      event.currentTarget.querySelector(`[data-row="${CSS.escape(id)}"] .split-check`)?.focus()
    } else if (event.key.toLowerCase() === 'a' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault()
      event.stopPropagation()
      onSelect(new Set(shownIds))
    }
  }

  const onDragStart = (event) => {
    const id = event.target.closest?.('[data-row]')?.dataset.row
    if (!id) return
    const songs = picked.includes(id) ? picked : [id]
    if (!picked.includes(id)) onSelect(new Set([id]))
    dragging.current = { side, songs }
    event.dataTransfer.effectAllowed = 'copyMove'
    event.dataTransfer.setData('text/plain', shown.filter((song) => songs.includes(String(song.id))).map((song) => `${song.title} - ${song.artist}`).join('\n'))
    if (songs.length > 1) showCount(event, say('count', songs.length))
  }

  const onDragOver = (event) => {
    if (!dragging.current || !list.editable) return
    event.preventDefault()
    event.dataTransfer.dropEffect = dragging.current.side === side ? 'move' : dropEffect
    const row = event.target.closest('[data-row]')
    const id = row?.dataset.row ?? shownIds[shownIds.length - 1] ?? null
    const box = row?.getBoundingClientRect()
    const after = !box || event.clientY > box.top + box.height / 2
    if (place?.id !== id || place?.after !== after) setPlace({ id, after })
  }

  const onDropHere = (event) => {
    if (!dragging.current || !place) return
    event.preventDefault()
    setPlace(null)
    // "After" counts in the whole list, not only in the filtered part.
    onDrop(place.after ? ids[ids.indexOf(place.id) + 1] ?? null : place.id)
  }

  return (
    <section
      className={`split-column ${place ? 'is-over' : ''}`}
      aria-label={label}
      onDragOver={onDragOver}
      onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setPlace(null) }}
      onDrop={onDropHere}
    >
      <div className="split-top">
        <Dropdown value={list.id} options={options.map((option) => ({ value: option.id, label: option.name }))} ariaLabel={`${label}: ${list.name}`} onChange={onChoose} />
        <label className="lib-search">
          <Icon name="search" size={17} />
          <input
            type="text"
            value={query}
            placeholder={say('filter')}
            aria-label={say('filter')}
            onChange={(event) => onQuery(event.target.value)}
            onKeyDown={(event) => { if (event.key === 'Escape') onQuery('') }}
          />
          {query && <button type="button" aria-label={say('clear')} onClick={() => onQuery('')}><Icon name="close" size={15} /></button>}
        </label>
      </div>
      <div className="split-bar">
        <span role="status">{picked.length ? say('selected', picked.length) : say('count', shown.length)}</span>
        {shown.length > 0 && <button type="button" onClick={() => onSelect(new Set(allPicked ? [] : shownIds))}>{say(allPicked ? 'unselect' : 'all')}</button>}
        {list.editable ? (
          <span className="split-steps">
            <button type="button" disabled={!picked.length} aria-label={say('up')} title={say('up')} onClick={() => onStep(-1)}><Icon name="up" size={18} /></button>
            <button type="button" disabled={!picked.length} aria-label={say('down')} title={say('down')} onClick={() => onStep(1)}><Icon name="down" size={18} /></button>
          </span>
        ) : <small>{say('readOnly')}</small>}
      </div>
      {shown.length === 0 ? (
        <p className="split-empty">{query ? say('noMatch') : say(list.editable ? 'empty' : 'emptyLiked')}</p>
      ) : (
        <ul className="split-list" aria-label={list.name} onClick={onClick} onKeyDown={onKeyDown} onDragStart={onDragStart} onDragEnd={() => { dragging.current = null; setPlace(null) }}>
          {shown.map((song) => {
            const id = String(song.id)
            return (
              <SplitRow
                key={id}
                song={song}
                selected={selected.has(id)}
                both={other.has(id) ? say('both') : ''}
                place={place?.id === id ? (place.after ? 'after' : 'before') : ''}
                focusable={id === tabStop}
              />
            )
          })}
        </ul>
      )}
    </section>
  )
}
