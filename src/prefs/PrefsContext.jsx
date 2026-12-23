import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { useAuth } from '../AuthContext.jsx'
import { apiGet } from '../api/client.js'
import { isHidden, normalizePrefs, toggleId } from './listeningPrefs.js'

const PrefsContext = createContext(null)
export const usePrefs = () => useContext(PrefsContext)

const PATH = 'profiles/me/listening-prefs'
const OFF_RECORD_KEY = 'vawes-off-record'
const keyFor = (userId) => `vawes-listening-prefs:${userId ?? 'guest'}`

const read = (key, fallback) => {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback
  } catch {
    return fallback
  }
}
const write = (key, value) => {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // The choice still applies until the page closes.
  }
}

/** Your listening choices. They are kept on this device and copied to your account. */
export function PrefsProvider({ children }) {
  const { user } = useAuth()
  const userId = user?.id
  const [prefs, setPrefs] = useState(() => normalizePrefs(read(keyFor(userId), null)))
  const [offRecord, setOffRecordState] = useState(() => read(OFF_RECORD_KEY, false) === true)
  const canSave = useRef(false) // Only after the account's copy arrived, so an empty device never erases it.
  const changed = useRef(false)

  useEffect(() => {
    canSave.current = false
    changed.current = false
    setPrefs(normalizePrefs(read(keyFor(userId), null)))
    if (!userId) return undefined
    let active = true
    apiGet(PATH)
      .then((result) => {
        if (!active) return
        canSave.current = true
        if (result?.prefs && !changed.current) setPrefs(normalizePrefs(result.prefs))
      })
      .catch(() => {}) // Offline, or an older server: this device's copy is used.
    return () => { active = false }
  }, [userId])

  useEffect(() => {
    write(keyFor(userId), prefs)
    if (!userId || !changed.current) return undefined
    const timer = window.setTimeout(() => {
      if (!canSave.current) return
      apiGet(PATH, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(prefs) }).catch(() => {})
    }, 600)
    return () => window.clearTimeout(timer)
  }, [prefs, userId])

  const value = useMemo(() => {
    const update = (change) => {
      changed.current = true
      setPrefs((current) => normalizePrefs({ ...current, ...change(current) }))
    }
    return {
      prefs,
      offRecord,
      isHidden: (song) => isHidden(song, prefs),
      toggleBlockedSong: (songId) => update((now) => ({ blockedSongs: toggleId(now.blockedSongs, songId) })),
      toggleBlockedArtist: (artistId) => update((now) => ({ blockedArtists: toggleId(now.blockedArtists, artistId) })),
      toggleLessArtist: (artistId) => update((now) => ({ lessArtists: toggleId(now.lessArtists, artistId) })),
      /** trim: { start, end } in seconds, or null to play the whole song again. */
      setTrim: (songId, trim) => update((now) => ({ trims: { ...now.trims, [String(songId)]: trim } })),
      setHideAi: (hideAi) => update(() => ({ hideAi })),
      setOffRecord: (on) => {
        write(OFF_RECORD_KEY, on)
        setOffRecordState(on)
      },
    }
  }, [prefs, offRecord])

  return <PrefsContext.Provider value={value}>{children}</PrefsContext.Provider>
}
