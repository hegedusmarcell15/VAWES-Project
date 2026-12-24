import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import Icon from '../components/Icon.jsx'

/**
 * The options of one playlist, opened by its "..." button or a right click.
 * `items` is a list of { icon, label, run, danger }; the icon is a name or an element. `at` is where to open it.
 */
export default function PlaylistMenu({ title, items, at, onClose }) {
  const menuRef = useRef(null)
  const [place, setPlace] = useState({ left: 0, top: 0 })

  // Measure the menu first, then keep all of it on the screen.
  useLayoutEffect(() => {
    const { offsetWidth, offsetHeight } = menuRef.current
    const left = at.button ? at.x - offsetWidth : at.x
    setPlace({
      left: Math.max(8, Math.min(left, window.innerWidth - offsetWidth - 8)),
      top: Math.max(8, Math.min(at.y, window.innerHeight - offsetHeight - 8)),
    })
    menuRef.current.querySelector('button')?.focus({ preventScroll: true })
  }, [at])

  useEffect(() => {
    const closeOutside = (event) => {
      if (!menuRef.current?.contains(event.target)) onClose()
    }
    document.addEventListener('pointerdown', closeOutside)
    window.addEventListener('resize', onClose)
    window.addEventListener('scroll', onClose, true)
    return () => {
      document.removeEventListener('pointerdown', closeOutside)
      window.removeEventListener('resize', onClose)
      window.removeEventListener('scroll', onClose, true)
    }
  }, [onClose])

  const onKeyDown = (event) => {
    if (event.key === 'Escape' || event.key === 'Tab') {
      event.preventDefault()
      onClose()
      at.button?.focus()
      return
    }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
    event.preventDefault()
    event.stopPropagation()
    const buttons = [...menuRef.current.querySelectorAll('button')]
    const step = event.key === 'ArrowDown' ? 1 : -1
    const next = buttons.indexOf(document.activeElement) + step
    buttons[(next + buttons.length) % buttons.length].focus()
  }

  return createPortal(
    <div ref={menuRef} className="track-menu lib-menu" role="menu" aria-label={title} style={place} onKeyDown={onKeyDown}>
      {items.map((item) => (
        <button
          key={item.label}
          className={item.danger ? 'is-danger' : ''}
          type="button"
          role="menuitem"
          onClick={() => { onClose(); item.run() }}
        >
          {typeof item.icon === 'string' ? <Icon name={item.icon} size={16} /> : item.icon}<span>{item.label}</span>
        </button>
      ))}
    </div>,
    document.body,
  )
}
