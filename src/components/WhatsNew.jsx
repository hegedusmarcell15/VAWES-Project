import { useEffect, useRef, useState } from 'react'
import { useAuth } from '../AuthContext.jsx'
import { useLanguage } from '../LanguageContext.jsx'
import { apiGet } from '../api/client.js'
import { LATEST_RELEASE, pick, releaseToShow } from '../changelog.js'
import Icon from './Icon.jsx'

const UI = {
  eyebrow: { hu: 'Újdonságok', en: 'What’s new', zh: '新功能' },
  cta: { hu: 'Kezdjük!', en: 'Let’s go', zh: '开始吧' },
  close: { hu: 'Bezárás', en: 'Close', zh: '关闭' },
}

// Survives a failed save so the popup doesn't come back on every page in this tab.
const dismissedKey = (userId, version) => `vawes-whats-new:${userId}:${version}`

/** Shows the newest release's update log once per user, the first time they open the app after it ships. */
export default function WhatsNew() {
  const { user } = useAuth()
  const { language } = useLanguage()
  const [closedVersion, setClosedVersion] = useState(null)
  const buttonRef = useRef(null)

  // Dev only: add ?whats-new to the URL to preview the popup without signing in.
  const preview = import.meta.env.DEV && new URLSearchParams(window.location.search).has('whats-new')
  const release = preview ? LATEST_RELEASE : user ? releaseToShow(user.lastSeenVersion) : null
  const open = Boolean(release)
    && closedVersion !== release.version
    && (preview || !sessionStorage.getItem(dismissedKey(user.id, release.version)))

  function close() {
    if (!release) return
    setClosedVersion(release.version)
    if (preview) return
    sessionStorage.setItem(dismissedKey(user.id, release.version), '1')
    // Remember it on the account so other devices skip it too. A failure only means it may show once more elsewhere.
    apiGet('auth/seen-version', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ version: release.version }),
    }).catch(() => {})
  }

  const closeRef = useRef(close)
  closeRef.current = close

  useEffect(() => {
    if (!open) return undefined
    buttonRef.current?.focus({ preventScroll: true })
    const onKey = (event) => { if (event.key === 'Escape') closeRef.current() }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open])

  if (!open) return null

  return (
    <div className="wn-backdrop" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget) close()
    }}>
      <section className="wn-card" role="dialog" aria-modal="true" aria-labelledby="wn-title">
        <div className="wn-orbs" aria-hidden="true"><i /><i /><i /></div>
        <button className="wn-close" type="button" aria-label={pick(UI.close, language)} onClick={close}>
          <Icon name="close" size={16} />
        </button>
        <header className="wn-head">
          <span className="wn-version">v{release.version}</span>
          <p className="wn-eyebrow">{pick(UI.eyebrow, language)}</p>
          <h2 id="wn-title">{pick(release.title, language)}</h2>
          <p className="wn-intro">{pick(release.intro, language)}</p>
        </header>
        <ul className="wn-list">
          {release.features.map((feature, index) => (
            <li key={feature.icon + index} style={{ '--i': index }}>
              <span className="wn-icon"><Icon name={feature.icon} size={18} /></span>
              <div>
                <strong>{pick(feature.title, language)}</strong>
                <span>{pick(feature.text, language)}</span>
              </div>
            </li>
          ))}
        </ul>
        <button ref={buttonRef} className="wn-cta" type="button" onClick={close}>
          {pick(UI.cta, language)}<Icon name="arrowRight" size={16} />
        </button>
      </section>
    </div>
  )
}
