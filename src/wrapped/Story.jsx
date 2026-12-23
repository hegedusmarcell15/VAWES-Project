import { useEffect, useMemo, useRef, useState } from 'react'
import Icon from '../components/Icon.jsx'
import { slideColours } from './colours.js'
import { SLIDES } from './Slides.jsx'

// Anything open on top of the page gets the keys first.
const OPEN_ON_TOP = 'dialog[open], [aria-modal="true"], [role="menu"], [role="listbox"]'
const HOLD_MS = 300

function useReducedMotion() {
  const [reduced, setReduced] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)')
    const onChange = () => setReduced(query.matches)
    query.addEventListener('change', onChange)
    return () => query.removeEventListener('change', onChange)
  }, [])
  return reduced
}

export default function Story({ slides, data, palette, name, say, language, blocked, onClose }) {
  const [index, setIndex] = useState(0)
  const [paused, setPaused] = useState(false)
  const [hovered, setHovered] = useState(false)
  const [held, setHeld] = useState(false)
  const pressedAt = useRef(0)
  const reduced = useReducedMotion()

  // The catalog can change while the story is open, and then a screen may disappear.
  const shown = Math.min(index, slides.length - 1)
  const slide = slides[shown]
  const isLast = shown === slides.length - 1
  const Slide = SLIDES[slide.id]
  const colours = useMemo(() => slideColours(palette, shown), [palette, shown])
  const running = !reduced && !paused && !hovered && !held && !blocked

  const goNext = () => setIndex(Math.min(shown + 1, slides.length - 1))
  const goBack = () => setIndex(Math.max(shown - 1, 0))

  // On document, so the player's own shortcuts on window never see these keys.
  useEffect(() => {
    const onKeyDown = (event) => {
      if (blocked || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return
      const target = event.target
      // A slider or a list elsewhere in the app keeps its own arrow keys.
      if (target !== document.body && !target.closest?.('.wr')) return
      if (document.querySelector(OPEN_ON_TOP)) return
      if (event.code === 'Space') {
        event.stopPropagation()
        if (target.closest?.('button, a')) return // Space presses the focused button
        event.preventDefault()
        if (!event.repeat) setPaused((value) => !value)
        return
      }
      const action = { ArrowRight: goNext, ArrowLeft: goBack, Escape: onClose }[event.key]
      if (!action) return
      event.preventDefault()
      event.stopPropagation()
      action()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  })

  // Letting go outside the card (or a scroll that takes over the touch) also ends a hold.
  useEffect(() => {
    if (!held) return undefined
    const release = () => setHeld(false)
    window.addEventListener('pointerup', release)
    window.addEventListener('pointercancel', release)
    return () => {
      window.removeEventListener('pointerup', release)
      window.removeEventListener('pointercancel', release)
    }
  }, [held])

  const onClick = (event) => {
    if (event.target.closest('button, a')) return
    if (event.timeStamp - pressedAt.current > HOLD_MS) return // that was a hold, not a tap
    const box = event.currentTarget.getBoundingClientRect()
    if (event.clientX - box.left < box.width * 0.35) goBack()
    else goNext()
  }

  return (
    <div className="wr-stage">
      <button type="button" className="wr-arrow" aria-label={say('back')} disabled={shown === 0} onClick={goBack}><Icon name="chevronRight" size={26} /></button>
      <section
        className="wr-card"
        aria-label={`${say('title')} ${data.year}`}
        style={{ '--bg': colours.background, '--ink': colours.ink, '--pop': colours.pop, '--pop-ink': colours.popInk }}
        onClick={onClick}
        onPointerDown={(event) => { pressedAt.current = event.timeStamp; setHeld(true) }}
        onPointerEnter={(event) => { if (event.pointerType === 'mouse') setHovered(true) }}
        onPointerLeave={() => setHovered(false)}
        onContextMenu={(event) => { if (event.nativeEvent.pointerType === 'touch') event.preventDefault() }}
        // Someone reading with the keyboard or a screen reader sets the pace themselves.
        onFocus={(event) => { if (event.target.matches(':focus-visible')) setPaused(true) }}
      >
        <header className="wr-top">
          <div className="wr-progress" aria-hidden="true">
            {slides.map((item, number) => (
              <span key={item.id} className={number < shown || (number === shown && reduced) ? 'is-done' : ''}>
                {number === shown && !reduced && (
                  <i key={shown} style={{ animationPlayState: running ? 'running' : 'paused' }} onAnimationEnd={() => { if (!isLast) goNext() }} />
                )}
              </span>
            ))}
          </div>
          <div className="wr-controls">
            <span>VAWES {data.year}</span>
            {!reduced && !isLast && <button type="button" aria-label={say(paused ? 'resume' : 'pause')} onClick={() => setPaused(!paused)}><Icon name={paused ? 'play' : 'pause'} size={18} /></button>}
            <button type="button" aria-label={say('close')} onClick={onClose}><Icon name="close" size={20} /></button>
          </div>
        </header>
        <div className="wr-live" aria-live={running && !isLast ? 'off' : 'polite'}>
          <div key={slide.id} className={`wr-slide is-${slide.id}`} role="group" aria-label={say('position', shown + 1, slides.length)}>
            <Slide slide={slide} data={data} colours={colours} name={name} say={say} language={language} />
          </div>
        </div>
      </section>
      <button type="button" className="wr-arrow is-next" aria-label={say('next')} disabled={isLast} onClick={goNext}><Icon name="chevronRight" size={26} /></button>
    </div>
  )
}
