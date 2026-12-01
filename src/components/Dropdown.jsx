import { useEffect, useRef, useState } from 'react'
import Icon from './Icon.jsx'

// Premium custom dropdown replacing native <select>. No OS/Google chrome.
export default function Dropdown({ value, onChange, options, placeholder, ariaLabel, className = '' }) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef(null)
  const selected = options.find((option) => String(option.value) === String(value))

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
    return () => {
      document.removeEventListener('pointerdown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div className={`dropdown ${open ? 'is-open' : ''} ${className}`} ref={rootRef}>
      <button
        type="button"
        className="dropdown-trigger"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={() => setOpen((current) => !current)}
      >
        <span className={selected ? '' : 'dropdown-placeholder'}>{selected?.label ?? placeholder}</span>
        <span className="dropdown-caret"><Icon name="down" size={15} /></span>
      </button>
      {open && (
        <ul className="dropdown-menu" role="listbox">
          {options.length === 0 ? (
            <li className="dropdown-empty">—</li>
          ) : options.map((option, index) => (
            <li key={option.value} role="option" aria-selected={String(option.value) === String(value)} style={{ '--i': index }}>
              <button
                type="button"
                className={`dropdown-option ${String(option.value) === String(value) ? 'is-selected' : ''}`}
                onClick={() => { onChange(option.value); setOpen(false) }}
              >
                <span>{option.label}</span>
                {String(option.value) === String(value) && <Icon name="check" size={14} />}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
