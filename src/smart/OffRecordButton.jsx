import Icon from '../components/Icon.jsx'
import { usePrefs } from '../prefs/PrefsContext.jsx'
import { useText } from '../text.js'
import { toast } from '../toast.js'

const TEXT = {
  title: { hu: 'Semmi sem kerül mentésre abból, amit hallgatsz. Kikapcsolás', en: 'Nothing you play is saved. Turn off', zh: '你的播放不会被记录。点击关闭' },
  off: { hu: 'A lejátszásaid újra mentésre kerülnek.', en: 'What you play is saved again.', zh: '已恢复记录你的播放。' },
}

/** Shows that nothing you play is counted. */
export default function OffRecordButton() {
  const { offRecord, setOffRecord } = usePrefs()
  const say = useText(TEXT)
  if (!offRecord) return null
  return (
    <button
      type="button"
      className="player-extra is-active"
      title={say('title')}
      aria-label={say('title')}
      onClick={() => {
        setOffRecord(false)
        toast(say('off'), 'info')
      }}
    >
      <Icon name="eyeOff" size={18} />
    </button>
  )
}
