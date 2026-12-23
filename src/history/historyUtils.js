/** The server's time as milliseconds. Times without a zone are UTC. */
export function readTime(value) {
  const text = String(value ?? '')
  return Date.parse(/(z|[+-]\d{2}:?\d{2})$/i.test(text) ? text : `${text.replace(' ', 'T')}Z`)
}

const STEPS = [['day', 86_400], ['hour', 3600], ['minute', 60]]

/** "5 minutes ago". After a week it's the date. */
export function relativeTime(value, language, justNow, now = Date.now()) {
  const time = readTime(value)
  if (Number.isNaN(time)) return ''
  const seconds = Math.max(0, (now - time) / 1000)
  if (seconds < 60) return justNow
  if (seconds >= 7 * 86_400) return new Date(time).toLocaleDateString(language, { year: 'numeric', month: 'long', day: 'numeric' })
  const [unit, size] = STEPS.find(([, length]) => seconds >= length)
  return new Intl.RelativeTimeFormat(language, { numeric: 'auto' }).format(-Math.floor(seconds / size), unit)
}

/**
 * What a change did: { key, count, added, removed }. `key` is the sentence to show.
 * A save can add and remove songs at once.
 */
export function describeChange(change) {
  const added = change.addedSongIds ?? []
  const removed = change.removedSongIds ?? []
  const key = change.action === 'restored' || change.action === 'renamed' ? change.action
    : added.length && removed.length ? 'both'
      : added.length ? 'added'
        : removed.length ? 'removed'
          : 'reordered'
  return { key, added, removed }
}
