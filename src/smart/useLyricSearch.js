import { useEffect, useRef, useState } from 'react'
import { fetchLyrics, savedLyrics } from '../api/lyrics.js'
import { useCatalog } from '../CatalogContext.jsx'
import { usePlayerState } from '../PlayerContext.jsx'
import { usePrefs } from '../prefs/PrefsContext.jsx'
import { searchLyrics } from './lyricSearch.js'

// LRCLib can only search by title, artist and album, not by words from the lyrics. So we search the lyrics
// saved on this device, and when nothing fits we look up a few more songs, slowly and never in bulk.
const WAIT_FIRST = 700
const WAIT_BETWEEN = 4000
const SONGS_AT_ONCE = 10
const SONGS_A_DAY = 100
const MOST_SAVED = 400 // Saved lyrics share the browser's small storage with the settings.
const COUNT_KEY = 'vawes-lyric-lookups'
const NOTHING = { matches: [], checked: 0, left: 0, status: 'off' }

const today = () => new Date().toDateString()
const readCount = () => {
  try {
    const saved = JSON.parse(localStorage.getItem(COUNT_KEY))
    return saved?.day === today() ? saved.count : 0
  } catch {
    return 0
  }
}
const writeCount = (count) => {
  try {
    localStorage.setItem(COUNT_KEY, JSON.stringify({ day: today(), count }))
  } catch {
    // Without storage the limit per search still applies.
  }
}

const wait = (ms) => new Promise((resolve) => { window.setTimeout(resolve, ms) })

/**
 * enabled: search the saved lyrics. lookUp: also look up songs that are not saved yet.
 * status: 'off' | 'looking' | 'done' | 'offline' | 'limit'. `more()` checks a few more songs.
 */
export function useLyricSearch(query, { enabled, lookUp }) {
  const { catalog, favorites } = useCatalog()
  const { recent } = usePlayerState()
  const { prefs } = usePrefs()
  const [result, setResult] = useState(NOTHING)
  const [round, setRound] = useState(0)
  // Songs you know are the likeliest, so they are checked first.
  const knownRef = useRef([])
  knownRef.current = [...recent, ...favorites].map(String)

  useEffect(() => {
    if (!enabled || !query) {
      setResult(NOTHING)
      return undefined
    }
    let active = true
    const songs = catalog.songs.filter((song) => !(prefs.hideAi && song.is_ai))

    const search = (status) => {
      const items = songs.map((song) => ({ song, lyrics: savedLyrics(song) }))
      const unknown = items.filter((item) => item.lyrics === undefined).map((item) => item.song)
      const saved = items.filter((item) => item.lyrics)
      const matches = searchLyrics(saved, query)
      if (active) setResult({ matches, checked: items.length - unknown.length, left: unknown.length, status })
      return { matches, unknown, savedCount: saved.length }
    }

    const run = async () => {
      const first = search(lookUp ? 'looking' : 'off')
      if (!lookUp) return
      if (first.matches.length || !first.unknown.length) {
        search('done')
        return
      }
      await wait(WAIT_FIRST)
      const known = new Set(knownRef.current)
      const isKnown = (song) => known.has(String(song.id))
      const order = [...first.unknown.filter(isKnown), ...first.unknown.filter((song) => !isKnown(song))]
      let { savedCount } = first
      for (const song of order.slice(0, SONGS_AT_ONCE)) {
        if (!active) return
        if (navigator.onLine === false) {
          search('offline')
          return
        }
        if (readCount() >= SONGS_A_DAY || savedCount >= MOST_SAVED) {
          search('limit')
          return
        }
        writeCount(readCount() + 1)
        await fetchLyrics(song)
        if (!active) return
        if (savedLyrics(song) === undefined) {
          search('offline')
          return
        }
        const now = search('looking')
        savedCount = now.savedCount
        if (now.matches.length) break
        await wait(WAIT_BETWEEN)
      }
      if (active) search('done')
    }
    run()
    return () => { active = false }
  }, [catalog.songs, enabled, lookUp, prefs.hideAi, query, round])

  return { ...result, more: () => setRound((value) => value + 1) }
}
