// Pure helpers for "Listening now" / "Listen along". The server projects each
// state's position to the moment it sends it, so clients only add the time
// since they received it and never compare clocks with the server.

/** Allowed gap between a follower and the host before we jump to catch up. */
export const DRIFT_TOLERANCE_SEC = 2

/** Host's position now, in seconds. `receivedAt` is Date.now() when the state arrived. */
export function livePosition(state, receivedAt, nowMs = Date.now(), durationSec = 0) {
  if (!state) return 0
  const base = Number(state.positionSec) || 0
  const position = state.playing ? base + Math.max(0, nowMs - receivedAt) / 1000 : base
  return durationSec > 0 ? Math.min(position, durationSec) : position
}

/** True when the follower's local position is too far from the host's. */
export function shouldResync(localSec, state, receivedAt, nowMs = Date.now(), toleranceSec = DRIFT_TOLERANCE_SEC) {
  if (!state) return false
  return Math.abs((Number(localSec) || 0) - livePosition(state, receivedAt, nowMs)) > toleranceSec
}

/** SignalR hub URL for an API base like "https://host/api". */
export function hubUrl(apiBaseUrl) {
  return `${String(apiBaseUrl ?? '').replace(/\/+$/, '')}/hubs/listening`
}

export const sameSongId = (a, b) => a != null && b != null && String(a) === String(b)
