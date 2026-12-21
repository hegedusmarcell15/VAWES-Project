import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { useCatalog } from './CatalogContext.jsx'
import { audioUrlForSong, recordPlay } from './api/client.js'
import { notifyRecentChanged } from './recentUtils.js'
import { shuffleSongs } from './catalogUtils.js'
import { createAudioEngine } from './player/engine.js'
import { connectAnalyser } from './player/musicLevel.js'
import { normalizeEq } from './player/eq.js'
import { resumeFrom } from './player/resume.js'
import { pickSimilar } from './player/similar.js'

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
  const lastRecordedSongRef = useRef(null)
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

  const startAudio = useCallback((song, position = 0, { blend = false } = {}) => {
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

    audio.volume = volumeRef.current
    audio.muted = mutedRef.current
    audio.src = source
    audio.load()
    audio.defaultPlaybackRate = speedRef.current
    audio.playbackRate = speedRef.current
    if (blending) engine.ramp(audio, 0, 1, blendSeconds)
    else engine?.setLevel(audio, 1)
    audio.play().then(async () => {
      engine?.wake()
      if (requestId === requestIdRef.current) {
        setPlaying(true)
        setStatus('ready')
      }
      // Record the play for the recently-played history (backend + local fallback).
      if (song && song.id !== lastRecordedSongRef.current) {
        lastRecordedSongRef.current = song.id
        try {
          await recordPlay(song.id)
          notifyRecentChanged()
        } catch {
          // Recording a play is a convenience, never break playback because of it.
        }
        const nextRecent = [song.id, ...recent.filter((id) => String(id) !== String(song.id))].slice(0, 12)
        setRecent(nextRecent)
        try {
          localStorage.setItem('vawes-recent-tracks', JSON.stringify(nextRecent))
        } catch {
          // localStorage is optional.
        }
      }
    }).catch((error) => {
      if (requestId !== requestIdRef.current || error?.name === 'AbortError') return
      setPlaying(false)
      setStatus('error')
    })
  }, [rememberPosition])

  const play = useCallback((song, nextQueue = songs) => {
    const target = song ?? current
    if (!target) return
    historyRef.current = []
    setQueue(nextQueue.length ? nextQueue : [target])
    startAudio(target, savedPositionFor(target))
  }, [current, savedPositionFor, setQueue, songs, startAudio])

  const playQueue = useCallback((nextQueue) => {
    if (!nextQueue.length) return
    historyRef.current = []
    setQueue(nextQueue)
    startAudio(nextQueue[0], savedPositionFor(nextQueue[0]))
  }, [savedPositionFor, setQueue, startAudio])

  /** Plays one song from an exact position with nothing queued after it (used by Listen along). */
  const playAt = useCallback((song, position = 0) => {
    if (!song) return
    historyRef.current = []
    setQueue([song])
    startAudio(song, Math.max(0, Number(position) || 0))
  }, [setQueue, startAudio])

  const playNext = useCallback((song) => {
    if (!song) return false
    const active = currentRef.current
    if (active && sameId(active, song)) return true
    const base = (queueRef.current.length ? [...queueRef.current] : active ? [active] : [])
      .filter((item) => !sameId(item, song))
    const index = base.findIndex((item) => sameId(item, active))
    base.splice(index >= 0 ? index + 1 : base.length, 0, song)
    setQueue(base)
    return true
  }, [setQueue])

  const addToQueue = useCallback((song) => {
    if (!song) return false
    const base = queueRef.current.length ? [...queueRef.current] : (currentRef.current ? [currentRef.current] : [])
    if (base.some((item) => sameId(item, song))) return false
    base.push(song)
    setQueue(base)
    return true
  }, [setQueue])

  const removeFromQueue = useCallback((songId) => {
    if (currentRef.current && String(currentRef.current.id) === String(songId)) return false
    const next = queueRef.current.filter((item) => String(item.id) !== String(songId))
    setQueue(next)
    return true
  }, [setQueue])

  const clearUpcoming = useCallback(() => {
    setQueue(currentRef.current ? [currentRef.current] : [])
  }, [setQueue])

  const shuffleUpcoming = useCallback(() => {
    const active = currentRef.current
    const base = queueRef.current
    if (!active || base.length < 3) return
    const index = base.findIndex((item) => sameId(item, active))
    if (index < 0 || base.length - index - 1 < 2) return
    setQueue([...base.slice(0, index + 1), ...shuffleSongs(base.slice(index + 1))])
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
    setQueue([...base.slice(0, upcomingStart), ...next])
  }, [setQueue])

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
    let nextIndex
    if (shuffle && direction > 0 && activeQueue.length > 1) {
      const candidates = activeQueue.filter((song) => song.id !== current.id)
      const nextSong = candidates[Math.floor(Math.random() * candidates.length)]
      historyRef.current.push(current.id)
      startAudio(nextSong, 0, options)
      return
    }
    nextIndex = index + direction
    if (nextIndex < 0 || nextIndex >= activeQueue.length) {
      // Autoplay: the queue ran out, so keep going with similar songs instead of stopping.
      if (direction > 0 && repeat !== 'all' && autoplayRef.current && !lockedRef.current) {
        const exclude = [...activeQueue.map((song) => song.id), ...recentRef.current]
        const picks = pickSimilar(current, songs, playlistsRef.current, { exclude, limit: 10 })
        if (picks.length) {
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
      nextIndex = (nextIndex + activeQueue.length) % activeQueue.length
    }
    if (direction > 0) historyRef.current.push(current.id)
    startAudio(activeQueue[nextIndex], 0, options)
  }, [current, repeat, setQueue, shuffle, songs, startAudio])
  stepRef.current = step

  const next = useCallback(() => step(1), [step])
  const prev = useCallback(() => {
    if (elapsedRef.current > 3) {
      seek(0)
      return
    }
    step(-1)
  }, [seek, step])

  const changeVolume = useCallback((value) => {
    const nextVolume = Math.min(1, Math.max(0, Number(value)))
    setVolume(nextVolume)
    if (nextVolume > 0) setMuted(false)
    if (audioRef.current) {
      audioRef.current.volume = nextVolume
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
    if (audioRef.current) audioRef.current.playbackRate = next
    try {
      localStorage.setItem('vawes-speed', String(next))
    } catch {
      // Playback speed still applies for this session.
    }
  }, [])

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
      if (audioRef.current) audioRef.current.volume = volumeRef.current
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
    connectAnalyser(() => engine.analyser)
    engine.setEq(readEq())
    const [audio] = engine.decks
    engine.decks.forEach((deck) => {
      deck.volume = volumeRef.current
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
        const now = Date.now()
        if (now - lastPositionWriteRef.current > 4000) {
          lastPositionWriteRef.current = now
          rememberPosition(currentRef.current?.id, position, deck.duration)
        }
        // Crossfade: with N seconds left, start the next song so the two blend.
        const blendSeconds = crossfadeRef.current
        const total = deck.duration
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
        // Following someone: wait for the host's next song instead of moving on locally.
        if (lockedRef.current) return
        if (repeatRef.current === 'one') {
          deck.currentTime = 0
          deck.play().catch(() => {
            setPlaying(false)
            setStatus('error')
          })
        } else {
          stepRef.current?.(1)
        }
      }
      return { timeupdate: onTimeUpdate, loadedmetadata: onMetadata, error: onError, ended: onEnded }
    }
    const bound = engine.decks.map((deck) => {
      const handlers = handlersFor(deck)
      Object.entries(handlers).forEach(([name, handler]) => deck.addEventListener(name, handler))
      return [deck, handlers]
    })
    const onPageHide = () => {
      const active = audioRef.current
      rememberPosition(currentRef.current?.id, active?.currentTime, active?.duration)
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
      connectAnalyser(null)
    }
  }, [rememberPosition])

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = volume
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
  }, [current, elapsed, muted, volume])

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.defaultPlaybackRate = speed
      audioRef.current.playbackRate = speed
    }
    try {
      localStorage.setItem('vawes-speed', String(speed))
    } catch {
      // Playback speed still applies for this session.
    }
  }, [speed])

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
      if (audioRef.current) audioRef.current.volume = volumeRef.current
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
          audioRef.current.volume = volumeRef.current
        }
        setPlaying(false)
        return
      }
      if (audioRef.current) {
        const fadeWindow = 15000
        const target = remaining < fadeWindow
          ? Math.max(0, (remaining / fadeWindow) * volumeRef.current)
          : volumeRef.current
        if (Math.abs(audioRef.current.volume - target) > 0.005) audioRef.current.volume = target
      }
    }
    tick()
    const timer = window.setInterval(tick, 250)
    return () => window.clearInterval(timer)
  }, [sleepEndsAt])

  const currentIdForHistory = current?.id
  useEffect(() => {
    if (!playing || currentIdForHistory == null) return
    setRecent((previous) => {
      const next = [currentIdForHistory, ...previous.filter((id) => String(id) !== String(currentIdForHistory))].slice(0, 12)
      try {
        localStorage.setItem('vawes-recent-tracks', JSON.stringify(next))
      } catch {
        // Listening history is a convenience, not a requirement.
      }
      return next
    })
  }, [playing, currentIdForHistory])

  // Keep the play queue usable even when the catalog arrives after the player.
  useEffect(() => {
    if (!songs.length) return
    if (!queueRef.current.length) {
      setQueue(songs)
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
        setShuffle((value) => !value)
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
  }, [changeVolume, cycleRepeat, next, prev, seek, toggle, toggleMute])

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
      mediaSession.setPositionState({ duration, playbackRate: speed, position: Math.min(elapsed, duration) })
    } catch {
      // Some browsers reject position state until metadata is available.
    }
  }, [current, duration, elapsed, speed])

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
  }, [])

  const state = useMemo(() => ({
    current, playing, duration, volume, muted, status, shuffle, repeat, queue,
    speed, sleepMinutes, sleepEndsAt, recent, resume, crossfade, autoplay, eq,
  }), [current, playing, duration, volume, muted, status, shuffle, repeat, queue, speed, sleepMinutes, sleepEndsAt, recent, resume, crossfade, autoplay, eq])
  const time = useMemo(() => ({ elapsed, sleepRemaining }), [elapsed, sleepRemaining])
  const actions = useMemo(() => ({
    play, playQueue, playAt, toggle, seek, getPosition, next, prev, changeVolume, toggleMute,
    toggleShuffle: () => setShuffle((value) => !value),
    cycleRepeat, setSpeed, setSleepTimer, setResume, clearRecent,
    playNext, addToQueue, removeFromQueue, clearUpcoming, shuffleUpcoming, reorderQueue, jumpTo,
    setCrossfade, setAutoplay, setEq, setAutoAdvanceLocked,
  }), [next, play, playQueue, playAt, prev, seek, getPosition, toggle, changeVolume, toggleMute, cycleRepeat, setSpeed, setSleepTimer, setResume, clearRecent, playNext, addToQueue, removeFromQueue, clearUpcoming, shuffleUpcoming, reorderQueue, jumpTo, setCrossfade, setAutoplay, setEq, setAutoAdvanceLocked])
  return (
    <StateCtx.Provider value={state}>
      <ActionsCtx.Provider value={actions}>
        <TimeCtx.Provider value={time}>{children}</TimeCtx.Provider>
      </ActionsCtx.Provider>
    </StateCtx.Provider>
  )
}
