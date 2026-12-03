import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { useLanguage } from '../LanguageContext.jsx'
import { usePlayerState } from '../PlayerContext.jsx'
import { resolveCoverSrc } from './Cover.jsx'

// ---- Preference (this device only, like the theme): on unless turned off. ----
const KEY = 'vawes-cover-backdrop'
const EVENT = 'vawes-cover-backdrop-change'

function readPref() {
  try {
    return localStorage.getItem(KEY) !== 'off'
  } catch {
    return true
  }
}

function subscribe(callback) {
  const onStorage = (event) => { if (event.key === KEY) callback() }
  window.addEventListener(EVENT, callback)
  window.addEventListener('storage', onStorage)
  return () => {
    window.removeEventListener(EVENT, callback)
    window.removeEventListener('storage', onStorage)
  }
}

export function useCoverBackdrop() {
  const enabled = useSyncExternalStore(subscribe, readPref, () => true)
  const setEnabled = (next) => {
    try {
      localStorage.setItem(KEY, next ? 'on' : 'off')
    } catch {
      // Still applies for this session.
    }
    window.dispatchEvent(new Event(EVENT))
  }
  return [enabled, setEnabled]
}

const FADE_MS = 900

/**
 * The playing song's cover, large and soft, behind the glass panels.
 * New covers load first and then fade in over the old one, so the background never flashes empty.
 */
export default function CoverBackdrop() {
  const [enabled] = useCoverBackdrop()
  const { current } = usePlayerState()
  const src = enabled && current?.cover_url ? resolveCoverSrc(current.cover_url) : null
  const [layers, setLayers] = useState([]) // [{ src, id, shown }]
  const nextId = useRef(0)

  useEffect(() => {
    if (!src) {
      // Fade everything out, then drop it.
      setLayers((value) => value.map((layer) => ({ ...layer, shown: false })))
      const timer = window.setTimeout(() => setLayers([]), FADE_MS)
      return () => window.clearTimeout(timer)
    }
    let cancelled = false
    const image = new Image()
    image.decoding = 'async'
    image.referrerPolicy = 'no-referrer'
    image.onload = () => {
      if (cancelled) return
      const id = ++nextId.current
      setLayers((value) => [...value.filter((layer) => layer.shown).slice(-1), { src, id, shown: false }])
      // After the new layer is in the DOM, fade it in; once faded, drop the older ones under it.
      window.setTimeout(() => {
        setLayers((value) => value.map((layer) => (layer.id === id ? { ...layer, shown: true } : layer)))
      }, 30)
      window.setTimeout(() => {
        setLayers((value) => value.filter((layer) => layer.id >= id))
      }, FADE_MS + 100)
    }
    image.onerror = () => { if (!cancelled) setLayers((value) => value.map((layer) => ({ ...layer, shown: false }))) }
    image.src = src
    return () => { cancelled = true }
  }, [src])

  if (!layers.length) return null
  return (
    <div className="cover-backdrop" aria-hidden="true">
      {layers.map((layer) => (
        <div key={layer.id} className={`cover-backdrop-layer ${layer.shown ? 'shown' : ''}`} style={{ backgroundImage: `url("${layer.src.replace(/"/g, '%22')}")` }} />
      ))}
      <div className="cover-backdrop-shade" />
    </div>
  )
}

const TEXT = {
  title: { hu: 'Borító a háttérben', en: 'Cover art background', zh: '封面背景' },
  text: { hu: 'A szóló dal borítója látszik az üveg mögött.', en: 'Show the playing song’s cover behind the glass.', zh: '在玻璃后显示正在播放歌曲的封面。' },
}
const say = (key, language) => TEXT[key]?.[language] ?? TEXT[key].en

/** Switch row for the Appearance settings. */
export function CoverBackdropSwitch() {
  const [enabled, setEnabled] = useCoverBackdrop()
  const { language } = useLanguage()
  return (
    <div className="appearance-row cover-backdrop-row">
      <span><strong>{say('title', language)}</strong><small>{say('text', language)}</small></span>
      <button
        type="button"
        role="switch"
        aria-checked={enabled}
        aria-label={say('title', language)}
        className={`switch ${enabled ? 'on' : ''}`}
        onClick={() => setEnabled(!enabled)}
      >
        <span className="switch-thumb" />
      </button>
    </div>
  )
}
