import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { useAuth } from '../AuthContext.jsx'
import { useCatalog } from '../CatalogContext.jsx'
import { useListening } from '../ListeningContext.jsx'
import { usePlayerActions, usePlayerState } from '../PlayerContext.jsx'
import { fmt } from '../catalogUtils.js'
import Icon from '../components/Icon.jsx'
import Modal from '../components/Modal.jsx'
import { usePrefs } from '../prefs/PrefsContext.jsx'
import RemixLink from '../remix/RemixLink.jsx'
import { useText } from '../text.js'
import { toast } from '../toast.js'
import DeviceIcon from './DeviceIcon.jsx'
import { pickOffer, positionNow, queueIdsFrom, readDevices, shouldReport, songsByIds } from './deviceLogic.js'
import { TEXT } from './text.js'
import { deviceKind, readDeviceId, readDeviceName, readLastPlayed, saveDeviceName, saveLastPlayed } from './thisDevice.js'
import './devices.css'

// Coming back after this long, it is worth asking again whether to continue here.
const AWAY_MS = 5 * 60_000
// A song that has not started after this long was probably stopped by the browser.
const BLOCKED_AFTER_MS = 2500

const DevicesContext = createContext({ ready: false, others: [], online: [] })
export const useDevices = () => useContext(DevicesContext)

