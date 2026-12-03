import { useEffect, useMemo, useRef, useState } from 'react'
import { fetchLyrics, parseSyncedLyrics } from '../api/lyrics.js'
import { useLanguage } from '../LanguageContext.jsx'
import { usePlayerActions } from '../PlayerContext.jsx'
import Icon from './Icon.jsx'

const clamp = (value, min, max) => Math.min(max, Math.max(min, value))

// Wipe progress across the line, 0..1.
//
// When the LRC carries word timestamps we follow those exactly and weight each
// word by its length, so the gradient edge sits on the syllable being sung.
// Otherwise we interpolate linearly between the line and the next one.
// Instrumental intro and long breaks get a "• • •" marker, so the last sung line doesn't stay lit for ages.
const INTRO_MIN = 3
const BREAK_MIN = 9
const BREAK_AFTER = 4.5
export function withBreaks(lines) {
  if (!lines.length) return lines
  const items = []
  if (lines[0].time >= INTRO_MIN) items.push({ time: 0, text: '', gap: true })
  lines.forEach((line, index) => {
    items.push(line)
    const next = lines[index + 1]
    if (next && next.time - line.time >= BREAK_MIN) items.push({ time: line.time + BREAK_AFTER, text: '', gap: true })
  })
  return items
}

function lineProgress(line, next, time) {
  const words = Array.isArray(line.words)
    ? line.words.filter((word) => Number.isFinite(word.time))
    : []

  if (words.length > 0) {
    let index = -1
    for (let i = words.length - 1; i >= 0; i -= 1) {
      if (time >= words[i].time) {
        index = i
        break
      }
    }
    if (index < 0) return 0

    const start = words[index].time
    const following = index + 1 < words.length ? words[index + 1].time : (next ? next.time : start + 2.2)
    const local = clamp((time - start) / Math.max(0.06, following - start), 0, 1)

    let passed = 0
    let total = 0
    for (let i = 0; i < words.length; i += 1) {
      const weight = words[i].text.trim().length + 1
      total += weight
      if (i < index) passed += weight
      else if (i === index) passed += weight * local
    }
    return total > 0 ? clamp(passed / total, 0, 1) : 0
  }

  const end = next ? next.time : line.time + Math.max(2.4, line.text.length * 0.14)
  return clamp((time - line.time) / Math.max(0.001, end - line.time), 0, 1)
}

/**
 * Karaoke-style lyrics panel.
 *
 * - Reads the audio element's real currentTime every animation frame, so the
 *   wipe follows the voice instead of a coarse 4 Hz timeupdate.
 * - The active line gets a liquid gradient wipe, a soft glow and a staggered
 *   word entrance. Past/future lines blur into the background depth of field.
 * - Auto-scrolls the active line to the centre, and politely pauses following
 *   for a few seconds if the listener scrolls manually.
 */
