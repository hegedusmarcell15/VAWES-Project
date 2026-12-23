import { useState } from 'react'
import { useAuth } from '../AuthContext.jsx'
import { useCatalog } from '../CatalogContext.jsx'
import { useListening } from '../ListeningContext.jsx'
import Cover from '../components/Cover.jsx'
import Modal from '../components/Modal.jsx'
import { useText } from '../text.js'
import { TEXT } from './text.js'
import { usePlayVersion } from './useVersions.js'
import { decodeRemix } from './versions.js'
import './remix.css'

const LINK_KEY = 'vawes-remix-link'

// Runs once, before the router starts: signing in redirects and would lose the address.
// The code waits in this tab, also when signing in reloads the page.
function takeCodeFromAddress() {
  try {
    const url = new URL(window.location.href)
    const code = url.searchParams.get('remix')
    if (code !== null) {
      sessionStorage.setItem(LINK_KEY, code.slice(0, 200))
      url.searchParams.delete('remix')
      window.history.replaceState(window.history.state, '', url)
    }
    return sessionStorage.getItem(LINK_KEY)
  } catch {
    return null
  }
}
const codeAtStart = takeCodeFromAddress()

/** Someone sent you a remix: asks before playing, because browsers block sound without a click. */
export default function RemixLink() {
  const say = useText(TEXT)
  const { user } = useAuth()
  const { catalog, status, error } = useCatalog()
  const { following } = useListening()
  const playVersion = usePlayVersion()
  const [code, setCode] = useState(codeAtStart)

  if (code === null || !user || status !== 'ready' || error) return null

  const close = () => {
    try {
      sessionStorage.removeItem(LINK_KEY)
    } catch {
      // Then it is only closed until the next reload.
    }
    setCode(null)
  }
  const remix = decodeRemix(code)
  const song = remix && catalog.songs.find((item) => String(item.id) === remix.songId)

  if (!song) {
    return (
      <Modal title={say('openTitle')} onClose={close}>
        <p className="rx-link-text">{say(remix ? 'songGone' : 'broken')}</p>
        <div className="rx-link-actions"><button type="button" className="modal-button is-main" onClick={close}>{say('ok')}</button></div>
      </Modal>
    )
  }
  const details = [
    `${remix.speed.toFixed(2)}×`,
    remix.reverb > 0 && `${say('reverb')} ${Math.round(remix.reverb * 100)}%`,
    remix.bass > 0 && `${say('bass')} +${remix.bass} dB`,
  ].filter(Boolean)
  return (
    <Modal title={say('openTitle')} onClose={close}>
      <p className="rx-link-text">{following ? say('following', following.name) : say('openText')}</p>
      <div className="rx-link-song">
        <Cover size="sm" image={song.cover_url} />
        <div><strong>{song.title}</strong><span>{song.artist}</span><span>{details.join(' · ')}</span></div>
      </div>
      <div className="rx-link-actions">
        <button type="button" className="modal-button" onClick={close}>{say('notNow')}</button>
        <button type="button" className="modal-button is-main" disabled={Boolean(following)} onClick={() => { playVersion(song, remix); close() }}>{say('openPlay')}</button>
      </div>
    </Modal>
  )
}
