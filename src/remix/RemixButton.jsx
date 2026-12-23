import { useRef, useState } from 'react'
import { usePlayerState } from '../PlayerContext.jsx'
import { useText } from '../text.js'
import Popover from '../devices/Popover.jsx'
import RemixPanel from './RemixPanel.jsx'
import { TEXT } from './text.js'
import './remix.css'

/** Opens the remix sliders. In the player bar and in the full-screen player. */
export default function RemixButton({ className = 'player-extra' }) {
  const say = useText(TEXT)
  const { remix } = usePlayerState()
  const [open, setOpen] = useState(false)
  const buttonRef = useRef(null)

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className={`${className} rx-toggle ${remix ? 'is-active' : ''}`}
        aria-label={say('title')}
        title={say('title')}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen(!open)}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
          <path d="M6 4.5v6M6 15.5v4M12 4.5v2M12 11.5v8M18 4.5v8M18 17.5v2" />
          <circle cx="6" cy="13" r="2.3" /><circle cx="12" cy="9" r="2.3" /><circle cx="18" cy="15" r="2.3" />
        </svg>
      </button>
      {open && (
        <Popover anchor={buttonRef} title={say('title')} onClose={() => setOpen(false)}>
          <RemixPanel />
        </Popover>
      )}
    </>
  )
}
