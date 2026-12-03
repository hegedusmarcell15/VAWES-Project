import { useState } from 'react'
import { useAuth } from '../AuthContext.jsx'
import { useLanguage } from '../LanguageContext.jsx'
import { apiGet } from '../api/client.js'
import { toast } from '../toast.js'

const TEXT = {
  title: { hu: 'Mutasd, mit hallgatok', en: 'Share what I’m listening to', zh: '分享我正在听的内容' },
  on: { hu: 'Mások látják a profilodon, és együtt hallgathatnak veled.', en: 'Others see it on your profile and can listen along.', zh: '其他人可以在你的资料页看到并一起听。' },
  off: { hu: 'Senki sem látja, mit hallgatsz.', en: 'Nobody can see what you’re playing.', zh: '没有人能看到你在听什么。' },
}
const say = (key, language) => TEXT[key]?.[language] ?? TEXT[key].en

/** Privacy switch for "Listening now" / "Listen along", saved on the account. */
export default function ShareListeningToggle() {
  const { user, refreshUser } = useAuth()
  const { language } = useLanguage()
  const [busy, setBusy] = useState(false)
  if (!user) return null
  const sharing = user.shareListening !== false

  const onChange = async () => {
    setBusy(true)
    try {
      await apiGet('profiles/me', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ shareListening: !sharing }),
      })
      await refreshUser()
    } catch (error) {
      toast(error.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <label className="visibility-toggle share-listening-toggle">
      <input type="checkbox" role="switch" checked={sharing} disabled={busy} onChange={onChange} />
      <span className="visibility-switch" aria-hidden="true" />
      <span className="visibility-copy">
        <strong>{say('title', language)}</strong>
        <small>{sharing ? say('on', language) : say('off', language)}</small>
      </span>
    </label>
  )
}
