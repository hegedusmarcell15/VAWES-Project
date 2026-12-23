// What changed in a playlist, and how to take back only that. No DOM, no React.

const strings = (ids) => ids.map(String)
const sameOrder = (a, b) => a.length === b.length && a.every((id, index) => id === b[index])

/** The songs one change added and removed, and whether the order of the others changed. */
export function songChange(beforeIds, afterIds) {
  const before = strings(beforeIds)
  const after = strings(afterIds)
  const inBefore = new Set(before)
  const inAfter = new Set(after)
  return {
    added: after.filter((id) => !inBefore.has(id)),
    removed: before.filter((id) => !inAfter.has(id)),
    moved: !sameOrder(before.filter((id) => inAfter.has(id)), after.filter((id) => inBefore.has(id))),
  }
}

/**
 * Takes back the change from `beforeIds` to `afterIds` in a list that may have changed since.
 * Songs somebody else added or removed in the meantime stay as they left them.
 */
export function undoSongChange(nowIds, beforeIds, afterIds) {
  const before = strings(beforeIds)
  const after = strings(afterIds)
  const { added, removed, moved } = songChange(before, after)
  const addedIds = new Set(added)
  let result = strings(nowIds).filter((id) => !addedIds.has(id))

  if (moved) {
    const present = new Set(result)
    const inAfter = new Set(after)
    const oldOrder = before.filter((id) => inAfter.has(id) && present.has(id))
    const shared = new Set(oldOrder)
    const ourOrder = after.filter((id) => shared.has(id))
    // Only when nobody reordered the list after us.
    if (sameOrder(result.filter((id) => shared.has(id)), ourOrder)) {
      let next = 0
      result = result.map((id) => (shared.has(id) ? oldOrder[next++] : id))
    }
  }

  // Each removed song goes back behind the song it used to follow.
  removed.forEach((id) => {
    if (result.includes(id)) return
    let at = 0
    for (let index = before.indexOf(id) - 1; index >= 0; index--) {
      const neighbour = result.indexOf(before[index])
      if (neighbour >= 0) { at = neighbour + 1; break }
    }
    result.splice(at, 0, id)
  })
  return result
}
