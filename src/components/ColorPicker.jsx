import { useEffect, useRef, useState } from 'react'
import { hexToHsv, hsvToHex, normalizeHex } from '../colorUtils.js'
import { useLanguage } from '../LanguageContext.jsx'

const clamp01 = (value) => Math.min(1, Math.max(0, value))
const APPLY_MS = 50

function readHsv(hex) {
  return hexToHsv(normalizeHex(hex) ?? '#000000')
}

/**
 * A compact in-app colour picker: a strip of swatches that opens one shared
 * saturation/brightness field, hue rail and hex field. It deliberately avoids
 * the native `<input type="color">` so the control matches the app everywhere.
 */
export default function ColorPicker({ colors, onChange }) {
  const { t } = useLanguage()
  const [active, setActive] = useState(colors[0]?.key)
  const activeColor = colors.find((color) => color.key === active) ?? colors[0]
  const value = normalizeHex(activeColor?.value) ?? '#000000'
  const [hsv, setHsv] = useState(() => readHsv(value))
  const [draft, setDraft] = useState(value)
  const areaRef = useRef(null)
  const hexRef = useRef(null)
  const hsvRef = useRef(hsv)
  const emittedRef = useRef(null)
  const appliedRef = useRef(null)
  const activeRef = useRef(active)
  const draggingRef = useRef(false)
  hsvRef.current = hsv

  useEffect(() => {
    const switched = activeRef.current !== active
    activeRef.current = active
    if (!switched && (value === emittedRef.current || value === appliedRef.current)) return
    emittedRef.current = null
    setHsv(readHsv(value))
    setDraft(value)
  }, [active, value])

  useEffect(() => {
    if (document.activeElement !== hexRef.current && value !== appliedRef.current) setDraft(value)
  }, [value])

  // Recolouring the whole app repaints every glass panel, so while dragging the picker itself
  // updates instantly but the app follows at most every APPLY_MS (and once more on release).
  const pendingRef = useRef(null)
  const lastApplyRef = useRef(0)
  const timerRef = useRef(0)
  const flush = () => {
    window.clearTimeout(timerRef.current)
    timerRef.current = 0
    const pending = pendingRef.current
    if (!pending) return
    pendingRef.current = null
    lastApplyRef.current = performance.now()
    appliedRef.current = pending.hex
    onChange(pending.key, pending.hex)
  }
  useEffect(() => () => window.clearTimeout(timerRef.current), [])

  const emit = (next, { throttle = false } = {}) => {
    const h = ((next.h % 360) + 360) % 360
    const s = clamp01(next.s)
    const v = clamp01(next.v)
    const hex = hsvToHex(h, s, v)
    emittedRef.current = hex
    setHsv({ h, s, v })
    setDraft(hex)
    pendingRef.current = { key: active, hex }
    const wait = APPLY_MS - (performance.now() - lastApplyRef.current)
    if (!throttle || wait <= 0) flush()
    else if (!timerRef.current) timerRef.current = window.setTimeout(flush, wait)
  }

  const updateFromPointer = (event) => {
    const rect = areaRef.current?.getBoundingClientRect()
    if (!rect || !rect.width || !rect.height) return
    emit({
      h: hsvRef.current.h,
      s: (event.clientX - rect.left) / rect.width,
      v: 1 - (event.clientY - rect.top) / rect.height,
    }, { throttle: true })
  }

  const handlePointerDown = (event) => {
    if (event.button !== 0 && event.pointerType === 'mouse') return
    draggingRef.current = true
    event.currentTarget.setPointerCapture?.(event.pointerId)
    updateFromPointer(event)
  }

  const handlePointerMove = (event) => {
    if (draggingRef.current) updateFromPointer(event)
  }

  const endDrag = (event) => {
    if (!draggingRef.current) return
    draggingRef.current = false
    flush()
    event.currentTarget.releasePointerCapture?.(event.pointerId)
  }

  const handleAreaKeyDown = (event) => {
    const step = event.shiftKey ? 0.1 : 0.02
    const { h, s, v } = hsvRef.current
    const moves = {
      ArrowLeft: { h, s: s - step, v },
      ArrowRight: { h, s: s + step, v },
      ArrowUp: { h, s, v: v + step },
      ArrowDown: { h, s, v: v - step },
      Home: { h, s: 0, v },
      End: { h, s: 1, v },
    }
    const next = moves[event.key]
    if (!next) return
    event.preventDefault()
    emit(next)
  }

  const handleHexChange = (event) => {
    const raw = event.target.value
    setDraft(raw)
    const normalized = normalizeHex(raw)
    if (normalized) emit(readHsv(normalized))
  }

  const handleHexBlur = () => {
    const normalized = normalizeHex(draft)
    if (normalized) emit(readHsv(normalized))
    else setDraft(value)
  }

  const currentHex = hsvToHex(hsv.h, hsv.s, hsv.v)
  const hueColor = `hsl(${Math.round(hsv.h)} 100% 50%)`

  return (
    <div className="color-picker">
      <div className="color-chips" role="group" aria-label={t('customColors')}>
        {colors.map((color) => (
          <button
            key={color.key}
            type="button"
            className={`color-chip ${active === color.key ? 'selected' : ''}`}
            aria-pressed={active === color.key}
            onClick={() => setActive(color.key)}
          >
            <span className="color-chip-swatch" style={{ '--swatch': color.value }} />
            <span className="color-chip-label">{color.label}</span>
          </button>
        ))}
      </div>
      <div className="cp-panel" key={active}>
        <div
          ref={areaRef}
          className="cp-area"
          style={{ '--cp-hue': hueColor }}
          role="slider"
          tabIndex={0}
          aria-label={`${activeColor?.label ?? ''} — ${t('colorBrightness')}`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(hsv.v * 100)}
          aria-valuetext={currentHex}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onKeyDown={handleAreaKeyDown}
        >
          <span className="cp-area-sat" />
          <span className="cp-area-val" />
          <span
            className="cp-thumb"
            style={{ left: `${hsv.s * 100}%`, top: `${(1 - hsv.v) * 100}%`, '--cp-thumb': currentHex }}
          />
        </div>
        <div className="cp-controls">
          <input
            className="cp-hue"
            type="range"
            min="0"
            max="360"
            step="1"
            value={Math.round(hsv.h)}
            aria-label={`${activeColor?.label ?? ''} — ${t('hue')}`}
            onChange={(event) => emit({ ...hsvRef.current, h: Number(event.target.value) }, { throttle: true })}
            onPointerUp={flush}
            onKeyUp={flush}
            onBlur={flush}
          />
          <input
            ref={hexRef}
            className="cp-hex"
            type="text"
            value={draft}
            spellCheck={false}
            autoComplete="off"
            aria-label={`${activeColor?.label ?? ''} — ${t('hexValue')}`}
            onChange={handleHexChange}
            onBlur={handleHexBlur}
            onKeyDown={(event) => {
              if (event.key === 'Enter') event.currentTarget.blur()
            }}
          />
        </div>
      </div>
    </div>
  )
}
