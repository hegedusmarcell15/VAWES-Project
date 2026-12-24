import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { useCatalog } from './CatalogContext.jsx'
import { audioUrlForSong, recordPlay, reportListened } from './api/client.js'
import { notifyRecentChanged } from './recentUtils.js'
import { createAudioEngine } from './player/engine.js'
import { normalizeEq } from './player/eq.js'
import { resumeFrom } from './player/resume.js'
import { pickSimilar, whySimilar } from './player/similar.js'
import { insertNext, nextRound, shuffleQueue, unshuffleQueue, upcomingOf } from './player/queue.js'
import { isHidden } from './prefs/listeningPrefs.js'
import { usePrefs } from './prefs/PrefsContext.jsx'
import { normalizeRemix } from './remix/remix.js'
import { useText } from './text.js'
import { toast } from './toast.js'
import { pushUndo, undoEntry } from './undo.js'

const TEXT = {
  queueReplaced: { hu: 'Új lejátszási sor', en: 'Your queue was replaced', zh: '播放队列已替换' },
  queueCleared: { hu: 'Lejátszási sor törölve', en: 'Queue cleared', zh: '播放队列已清空' },
  undo: { hu: 'Visszavonás', en: 'Undo', zh: '撤销' },
}
// A play counts after this many seconds of listening (or half of a shorter song).
const COUNT_AFTER = 30
const DUCKED = 0.2
const newListen = (songId = null) => ({ songId, seconds: 0, reported: 0, counted: false, playId: null, lastTick: 0 })

const StateCtx = createContext(null)
const ActionsCtx = createContext(null)
const TimeCtx = createContext(null)
export const usePlayerState = () => useContext(StateCtx)
// The clock changes about 4 times a second. It has its own context,
// so only the progress bars redraw and not every page.
export const usePlayerTime = () => useContext(TimeCtx)
export const usePlayerActions = () => useContext(ActionsCtx)

const POSITIONS_KEY = 'vawes-positions'
const RESUME_KEY = 'vawes-resume'

const loadSavedPlayer = (songs) => {
  try {
    const saved = JSON.parse(localStorage.getItem('vawes-player') ?? '{}')
    const resume = readResume()
    return {
      trackId: saved.trackId,
      current: songs.find((song) => song.id === saved.trackId) ?? songs[0],
      elapsed: resume && Number.isFinite(saved.position) && saved.position >= 0 ? saved.position : 0,
      volume: Number.isFinite(saved.volume) ? Math.min(1, Math.max(0, saved.volume)) : 0.8,
      muted: Boolean(saved.muted),
    }
  } catch {
    return { trackId: null, current: songs[0], elapsed: 0, volume: 0.8, muted: false }
  }
}

const sourceFor = audioUrlForSong

// 1.2 playback settings, saved per device like speed and repeat.
const CROSSFADE_KEY = 'vawes-crossfade'
const AUTOPLAY_KEY = 'vawes-autoplay'
const EQ_KEY = 'vawes-eq'
export const CROSSFADE_MAX = 12
const readCrossfade = () => {
  try {
    const value = Number(localStorage.getItem(CROSSFADE_KEY))
    return Number.isFinite(value) ? Math.max(0, Math.min(CROSSFADE_MAX, Math.round(value))) : 0
  } catch {
    return 0
  }
}
const readAutoplay = () => {
  try {
    return localStorage.getItem(AUTOPLAY_KEY) !== '0'
  } catch {
    return true
  }
}
const readEq = () => {
  try {
    return normalizeEq(JSON.parse(localStorage.getItem(EQ_KEY) ?? 'null'))
  } catch {
    return normalizeEq(null)
  }
}
const writeSetting = (key, value) => {
  try {
    localStorage.setItem(key, value)
  } catch {
    // The setting still applies for this session.
  }
}

const SPEEDS = [0.75, 1, 1.25, 1.5]

const readSpeed = () => {
  try {
    const saved = Number(localStorage.getItem('vawes-speed'))
    return SPEEDS.includes(saved) ? saved : 1
  } catch {
    return 1
  }
}

const readRecent = () => {
  try {
    const saved = JSON.parse(localStorage.getItem('vawes-recent-tracks') ?? '[]')
    return Array.isArray(saved)
      ? saved.filter((id) => typeof id === 'string' || typeof id === 'number').slice(0, 12)
      : []
  } catch {
    return []
  }
}

const readRepeat = () => {
  try {
    const saved = localStorage.getItem('vawes-repeat')
    return ['off', 'all', 'one'].includes(saved) ? saved : 'off'
  } catch {
    return 'off'
  }
}

const readShuffle = () => {
  try {
    return localStorage.getItem('vawes-shuffle') === '1'
  } catch {
    return false
  }
}

const readPositions = () => {
  try {
    const saved = JSON.parse(localStorage.getItem(POSITIONS_KEY) ?? '{}')
    return saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {}
  } catch {
    return {}
  }
}

const writePositions = (positions) => {
  try {
    localStorage.setItem(POSITIONS_KEY, JSON.stringify(positions))
  } catch {
    // Playback history is a convenience, not a requirement.
  }
}

const readResume = () => {
  try {
    return localStorage.getItem(RESUME_KEY) !== '0'
  } catch {
    return true
  }
}

const sameId = (a, b) => String(a?.id) === String(b?.id)

