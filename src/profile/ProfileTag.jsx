import { useLanguage } from '../LanguageContext.jsx'
import { labelFor } from './catalog.js'
import { tagOf } from './tags.js'

/** One animated profile tag (see tags.js). `still` shows its rest pose, for small previews. */
export default function ProfileTag({ id, still = false, className = '' }) {
  const { language } = useLanguage()
  const tag = tagOf(id)
  if (!tag) return null
  const label = labelFor(tag.label, language)
  return (
    <span className={`ptag ${className}`.trim()} data-tag={id} data-still={still ? '' : undefined} title={label}>
      <svg className="ptag-glyph" viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
        {tag.glyph.map((d, index) => <path key={index} className={`g${index + 1}`} d={d} />)}
      </svg>
      <span className="ptag-text">{label}</span>
      <span className="ptag-fx" aria-hidden="true" />
      {Array.from({ length: tag.bits }, (_, index) => <i key={index} className="ptag-bit" aria-hidden="true" />)}
    </span>
  )
}
