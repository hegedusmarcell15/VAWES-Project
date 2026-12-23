import { useSyncExternalStore } from 'react'

// Whether the side panel is open, and on which tab. It lives outside React,
// because both the player bar and the panel next to the page need it.

const KEY = 'vawes-side-panel'
const TABS = ['queue', 'lyrics', 'friends']
// Everything except the two phone layouts in glass.css (the same rule is in sidepanel.css).
const desktop = window.matchMedia('(min-width:901px), (min-width:721px) and (min-height:501px)')

const listeners = new Set()
let panel = readPanel()

function readPanel() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY)) ?? {}
    return { open: saved.open === true, tab: TABS.includes(saved.tab) ? saved.tab : 'queue' }
  } catch {
    return { open: false, tab: 'queue' }
  }
}

function setPanel(next) {
  panel = next
  try {
    localStorage.setItem(KEY, JSON.stringify(panel))
  } catch {
    // The panel still works until the page closes.
  }
  listeners.forEach((listener) => listener())
}

export const showSidePanel = (tab) => setPanel({ open: true, tab: TABS.includes(tab) ? tab : panel.tab })
export const closeSidePanel = () => setPanel({ ...panel, open: false })

/** Opens the panel on a tab. If that tab is already on screen, it closes the panel. */
export function toggleSidePanel(tab = panel.tab) {
  if (panel.open && panel.tab === tab) closeSidePanel()
  else showSidePanel(tab)
}

const watchPanel = (listener) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
const watchDesktop = (listener) => {
  desktop.addEventListener('change', listener)
  return () => desktop.removeEventListener('change', listener)
}

export const useSidePanel = () => useSyncExternalStore(watchPanel, () => panel)
export const isDesktop = () => desktop.matches
export const useIsDesktop = () => useSyncExternalStore(watchDesktop, isDesktop)
