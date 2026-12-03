import { useLanguage } from '../LanguageContext.jsx'
import { useListening } from '../ListeningContext.jsx'
import Icon from './Icon.jsx'
import PlayingBars from './PlayingBars.jsx'

const TEXT = {
  with: { hu: 'Együtt hallgatod vele:', en: 'Listening along with', zh: '正在一起听：' },
  leave: { hu: 'Kilépés', en: 'Leave', zh: '离开' },
  host: { hu: (n) => `${n} hallgatja veled`, en: (n) => `${n} listening along`, zh: (n) => `${n} 人和你一起听` },
}
const say = (key, language, ...args) => {
  const value = TEXT[key]?.[language] ?? TEXT[key].en
  return typeof value === 'function' ? value(...args) : value
}

/** Small glass pill above the player: who you're following, or how many follow you. */
export default function FollowAlongBar() {
  const listening = useListening()
  const { language } = useLanguage()
  if (!listening) return null
  const { following, listeners, leave } = listening

  if (following) {
    return (
      <div className="fa-bar is-following" role="status">
        <PlayingBars active />
        <span>{say('with', language)} <strong>{following.name}</strong></span>
        <button type="button" className="fa-leave" onClick={leave}>
          <Icon name="close" size={13} />{say('leave', language)}
        </button>
      </div>
    )
  }
  if (listeners > 0) {
    return (
      <div className="fa-bar is-hosting" role="status">
        <Icon name="users" size={14} />
        <span>{say('host', language, listeners)}</span>
      </div>
    )
  }
  return null
}
