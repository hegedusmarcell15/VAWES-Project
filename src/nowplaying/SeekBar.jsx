import { useState } from 'react'
import { fmt, fmtClock } from '../catalogUtils.js'
import { useLanguage } from '../LanguageContext.jsx'
import { usePlayerActions, usePlayerState, usePlayerTime } from '../PlayerContext.jsx'

/** The progress bar: a glass tube that fills with light. The covers stand on it. While you drag, only the bar moves; the music jumps when you let go. */
export default function SeekBar() {
  const { current, duration } = usePlayerState()
  const { elapsed } = usePlayerTime()
  const { seek } = usePlayerActions()
  const [dragging, setDragging] = useState(false)
  const [dragTime, setDragTime] = useState(null)
  const [hover, setHover] = useState(null) // where the mouse is, from 0 to 1

  const total = duration || current.duration_sec || 0
  const position = Math.min(dragTime ?? elapsed, total)
  const played = total ? position / total : 0

  const onChange = (event) => {
    const time = Number(event.target.value)
    if (dragging) setDragTime(time)
    else seek(time) // arrow keys
  }

  const stopDragging = () => {
    if (dragTime !== null) seek(dragTime)
    setDragTime(null)
    setDragging(false)
  }

  return (
    <div className={`np-seek ${dragging ? 'is-dragging' : ''}`} style={{ '--played': played }}>
      <div
        className="np-seek-bar"
        onPointerMove={(event) => {
          if (event.pointerType !== 'mouse') return
          const bar = event.currentTarget.getBoundingClientRect()
          setHover(Math.min(1, Math.max(0, (event.clientX - bar.left) / bar.width)))
        }}
        onPointerLeave={() => setHover(null)}
      >
        <span className="np-seek-fill" aria-hidden="true" />
        <span className="np-seek-knob" aria-hidden="true" />
        {hover !== null && (
          <span className="np-seek-hint" style={{ '--hover': hover }} aria-hidden="true">{fmt(dragTime ?? hover * total)}</span>
        )}
        <input
          type="range"
          min="0"
          max={total || 1}
          step="1"
          value={position}
          aria-label={`${current.title} progress`}
          aria-valuetext={`${fmt(position)} / ${fmt(total)}`}
          onPointerDown={() => setDragging(true)}
          onChange={onChange}
          onPointerUp={stopDragging}
          onPointerCancel={stopDragging}
        />
      </div>
      <div className="np-seek-times">
        <span>{fmt(position)}</span>
        <span>-{fmt(total - position)}</span>
      </div>
    </div>
  )
}

/** Time left on the sleep timer. Shows nothing while the timer is off. */
export function SleepTime() {
  const { t } = useLanguage()
  const { sleepRemaining } = usePlayerTime()
  if (sleepRemaining <= 0) return null
  return <span className="np-sleep">{t('sleepEndsIn')} {fmtClock(sleepRemaining)}</span>
}
