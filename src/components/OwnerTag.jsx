import { useLanguage } from '../LanguageContext.jsx'
import { uiText } from '../profile/catalog.js'

// Animated "owner" badge: shimmering gold, pulsing glow and floating sparkles.
export default function OwnerTag() {
  const { language } = useLanguage()
  const label = uiText('ownerTagLabel', language)
  return (
    <span className="owner-tag" title={label}>
      <svg className="owner-tag-crown" viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
        <path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5L3 8Z" fill="currentColor" />
      </svg>
      <span className="owner-tag-text">{label}</span>
      <i className="owner-spark s1" aria-hidden="true" />
      <i className="owner-spark s2" aria-hidden="true" />
      <i className="owner-spark s3" aria-hidden="true" />
    </span>
  )
}
