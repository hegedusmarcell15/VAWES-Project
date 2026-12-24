// The choices of game mode, kept on this computer.
import { useSyncExternalStore } from 'react'

const KEY = 'vawes-gaming'

export const DEFAULT_KEYS = {
  toggle: 'Control+Alt+KeyP',
  next: 'Control+Alt+ArrowRight',
  previous: 'Control+Alt+ArrowLeft',
  louder: 'Control+Alt+ArrowUp',
  quieter: 'Control+Alt+ArrowDown',
}
/** How loud the music stays while somebody talks. 1 means auto quiet is off. */
export const QUIET_LEVELS = [1, 0.5, 0.25, 0.08]

export function normalizeGaming(saved) {
  const from = saved && typeof saved === 'object' ? saved : {}
  const keys = Object.fromEntries(Object.entries(DEFAULT_KEYS).map(([action, normal]) => {
    const own = from.keys?.[action]
    return [action, typeof own === 'string' ? own : normal]
  }))
  const seen = new Set()
  const games = (Array.isArray(from.games) ? from.games : []).filter((game) => {
    if (typeof game?.exe !== 'string' || !game.exe || seen.has(game.exe)) return false
    seen.add(game.exe)
    return true
  }).map((game) => ({
    exe: game.exe,
    name: String(game.name || game.exe),
    playlistId: game.playlistId == null ? null : String(game.playlistId),
    volume: Number.isFinite(game.volume) ? Math.min(1, Math.max(0, game.volume)) : null,
  }))
  return {
    shortcuts: from.shortcuts === true,
    keys,
    card: from.card !== false,
    quiet: QUIET_LEVELS.includes(from.quiet) ? from.quiet : 1,
    games,
  }
}

/** What the app needs to know. While a new shortcut is being typed, the old ones must not run. */
export function wishesFor(gaming, typing = false) {
  const keys = gaming.shortcuts && !typing ? Object.entries(gaming.keys).filter(([, key]) => key) : []
  return {
    shortcuts: Object.fromEntries(keys),
    quiet: gaming.quiet < 1,
    games: gaming.games.map((game) => game.exe),
  }
}

const MODIFIERS = [['ctrlKey', 'Control'], ['altKey', 'Alt'], ['shiftKey', 'Shift'], ['metaKey', 'Super']]

/** The shortcut of a key press, or null while it can't be one yet. */
export function shortcutFrom(event) {
  if (/^(Control|Alt|Shift|Meta|OS)/.test(event.code) || !event.code) return null
  const held = MODIFIERS.filter(([flag]) => event[flag]).map(([, name]) => name)
  // One plain key would stop working in every other program, so only F-keys may stand alone.
  const strong = held.some((name) => name !== 'Shift')
  if (!strong && !/^F\d+$/.test(event.code)) return null
  return [...held, event.code].join('+')
}

const NAMES = { Control: 'Ctrl', Super: 'Win', ArrowRight: '→', ArrowLeft: '←', ArrowUp: '↑', ArrowDown: '↓' }
/** 'Control+Alt+KeyM' → ['Ctrl', 'Alt', 'M'] */
export const keyNames = (shortcut) => (shortcut
  ? shortcut.split('+').map((part) => NAMES[part] ?? part.replace(/^(Key|Digit)/, ''))
  : [])

/** Which games opened and closed between two messages of the app. */
export const gameChanges = (before, now) => ({
  opened: now.filter((exe) => !before.includes(exe)),
  closed: before.filter((exe) => !now.includes(exe)),
})

// ---- One shared copy, so the settings page and the part that plays see the same thing ----

const read = () => {
  try {
    return normalizeGaming(JSON.parse(localStorage.getItem(KEY)))
  } catch {
    return normalizeGaming(null)
  }
}
let state = { gaming: null, typing: false, taken: [], running: [] }
const listeners = new Set()
const getState = () => {
  if (!state.gaming) state = { ...state, gaming: read() }
  return state
}
const update = (changes) => {
  state = { ...getState(), ...changes }
  listeners.forEach((listener) => listener())
}

export function changeGaming(changes) {
  const gaming = normalizeGaming({ ...getState().gaming, ...changes })
  try {
    localStorage.setItem(KEY, JSON.stringify(gaming))
  } catch {
    // The choice still works until the app closes.
  }
  update({ gaming })
}
export const changeGame = (exe, changes) => changeGaming({
  games: getState().gaming.games.map((game) => (game.exe === exe ? { ...game, ...changes } : game)),
})
/** For what is not saved: typing, taken, running. */
export const setGamingStatus = update

export const useGaming = () => useSyncExternalStore((listener) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}, getState)
