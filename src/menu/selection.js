// Which songs are selected. Ids are always strings. No DOM, no React.

export const toggleId = (ids, id) => (ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id])

/** Every id between two songs in the order on screen, both included. */
export function rangeBetween(visibleIds, fromId, toId) {
  const to = visibleIds.indexOf(toId)
  if (to < 0) return []
  const from = visibleIds.indexOf(fromId)
  if (from < 0) return [toId]
  return visibleIds.slice(Math.min(from, to), Math.max(from, to) + 1)
}

/** The new selection after a Ctrl/Cmd click (toggle) or a Shift click (range). */
export function selectClick({ ids, anchor }, visibleIds, id, { shift = false, ctrl = false } = {}) {
  if (!shift) return { ids: toggleId(ids, id), anchor: id }
  const range = rangeBetween(visibleIds, anchor, id)
  const kept = ctrl ? ids.filter((item) => !range.includes(item)) : []
  return { ids: [...kept, ...range], anchor: range.includes(anchor) ? anchor : id }
}

/** Selected ids in the order on screen. Ones that a filter hides right now come last. */
export function inVisibleOrder(ids, visibleIds) {
  const selected = new Set(ids)
  const visible = visibleIds.filter((id) => selected.has(id))
  const shown = new Set(visible)
  return [...visible, ...ids.filter((id) => !shown.has(id))]
}
