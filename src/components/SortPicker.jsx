import { useEffect, useRef, useState } from 'react'
import Icon from './Icon.jsx'

export default function SortPicker({ value, onChange, options, label }) {
  const [open, setOpen] = useState(false)
  const pickerRef = useRef(null)
  const selected = options.find(([key]) => key === value) ?? options[0]

  useEffect(() => {
    const close = (event) => {
      if (!pickerRef.current?.contains(event.target)) setOpen(false)
    }
    document.addEventListener('pointerdown', close)
    return () => document.removeEventListener('pointerdown', close)
  }, [])

  return (
    <div className={`sort-picker ${open ? 'open' : ''}`} ref={pickerRef}>
      <button
        className="sort-trigger"
        type="button"
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-label={label}
        onClick={() => setOpen((isOpen) => !isOpen)}
      >
        {selected[1]}
      </button>
      {open && (
        <div className="sort-menu" role="listbox" aria-label={label}>
          {options.map(([key, optionLabel]) => (
            <button
              key={key}
              className={`sort-option ${value === key ? 'selected' : ''}`}
              type="button"
              role="option"
              aria-selected={value === key}
              onClick={() => {
                onChange(key)
                setOpen(false)
              }}
            >
              <span>{optionLabel}</span>
              {value === key && <span className="sort-check" aria-hidden="true"><Icon name="check" size={14} /></span>}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