export function PlayerProvider({ children }) {
  const { catalog } = useCatalog()
  const songs = catalog.songs
  const { prefs, offRecord } = usePrefs()
  const say = useText(TEXT)
  const [saved] = useState(() => loadSavedPlayer(songs))
  const [currentId, setCurrentId] = useState(saved.trackId ?? saved.current?.id ?? null)
  // Derive the active song from the catalog so an async catalog load can never
  // leave the player holding an undefined song.
  const current = songs.find((song) => song.id === currentId) ?? songs[0] ?? null
  // Pin the fallback song once it is shown: music released while the page is open
  // goes to the top of the list and must not swap out the song in the player.
  useEffect(() => {
    if (current && current.id !== currentId) setCurrentId(current.id)
  }, [current, currentId])
  const [playing, setPlaying] = useState(false)
  const [elapsed, setElapsed] = useState(saved.elapsed)
  const [duration, setDuration] = useState(saved.current?.duration_sec ?? 0)
  const [volume, setVolume] = useState(saved.volume)
  const [muted, setMuted] = useState(saved.muted)
  const [status, setStatus] = useState('idle')
  const [shuffle, setShuffle] = useState(readShuffle)
  const [repeat, setRepeat] = useState(readRepeat)
  const [speed, setSpeedState] = useState(readSpeed)
  const [sleepMinutes, setSleepMinutes] = useState(0)
  const [sleepEndsAt, setSleepEndsAt] = useState(null)
  const [sleepRemaining, setSleepRemaining] = useState(0)
  const [recent, setRecent] = useState(readRecent)
  const [queue, setQueueState] = useState(() => songs)
  const [resume, setResumeState] = useState(readResume)
  const [crossfade, setCrossfadeState] = useState(readCrossfade)
  const [autoplay, setAutoplayState] = useState(readAutoplay)
  const [eq, setEqState] = useState(readEq)
  const engineRef = useRef(null)
  const crossfadeRef = useRef(crossfade)
  const autoplayRef = useRef(autoplay)
  // Set while following someone in Listen along: the host decides song changes.
  const lockedRef = useRef(false)
  const blendingFromRef = useRef(null)
  const playlistsRef = useRef(catalog.playlists)
  const recentRef = useRef([])
  const audioRef = useRef(null)
  const pendingSeekRef = useRef(saved.elapsed)
  // The same time as a ref, for buttons and shortcuts that only need it when they are used.
  const elapsedRef = useRef(saved.elapsed)
  elapsedRef.current = elapsed
  const requestIdRef = useRef(0)
  const historyRef = useRef([])
  const queueRef = useRef(songs)
  const currentRef = useRef(current)
  const repeatRef = useRef(repeat)
  const speedRef = useRef(speed)
  const volumeRef = useRef(volume)
  const mutedRef = useRef(muted)
  const durationRef = useRef(duration)
  const resumeRef = useRef(resume)
  const positionsRef = useRef(readPositions())
  const lastPositionWriteRef = useRef(0)
  const stepRef = useRef(null)
  const listenRef = useRef(newListen()) // How long the current song has really been heard.
  const lastPositionRef = useRef(0)
  const shuffleRef = useRef(shuffle)
  const orderRef = useRef(null) // The normal order, while shuffle is on.
  const customQueueRef = useRef(false) // You changed this queue yourself, so losing it matters.
  const prefsRef = useRef(prefs)
  const offRecordRef = useRef(offRecord)
  const [ducked, setDucked] = useState(false)
  const duckedRef = useRef(false)
  const [remix, setRemixState] = useState(null)
  const remixRef = useRef(null)
  const [reasons, setReasons] = useState({}) // songId -> why autoplay picked it
  prefsRef.current = prefs
  offRecordRef.current = offRecord
  duckedRef.current = ducked
  const sleepEndsAtRef = useRef(null)
  sleepEndsAtRef.current = sleepEndsAt
  currentRef.current = current
  repeatRef.current = repeat
  speedRef.current = speed
  volumeRef.current = volume
  mutedRef.current = muted
  durationRef.current = duration
  resumeRef.current = resume
  crossfadeRef.current = crossfade
  autoplayRef.current = autoplay
  playlistsRef.current = catalog.playlists
  recentRef.current = recent

  const setQueue = useCallback((next) => {
    queueRef.current = next
    setQueueState(next)
  }, [])
  // Lower than 1 while somebody talks (auto quiet, desktop app only).
  const quietRef = useRef({ level: 1, timer: 0 })
  const loudness = () => volumeRef.current * (duckedRef.current ? DUCKED : 1) * quietRef.current.level
  const trimOf = (song) => (lockedRef.current ? null : prefsRef.current.trims[String(song?.id)]) ?? { start: 0, end: 0 }

  // Speed and pitch of one deck: from the remix, or else the normal speed setting.
  const applyRate = useCallback((audio) => {
    if (!audio) return
    const rate = remixRef.current?.speed ?? speedRef.current
    audio.preservesPitch = !remixRef.current?.pitch
    audio.defaultPlaybackRate = rate
    audio.playbackRate = rate
  }, [])

  const setRemix = useCallback((value) => {
    remixRef.current = lockedRef.current ? null : normalizeRemix(value)
    setRemixState(remixRef.current)
    applyRate(audioRef.current)
    engineRef.current?.setRemix(remixRef.current)
  }, [applyRate])

  // ---- Counting plays ----

  const reportListen = useCallback((listen) => {
    const seconds = Math.round(listen.seconds - listen.reported)
    if (!listen.playId || seconds < 1) return
    listen.reported += seconds
    reportListened(listen.playId, seconds).catch(() => {})
  }, [])

  const finishListen = useCallback(() => {
    const listen = listenRef.current
    listenRef.current = newListen()
    listen.finished = true
    reportListen(listen)
  }, [reportListen])

  /** Runs about 4 times a second while music plays. */
  const countListening = useCallback(() => {
    const song = currentRef.current
    if (!song || offRecordRef.current) {
      if (listenRef.current.songId != null) finishListen()
      return
    }
    if (listenRef.current.songId !== song.id) {
      finishListen()
      listenRef.current = newListen(song.id)
    }
    const listen = listenRef.current
    const now = Date.now()
    const gap = now - listen.lastTick
    if (gap > 0 && gap < 5000) listen.seconds += gap / 1000
    listen.lastTick = now
    if (listen.playId && listen.seconds - listen.reported >= 60) reportListen(listen)
    if (listen.counted || listen.seconds < Math.min(COUNT_AFTER, (durationRef.current || 60) / 2)) return

    listen.counted = true
    setRecent((previous) => {
      const next = [song.id, ...previous.filter((id) => String(id) !== String(song.id))].slice(0, 12)
      writeSetting('vawes-recent-tracks', JSON.stringify(next))
      return next
    })
    recordPlay(song.id).then((result) => {
      listen.playId = result?.playId ?? null
      if (listen.finished) reportListen(listen)
      notifyRecentChanged()
    }).catch(() => {}) // Counting is a convenience, never break playback because of it.
  }, [finishListen, reportListen])

  const rememberPosition = useCallback((songId, position, durationValue) => {
    if (songId == null) return
    const key = String(songId)
    const value = resumeFrom(position, durationValue, crossfadeRef.current)
    const positions = positionsRef.current
    if (!value) {
      if (positions[key] === undefined) return
      delete positions[key]
      writePositions(positions)
      return
    }
    positions[key] = Math.round(value)
    writePositions(positions)
  }, [])

  const savedPositionFor = useCallback((song) => {
    if (!song || !resumeRef.current) return 0
    return resumeFrom(positionsRef.current[String(song.id)], song.duration_sec, crossfadeRef.current)
  }, [])

  const startAudio = useCallback((song, position = 0, { blend = false, exact = false } = {}) => {
    if (!position && !exact) position = trimOf(song).start
    if (remixRef.current?.songId && remixRef.current.songId !== String(song?.id)) setRemix(null)
    const engine = engineRef.current
    engine?.wake()
    const outgoing = audioRef.current
    const blendSeconds = crossfadeRef.current
    // Crossfade: the next song starts on the other deck while this one fades out underneath.
    const blending = Boolean(blend && engine?.canBlend && outgoing && !outgoing.paused && blendSeconds > 0)
    const audio = blending ? engine.other(outgoing) : outgoing
    if (blending) audioRef.current = audio
    else blendingFromRef.current = null
    const requestId = ++requestIdRef.current
    const previous = currentRef.current
    if (previous && previous.id !== song?.id) {
      // A crossfade means the outgoing song is finishing, so forget its spot instead of saving its last seconds.
      rememberPosition(previous.id, blending ? 0 : outgoing?.currentTime ?? 0, outgoing?.duration ?? previous.duration_sec)
    }
    pendingSeekRef.current = Math.max(0, position)
    lastPositionRef.current = pendingSeekRef.current
    setCurrentId(song?.id ?? null)
    setElapsed(Math.max(0, position))
    setDuration(song?.duration_sec ?? 0)
    setStatus('loading')
    setPlaying(false)

    if (blending) {
      engine.ramp(outgoing, 1, 0, blendSeconds, () => outgoing.pause())
    } else if (engine && audio) {
      // Hard cut: silence anything still fading on the other deck.
      const other = engine.other(audio)
      engine.cancelFade(other)
      other.pause()
      engine.setLevel(other, 0)
    }
    if (!blending) audio?.pause()
    const source = sourceFor(song)
    if (!source) {
      setStatus('unavailable')
      return
    }
    if (!audio) return

    audio.volume = loudness()
    audio.muted = mutedRef.current
    audio.src = source
    audio.load()
    applyRate(audio)
    if (blending) engine.ramp(audio, 0, 1, blendSeconds)
    else engine?.setLevel(audio, 1)
    audio.play().then(() => {
      engine?.wake()
      if (requestId === requestIdRef.current) {
        setPlaying(true)
        setStatus('ready')
      }
    }).catch((error) => {
      if (requestId !== requestIdRef.current || error?.name === 'AbortError') return
      setPlaying(false)
      setStatus('error')
    })
  }, [applyRate, rememberPosition, setRemix])

  // ---- Undo for the queue ----

  const takeSnapshot = () => ({
    queue: queueRef.current,
    order: orderRef.current,
    history: [...historyRef.current],
    song: currentRef.current,
    position: elapsedRef.current,
    custom: customQueueRef.current,
  })
  /** Call before changing the queue. `message` also shows a note with an Undo button. */
  const rememberQueue = useCallback((message = '') => {
    if (lockedRef.current) return
    const before = takeSnapshot()
    const entry = pushUndo({
      undo: () => {
        orderRef.current = before.order
        shuffleRef.current = Boolean(before.order)
        setShuffle(shuffleRef.current)
        historyRef.current = before.history
        customQueueRef.current = before.custom
        setQueue(before.queue)
        if (before.song && !sameId(before.song, currentRef.current)) startAudio(before.song, before.position)
      },
    })
    if (message) toast(message, 'info', { label: say('undo'), run: () => undoEntry(entry) })
  }, [say, setQueue, startAudio])

  /** Starts `target` with `list` as the new queue. */
  const startQueue = useCallback((list, target) => {
    rememberQueue(customQueueRef.current ? say('queueReplaced') : '')
    customQueueRef.current = false
    historyRef.current = []
    const allowed = list.filter((song) => sameId(song, target) || !isHidden(song, prefsRef.current))
    if (!allowed.some((song) => sameId(song, target))) allowed.unshift(target)
    orderRef.current = shuffleRef.current ? allowed : null
    setQueue(shuffleRef.current ? shuffleQueue(target, allowed) : allowed)
    startAudio(target, savedPositionFor(target))
  }, [rememberQueue, savedPositionFor, say, setQueue, startAudio])

  const play = useCallback((song, nextQueue = songs) => {
    const target = song ?? current
    if (target) startQueue(nextQueue, target)
  }, [current, songs, startQueue])

  /** Plays a whole list. With shuffle on it starts anywhere in it. */
  const playQueue = useCallback((nextQueue) => {
    const allowed = nextQueue.filter((song) => !isHidden(song, prefsRef.current))
    const list = allowed.length ? allowed : nextQueue
    if (!list.length) return
    startQueue(list, list[shuffleRef.current ? Math.floor(Math.random() * list.length) : 0])
  }, [startQueue])

  /** Continues exactly what another device was playing. */
  const takeOver = useCallback(({ song, position = 0, queue: nextQueue = [] }) => {
    if (!song) return
    rememberQueue()
    customQueueRef.current = false
    historyRef.current = []
    const list = nextQueue.some((item) => sameId(item, song)) ? nextQueue : [song, ...nextQueue]
    orderRef.current = shuffleRef.current ? list : null
    setQueue(list)
    startAudio(song, Math.max(0, Number(position) || 0), { exact: true })
  }, [rememberQueue, setQueue, startAudio])
  const getSnapshot = useCallback(() => ({
    song: currentRef.current, position: elapsedRef.current, queue: queueRef.current,
  }), [])

  /** Plays one song from an exact position with nothing queued after it (used by Listen along). */
  const playAt = useCallback((song, position = 0) => {
    if (!song) return
    historyRef.current = []
    setQueue([song])
    orderRef.current = null
    startAudio(song, Math.max(0, Number(position) || 0), { exact: true })
  }, [setQueue, startAudio])

  const currentQueue = () => (queueRef.current.length ? queueRef.current : currentRef.current ? [currentRef.current] : [])

  /** Puts songs right after the current one, also with shuffle on. */
  const playManyNext = useCallback((list) => {
    if (!list.length) return
    rememberQueue()
    customQueueRef.current = true
    setQueue(insertNext(currentQueue(), currentRef.current, list))
  }, [rememberQueue, setQueue])
  const playNext = useCallback((song) => {
    if (!song) return false
    playManyNext([song])
    return true
  }, [playManyNext])

  /** Adds songs to the end. Returns how many were new. */
  const addManyToQueue = useCallback((list) => {
    const base = currentQueue()
    const fresh = list.filter((song) => !base.some((item) => sameId(item, song)))
    if (!fresh.length) return 0
    rememberQueue()
    customQueueRef.current = true
    setQueue([...base, ...fresh])
    return fresh.length
  }, [rememberQueue, setQueue])
  const addToQueue = useCallback((song) => Boolean(song) && addManyToQueue([song]) > 0, [addManyToQueue])

  const removeFromQueue = useCallback((songId) => {
    if (currentRef.current && String(currentRef.current.id) === String(songId)) return false
    rememberQueue()
    customQueueRef.current = true
    setQueue(queueRef.current.filter((item) => String(item.id) !== String(songId)))
    return true
  }, [rememberQueue, setQueue])

  /** Replaces everything after the current song. */
  const setUpcoming = useCallback((list) => {
    rememberQueue()
    customQueueRef.current = true
    const base = queueRef.current
    const played = base.slice(0, base.length - upcomingOf(base, currentRef.current).length)
    setQueue([...played, ...list.filter((song) => !played.some((item) => sameId(item, song)))])
  }, [rememberQueue, setQueue])

  const clearUpcoming = useCallback(() => {
    rememberQueue(say('queueCleared'))
    customQueueRef.current = false
    setQueue(currentRef.current ? [currentRef.current] : [])
  }, [rememberQueue, say, setQueue])

  const shuffleUpcoming = useCallback(() => {
    const active = currentRef.current
    const base = queueRef.current
    if (!active || upcomingOf(base, active).length < 2) return
    rememberQueue()
    const at = base.findIndex((item) => sameId(item, active))
    setQueue([...base.slice(0, at), ...shuffleQueue(active, base.slice(at))])
  }, [rememberQueue, setQueue])

  const toggleShuffle = useCallback(() => {
    const on = !shuffleRef.current
    shuffleRef.current = on
    setShuffle(on)
    const active = currentRef.current
    const base = queueRef.current
    if (on) {
      orderRef.current = base
      setQueue(shuffleQueue(active, base, historyRef.current))
    } else if (orderRef.current) {
      setQueue(unshuffleQueue(active, orderRef.current, base))
      orderRef.current = null
    }
  }, [setQueue])

  // Drag-and-drop reordering of the upcoming queue.
  const reorderQueue = useCallback((fromIndex, toIndex) => {
    if (fromIndex === toIndex) return
    const active = currentRef.current
    const base = queueRef.current
    const activeIndex = base.findIndex((song) => active && sameId(song, active))
    // Only reorder upcoming songs (everything after the current track).
    const upcomingStart = activeIndex >= 0 ? activeIndex + 1 : 0
    const upcoming = base.slice(upcomingStart)
    const relativeFrom = fromIndex - upcomingStart
    const relativeTo = toIndex - upcomingStart
    if (relativeFrom < 0 || relativeTo < 0 || relativeFrom >= upcoming.length || relativeTo >= upcoming.length) return
    const next = [...upcoming]
    const [moved] = next.splice(relativeFrom, 1)
    next.splice(relativeTo, 0, moved)
    rememberQueue()
    customQueueRef.current = true
    setQueue([...base.slice(0, upcomingStart), ...next])
  }, [rememberQueue, setQueue])

  const jumpTo = useCallback((song) => {
    if (!song) return
    if (currentRef.current && !sameId(currentRef.current, song)) historyRef.current.push(currentRef.current.id)
    startAudio(song, savedPositionFor(song))
  }, [savedPositionFor, startAudio])

  const toggle = useCallback(() => {
    const audio = audioRef.current
    engineRef.current?.wake()
    if (playing) {
      audio?.pause()
      setPlaying(false)
      return
    }
    if (!sourceFor(current)) {
      setStatus('unavailable')
      return
    }
    if (!audio) return
    if (audio.src && audio.src === new URL(sourceFor(current), window.location.href).href && status === 'ready') {
      audio.play().then(() => setPlaying(true)).catch(() => {
        setPlaying(false)
        setStatus('error')
      })
      return
    }
    startAudio(current, elapsedRef.current)
  }, [current, playing, startAudio, status])

  const seek = useCallback((value) => {
    const position = Math.max(0, Math.min(duration, Number(value) || 0))
    if (audioRef.current && Number.isFinite(audioRef.current.duration)) {
      audioRef.current.currentTime = position
    }
    pendingSeekRef.current = position
    setElapsed(position)
  }, [duration])

  // Precise playback clock for per-frame visualisation (lyrics karaoke).
  // Read directly from the audio element instead of the ~4 Hz timeupdate.
  const getPosition = useCallback(() => {
    const audio = audioRef.current
    return audio && Number.isFinite(audio.currentTime) ? audio.currentTime : 0
  }, [])

  const step = useCallback((direction, options = {}) => {
    const activeQueue = queueRef.current.length ? queueRef.current : songs
    if (!current || activeQueue.length === 0) return
    const index = activeQueue.findIndex((song) => song.id === current.id)
    if (direction < 0 && historyRef.current.length) {
      const previousId = historyRef.current.pop()
      const previousSong = activeQueue.find((song) => song.id === previousId)
      if (previousSong) {
        startAudio(previousSong, 0)
        return
      }
    }
    // With shuffle on the queue itself is shuffled, so "next" is always simply the next song in it.
    let nextIndex = index + direction
    while (activeQueue[nextIndex] && isHidden(activeQueue[nextIndex], prefsRef.current)) nextIndex += direction
    if (nextIndex < 0 || nextIndex >= activeQueue.length) {
      // Autoplay: the queue ran out, so keep going with similar songs instead of stopping.
      if (direction > 0 && repeat !== 'all' && autoplayRef.current && !lockedRef.current) {
        const exclude = [...activeQueue.map((song) => song.id), ...recentRef.current]
        const allowed = songs.filter((song) => !isHidden(song, prefsRef.current))
        const picks = pickSimilar(current, allowed, playlistsRef.current, { exclude, less: prefsRef.current.lessArtists, limit: 10 })
        if (picks.length) {
          setReasons((known) => ({
            ...known,
            ...Object.fromEntries(picks.map((song) => [String(song.id), whySimilar(current, song, playlistsRef.current)])),
          }))
          setQueue([...activeQueue, ...picks])
          historyRef.current.push(current.id)
          startAudio(picks[0], 0, options)
          return
        }
      }
      if (repeat !== 'all') {
        if (direction > 0) {
          audioRef.current?.pause()
          setPlaying(false)
        }
        return
      }
      if (shuffleRef.current && direction > 0) {
        const round = nextRound(current, activeQueue)
        setQueue(round)
        historyRef.current = [current.id]
        startAudio(round[0], 0, options)
        return
      }
      nextIndex = (nextIndex + activeQueue.length) % activeQueue.length
    }
    if (direction > 0) historyRef.current.push(current.id)
    startAudio(activeQueue[nextIndex], 0, options)
  }, [current, repeat, setQueue, songs, startAudio])
  stepRef.current = step

  const next = useCallback(() => step(1), [step])
  const prev = useCallback(() => {
    const { start } = trimOf(currentRef.current)
    if (elapsedRef.current > start + 3) {
      seek(start)
      return
    }
    step(-1)
  }, [seek, step])

  const changeVolume = useCallback((value) => {
    const nextVolume = Math.min(1, Math.max(0, Number(value)))
    setVolume(nextVolume)
    volumeRef.current = nextVolume
    duckedRef.current = false
    setDucked(false)
    if (nextVolume > 0) setMuted(false)
    if (audioRef.current) {
      audioRef.current.volume = loudness()
      audioRef.current.muted = nextVolume === 0
    }
  }, [])

  const toggleMute = useCallback(() => {
    setMuted((wasMuted) => {
      const nextMuted = !wasMuted
      if (audioRef.current) audioRef.current.muted = nextMuted
      return nextMuted
    })
  }, [])

  const cycleRepeat = useCallback(() => {
    setRepeat((value) => value === 'off' ? 'all' : value === 'all' ? 'one' : 'off')
  }, [])

  const setSpeed = useCallback((value) => {
    const next = SPEEDS.includes(Number(value)) ? Number(value) : 1
    setSpeedState(next)
    speedRef.current = next
    applyRate(audioRef.current)
    try {
      localStorage.setItem('vawes-speed', String(next))
    } catch {
      // Playback speed still applies for this session.
    }
  }, [applyRate])

  const setResume = useCallback((value) => {
    const next = Boolean(value)
    setResumeState(next)
    resumeRef.current = next
    try {
      localStorage.setItem(RESUME_KEY, next ? '1' : '0')
    } catch {
      // Resume still applies for this session.
    }
  }, [])

  const setSleepTimer = useCallback((minutes) => {
    const next = Number(minutes)
    if (!next || next < 0) {
      setSleepMinutes(0)
      setSleepEndsAt(null)
      setSleepRemaining(0)
      if (audioRef.current) audioRef.current.volume = loudness()
      return
    }
    setSleepMinutes(next)
    setSleepEndsAt(Date.now() + next * 60000)
    setSleepRemaining(next * 60000)
  }, [])

  const clearRecent = useCallback(() => {
    setRecent([])
    try {
      localStorage.removeItem('vawes-recent-tracks')
    } catch {
      // Listening history is a convenience, not a requirement.
    }
  }, [])

  useEffect(() => {
    const engine = createAudioEngine()
    engineRef.current = engine
    engine.setEq(readEq())
    const [audio] = engine.decks
    engine.decks.forEach((deck) => {
      deck.volume = loudness()
      deck.muted = mutedRef.current
      deck.defaultPlaybackRate = speedRef.current
      deck.playbackRate = speedRef.current
    })
    audioRef.current = audio

    // Both decks report events, but only the active one (audioRef) drives the player;
    // the other is either idle or fading out under a crossfade.
    const isActive = (deck) => deck === audioRef.current
    const handlersFor = (deck) => {
      const onTimeUpdate = () => {
        if (!isActive(deck)) return
        const position = Number.isFinite(deck.currentTime) ? deck.currentTime : 0
        setElapsed(position)
        countListening()
        const before = lastPositionRef.current
        lastPositionRef.current = position
        const { end } = trimOf(currentRef.current)
        // You cut the end off this song: stop there. Jumping past it by hand is still allowed.
        if (end && before < end && position >= end && position - before < 3) {
          onEnded()
          return
        }
        const now = Date.now()
        if (now - lastPositionWriteRef.current > 4000) {
          lastPositionWriteRef.current = now
          rememberPosition(currentRef.current?.id, position, deck.duration)
        }
        // Crossfade: with N seconds left, start the next song so the two blend.
        const blendSeconds = crossfadeRef.current
        const total = end && position < end ? end : deck.duration
        const songId = currentRef.current?.id
        if (blendSeconds > 0 && !lockedRef.current && repeatRef.current !== 'one' && !deck.paused
          && Number.isFinite(total) && total > blendSeconds * 2 && total - position <= blendSeconds
          && blendingFromRef.current !== songId) {
          blendingFromRef.current = songId
          stepRef.current?.(1, { blend: true })
        }
      }
      const onMetadata = () => {
        if (!isActive(deck)) return
        if (Number.isFinite(deck.duration)) setDuration(deck.duration)
        if (pendingSeekRef.current > 0) {
          deck.currentTime = Math.min(pendingSeekRef.current, Number.isFinite(deck.duration) ? deck.duration : pendingSeekRef.current)
          pendingSeekRef.current = 0
        }
        setStatus('ready')
      }
      const onError = () => {
        if (!isActive(deck)) return
        setPlaying(false)
        setStatus('error')
      }
      const onEnded = () => {
        if (!isActive(deck)) return
        rememberPosition(currentRef.current?.id, 0, 0)
        finishListen()
        // Following someone: wait for the host's next song instead of moving on locally.
        if (lockedRef.current) return
        if (repeatRef.current === 'one') {
          deck.currentTime = trimOf(currentRef.current).start
          deck.play().catch(() => {
            setPlaying(false)
            setStatus('error')
          })
        } else {
          stepRef.current?.(1)
        }
      }
      const onPause = () => { if (isActive(deck)) listenRef.current.lastTick = 0 }
      return { timeupdate: onTimeUpdate, pause: onPause, loadedmetadata: onMetadata, error: onError, ended: onEnded }
    }
    const bound = engine.decks.map((deck) => {
      const handlers = handlersFor(deck)
      Object.entries(handlers).forEach(([name, handler]) => deck.addEventListener(name, handler))
      return [deck, handlers]
    })
    const onPageHide = () => {
      const active = audioRef.current
      rememberPosition(currentRef.current?.id, active?.currentTime, active?.duration)
      finishListen()
    }
    window.addEventListener('pagehide', onPageHide)

    const savedSource = sourceFor(current)
    if (savedSource) {
      audio.src = savedSource
      audio.load()
    }

    return () => {
      bound.forEach(([deck, handlers]) => {
        deck.pause()
        Object.entries(handlers).forEach(([name, handler]) => deck.removeEventListener(name, handler))
      })
      window.removeEventListener('pagehide', onPageHide)
      audioRef.current = null
      engineRef.current = null
    }
  }, [countListening, finishListen, rememberPosition])

  useEffect(() => {
    if (audioRef.current) {
      if (!sleepEndsAtRef.current) audioRef.current.volume = loudness()
      audioRef.current.muted = muted
    }
    try {
      localStorage.setItem('vawes-player', JSON.stringify({
        trackId: current?.id,
        position: elapsed,
        volume,
        muted,
      }))
    } catch {
      // Storage can be unavailable in private browsing; playback should continue.
    }
  }, [current, ducked, elapsed, muted, volume])

  useEffect(() => {
    applyRate(audioRef.current)
    try {
      localStorage.setItem('vawes-speed', String(speed))
    } catch {
      // Playback speed still applies for this session.
    }
  }, [applyRate, speed])

  useEffect(() => {
    try {
      localStorage.setItem('vawes-shuffle', shuffle ? '1' : '0')
    } catch {
      // Shuffle still applies for this session.
    }
  }, [shuffle])

  useEffect(() => {
    try {
      localStorage.setItem('vawes-repeat', repeat)
    } catch {
      // Repeat still applies for this session.
    }
  }, [repeat])

  useEffect(() => {
    if (!sleepEndsAt) {
      setSleepRemaining(0)
      if (audioRef.current) audioRef.current.volume = loudness()
      return undefined
    }
    const tick = () => {
      const remaining = Math.max(0, sleepEndsAt - Date.now())
      setSleepRemaining(remaining)
      if (remaining <= 0) {
        setSleepEndsAt(null)
        setSleepMinutes(0)
        if (audioRef.current) {
          audioRef.current.pause()
          audioRef.current.volume = loudness()
        }
        setPlaying(false)
        return
      }
      if (audioRef.current) {
        const fadeWindow = 15000
        const target = remaining < fadeWindow
          ? Math.max(0, (remaining / fadeWindow) * loudness())
          : loudness()
        if (Math.abs(audioRef.current.volume - target) > 0.005) audioRef.current.volume = target
      }
    }
    tick()
    const timer = window.setInterval(tick, 250)
    return () => window.clearInterval(timer)
  }, [sleepEndsAt])

  // You blocked something: take it out of the queue, and move on if it is playing right now.
  const lastPrefsRef = useRef(prefs)
  useEffect(() => {
    const before = lastPrefsRef.current
    lastPrefsRef.current = prefs
    const active = currentRef.current
    const allowed = queueRef.current.filter((song) => sameId(song, active) || !isHidden(song, prefs))
    if (allowed.length !== queueRef.current.length) setQueue(allowed)
    if (playing && isHidden(active, prefs) && !isHidden(active, before)) stepRef.current?.(1)
  }, [playing, prefs, setQueue])

  // Keep the play queue usable even when the catalog arrives after the player.
  useEffect(() => {
    if (!songs.length) return
    if (!queueRef.current.length) {
      const allowed = songs.filter((song) => sameId(song, current) || !isHidden(song, prefsRef.current))
      orderRef.current = shuffleRef.current ? allowed : null
      setQueue(shuffleRef.current ? shuffleQueue(current, allowed) : allowed)
      return
    }
    if (current && !queueRef.current.some((song) => sameId(song, current))) {
      setQueue([...queueRef.current, current])
    }
  }, [current, setQueue, songs])

  useEffect(() => {
    const onKeyDown = (event) => {
      const target = event.target
      const isTyping = target instanceof HTMLElement && (
        target.isContentEditable ||
        ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)
      )
      if (isTyping) return
      // Let a focused button keep its native Space/Enter activation.
      const isButton = target instanceof HTMLElement && target.tagName === 'BUTTON'
      if (isButton && (event.code === 'Space' || event.key === 'Enter')) return
      if (event.metaKey || event.ctrlKey || event.altKey) return
      const key = event.key
      if (event.code === 'Space') {
        event.preventDefault()
        toggle()
      } else if (key === 'ArrowLeft') {
        event.preventDefault()
        seek(elapsedRef.current - (event.shiftKey ? 30 : 5))
      } else if (key === 'ArrowRight') {
        event.preventDefault()
        seek(elapsedRef.current + (event.shiftKey ? 30 : 5))
      } else if (key === 'ArrowUp') {
        event.preventDefault()
        changeVolume(volumeRef.current + 0.05)
      } else if (key === 'ArrowDown') {
        event.preventDefault()
        changeVolume(volumeRef.current - 0.05)
      } else if ((key === 'm' || key === 'M') && !event.repeat) {
        toggleMute()
      } else if ((key === 's' || key === 'S') && !event.repeat) {
        toggleShuffle()
      } else if ((key === 'd' || key === 'D') && !event.repeat) {
        setDucked((value) => !value)
      } else if ((key === 'r' || key === 'R') && !event.repeat) {
        cycleRepeat()
      } else if ((key === 'n' || key === 'N') && !event.repeat) {
        next()
      } else if ((key === 'p' || key === 'P') && !event.repeat) {
        prev()
      } else if ((key === 'q' || key === 'Q') && !event.repeat) {
        window.dispatchEvent(new CustomEvent('vawes-open-queue'))
      } else if ((key === 'f' || key === 'F') && !event.repeat) {
        window.dispatchEvent(new CustomEvent('vawes-toggle-favorite'))
      } else if (/^[0-9]$/.test(key) && !event.repeat) {
        event.preventDefault()
        seek((durationRef.current || currentRef.current?.duration_sec || 0) * (Number(key) / 10))
      } else if (key === '/') {
        event.preventDefault()
        window.dispatchEvent(new CustomEvent('vawes-focus-search'))
      } else if (key === '?') {
        event.preventDefault()
        window.dispatchEvent(new CustomEvent('vawes-shortcuts'))
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [changeVolume, cycleRepeat, next, prev, seek, toggle, toggleMute, toggleShuffle])

  useEffect(() => {
    if (!current || !('mediaSession' in navigator)) return
    const mediaSession = navigator.mediaSession
    if (typeof MediaMetadata !== 'undefined') {
      mediaSession.metadata = new MediaMetadata({
        title: current.title,
        artist: current.artist,
        album: current.album,
        artwork: current.cover_url ? [{ src: current.cover_url, sizes: '512x512', type: 'image/jpeg' }] : [],
      })
    }
    const handlers = {
      play: () => toggle(),
      pause: () => {
        audioRef.current?.pause()
        setPlaying(false)
      },
      previoustrack: () => prev(),
      nexttrack: () => next(),
      seekbackward: (event) => seek(elapsedRef.current - (event.seekOffset ?? 10)),
      seekforward: (event) => seek(elapsedRef.current + (event.seekOffset ?? 10)),
      seekto: (event) => {
        if (Number.isFinite(event.seekTime)) seek(event.seekTime)
      },
    }
    Object.entries(handlers).forEach(([action, handler]) => {
      try {
        mediaSession.setActionHandler(action, handler)
      } catch {
        // Ignore unsupported Media Session actions.
      }
    })
    return () => {
      Object.keys(handlers).forEach((action) => {
        try {
          mediaSession.setActionHandler(action, null)
        } catch {
          // Ignore unsupported Media Session actions.
        }
      })
    }
  }, [current, next, prev, seek, toggle])

  // The progress bar on the phone's lock screen.
  useEffect(() => {
    const mediaSession = navigator.mediaSession
    if (!(duration > 0) || typeof mediaSession?.setPositionState !== 'function') return
    try {
      mediaSession.setPositionState({ duration, playbackRate: remix?.speed ?? speed, position: Math.min(elapsed, duration) })
    } catch {
      // Some browsers reject position state until metadata is available.
    }
  }, [current, duration, elapsed, remix, speed])

  const setCrossfade = useCallback((value) => {
    const next = Math.max(0, Math.min(CROSSFADE_MAX, Math.round(Number(value) || 0)))
    setCrossfadeState(next)
    crossfadeRef.current = next
    writeSetting(CROSSFADE_KEY, String(next))
  }, [])
  const setAutoplay = useCallback((value) => {
    const next = Boolean(value)
    setAutoplayState(next)
    autoplayRef.current = next
    writeSetting(AUTOPLAY_KEY, next ? '1' : '0')
  }, [])
  const setEq = useCallback((value) => {
    setEqState((previous) => normalizeEq({ ...previous, ...value }))
  }, [])
  useEffect(() => {
    engineRef.current?.setEq(eq)
    writeSetting(EQ_KEY, JSON.stringify(eq))
  }, [eq])
  /** Listen along: while following, song changes come from the host only. */
  const setAutoAdvanceLocked = useCallback((value) => {
    lockedRef.current = Boolean(value)
    if (value) setRemix(null)
  }, [setRemix])
  const toggleDuck = useCallback(() => setDucked((value) => !value), [])
  /** Moves the music softly to this part of its volume: down fast, back up slowly. */
  const setQuiet = useCallback((target) => {
    const quiet = quietRef.current
    window.clearInterval(quiet.timer)
    const step = target < quiet.level ? 0.12 : 0.04
    quiet.timer = window.setInterval(() => {
      const left = target - quiet.level
      quiet.level = Math.abs(left) <= step ? target : quiet.level + Math.sign(left) * step
      if (audioRef.current) audioRef.current.volume = loudness()
      if (quiet.level === target) window.clearInterval(quiet.timer)
    }, 40)
  }, [])

  const state = useMemo(() => ({
    current, playing, duration, volume, muted, status, shuffle, repeat, queue,
    speed, sleepMinutes, sleepEndsAt, recent, resume, crossfade, autoplay, eq, ducked, remix, reasons,
  }), [current, playing, duration, volume, muted, status, shuffle, repeat, queue, speed, sleepMinutes, sleepEndsAt, recent, resume, crossfade, autoplay, eq, ducked, remix, reasons])
  const time = useMemo(() => ({ elapsed, sleepRemaining }), [elapsed, sleepRemaining])
  const actions = useMemo(() => ({
    play, playQueue, playAt, toggle, seek, getPosition, next, prev, changeVolume, toggleMute,
    toggleShuffle, takeOver, getSnapshot, playManyNext, addManyToQueue, setUpcoming, toggleDuck, setQuiet, setRemix,
    cycleRepeat, setSpeed, setSleepTimer, setResume, clearRecent,
    playNext, addToQueue, removeFromQueue, clearUpcoming, shuffleUpcoming, reorderQueue, jumpTo,
    setCrossfade, setAutoplay, setEq, setAutoAdvanceLocked,
  }), [next, play, playQueue, playAt, prev, seek, getPosition, toggle, changeVolume, toggleMute, cycleRepeat, setSpeed, setSleepTimer, setResume, clearRecent, playNext, addToQueue, removeFromQueue, clearUpcoming, shuffleUpcoming, reorderQueue, jumpTo, setCrossfade, setAutoplay, setEq, setAutoAdvanceLocked, toggleShuffle, takeOver, getSnapshot, playManyNext, addManyToQueue, setUpcoming, toggleDuck, setQuiet, setRemix])
  return (
    <StateCtx.Provider value={state}>
      <ActionsCtx.Provider value={actions}>
        <TimeCtx.Provider value={time}>{children}</TimeCtx.Provider>
      </ActionsCtx.Provider>
    </StateCtx.Provider>
  )
}
