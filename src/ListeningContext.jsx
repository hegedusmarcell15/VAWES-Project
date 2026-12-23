import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { HubConnectionBuilder, HubConnectionState, LogLevel } from '@microsoft/signalr'
import { useAuth } from './AuthContext.jsx'
import { useCatalog } from './CatalogContext.jsx'
import { useLanguage } from './LanguageContext.jsx'
import { usePlayerActions, usePlayerState } from './PlayerContext.jsx'
import { apiBaseUrl, apiGet } from './api/client.js'
import { hubUrl, livePosition, sameSongId, shouldResync } from './listening/live.js'
import { usePrefs } from './prefs/PrefsContext.jsx'
import { toast } from './toast.js'

const HEARTBEAT_MS = 15_000
const SEEK_DETECT_SEC = 3
// After we change the player for the host, ignore its state for a moment so our
// own change isn't mistaken for the follower doing something themselves.
const GRACE_MS = 2500

const TEXT = {
  stopped: { hu: (n) => `${n} abbahagyta a zenehallgatást.`, en: (n) => `${n} stopped listening.`, zh: (n) => `${n} 已停止收听。` },
  nothing: { hu: 'Most nem szól semmi, amihez csatlakozhatnál.', en: 'Nothing is playing to join right now.', zh: '现在没有可加入的播放。' },
  offline: { hu: 'Nincs kapcsolat a szerverrel. Próbáld újra.', en: 'Can’t reach the server. Try again.', zh: '无法连接服务器，请重试。' },
}
export const listeningText = (key, language, ...args) => {
  const value = TEXT[key]?.[language] ?? TEXT[key]?.en
  return typeof value === 'function' ? value(...args) : value
}

const ListeningContext = createContext(null)

