import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useState } from 'react'
import {
  DEFAULT_CUSTOM_THEME,
  DEFAULT_THEME,
  THEMES,
  applyTheme,
  resolveTheme,
} from './theme.js'

const ThemeContext = createContext(null)

function readTheme() {
  try {
    const saved = localStorage.getItem('vawes-theme')
    return saved === 'custom' || (saved && Object.hasOwn(THEMES, saved)) ? saved : DEFAULT_THEME
  } catch {
    return DEFAULT_THEME
  }
}

// Festive mode: an explicit choice always wins; with no choice it is on during the holidays.
function seasonalDefault() {
  const now = new Date()
  return now.getMonth() === 11 || (now.getMonth() === 0 && now.getDate() <= 6)
}

function readChristmas() {
  try {
    const saved = localStorage.getItem('vawes-christmas')
    if (saved === 'on') return true
    if (saved === 'off') return false
  } catch {
    // Fall through to the seasonal default.
  }
  return seasonalDefault()
}

function readCustomTheme() {
  try {
    const saved = JSON.parse(localStorage.getItem('vawes-custom-theme') ?? 'null')
    const valid = saved && ['background', 'violet', 'cyan', 'pink'].every((key) => /^#[0-9a-f]{6}$/i.test(saved[key]))
    return valid ? { ...DEFAULT_CUSTOM_THEME, ...saved } : DEFAULT_CUSTOM_THEME
  } catch {
    return DEFAULT_CUSTOM_THEME
  }
}

export function ThemeProvider({ children }) {
  const [theme, setTheme] = useState(readTheme)
  const [customTheme, setCustomTheme] = useState(readCustomTheme)
  const [christmas, setChristmasState] = useState(readChristmas)

  useLayoutEffect(() => {
    applyTheme(christmas ? 'christmas' : theme, customTheme)
  }, [theme, customTheme, christmas])

  // Saving waits until the colour picker settles instead of writing storage on every drag step.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        localStorage.setItem('vawes-theme', theme)
        localStorage.setItem('vawes-custom-theme', JSON.stringify(customTheme))
      } catch {
        // Theme selection still works when storage is unavailable.
      }
    }, 250)
    return () => window.clearTimeout(timer)
  }, [theme, customTheme])

  const setChristmas = useCallback((next) => {
    setChristmasState(next)
    try {
      localStorage.setItem('vawes-christmas', next ? 'on' : 'off')
    } catch {
      // The toggle still works for this session.
    }
  }, [])

  const updateCustomColor = useCallback((key, value) => {
    if (!/^#[0-9a-f]{6}$/i.test(value)) return
    setCustomTheme((current) => ({ ...current, [key]: value }))
    setTheme('custom')
  }, [])

  const value = useMemo(() => ({
    theme,
    setTheme,
    customTheme,
    setCustomTheme,
    updateCustomColor,
    themes: THEMES,
    christmas,
    setChristmas,
    resolvedTheme: resolveTheme(christmas ? 'christmas' : theme, customTheme),
  }), [theme, customTheme, christmas, setChristmas, updateCustomColor])

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

export const useTheme = () => useContext(ThemeContext)
