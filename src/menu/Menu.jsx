import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import Icon from '../components/Icon.jsx'

export function MenuItem({ icon, label, hint, more = false, onClick }) {
  return (
    <button type="button" role="menuitem" aria-haspopup={more ? 'menu' : undefined} onClick={onClick}>
      <Icon name={icon} size={17} />
      <span className="sm-label">{label}</span>
      {hint && <small>{hint}</small>}
      {more && <Icon name="chevronRight" size={15} />}
    </button>
  )
}

/**
 * The menu window: keeps itself on the screen, closes on Escape, scrolling and outside clicks, and
 * moves with the arrow keys. `view` changes when other content is shown in the same menu.
 */
export default function Menu({ title, at, view, onClose, children }) {
  const ref = useRef(null)
  const [place, setPlace] = useState({ left: 0, top: 0 })

  // Measure first, then keep all of it on the screen.
  useLayoutEffect(() => {
    const { offsetWidth, offsetHeight } = ref.current
    const left = at.button ? at.x - offsetWidth : at.x
    setPlace({
      left: Math.max(8, Math.min(left, window.innerWidth - offsetWidth - 8)),
      top: Math.max(8, Math.min(at.y, window.innerHeight - offsetHeight - 8)),
    })
  }, [at, view])

  // Give the focus back, unless the chosen action already moved it.
  useEffect(() => {
    const before = document.activeElement
    return () => {
      if (document.activeElement === document.body) (at.button ?? before)?.focus?.({ preventScroll: true })
    }
  }, [at])

  // Focus the first item for keyboard users, or just the menu after a mouse click.
  useEffect(() => {
    // On a phone the text field waits for a tap, so the keyboard doesn't cover the list.
    const input = window.matchMedia('(hover: hover)').matches ? ref.current.querySelector('input') : null
    const first = at.keyboard ? ref.current.querySelector('[role=menuitem]') : null
    const target = input ?? first ?? ref.current
    target.focus({ preventScroll: true })
  }, [at, view])

  useEffect(() => {
    const onPointerDown = (event) => {
      // A press on the button that opened the menu closes it through that button's own click.
      if (!ref.current?.contains(event.target) && !at.button?.contains(event.target)) onClose()
    }
    const onScroll = (event) => {
      if (ref.current?.contains(event.target)) return
      // Another part of the page may scroll by itself, like the lyrics.
      if (at.element && !event.target.contains(at.element)) return
      onClose()
    }
    // A phone's keyboard also resizes the page.
    const onResize = () => { if (document.activeElement?.tagName !== 'INPUT') onClose() }
    document.addEventListener('pointerdown', onPointerDown, true)
    window.addEventListener('scroll', onScroll, true)
    window.addEventListener('resize', onResize)
    window.addEventListener('blur', onClose)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true)
      window.removeEventListener('scroll', onScroll, true)
      window.removeEventListener('resize', onResize)
      window.removeEventListener('blur', onClose)
    }
  }, [at, onClose])

  const onKeyDown = (event) => {
    // Keys pressed in the menu must not reach the player's shortcuts.
    event.stopPropagation()
    if (event.key === 'Escape' || event.key === 'Tab') {
      event.preventDefault()
      onClose()
      return
    }
    const items = [...ref.current.querySelectorAll('[role=menuitem]')]
    const index = items.indexOf(document.activeElement)
    const typing = event.target.tagName === 'INPUT'
    let next = null
    if (event.key === 'ArrowDown') next = items[(index + 1) % items.length]
    else if (event.key === 'ArrowUp') next = items[(index <= 0 ? items.length : index) - 1]
    else if (event.key === 'Home' && !typing) next = items[0]
    else if (event.key === 'End' && !typing) next = items[items.length - 1]
    else if (event.key === 'ArrowRight' && items[index]?.getAttribute('aria-haspopup')) items[index].click()
    else return
    event.preventDefault()
    next?.focus()
  }

  return createPortal(
    <div
      ref={ref}
      className="sm-menu"
      role="menu"
      aria-label={title}
      tabIndex={-1}
      style={place}
      onKeyDown={onKeyDown}
      onClick={(event) => event.stopPropagation()}
      onContextMenu={(event) => { if (event.target.tagName !== 'INPUT') event.preventDefault() }}
    >
      {children}
    </div>,
    // An open window (dialog) covers everything outside it, so the menu has to be inside.
    at.element?.closest('dialog') ?? document.body,
  )
}
