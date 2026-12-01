import { useEffect, useMemo, useRef, useState } from 'react'
import { norm } from '../catalogUtils.js'
import Icon from './Icon.jsx'
import Cover from './Cover.jsx'

// Premium, fully custom add-to-playlist picker. Replaces the native <select>:
// keyboard navigable, searchable, liquid-glass, animated â€” no OS/Google chrome.
export default function PlaylistPicker({ songs, onAdd, label, placeholder, emptyLabel }) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const rootRef = useRef(null)
  const searchRef = useRef(null)

  const filtered = useMemo(() => {
    const q = norm(query)
    return songs.filter((song) =>
      !q || norm(song.title).includes(q) || norm(song.artist).includes(q) || norm(song.album).includes(q))
  }, [songs, query])

  useEffect(() => {
    if (!open) return undefined
    const onPointer = (event) => {
      if (!rootRef.current?.contains(event.target)) setOpen(false)
    }
    const onKey = (event) => {
      if (event.key === 'Escape') { event.stopPropagation(); setOpen(false) }
    }
    document.addEventListener('pointerdown', onPointer)
    document.addEventListener('keydown', onKey)
    // Focus the search field once the panel mounts.
    const id = window.requestAnimationFrame(() => searchRef.current?.focus())
    return () => {
      document.removeEventListener('pointerdown', onPointer)
      document.removeEventListener('keydown', onKey)
      window.cancelAnimationFrame(id)
    }
  }, [open])

  const choose = (songId) => {
    onAdd(songId)
    setQuery('')
    setOpen(false)
  }

  return (
    <div className={`playlist-picker ${open ? 'is-open' : ''}`} ref={rootRef}>
      <button
        type="button"
        className="playlist-picker-trigger"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <span className="playlist-picker-trigger-icon"><Icon name="plus" size={16} /></span>
        <span>{label}</span>
        <span className="playlist-picker-caret"><Icon name="down" size={15} /></span>
      </button>

      {open && (
        <div className="playlist-picker-panel" role="dialog" aria-label={label}>
          <label className="playlist-picker-search">
            <Icon name="search" size={15} />
            <input
              ref={searchRef}
              type="search"
              value={query}
              placeholder={placeholder}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          <ul className="playlist-picker-list" role="listbox">
            {filtered.length === 0 ? (
              <li className="playlist-picker-empty">{emptyLabel}</li>
            ) : filtered.map((song, index) => (
              <li key={song.id} role="option" style={{ '--i': index }}>
                <button type="button" className="playlist-picker-option" onClick={() => choose(song.id)}>
                  <Cover color={song.color} size="xs" image={song.cover_url} />
                  <span className="playlist-picker-copy">
                    <strong>{song.title}</strong>
                    <small>{song.artist}</small>
                  </span>
                  <span className="playlist-picker-add"><Icon name="plus" size={15} /></span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

