import { useLanguage } from '../LanguageContext.jsx'
import { labelFor } from './catalog.js'
import { tagOf } from './tags.js'

/** One profile tag (see tags.js). */
export default function ProfileTag({ id }) {
  const { language } = useLanguage()
  const tag = tagOf(id)
  if (!tag) return null
  const label = labelFor(tag.label, language)
  return (
    <span className="ptag" data-tag={id} title={label}>
      <svg className="ptag-glyph" viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
        {tag.glyph.map((d, index) => <path key={index} className={`g${index + 1}`} d={d} />)}
      </svg>
      <span className="ptag-text">{label}</span>
    </span>
  )
}
