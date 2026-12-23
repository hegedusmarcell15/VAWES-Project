import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '../AuthContext.jsx'
import { useListening } from '../ListeningContext.jsx'
import { usePlayerActions, usePlayerState } from '../PlayerContext.jsx'
import { normalizeVersions } from './versions.js'

const readVersions = (key) => {
  try {
    return normalizeVersions(JSON.parse(localStorage.getItem(key) ?? '[]'))
  } catch {
    return []
  }
}

/** The saved remixes of this user in this browser: [versions, changeVersions(list => list)]. */
export function useVersions() {
  const { user } = useAuth()
  const key = `vawes-remix-versions-${user?.id ?? 'guest'}`
  const [versions, setVersions] = useState(() => readVersions(key))

  useEffect(() => setVersions(readVersions(key)), [key])

  // Returns false when the browser could not save it.
  const change = useCallback((update) => {
    const next = normalizeVersions(update(readVersions(key)))
    setVersions(next)
    try {
      localStorage.setItem(key, JSON.stringify(next))
      return true
    } catch {
      return false
    }
  }, [key])

  return [versions, change]
}

/** Plays one song with a remix and keeps the rest of the queue. */
export function usePlayVersion() {
  const { following } = useListening()
  const { current, playing } = usePlayerState()
  const { jumpTo, playNext, setRemix, toggle } = usePlayerActions()

  return (song, remix) => {
    if (following) return
    if (String(current?.id) !== String(song.id)) {
      playNext(song)
      jumpTo(song)
    } else if (!playing) {
      toggle()
    }
    // After the song: starting another song switches off a remix that belongs to the old one.
    setRemix({ ...remix, songId: song.id })
  }
}
