import { useRef, useState } from 'react'
import Icon from './Icon.jsx'
import { useLanguage } from '../LanguageContext.jsx'
import { openMenu } from '../menu/selectionStore.js'

/** The "..." button of a song. It opens the same menu as a right click (src/menu). */
export default function TrackMenu({ song, className = '' }) {
  const { t } = useLanguage()
  const [open, setOpen] = useState(false)
  const buttonRef = useRef(null)

  const show = (event) => {
    const button = buttonRef.current
    const box = button.getBoundingClientRect()
    setOpen(true)
    openMenu(
      { kind: 'song', songs: [song], row: button.closest('[data-song-id]') },
      // A click made with the keyboard has no click count.
      { x: box.right, y: box.bottom + 6, element: button, button, keyboard: event.detail === 0 },
      () => setOpen(false),
    )
  }

  return (
    <button
      ref={buttonRef}
      type="button"
      className={`icon-action track-menu-trigger ${className}`}
      aria-label={`${t('trackMenu')}: ${song.title}`}
      aria-haspopup="menu"
      aria-expanded={open}
      title={t('trackMenu')}
      onClick={(event) => {
        event.stopPropagation()
        if (open) window.dispatchEvent(new CustomEvent('vawes-close-menu'))
        else show(event)
      }}
    >
      <Icon name="more" size={17} />
    </button>
  )
}
