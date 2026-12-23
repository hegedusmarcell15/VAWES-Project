import { usePrefs } from '../prefs/PrefsContext.jsx'
import { useText } from '../text.js'
import './smart.css'

const TEXT = { blocked: { hu: 'Letiltva', en: 'Blocked', zh: '已屏蔽' } }

/** Says why a song looks dimmed. */
export default function BlockedLabel({ song }) {
  const say = useText(TEXT)
  const { isHidden } = usePrefs()
  if (!isHidden(song)) return null
  return <span className="smart-badge">{say('blocked')}</span>
}