export default function LyricsPanel({ song, elapsed, playing = false }) {
  const { t } = useLanguage()
  const { getPosition, seek } = usePlayerActions()
  const [lyrics, setLyrics] = useState(null)
  const [lines, setLines] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(false)
  const [activeLine, setActiveLine] = useState(-1)
  const [followPaused, setFollowPaused] = useState(false)

  const viewportRef = useRef(null)
  const lineEls = useRef([])
  const elapsedRef = useRef(elapsed)
  const followRef = useRef(true)
  const resumeTimer = useRef(null)

  elapsedRef.current = elapsed

  useEffect(() => {
    setLyrics(null)
    setLines([])
    setError(false)
    setActiveLine(-1)
    setFollowPaused(false)
    followRef.current = true
    clearTimeout(resumeTimer.current)

    if (!song) {
      setLoading(false)
      return undefined
    }

    let active = true
    setLoading(true)
    void (async () => {
      const result = await fetchLyrics(song)
      if (!active) return
      setLoading(false)
      if (!result) {
        setError(true)
        return
      }
      setLyrics(result)
      setLines(withBreaks(parseSyncedLyrics(result.syncedLyrics)))
    })()

    return () => {
      active = false
    }
  }, [song])

  const synced = lines.length > 0
  const sungLines = lines.filter((line) => !line.gap).length

  // Drive highlighting and the wipe from the real audio clock.
  useEffect(() => {
    if (!synced) return undefined

    let frame = 0
    let lastIndex = -2

    const tick = () => {
      const time = typeof getPosition === 'function' ? getPosition() : elapsedRef.current

      let index = -1
      for (let i = lines.length - 1; i >= 0; i -= 1) {
        if (time >= lines[i].time) {
          index = i
          break
        }
      }

      if (index !== lastIndex) {
        lastIndex = index
        setActiveLine(index)
      }

      const line = index >= 0 ? lines[index] : null
      const element = index >= 0 ? lineEls.current[index] : null
      if (line && element) {
        const progress = lineProgress(line, lines[index + 1], time)
        element.style.setProperty('--lp', progress.toFixed(4))
      }

      frame = requestAnimationFrame(tick)
    }

    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [synced, lines, getPosition])

  // Keep the current line centred, unless the listener scrolled by hand.
  useEffect(() => {
    if (!followRef.current) return
    if (activeLine < 0) return
    const viewport = viewportRef.current
    const element = lineEls.current[activeLine]
    if (!viewport || !element) return

    const viewportRect = viewport.getBoundingClientRect()
    const elementRect = element.getBoundingClientRect()
    const delta = elementRect.top - viewportRect.top - viewportRect.height / 2 + elementRect.height / 2
    viewport.scrollTo({ top: viewport.scrollTop + delta, behavior: 'smooth' })
  }, [activeLine, synced])

  const pauseFollow = () => {
    if (!synced) return
    followRef.current = false
    setFollowPaused(true)
    clearTimeout(resumeTimer.current)
    resumeTimer.current = setTimeout(() => {
      followRef.current = true
      setFollowPaused(false)
    }, 4500)
  }

  const resumeFollow = () => {
    followRef.current = true
    setFollowPaused(false)
    clearTimeout(resumeTimer.current)
  }

  useEffect(() => () => clearTimeout(resumeTimer.current), [])

  const plainParagraphs = useMemo(
    () => (lyrics?.plainLyrics ? lyrics.plainLyrics.split(/\n{2,}/).filter(Boolean) : []),
    [lyrics],
  )

  const status = loading
    ? t('lyricsLoading')
    : synced
      ? t('lyricsSynced')
      : lyrics?.plainLyrics
        ? t('lyricsPlain')
        : ''

  return (
    <section
      className={`lyrics-panel glass ${synced ? 'is-synced' : ''} ${playing ? 'is-playing' : ''}`}
      aria-label={t('lyrics')}
    >
      <header className="lyrics-head">
        <span className="lyrics-glyph" aria-hidden="true"><Icon name="text" size={15} /></span>
        <span className="lyrics-heading">
          <h3>{t('lyrics')}</h3>
          {status && <small className="lyrics-sub">{status}</small>}
        </span>
        {synced && <span className={`lyrics-live ${playing ? 'is-on' : ''}`} aria-hidden="true" />}
        <span className="lyrics-source">LRCLib</span>
      </header>

      {loading && (
        <div className="lyrics-skeleton" aria-hidden="true">
          {[92, 74, 84, 58].map((width, index) => (
            <span key={index} style={{ width: `${width}%`, animationDelay: `${index * 90}ms` }} />
          ))}
        </div>
      )}

      {error && !lyrics && (
        <div className="lyrics-empty">
          <Icon name="text" size={18} />
          <span>{t('lyricsNotFound')}</span>
        </div>
      )}

      {lyrics && !loading && lyrics.instrumental && !synced && !lyrics.plainLyrics && (
        <div className="lyrics-instrumental">
          <span className="lyrics-wave" aria-hidden="true">
            {[0, 1, 2, 3, 4].map((bar) => <i key={bar} style={{ animationDelay: `${bar * 110}ms` }} />)}
          </span>
          <span>{t('lyricsInstrumental')}</span>
        </div>
      )}

      {synced && (
        <div
          className="lyrics-viewport"
          ref={viewportRef}
          onWheel={pauseFollow}
          onTouchMove={pauseFollow}
          onPointerDown={pauseFollow}
        >
          <ol className="lyrics-list">
            {lines.map((line, index) => (
              <li
                key={`${line.time}-${index}`}
                ref={(element) => { lineEls.current[index] = element }}
                className={`lyrics-line ${line.gap ? 'is-gap' : ''} ${index === activeLine ? 'is-current' : ''} ${index < activeLine ? 'is-past' : ''} ${index > activeLine + 2 ? 'is-far' : ''}`}
              >
                {line.gap
                  ? <span className="lyrics-dots" aria-hidden="true"><i /><i /><i /></span>
                  : (
                    <button
                      type="button"
                      className="lyrics-text"
                      onClick={() => {
                        seek(line.time)
                        resumeFollow()
                      }}
                    >
                      {line.text}
                    </button>
                  )}
              </li>
            ))}
          </ol>

          <button
            type="button"
            className={`lyrics-follow ${followPaused ? 'is-paused' : ''}`}
            onClick={resumeFollow}
            aria-hidden={!followPaused}
            tabIndex={followPaused ? 0 : -1}
          >
            <Icon name="arrowRight" size={12} />
            {t('lyricsFollow')}
          </button>
        </div>
      )}

      {lyrics && !loading && !synced && plainParagraphs.length > 0 && (
        <div className="lyrics-plain">
          {plainParagraphs.map((paragraph, index) => (
            <p key={index}>{paragraph}</p>
          ))}
        </div>
      )}

      {lyrics && !loading && (synced || plainParagraphs.length > 0) && (
        <p className="lyrics-lines">
          {synced
            ? `${sungLines} ${sungLines === 1 ? t('lyricLine') : t('lyricLines')}`
            : ''}
        </p>
      )}
    </section>
  )
}
