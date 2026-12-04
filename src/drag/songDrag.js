// Gesture and motion rules for dragging songs into playlists. Pure functions, no DOM.

export const DRAG_DISTANCE = 6
export const HOLD_MS = 350

/**
 * What a press has become so far. Mouse and pen drag once they move 6 px. On touch, moving first
 * is a scroll ('cancel'); holding still for 350 ms starts the drag.
 */
export function dragIntent({ pointerType, dx, dy, heldMs }) {
  const moved = Math.hypot(dx, dy) >= DRAG_DISTANCE
  if (pointerType !== 'touch') return moved ? 'drag' : 'wait'
  if (moved) return heldMs >= HOLD_MS ? 'drag' : 'cancel'
  return heldMs >= HOLD_MS ? 'drag' : 'wait'
}

/** The id of the target under the point, or null. Later targets sit on top (the tray over the sidebar). */
export function hitTarget(targets, x, y) {
  for (let index = targets.length - 1; index >= 0; index--) {
    const { id, rect } = targets[index]
    if (x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom) return id
  }
  return null
}

// How tightly the card follows the pointer: higher is snappier. Critically damped, so it never overshoots.
const FOLLOW = 34

/** One frame of the card easing toward the pointer, solved exactly so any frame time is stable. */
export function springStep(state, target, dt) {
  const decay = Math.exp(-FOLLOW * dt)
  const axis = (position, velocity, goal) => {
    const offset = position - goal
    const drift = velocity + FOLLOW * offset
    return [goal + (offset + drift * dt) * decay, (velocity - FOLLOW * drift * dt) * decay]
  }
  const [x, vx] = axis(state.x, state.vx, target.x)
  const [y, vy] = axis(state.y, state.vy, target.y)
  return { x, y, vx, vy }
}

/** How far the card leans, in degrees, for a sideways speed in px/s. */
export function tiltFor(vx) {
  return Math.max(-8, Math.min(8, vx * 0.012))
}

const EDGE_BAND = 48
const EDGE_SPEED = 18

/** Pixels to scroll this frame when the pointer is near the top or bottom of a list. */
export function edgeScroll(y, top, bottom) {
  if (y < top + EDGE_BAND) return -EDGE_SPEED * Math.min(1, 1 - (y - top) / EDGE_BAND)
  if (y > bottom - EDGE_BAND) return EDGE_SPEED * Math.min(1, 1 - (bottom - y) / EDGE_BAND)
  return 0
}

/**
 * Where a row being reordered would land: the number of other rows whose middle is above the
 * pointer. `rows` are the rows' boxes ({ top, bottom }) as they were before the drag.
 */
export function reorderIndex(rows, from, y) {
  let index = 0
  rows.forEach((row, at) => { if (at !== from && (row.top + row.bottom) / 2 < y) index++ })
  return index
}

/** How far each row slides (px) so that the row at `from` sits at `to` and the rest close up. */
export function reorderShifts(rows, from, to) {
  const shifts = rows.map(() => 0)
  if (from === to) return shifts
  if (from < to) {
    const room = rows[from + 1].top - rows[from].top
    for (let at = from + 1; at <= to; at++) shifts[at] = -room
    shifts[from] = rows[to].bottom - rows[from].bottom
  } else {
    const room = rows[from].bottom - rows[from - 1].bottom
    for (let at = to; at < from; at++) shifts[at] = room
    shifts[from] = rows[to].top - rows[from].top
  }
  return shifts
}
