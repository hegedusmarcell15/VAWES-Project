import { useRef, useState } from 'react'
import { useCatalog } from '../CatalogContext.jsx'
import { usePlayerState } from '../PlayerContext.jsx'
import Icon from '../components/Icon.jsx'
import { useText } from '../text.js'
import DeviceIcon from './DeviceIcon.jsx'
import { songsByIds } from './deviceLogic.js'
import { useDevices } from './DevicesProvider.jsx'
import Popover from './Popover.jsx'
import { TEXT } from './text.js'

/** Your devices, and moving the music between them. Not there when the server does not support it. */
export default function DevicesButton({ className = 'player-extra' }) {
  const say = useText(TEXT)
  const { ready, others, online } = useDevices()
  const [open, setOpen] = useState(false)
  const buttonRef = useRef(null)
  if (!ready) return null

  const playingThere = online.find((device) => device.playing)
  const label = playingThere ? say('titleOn', playingThere.name) : say('title')
  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className={`${className} dev-toggle ${playingThere ? 'is-active' : ''} ${others.length ? '' : 'is-quiet'}`}
        aria-label={label}
        title={label}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen(!open)}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 17H4.6A1.6 1.6 0 0 1 3 15.4V6.6A1.6 1.6 0 0 1 4.6 5h12.8A1.6 1.6 0 0 1 19 6.6V7" /><path d="M8 20h4" />
          <rect x="14.5" y="9.5" width="6.5" height="11" rx="1.6" />
        </svg>
      </button>
      {open && (
        <Popover anchor={buttonRef} title={say('title')} onClose={() => setOpen(false)}>
          <ThisDevice />
          {others.length === 0 && <p className="pop-note">{say('empty')}</p>}
          <ul className="dev-list">
            {others.map((device) => <OtherDevice key={device.deviceId} device={device} onDone={() => setOpen(false)} />)}
          </ul>
        </Popover>
      )}
    </>
  )
}

function ThisDevice() {
  const say = useText(TEXT)
  const { name, rename } = useDevices()
  const [value, setValue] = useState(null) // null: not editing

  const save = (event) => {
    event.preventDefault()
    rename(value)
    setValue(null)
  }

  if (value !== null) {
    return (
      <form className="pop-form dev-rename" onSubmit={save}>
        <input className="pop-input" autoFocus maxLength={40} value={value} aria-label={say('name')} onChange={(event) => setValue(event.target.value)} />
        <button type="submit" className="pop-button is-main" disabled={!value.trim()}>{say('save')}</button>
      </form>
    )
  }
  return (
    <div className="dev-row">
      <p><strong>{name}</strong><small>{say('here')}</small></p>
      <button type="button" className="pop-icon" aria-label={say('rename')} title={say('rename')} onClick={() => setValue(name)}><Icon name="edit" size={16} /></button>
    </div>
  )
}

function OtherDevice({ device, onDone }) {
  const say = useText(TEXT)
  const { catalog } = useCatalog()
  const { current } = usePlayerState()
  const { continueHere, playThere, forget } = useDevices()
  const [busy, setBusy] = useState(false)
  const [song] = songsByIds(catalog.songs, [device.songId])

  const status = song
    ? say(device.online && device.playing ? 'playing' : 'last', song.title)
    : say(device.online ? 'online' : 'offline')

  const sendThere = async () => {
    setBusy(true)
    const delivered = await playThere(device)
    setBusy(false)
    if (delivered) onDone()
  }

  return (
    <li>
      <div className="dev-row">
        <DeviceIcon kind={device.kind} />
        <p><strong>{device.name}</strong><small>{status}</small></p>
        {!device.online && (
          <button type="button" className="pop-icon" aria-label={say('forget', device.name)} title={say('forget', device.name)} onClick={() => forget(device.deviceId)}><Icon name="close" size={16} /></button>
        )}
      </div>
      <div className="dev-actions">
        {song && <button type="button" className="pop-button" onClick={() => { continueHere(device); onDone() }}>{say('continueHere')}</button>}
        {device.online && current && <button type="button" className="pop-button" disabled={busy} onClick={sendThere}>{say('playThere')}</button>}
      </div>
    </li>
  )
}
