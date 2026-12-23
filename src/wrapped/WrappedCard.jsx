import { Link } from 'react-router-dom'
import Icon from '../components/Icon.jsx'
import { useText } from '../text.js'
import { TEXT } from './texts.js'
import { defaultYear } from './wrapped.js'
import './wrapped.css'

/** The way into Wrapped from your own profile. On other people's profiles it shows nothing. */
export default function WrappedCard({ isSelf }) {
  const say = useText(TEXT)
  if (!isSelf) return null
  return (
    <Link className="wr-entry" to="/wrapped">
      <span className="wr-entry-year" aria-hidden="true">{defaultYear()}</span>
      <span className="wr-entry-text"><strong>{say('title')}</strong><small>{say('entryText')}</small></span>
      <Icon name="chevronRight" size={20} />
    </Link>
  )
}