export function ListeningProvider({ children }) {
  const { user } = useAuth()
  const { catalog } = useCatalog()
  const { language } = useLanguage()
  const { offRecord } = usePrefs()
  const player = usePlayerState()
  const actions = usePlayerActions()

  const [connection, setConnection] = useState(null)
  const [connected, setConnected] = useState(false)
  const [following, setFollowing] = useState(null) // { hostId, name } | null
  // While following, the host decides song changes: no local crossfade, autoplay or auto-next.
  const lockAutoAdvance = actions?.setAutoAdvanceLocked
  useEffect(() => {
    lockAutoAdvance?.(Boolean(following))
    return () => lockAutoAdvance?.(false)
  }, [following, lockAutoAdvance])
  const [listeners, setListeners] = useState(0)

  // Latest values for callbacks registered once on the connection.
  const live = useRef({})
  live.current = { player, actions, songs: catalog.songs, language, following }
  const watchers = useRef(new Map()) // subjectId -> Set<(state, receivedAt) => void>
  const followRef = useRef({ expected: null, graceUntil: 0, last: null, receivedAt: 0, savedSpeed: null })

  // ---- Following: make the local player match the host ----

  const endFollowing = useCallback((notice) => {
    const follow = followRef.current
    if (follow.savedSpeed != null) live.current.actions.setSpeed(follow.savedSpeed)
    followRef.current = { expected: null, graceUntil: 0, last: null, receivedAt: 0, savedSpeed: null }
    setFollowing(null)
    if (notice) toast(notice)
  }, [])

  const applyHostState = useCallback((state, receivedAt = Date.now()) => {
    const { player: p, actions: a, songs } = live.current
    const follow = followRef.current
    follow.last = state
    follow.receivedAt = receivedAt
    if (!state) return
    const song = songs.find((item) => sameSongId(item.id, state.songId))
    if (!song) return

    const target = livePosition(state, receivedAt, Date.now(), Number(song.duration_sec) || 0)
    follow.expected = { songId: song.id, playing: state.playing }
    follow.graceUntil = Date.now() + GRACE_MS

    if (!sameSongId(p.current?.id, song.id)) {
      a.playAt(song, target)
      if (!state.playing) setTimeout(() => { if (live.current.player.playing) live.current.actions.toggle() }, 600)
      return
    }
    if (state.playing !== p.playing) a.toggle()
    if (shouldResync(a.getPosition(), state, receivedAt)) a.seek(target)
  }, [])

  // ---- Connection ----

  useEffect(() => {
    if (!user || !apiBaseUrl) return undefined
    const hub = new HubConnectionBuilder()
      .withUrl(hubUrl(apiBaseUrl), { withCredentials: true })
      .withAutomaticReconnect()
      .configureLogging(LogLevel.Warning)
      .build()

    hub.on('State', (subjectId, state) => {
      const receivedAt = Date.now()
      watchers.current.get(subjectId)?.forEach((callback) => callback(state, receivedAt))
    })
    hub.on('Following', (state) => {
      if (live.current.following) applyHostState(state, Date.now())
    })
    hub.on('Listeners', (count) => setListeners(count))
    hub.on('FollowEnded', (hostId, byHost) => {
      const current = live.current.following
      if (!current || current.hostId !== hostId) return
      endFollowing(byHost ? listeningText('stopped', live.current.language, current.name) : null)
    })

    const resubscribe = async () => {
      for (const subjectId of watchers.current.keys()) {
        const state = await hub.invoke('Watch', subjectId).catch(() => null)
        const receivedAt = Date.now()
        watchers.current.get(subjectId)?.forEach((callback) => callback(state, receivedAt))
      }
      const current = live.current.following
      if (current) {
        const state = await hub.invoke('Join', current.hostId).catch(() => null)
        if (state) applyHostState(state)
        else endFollowing(listeningText('stopped', live.current.language, current.name))
      }
    }
    hub.onreconnecting(() => setConnected(false))
    hub.onreconnected(() => { setConnected(true); void resubscribe() })
    hub.onclose(() => setConnected(false))

    let cancelled = false
    hub.start().then(() => {
      if (cancelled) return
      setConnected(true)
      void resubscribe()
    }).catch(() => {})
    setConnection(hub)

    return () => {
      cancelled = true
      setConnection(null)
      setConnected(false)
      setListeners(0)
      if (hub.state === HubConnectionState.Connected) hub.invoke('Stop').catch(() => {}).finally(() => hub.stop())
      else hub.stop()
    }
  }, [user, applyHostState, endFollowing])

  // ---- Hosting: publish our own playback ----

  const publishRef = useRef({ played: false, lastSentAt: 0, lastPosition: 0, lastSongId: null, lastPlaying: false })
  const sharing = user?.shareListening !== false && !offRecord

  const publish = useCallback((force = false) => {
    const { player: p, actions: a } = live.current
    const pub = publishRef.current
    if (!connection || !connected || !sharing || live.current.following || !pub.played || !p.current) return
    if (p.status === 'loading') return
    const now = Date.now()
    const position = a.getPosition()
    const expectedPosition = pub.lastPosition + (pub.lastPlaying ? (now - pub.lastSentAt) / 1000 : 0)
    const changed = !sameSongId(pub.lastSongId, p.current.id) || pub.lastPlaying !== p.playing
    const seeked = Math.abs(position - expectedPosition) > SEEK_DETECT_SEC
    if (!force && !changed && !seeked && now - pub.lastSentAt < HEARTBEAT_MS) return
    Object.assign(pub, { lastSentAt: now, lastPosition: position, lastSongId: p.current.id, lastPlaying: p.playing })
    connection.invoke('Update', String(p.current.id), position, p.playing).catch(() => {})
  }, [connection, connected, sharing])

  useEffect(() => {
    if (player.playing) publishRef.current.played = true
    publish()
  }, [player.current?.id, player.playing, player.status, publish])

  useEffect(() => {
    const timer = window.setInterval(() => publish(), 1000)
    return () => window.clearInterval(timer)
  }, [publish])

  // Sharing switched off: make sure nothing stays visible.
  useEffect(() => {
    if (!sharing && connection && connected) connection.invoke('Stop').catch(() => {})
  }, [sharing, connection, connected])

  // ---- Following: notice when the follower takes over, and keep in sync ----

  useEffect(() => {
    const follow = followRef.current
    if (!following || !follow.expected || Date.now() < follow.graceUntil) return
    if (player.status === 'loading' || player.status === 'error') return
    const changedSong = player.current && !sameSongId(player.current.id, follow.expected.songId)
    const pausedThemselves = follow.expected.playing && !player.playing
    if (changedSong || pausedThemselves) {
      connection?.invoke('Leave').catch(() => {})
      endFollowing(null)
    }
  }, [following, player.current?.id, player.playing, player.status, connection, endFollowing])

  useEffect(() => {
    if (!following) return undefined
    const timer = window.setInterval(() => {
      const follow = followRef.current
      const { player: p, actions: a } = live.current
      if (!follow.last || !follow.last.playing || !p.playing || Date.now() < follow.graceUntil) return
      if (!sameSongId(p.current?.id, follow.last.songId)) return
      if (shouldResync(a.getPosition(), follow.last, follow.receivedAt)) {
        follow.graceUntil = Date.now() + GRACE_MS
        a.seek(livePosition(follow.last, follow.receivedAt, Date.now(), Number(p.current?.duration_sec) || 0))
      }
    }, 5000)
    return () => window.clearInterval(timer)
  }, [following])

  // ---- Public API ----

  const join = useCallback(async (targetId, name) => {
    if (!connection || !connected) {
      toast(listeningText('offline', live.current.language), 'error')
      return false
    }
    const state = await connection.invoke('Join', Number(targetId)).catch(() => null)
    if (!state) {
      toast(listeningText('nothing', live.current.language), 'error')
      return false
    }
    const follow = followRef.current
    if (follow.savedSpeed == null) follow.savedSpeed = live.current.player.speed
    live.current.actions.setSpeed(1)
    setFollowing({ hostId: state.hostId, name })
    live.current.following = { hostId: state.hostId, name }
    applyHostState(state)
    // Joining someone who follows another person follows the original host instead.
    if (String(state.hostId) !== String(targetId)) {
      apiGet(`profiles/${state.hostId}`)
        .then((profile) => setFollowing((value) => value && value.hostId === state.hostId ? { ...value, name: profile.username } : value))
        .catch(() => {})
    }
    return true
  }, [connection, connected, applyHostState])

  const leave = useCallback(() => {
    connection?.invoke('Leave').catch(() => {})
    endFollowing(null)
  }, [connection, endFollowing])

  /** Subscribes to a profile's live state. Returns an unsubscribe function. */
  const watch = useCallback((subjectId, callback) => {
    const id = Number(subjectId)
    if (!watchers.current.has(id)) watchers.current.set(id, new Set())
    watchers.current.get(id).add(callback)
    if (connection && connected) {
      connection.invoke('Watch', id).then((state) => callback(state, Date.now())).catch(() => {})
    }
    return () => {
      const set = watchers.current.get(id)
      set?.delete(callback)
      if (set && set.size === 0) {
        watchers.current.delete(id)
        if (connection && connection.state === HubConnectionState.Connected) connection.invoke('Unwatch', id).catch(() => {})
      }
    }
  }, [connection, connected])

  const value = useMemo(() => ({ connection, connected, following, listeners, join, leave, watch }),
    [connection, connected, following, listeners, join, leave, watch])
  return <ListeningContext.Provider value={value}>{children}</ListeningContext.Provider>
}

export const useListening = () => useContext(ListeningContext)
