import { useState } from 'react'
import ProfileTag from '../profile/ProfileTag.jsx'
import { labelFor, uiText } from '../profile/catalog.js'
import { MAX_SHOWN, TAGS, shownTags } from '../profile/tags.js'

/**
 * The customizer's tag section: your own tags as toggles (up to three show), and the earned tags you
 * don't have yet with what it takes. Tags rest still unless they're on, hovered or focused.
 */
export default function TagPicker({ owned, draft, onChange, language }) {
  const [live, setLive] = useState('')
  const shown = shownTags(owned, draft)
  const full = shown.length >= MAX_SHOWN
  const mine = TAGS.filter((tag) => owned.includes(tag.id))
  const toEarn = TAGS.filter((tag) => tag.kind === 'earned' && !owned.includes(tag.id))

  const toggle = (id) => {
    const on = shown.includes(id)
    if (!on && full) return
    onChange({ tags: on ? shown.filter((item) => item !== id) : [...shown, id] })
  }

  return (
    <section className="pfc-group pfc-tags" data-group="tags">
      <h3>{uiText('tags', language)}{mine.length > 0 && <small> · {uiText('tagsHint', language)}</small>}</h3>
      {mine.length > 0 && (
        <div className="pfc-tag-list">
          {mine.map((tag) => {
            const on = shown.includes(tag.id)
            const blocked = !on && full
            return (
              <button
                key={tag.id}
                type="button"
                className={`pfc-tag ${on ? 'on' : ''}`}
                aria-pressed={on}
                disabled={blocked}
                title={blocked ? uiText('tagsHint', language) : labelFor(tag.label, language)}
                onClick={() => toggle(tag.id)}
                onPointerEnter={() => setLive(tag.id)}
                onPointerLeave={() => setLive((current) => (current === tag.id ? '' : current))}
                onFocus={() => setLive(tag.id)}
                onBlur={() => setLive((current) => (current === tag.id ? '' : current))}
              >
                <ProfileTag id={tag.id} still={!on && live !== tag.id} />
              </button>
            )
          })}
        </div>
      )}
      {toEarn.length > 0 && (
        <>
          <h4 className="pfc-tag-subhead">{uiText('tagsLocked', language)}</h4>
          <ul className="pfc-tag-locked">
            {toEarn.map((tag) => (
              <li key={tag.id}>
                <ProfileTag id={tag.id} still />
                <span>{labelFor(tag.hint, language)}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  )
}
