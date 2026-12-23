import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useLanguage } from '../LanguageContext.jsx'
import Icon from '../components/Icon.jsx'
import './popover.css'

// Using these does not close the popover, so you can skip a song and keep listening to your changes.
const KEEP_OPEN = '.pop, dialog, .toaster, .player .controls, .player .progress, .player .volume-control, .np-controls, .np-seek'

/** A small window above its button (`anchor` is a ref). On phones it is a sheet at the bottom. */
export default function Popover({ anchor, title, onClose, children }) {
  const { t } = useLanguage()
  const ref = useRef(null)
  const closeRef = useRef(onClose)
  closeRef.current = onClose
  const [place, setPlace] = useState({})

  useLayoutEffect(() => {
    const update = () => {
      const button = anchor.current?.getBoundingClientRect()
      if (!button) return
      const above = button.top > window.innerHeight / 2
      const middle = window.innerWidth - (button.left + button.right) / 2
      setPlace({
        '--pop-right': `${middle}px`,
        '--pop-top': above ? 'auto' : `${button.bottom + 10}px`,
        '--pop-bottom': above ? `${window.innerHeight - button.top + 14}px` : 'auto',
        '--pop-space': `${above ? button.top - 28 : window.innerHeight - button.bottom - 24}px`,
      })
    }
    update()
    window.addEventListener('resize', update)
    return () => window.removeEventListener('resize', update)
  }, [anchor])

  useEffect(() => {
    const button = anchor.current
    const popover = ref.current
    popover.focus({ preventScroll: true })
    const onKeyDown = (event) => {
      if (event.key !== 'Escape' || document.querySelector('dialog[open]')) return
      // Only the popover closes, not the full-screen player behind it.
      event.stopPropagation()
      closeRef.current()
    }
    const onPointerDown = (event) => {
      if (button?.contains(event.target) || event.target.closest?.(KEEP_OPEN)) return
      closeRef.current()
    }
    window.addEventListener('keydown', onKeyDown, true)
    document.addEventListener('pointerdown', onPointerDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown, true)
      document.removeEventListener('pointerdown', onPointerDown)
      if (popover.contains(document.activeElement) || document.activeElement === document.body) button?.focus?.()
    }
  }, [anchor])

  // The full-screen player is dragged down by its header; touches in here must not do that.
  const stop = (event) => event.stopPropagation()
  return createPortal(
    <section
      ref={ref}
      className="pop"
      style={place}
      role="dialog"
      aria-label={title}
      tabIndex={-1}
      onTouchStart={stop}
      onTouchMove={stop}
      onTouchEnd={stop}
    >
      <header className="pop-head">
        <h2>{title}</h2>
        <button type="button" className="pop-icon" aria-label={t('close')} onClick={onClose}><Icon name="close" size={16} /></button>
      </header>
      {children}
    </section>,
    document.body,
  )
}
