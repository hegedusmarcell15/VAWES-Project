import { useEffect, useRef } from 'react'
import { useAuth } from '../AuthContext.jsx'
import { usePlayerState, usePlayerTime } from '../PlayerContext.jsx'
import { usePrefs } from '../prefs/PrefsContext.jsx'
import { needsReport, presenceFor } from './presence.js'

// Changing songs passes through short in-between states (new song paused at 0:00,
// then playing, then its real length). Waiting this long sends only the settled one.
const SETTLE_MS = 350

function send(report) {
  fetch('/__vawes/presence', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(report),
    keepalive: true,
  }).catch(() => {})
}

// Desktop app only: tells the app what is playing so it can show it on Discord.
export default function DiscordPresence() {
  const { current, playing, duration, speed } = usePlayerState()
  const { elapsed } = usePlayerTime()
  const { offRecord } = usePrefs()
  const { user } = useAuth()
  const userId = user && user.shareListening !== false ? user.id : null
  const last = useRef({ sent: undefined, at: 0 })
  const latest = useRef({ report: null, at: 0 })
  const timer = useRef(0)

  useEffect(() => {
    // Off the record: nobody sees it on Discord either.
    const next = presenceFor(offRecord ? null : current, { playing, elapsed, duration, speed, userId })
    const now = Date.now()
    latest.current = { report: next, at: now }
    const { sent, at } = last.current
    if (sent !== undefined && !needsReport(sent, next, (now - at) / 1000)) return
    if (timer.current) return // already waiting; it sends the newest state
    timer.current = window.setTimeout(() => {
      timer.current = 0
      const { report, at: seenAt } = latest.current
      // Move the position on by the wait, so Discord's progress bar is exact.
      const settled = report && report.playing
        ? { ...report, positionSec: report.positionSec + ((Date.now() - seenAt) / 1000) * report.speed }
        : report
      last.current = { sent: settled, at: Date.now() }
      send(settled)
    }, SETTLE_MS)
  }, [current, playing, elapsed, duration, speed, offRecord, userId])

  useEffect(() => () => window.clearTimeout(timer.current), [])

  return null
}