/** Knows your other open devices, and moves the music between them. */
export default function DevicesProvider({ children }) {
  const say = useText(TEXT)
  const { user } = useAuth()
  const { catalog } = useCatalog()
  const { offRecord } = usePrefs()
  const { connection, connected, following, leave } = useListening()
  const player = usePlayerState()
  const actions = usePlayerActions()
  const { pathname } = useLocation()

  const [deviceId] = useState(readDeviceId)
  const [name, setName] = useState(readDeviceName)
  const [ready, setReady] = useState(false) // The server knows this device. Stays false on an older server.
  const [devices, setDevices] = useState([])
  const [asking, setAsking] = useState(true) // May we offer to continue here?
  const [arrived, setArrived] = useState(null) // Music sent here that is not playing yet.
  const [blocked, setBlocked] = useState(false)
  const [choosing, setChoosing] = useState(null) // The song waiting for you to pick a device.
  const played = useRef(false) // Did you play anything in this tab?
  const lastReport = useRef(null)

  const songs = catalog.songs
  // The newest values, for callbacks that stay registered on the connection.
  const live = useRef({})
  live.current = { player, actions, songs, following, offRecord, name, say, user, devices }

  const others = useMemo(() => devices.filter((device) => device.deviceId !== deviceId), [devices, deviceId])
  const online = useMemo(() => others.filter((device) => device.online), [others])

  // ---- Say hello to the server, also after the connection was lost ----

  useEffect(() => {
    if (!connection) return undefined
    const onDevices = (list) => setDevices(readDevices(list))
    connection.on('Devices', onDevices)
    return () => {
      connection.off('Devices', onDevices)
      setDevices([])
    }
  }, [connection])

  useEffect(() => {
    if (!connection || !connected) return undefined
    let active = true
    connection.invoke('RegisterDevice', deviceId, live.current.name, deviceKind()).then((list) => {
      if (!active) return
      if (Array.isArray(list)) setDevices(readDevices(list))
      setReady(true)
    }).catch(() => {}) // An older server: this feature simply is not there.
    return () => {
      active = false
      setReady(false)
    }
  }, [connection, connected, deviceId])

  // ---- Tell the server what plays here ----

  const report = useCallback((leaving = false) => {
    const { player: p, actions: a, offRecord: secret, user: me } = live.current
    if (!ready || !played.current || secret || p.status === 'loading') return
    const { song, position, queue } = a.getSnapshot()
    if (!song) return
    const now = { songId: song.id, position, playing: p.playing && !leaving, rate: p.remix?.speed ?? p.speed, at: Date.now() }
    if (!shouldReport(lastReport.current, now)) return
    now.queueIds = queueIdsFrom(queue, song)
    lastReport.current = now
    if (p.playing && me) saveLastPlayed(me.id)
    connection.invoke('DeviceState', String(song.id), position, now.playing, now.queueIds).catch(() => {})
  }, [connection, ready])

  // The server wants the state again after every registration, also after a reconnect.
  const reportAgain = useCallback(() => {
    lastReport.current = null
    report()
  }, [report])
  useEffect(() => {
    if (ready) reportAgain()
  }, [ready, reportAgain])

  useEffect(() => {
    if (player.playing) {
      if (!live.current.offRecord) played.current = true
      setAsking(false)
    }
    report()
  }, [player.current?.id, player.playing, player.status, report])

  useEffect(() => {
    const timer = window.setInterval(() => report(), 1000)
    return () => window.clearInterval(timer)
  }, [report])

  useEffect(() => {
    const onPageHide = () => report(true)
    window.addEventListener('pagehide', onPageHide)
    return () => window.removeEventListener('pagehide', onPageHide)
  }, [report])

  // Off the record: your other devices no longer see what plays here, only that the last song stopped.
  // A song you paused before going back on the record stays private too.
  useEffect(() => {
    if (!offRecord) {
      if (live.current.player.playing) played.current = true
      return
    }
    const last = lastReport.current
    played.current = false
    lastReport.current = null
    if (ready && last?.playing) {
      connection.invoke('DeviceState', String(last.songId), last.position, false, last.queueIds).catch(() => {})
    }
  }, [connection, offRecord, ready])

  // Another user signed in: forget what the previous one did here.
  const userId = user?.id
  useEffect(() => {
    played.current = false
    lastReport.current = null
    setAsking(true)
    setArrived(null)
    setChoosing(null)
  }, [userId])

  // ---- Moving the music ----

  const send = useCallback(async (targetId, command) => {
    try {
      return Boolean(await connection.invoke('SendToDevice', targetId, command))
    } catch {
      return false
    }
  }, [connection])

  const pauseHere = useCallback(() => {
    const { player: p, actions: a } = live.current
    if (p.playing) a.toggle()
    else if (p.status === 'loading') {
      window.setTimeout(() => { if (live.current.player.playing) live.current.actions.toggle() }, 800)
    }
  }, [])

  /** Plays here what that device was playing, and pauses it there. */
  const continueHere = useCallback((device) => {
    const { songs: all, actions: a, following: friend, say: text } = live.current
    const [song] = songsByIds(all, [device.songId])
    if (!song) {
      toast(text('songGone'), 'error')
      return
    }
    if (friend) leave()
    a.takeOver({ song, position: positionNow(device, Date.now(), Number(song.duration_sec) || 0), queue: songsByIds(all, device.queueIds) })
    setAsking(false)
    if (device.online) void send(device.deviceId, { type: 'pause' })
  }, [leave, send])

  /** Plays a song (or else the current one) on another device. False when it did not get there. */
  const playThere = useCallback(async (device, thrown = null) => {
    const { actions: a, name: myName, say: text } = live.current
    const now = a.getSnapshot()
    const song = thrown ?? now.song
    if (!song) return false
    const command = {
      type: 'play',
      songId: String(song.id),
      position: String(song.id) === String(now.song?.id) ? now.position : 0,
      queueIds: queueIdsFrom(queueAfter(now), song),
      fromName: myName,
    }
    const sentAt = Date.now()
    if (!await send(device.deviceId, command)) {
      toast(text('notDelivered', device.name), 'error')
      return false
    }
    pauseHere()
    setAsking(false)
    toast(text('nowOn', device.name), 'success', {
      label: text('takeBack'),
      run: () => {
        // Best is what that device says it plays now; if it has said nothing yet, count from when we sent it.
        const there = live.current.devices.find((item) => item.deviceId === device.deviceId)
        const started = there?.seenAt > sentAt && there.songId != null
        continueHere(started ? there : { ...device, ...command, online: true, playing: true, seenAt: sentAt })
      },
    })
    return true
  }, [continueHere, pauseHere, send])

  /** Sends a song to your other device; asks which one if there are more. */
  const throwSong = useCallback((song) => {
    const open = live.current.devices.filter((device) => device.online && device.deviceId !== deviceId)
    if (open.length === 1) return playThere(open[0], song)
    if (open.length > 1) setChoosing(song)
    else toast(live.current.say('noDevice'), 'info')
    return Promise.resolve(false)
  }, [deviceId, playThere])

  useEffect(() => {
    const onThrow = (event) => { if (event.detail?.song) void throwSong(event.detail.song) }
    window.addEventListener('vawes-throw-song', onThrow)
    return () => window.removeEventListener('vawes-throw-song', onThrow)
  }, [throwSong])

  const rename = useCallback((value) => {
    const next = value.trim().slice(0, 40)
    if (!next) return
    saveDeviceName(next)
    setName(next)
    connection?.invoke('RegisterDevice', deviceId, next, deviceKind()).then(reportAgain).catch(() => {})
  }, [connection, deviceId, reportAgain])

  const forget = useCallback((id) => {
    setDevices((list) => list.filter((device) => device.deviceId !== id))
    connection?.invoke('ForgetDevice', id).catch(() => {})
  }, [connection])

  // ---- Music sent to this device ----

  useEffect(() => {
    if (!connection) return undefined
    // With several tabs open the server sends "play" only to the tab that was used last.
    const onCommand = (command) => {
      if (command?.type === 'pause') {
        setArrived(null)
        pauseHere()
        return
      }
      if (command?.type !== 'play') return
      const { following: friend, say: text } = live.current
      const from = command.fromName || text('otherDevice')
      if (friend) toast(text('busyFollowing', from, friend.name), 'info')
      else setArrived({ command, from, started: false })
    }
    connection.on('DeviceCommand', onCommand)
    return () => connection.off('DeviceCommand', onCommand)
  }, [connection, pauseHere])

  const playArrived = useCallback((command) => {
    const { songs: all, actions: a, say: text } = live.current
    const [song] = songsByIds(all, [command.songId])
    if (!song) {
      toast(text('songGone'), 'error')
      setArrived(null)
      return
    }
    a.takeOver({ song, position: Number(command.position) || 0, queue: songsByIds(all, command.queueIds) })
  }, [])

  // Start it as soon as the songs are loaded.
  useEffect(() => {
    if (!arrived || arrived.started || !songs.length) return
    setArrived({ ...arrived, started: true })
    playArrived(arrived.command)
  }, [arrived, playArrived, songs])

  // Browsers do not allow sound in a tab nobody has clicked yet. Then we ask for that click.
  const waiting = Boolean(arrived?.started) && !player.playing
  useEffect(() => {
    setBlocked(false)
    if (!waiting) return undefined
    const timer = window.setTimeout(() => setBlocked(true), BLOCKED_AFTER_MS)
    return () => window.clearTimeout(timer)
  }, [arrived?.command, waiting])
  useEffect(() => {
    if (arrived?.started && player.playing) setArrived(null)
  }, [arrived, player.playing])

  // ---- "Continue on this device" ----

  useEffect(() => {
    let hiddenAt = 0
    const onVisibility = () => {
      if (document.hidden) hiddenAt = Date.now()
      else if (hiddenAt && Date.now() - hiddenAt > AWAY_MS) setAsking(true)
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [])

  const mayOffer = ready && asking && user && !player.playing && player.status !== 'loading' && !following && !arrived && !pathname.startsWith('/admin')
  const offer = mayOffer ? pickOffer(devices, {
    deviceId,
    lastPlayedAt: readLastPlayed(user.id),
    knowsSong: (id) => songsByIds(songs, [id]).length > 0,
  }) : null
  const offerSong = offer && songsByIds(songs, [offer.songId])[0]
  const arrivedSong = arrived && songsByIds(songs, [arrived.command.songId])[0]

  const value = useMemo(
    () => ({ ready, name, others, online, continueHere, playThere, throwSong, rename, forget }),
    [ready, name, others, online, continueHere, playThere, throwSong, rename, forget],
  )

  return (
    <DevicesContext.Provider value={value}>
      {children}
      {offer && (
        <Card
          title={say('offer')}
          text={say('offerFrom', offerSong.title, fmt(positionNow(offer, Date.now(), Number(offerSong.duration_sec) || 0)), offer.name)}
          kind={offer.kind}
          button={say('continueHere')}
          onClick={() => continueHere(offer)}
          onClose={() => setAsking(false)}
          closeLabel={say('dismiss')}
        />
      )}
      {waiting && blocked && arrivedSong && (
        <Card
          title={say('tap', arrived.from)}
          text={`${arrivedSong.title} · ${arrivedSong.artist}`}
          button={say('tapPlay')}
          onClick={() => playArrived(arrived.command)}
          onClose={() => setArrived(null)}
          closeLabel={say('dismiss')}
        />
      )}
      {choosing && (
        <Modal title={say('choose')} onClose={() => setChoosing(null)}>
          <div className="dev-choices">
            {online.length === 0 && <p>{say('noDevice')}</p>}
            {online.map((device) => (
              <button key={device.deviceId} type="button" onClick={() => { setChoosing(null); void playThere(device, choosing) }}>
                <DeviceIcon kind={device.kind} />{device.name}
              </button>
            ))}
          </div>
        </Modal>
      )}
      <RemixLink />
    </DevicesContext.Provider>
  )
}

/** The part of the queue that goes along: the songs after the current one. */
function queueAfter({ song, queue }) {
  const at = queue.findIndex((item) => String(item.id) === String(song?.id))
  return queue.slice(at + 1)
}

function Card({ title, text, kind, button, onClick, onClose, closeLabel }) {
  return (
    <div className="dev-card" role="status">
      <DeviceIcon kind={kind} />
      <p><strong>{title}</strong><span>{text}</span></p>
      <button type="button" className="dev-card-main" onClick={onClick}>{button}</button>
      <button type="button" className="dev-card-close" aria-label={closeLabel} title={closeLabel} onClick={onClose}><Icon name="close" size={16} /></button>
    </div>
  )
}
