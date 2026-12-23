import { createContext, useContext, useMemo, useRef } from 'react'
import { usePrefs } from '../prefs/PrefsContext.jsx'
import { useText } from '../text.js'
import { toast } from '../toast.js'
import { pushUndo, undoEntry } from '../undo.js'

const TEXT = {
  undo: { hu: 'Visszavonás', en: 'Undo', zh: '撤销' },
  blocked: { hu: (name) => `Letiltva: ${name}`, en: (name) => `Won’t play again: ${name}`, zh: (name) => `不再播放：${name}` },
  allowed: { hu: (name) => `Újra engedélyezve: ${name}`, en: (name) => `Allowed again: ${name}`, zh: (name) => `已重新允许：${name}` },
  less: { hu: (name) => `Kevesebb zene tőle: ${name}`, en: (name) => `You’ll hear less from ${name}`, zh: (name) => `将减少推荐：${name}` },
  usual: { hu: (name) => `A szokásos mennyiség tőle: ${name}`, en: (name) => `Back to the usual amount of ${name}`, zh: (name) => `已恢复正常推荐：${name}` },
  songs: { hu: (count) => `${count} szám`, en: (count) => `${count} songs`, zh: (count) => `${count} 首歌曲` },
}

const BlockingContext = createContext(null)
export const useBlocking = () => useContext(BlockingContext)

/** Blocking songs and artists, with undo. Always mounted, so an undo later still knows the newest choices. */
export function BlockingProvider({ children }) {
  const prefs = usePrefs()
  const say = useText(TEXT)
  const latest = useRef(prefs)
  latest.current = prefs

  const value = useMemo(() => {
    // list: the name in the preferences, toggle: the function that switches one id in it.
    const change = (list, toggle, ids, on, message) => {
      const set = (changing, wanted) => changing
        .filter((id) => latest.current.prefs[list].includes(id) !== wanted)
        .forEach((id) => latest.current[toggle](id))
      const changing = ids.map(String).filter((id) => latest.current.prefs[list].includes(id) !== on)
      if (!changing.length) return
      set(changing, on)
      const entry = pushUndo({ undo: () => set(changing, !on) })
      toast(message, 'info', { label: say('undo'), run: () => undoEntry(entry) })
    }
    return {
      blockSongs: (songs, on) => change('blockedSongs', 'toggleBlockedSong', songs.map((song) => song.id), on,
        say(on ? 'blocked' : 'allowed', songs.length > 1 ? say('songs', songs.length) : songs[0].title)),
      blockArtist: (id, name, on) => change('blockedArtists', 'toggleBlockedArtist', [id], on, say(on ? 'blocked' : 'allowed', name)),
      setLessArtist: (id, name, on) => change('lessArtists', 'toggleLessArtist', [id], on, say(on ? 'less' : 'usual', name)),
    }
  }, [say])

  return <BlockingContext.Provider value={value}>{children}</BlockingContext.Provider>
}
