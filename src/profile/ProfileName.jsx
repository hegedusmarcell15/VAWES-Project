import { useEffect, useRef } from 'react'
import { optionOf } from './catalog.js'
import { splitName } from './splitName.js'
import { bin } from './canvas/util.js'
import { onFrame, signal, watch } from '../player/musicLevel.js'

const NONE = { id: 'none' }
const reducedMotion = () => Boolean(globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches)

/**
 * The display name with its effect. Screen readers get the plain name from aria-label; effects that
 * move letter by letter render each letter as its own hidden span with --i (its index).
 */
export default function ProfileName({ name, effect, as: Tag = 'h1', className = '', still = false }) {
  const root = useRef(null)
  const option = optionOf('nameEffect', effect) ?? NONE
  const letters = splitName(name)
  const music = !still && Boolean(option.music)

  useEffect(() => (music ? watch(root.current) : undefined), [music])

  // Spectrum: each letter follows its own frequency band.
  useEffect(() => {
    if (option.id !== 'spectrum' || still || reducedMotion()) return undefined
    const spans = [...(root.current?.querySelectorAll('.pn-l') ?? [])]
    return onFrame((t) => {
      spans.forEach((span, i) => {
        const band = Math.floor((i / Math.max(1, spans.length)) * 40)
        span.style.setProperty('--b', bin(signal, band, t).toFixed(3))
      })
    })
  }, [option.id, still, name])

  return (
    <Tag
      ref={root}
      className={`pn ${className}`.trim()}
      data-effect={option.id}
      data-text={name}
      data-still={still ? '' : undefined}
      aria-label={name}
      style={{ '--n': letters.length }}
    >
      {option.split
        ? letters.map((letter, i) => (
          <span key={i} className="pn-l" aria-hidden="true" data-ch={letter} style={{ '--i': i }}>{letter}</span>
        ))
        : name}
    </Tag>
  )
}
