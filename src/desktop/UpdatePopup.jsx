import { useCallback, useEffect, useRef, useState } from 'react'
import { useLanguage } from '../LanguageContext.jsx'
import { pick } from '../changelog.js'
import Icon from '../components/Icon.jsx'
import { formatMegabytes, parseUpdateNotes } from './updateNotes.js'
import './desktop.css'

const L = (hu, en, zh) => ({ hu, en, zh })
const UI = {
  eyebrow: L('Új frissítés', 'Update available', '有可用更新'),
  title: (version) => L(`Itt a VAWES ${version}`, `VAWES ${version} is here`, `VAWES ${version} 来了`),
  intro: L('Egy kattintás, és az app frissül, majd magától újraindul.', 'One click and the app updates, then restarts on its own.', '点一下即可更新，应用会自动重启。'),
  current: (version) => L(`Jelenlegi verzió: ${version}`, `You have ${version}`, `当前版本：${version}`),
  install: L('Frissítés most', 'Update now', '立即更新'),
  later: L('Később', 'Later', '稍后'),
  close: L('Bezárás', 'Close', '关闭'),
  downloading: L('Letöltés…', 'Downloading…', '正在下载…'),
  installing: L('Telepítés… az app mindjárt újraindul.', 'Installing… the app restarts in a moment.', '正在安装…应用即将重启。'),
  failed: L('A frissítés nem sikerült.', 'The update failed.', '更新失败。'),
  retry: L('Újrapróbálom', 'Try again', '重试'),
  pill: (version) => L(`Frissítés: ${version}`, `Update: ${version}`, `更新：${version}`),
}

const later = (version) => `vawes-desktop-update-later:${version}`
const busy = (state) => state === 'downloading' || state === 'installing'

async function readState() {
  const response = await fetch('/__vawes/update', { cache: 'no-store' })
  return response.ok ? response.json() : null
}

/** Desktop app only: tells about a new version, shows its changelog and installs it. */
export default function UpdatePopup() {
  const { language } = useLanguage()
  const [update, setUpdate] = useState(null)
  const [open, setOpen] = useState(false)
  const buttonRef = useRef(null)

  const refresh = useCallback(async () => {
    try {
      const next = await readState()
      if (!next) return
      setUpdate(next)
      if (next.state === 'available' && !sessionStorage.getItem(later(next.version))) setOpen(true)
    } catch { /* the app is closing or restarting */ }
  }, [])

  // Look every minute; while downloading, follow the progress closely.
  useEffect(() => {
    void refresh()
    const timer = setInterval(refresh, busy(update?.state) ? 400 : 60_000)
    return () => clearInterval(timer)
  }, [refresh, update?.state])

  const dismiss = useCallback(() => {
    if (!update || busy(update.state)) return
    sessionStorage.setItem(later(update.version), '1')
    setOpen(false)
  }, [update])

  const install = async () => {
    setUpdate((current) => ({ ...current, state: 'downloading', received: 0, total: null }))
    try {
      await fetch('/__vawes/update/install', { method: 'POST' })
    } finally {
      void refresh()
    }
  }

  const dismissRef = useRef(dismiss)
  dismissRef.current = dismiss
  useEffect(() => {
    if (!open) return undefined
    buttonRef.current?.focus()
    const onKey = (event) => { if (event.key === 'Escape') dismissRef.current() }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open])

  const showable = update && ['available', 'downloading', 'installing', 'error'].includes(update.state)
  if (!showable) return null

  if (!open) {
    return (
      <button className="du-pill" type="button" onClick={() => setOpen(true)}>
        <Icon name="download" size={15} />{pick(UI.pill(update.version), language)}
      </button>
    )
  }

  const notes = parseUpdateNotes(update.notes)
  const percent = update.total ? Math.min(100, Math.round((update.received / update.total) * 100)) : null
  const working = busy(update.state)

  return (
    <div className="wn-backdrop" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget) dismiss()
    }}>
      <section className="wn-card du-card" role="dialog" aria-modal="true" aria-labelledby="du-title">
        <div className="wn-orbs" aria-hidden="true"><i /><i /><i /></div>
        {!working && (
          <button className="wn-close" type="button" aria-label={pick(UI.close, language)} onClick={dismiss}>
            <Icon name="close" size={16} />
          </button>
        )}
        <header className="wn-head">
          <span className="wn-version">v{update.version}</span>
          <p className="wn-eyebrow">{pick(UI.eyebrow, language)}</p>
          <h2 id="du-title">{pick(notes.title ?? UI.title(update.version), language)}</h2>
          <p className="wn-intro">{pick(notes.intro ?? UI.intro, language)}</p>
          <p className="du-current">{pick(UI.current(update.current), language)}{update.date ? ` · ${update.date}` : ''}</p>
        </header>

        {notes.features.length > 0 && (
          <ul className="wn-list">
            {notes.features.map((feature, index) => (
              <li key={index} style={{ '--i': index }}>
                <span className="wn-icon"><Icon name={feature.icon} size={18} /></span>
                <div>
                  <strong>{pick(feature.title, language)}</strong>
                  {pick(feature.text, language) && <span>{pick(feature.text, language)}</span>}
                </div>
              </li>
            ))}
          </ul>
        )}

        {working ? (
          <div className="du-progress" role="status" aria-live="polite">
            <div className="du-bar" data-indeterminate={percent == null || update.state === 'installing' ? '' : undefined}>
              <i style={{ width: `${update.state === 'installing' ? 100 : percent ?? 30}%` }} />
            </div>
            <p>
              {update.state === 'installing'
                ? pick(UI.installing, language)
                : <>{pick(UI.downloading, language)}{percent != null && <b>{percent}%</b>}{update.total ? <span>{formatMegabytes(update.received)} / {formatMegabytes(update.total)}</span> : null}</>}
            </p>
          </div>
        ) : (
          <>
            {update.state === 'error' && <p className="du-error" role="alert">{pick(UI.failed, language)}</p>}
            <button ref={buttonRef} className="wn-cta" type="button" onClick={install}>
              <Icon name="download" size={16} />{pick(update.state === 'error' ? UI.retry : UI.install, language)}
            </button>
            <button className="du-later" type="button" onClick={dismiss}>{pick(UI.later, language)}</button>
          </>
        )}
      </section>
    </div>
  )
}
