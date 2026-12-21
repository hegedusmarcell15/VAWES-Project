import { useCallback, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { usePlayerActions, usePlayerState, usePlayerTime } from '../PlayerContext.jsx'
import { useLanguage } from '../LanguageContext.jsx'
import { fmt } from '../catalogUtils.js'
import { resolveCoverSrc } from './Cover.jsx'
import Icon from './Icon.jsx'

const TEXT = {
  open: { hu: 'Mini lejátszó', en: 'Mini player', zh: '迷你播放器' },
  close: { hu: 'Mini lejátszó bezárása', en: 'Close mini player', zh: '关闭迷你播放器' },
}
const say = (key, language) => TEXT[key]?.[language] ?? TEXT[key].en

// Document Picture-in-Picture: an always-on-top window we can put our own UI in (Chrome/Edge 116+).
const supported = () => typeof window !== 'undefined' && 'documentPictureInPicture' in window

/** Copy the app's styles and theme variables into the mini player window so it looks like VAWES. */
function dressWindow(target) {
  const { document: doc } = target
  document.querySelectorAll('style, link[rel="stylesheet"]').forEach((node) => {
    doc.head.appendChild(node.cloneNode(true))
  })
  const syncTheme = () => {
    const from = document.documentElement
    const to = doc.documentElement
    to.setAttribute('style', from.getAttribute('style') ?? '')
    Object.entries(from.dataset).forEach(([key, value]) => { to.dataset[key] = value })
    to.lang = from.lang
  }
  syncTheme()
  // Keep following theme changes (colour picker, Christmas mode) while it's open.
  const observer = new MutationObserver(syncTheme)
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['style', 'data-theme', 'data-theme-tone'] })
  doc.title = 'VAWES'
  doc.body.className = 'mini-body'
  return () => observer.disconnect()
}

function MiniView() {
  const { current, playing, duration } = usePlayerState()
  const { elapsed } = usePlayerTime()
  const { toggle, next, prev, seek } = usePlayerActions()
  const { t } = useLanguage()
  if (!current) return null
  const total = duration || current.duration_sec || 0
  const pct = total ? Math.min(100, (elapsed / total) * 100) : 0
  const cover = current.cover_url ? resolveCoverSrc(current.cover_url) : ''
  return (
    <div className="mini" style={cover ? { '--mini-cover': `url("${cover.replace(/"/g, '%22')}")` } : undefined}>
      <div className="mini-art">{cover ? <img src={cover} alt="" /> : <span className="mini-art-empty"><Icon name="music" size={28} /></span>}</div>
      <div className="mini-main">
        <div className="mini-copy">
          <strong title={current.title}>{current.title}</strong>
          <span title={current.artist}>{current.artist}</span>
        </div>
        <div className="mini-controls">
          <button type="button" aria-label={t('previous')} onClick={prev}><Icon name="previous" size={18} /></button>
          <button type="button" className="mini-play" aria-label={playing ? t('pause') : t('play')} onClick={toggle}><Icon name={playing ? 'pause' : 'play'} size={18} /></button>
          <button type="button" aria-label={t('next')} onClick={next}><Icon name="next" size={18} /></button>
        </div>
        <div className="mini-progress">
          <span>{fmt(elapsed)}</span>
          <button
            type="button"
            className="mini-bar"
            aria-label={`${current.title} progress`}
            style={{ '--progress': `${pct}%` }}
            onClick={(event) => {
              const rect = event.currentTarget.getBoundingClientRect()
              if (total && rect.width) seek(((event.clientX - rect.left) / rect.width) * total)
            }}
          />
          <span>{fmt(total)}</span>
        </div>
      </div>
    </div>
  )
}

/** Player-bar button that opens VAWES in a small always-on-top window. Hidden where unsupported. */
export default function MiniPlayer() {
  const { language } = useLanguage()
  const [win, setWin] = useState(null)

  const close = useCallback(() => {
    setWin((open) => {
      open?.close()
      return null
    })
  }, [])

  const open = useCallback(async () => {
    if (win) {
      close()
      return
    }
    try {
      const pip = await window.documentPictureInPicture.requestWindow({ width: 380, height: 150 })
      const undress = dressWindow(pip)
      pip.addEventListener('pagehide', () => {
        undress()
        setWin(null)
      }, { once: true })
      setWin(pip)
    } catch {
      // The browser refused (e.g. not from a click); nothing to clean up.
    }
  }, [close, win])

  useEffect(() => () => win?.close(), [win])

  if (!supported()) return null
  return (
    <>
      <button
        type="button"
        className={`mini-toggle ${win ? 'is-active' : ''}`}
        aria-label={win ? say('close', language) : say('open', language)}
        title={win ? say('close', language) : say('open', language)}
        aria-pressed={Boolean(win)}
        onClick={open}
      >
        <Icon name="miniPlayer" />
      </button>
      {win && createPortal(<MiniView />, win.document.body)}
    </>
  )
}
