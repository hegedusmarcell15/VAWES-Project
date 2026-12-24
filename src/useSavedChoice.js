import { useState } from 'react'

/** Like useState, but the browser remembers the choice. The first of `choices` is the default. */
export function useSavedChoice(key, choices) {
  const [value, setValue] = useState(() => {
    try {
      const saved = localStorage.getItem(key)
      return choices.includes(saved) ? saved : choices[0]
    } catch {
      return choices[0]
    }
  })
  const change = (next) => {
    setValue(next)
    try {
      localStorage.setItem(key, next)
    } catch {
      // Storage is full or blocked: it still works, it just forgets.
    }
  }
  return [value, change]
}
