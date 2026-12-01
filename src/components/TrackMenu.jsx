import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import Icon from './Icon.jsx'
import { usePlayerActions } from '../PlayerContext.jsx'
import { useLanguage } from '../LanguageContext.jsx'
import { toast } from '../toast.js'

const MENU_WIDTH = 198
const MENU_HEIGHT = 152

export default function TrackMenu({ song, className = '' }) {
  const { playNext, addToQueue } = usePlayerActions()
  const { t } = useLanguage()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [position, setPosition] = useState(null)
  const buttonRef = useRef(null)
  const menuRef = useRef(null)

  useEffect(() => {
    if (!open) return undefined
    const close = (event) => {
      if (menuRef.current?.contains(event.target) || buttonRef.current?.contains(event.target)) return
      setOpen(false)
    }
    const onKey = (event) => {
      if (event.key === 'Escape') setOpen(false)
    }
    const onViewportChange = () => setOpen(false)
    document.addEventListener('pointerdown', close)
    document.addEventListener('keydown', onKey)
    window.addEventListener('scroll', onViewportChange, true)
    window.addEventListener('resize', onViewportChange)
    return () => {
      document.removeEventListener('pointerdown', close)
      document.removeEventListener('keydown', onKey)
      window.removeEventListener('scroll', onViewportChange, true)
      window.removeEventListener('resize', onViewportChange)
    }
  }, [open])

  const show = () => {
    const rect = buttonRef.current?.getBoundingClientRect()
    if (!rect) return
    setPosition({
      left: Math.max(8, Math.min(rect.right - MENU_WIDTH, window.innerWidth - MENU_WIDTH - 8)),
      top: Math.max(8, Math.min(rect.bottom + 6, window.innerHeight - MENU_HEIGHT - 8)),
    })
    setOpen(true)
  }

  const run = (action) => {
    setOpen(false)
    action()
  }

  return (
    <>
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
          if (open) setOpen(false)
          else show()
        }}
      >
        <Icon name="more" size={17} />
      </button>
      {open && position && createPortal(
        <div
          ref={menuRef}
          className="track-menu glass"
          role="menu"
          aria-label={`${t('trackMenu')}: ${song.title}`}
          style={{ left: `${position.left}px`, top: `${position.top}px` }}
          onClick={(event) => event.stopPropagation()}
        >
          <button type="button" role="menuitem" onClick={() => run(() => { playNext(song); toast(t('playingNext')) })}>
            <Icon name="queue" size={15} /><span>{t('playNext')}</span>
          </button>
          <button type="button" role="menuitem" onClick={() => run(() => {
            const added = addToQueue(song)
            toast(added ? t('addedToQueue') : t('alreadyQueued'), added ? 'success' : 'info')
          })}>
            <Icon name="plus" size={15} /><span>{t('addToQueue')}</span>
          </button>
          {song.album_id && (
            <button type="button" role="menuitem" onClick={() => run(() => navigate(`/album/${encodeURIComponent(song.album_id)}`))}>
              <Icon name="disc" size={15} /><span>{t('album')}</span>
            </button>
          )}
          {song.artist_id && (
            <button type="button" role="menuitem" onClick={() => run(() => navigate(`/eloado/${encodeURIComponent(song.artist_id)}`))}>
              <Icon name="user" size={15} /><span>{t('artist')}</span>
            </button>
          )}
        </div>,
        document.body,
      )}
    </>
  )
}
