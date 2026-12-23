import { useState } from 'react'
import { useListening } from '../ListeningContext.jsx'
import { usePlayerActions, usePlayerState } from '../PlayerContext.jsx'
import { useText } from '../text.js'
import { toast } from '../toast.js'
import MyVersions from './MyVersions.jsx'
import { REMIX_PRESETS } from './remix.js'
import { TEXT } from './text.js'
import { useVersions } from './useVersions.js'
import { encodeRemix, presetOf } from './versions.js'

function Slider({ label, value, shown, min, max, step, onChange }) {
  return (
    <label className="rx-slider">
      <span>{label}</span>
      <output>{shown}</output>
      <input type="range" min={min} max={max} step={step} value={value} aria-valuetext={shown} onChange={(event) => onChange(Number(event.target.value))} />
    </label>
  )
}

function Switch({ label, hint, on, onClick }) {
  return (
    <button type="button" role="switch" aria-checked={on} className="rx-switch" onClick={onClick}>
      <span>{label}{hint && <small>{hint}</small>}</span>
      <span className={`switch ${on ? 'on' : ''}`} aria-hidden="true"><span className="switch-thumb" /></span>
    </button>
  )
}

export default function RemixPanel() {
  const say = useText(TEXT)
  const { following } = useListening()
  const { current, remix, speed } = usePlayerState()
  const { setRemix } = usePlayerActions()
  const [versions, changeVersions] = useVersions()
  // Remembers the switch while no remix is on.
  const [onlyThis, setOnlyThis] = useState(false)
  const [name, setName] = useState(null) // null: the name field is closed

  if (following) return <p className="pop-note">{say('following', following.name)}</p>

  // Without a remix the sliders show how the song sounds now.
  const settings = remix ?? { speed, pitch: speed === 1, reverb: 0, bass: 0 }
  const songOnly = remix ? Boolean(remix.songId) : onlyThis
  const activePreset = presetOf(remix, REMIX_PRESETS)

  const change = (values) => setRemix({ ...settings, songId: songOnly ? current.id : null, ...values })

  const toggleOnlyThis = () => {
    setOnlyThis(!songOnly)
    if (remix) change({ songId: songOnly ? null : current.id })
  }

  const saveVersion = (event) => {
    event.preventDefault()
    if (!name.trim()) return
    const ok = changeVersions((list) => [{ id: Date.now(), songId: current.id, name, remix: settings }, ...list])
    toast(say(ok ? 'saved' : 'notSaved'), ok ? 'success' : 'error')
    setName(null)
  }

  const copyLink = async () => {
    const origin = import.meta.env.VITE_PUBLIC_ORIGIN || window.location.origin
    try {
      await navigator.clipboard.writeText(`${origin}${import.meta.env.BASE_URL}?remix=${encodeURIComponent(encodeRemix(current.id, settings))}`)
      toast(say('copied'))
    } catch {
      toast(say('notCopied'), 'error')
    }
  }

  return (
    <>
      <div className="rx-presets">
        {Object.entries(REMIX_PRESETS).map(([key, preset]) => (
          <button key={key} type="button" className="pop-button" aria-pressed={activePreset === key} onClick={() => change(preset)}>{say(key)}</button>
        ))}
      </div>

      <Slider label={say('speed')} shown={`${settings.speed.toFixed(2)}×`} value={settings.speed} min="0.5" max="1.5" step="0.01" onChange={(value) => change({ speed: value })} />
      <Slider label={say('reverb')} shown={`${Math.round(settings.reverb * 100)}%`} value={settings.reverb} min="0" max="1" step="0.05" onChange={(value) => change({ reverb: value })} />
      <Slider label={say('bass')} shown={`+${settings.bass} dB`} value={settings.bass} min="0" max="12" step="1" onChange={(value) => change({ bass: value })} />

      <Switch label={say('pitch')} on={settings.pitch} onClick={() => change({ pitch: !settings.pitch })} />
      <Switch label={say('onlyThis')} hint={say('onlyThisHint')} on={songOnly} onClick={toggleOnlyThis} />

      <div className="rx-actions">
        <button type="button" className="pop-button" disabled={!remix} onClick={() => setRemix(null)}>{say('reset')}</button>
        <button type="button" className="pop-button" disabled={!remix} onClick={copyLink}>{say('send')}</button>
        {name === null && (
          <button type="button" className="pop-button is-main" disabled={!remix} onClick={() => setName(activePreset ? `${current.title} – ${say(activePreset)}` : current.title)}>{say('save')}</button>
        )}
      </div>
      {name !== null && (
        <form className="pop-form" onSubmit={saveVersion}>
          <input className="pop-input" autoFocus maxLength={60} value={name} aria-label={say('name')} placeholder={say('name')} onFocus={(event) => event.target.select()} onChange={(event) => setName(event.target.value)} />
          <button type="submit" className="pop-button is-main" disabled={!remix || !name.trim()}>{say('saveShort')}</button>
        </form>
      )}

      {versions.length > 0 && <MyVersions versions={versions} changeVersions={changeVersions} />}
    </>
  )
}
