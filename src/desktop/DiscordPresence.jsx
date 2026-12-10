import { useEffect, useRef } from 'react'
import { usePlayerState } from '../PlayerContext.jsx'
import { needsReport, presenceFor } from './presence.js'

// Desktop app only: tells the app what is playing so it can show it on Discord.
export default function DiscordPresence() {
  const { current, playing, elapsed, duration, speed } = usePlayerState()
  const last = useRef({ sent: undefined, at: 0 })

  useEffect(() => {
    const next = presenceFor(current, { playing, elapsed, duration, speed })
    const now = Date.now()
    const { sent, at } = last.current
    if (sent !== undefined && !needsReport(sent, next, (now - at) / 1000)) return
    last.current = { sent: next, at: now }
    fetch('/__vawes/presence', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(next),
      keepalive: true,
    }).catch(() => {})
  }, [current, playing, elapsed, duration, speed])

  return null
}
