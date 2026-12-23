import { useRef, useState } from 'react'

const USED_KEY = 'vawes-throw-used'
const START_PX = 10
const THROW_PX = 90
const FLIGHT_MS = 320

const wasUsed = () => {
  try {
    return localStorage.getItem(USED_KEY) === '1'
  } catch {
    return false
  }
}

/**
 * Flicking the playing cover up. Sideways swipes are left to the shelf (next and previous song):
 * its handlers only get a touch once it is clear that it does not go up.
 * `flies`: the cover flies away right now; otherwise you still have to choose a device.
 */
export default function useThrowCover({ enabled, flies, onThrow }) {
  const touch = useRef(null) // { x, y, at, direction: null | 'up' | 'other', cover }
  const flying = useRef(false)
  const [used, setUsed] = useState(wasUsed)

  const onTouchStartCapture = (event) => {
    const cover = event.target.closest('.np-record.is-current')
    if (touch.current?.direction === 'up') comeBack(touch.current.cover) // A second finger ends the flick.
    const single = event.touches.length === 1
    touch.current = enabled && cover && single && !flying.current
      ? { x: event.touches[0].clientX, y: event.touches[0].clientY, at: Date.now(), direction: null, cover }
      : null
  }

  const onTouchMoveCapture = (event) => {
    const start = touch.current
    if (!start || start.direction === 'other') return
    const x = event.touches[0].clientX - start.x
    const y = event.touches[0].clientY - start.y
    if (!start.direction && Math.hypot(x, y) > START_PX) {
      start.direction = y < 0 && -y > Math.abs(x) * 1.2 ? 'up' : 'other'
    }
    if (start.direction === 'other') return
    event.stopPropagation()
    if (start.direction !== 'up') return
    start.cover.style.transition = 'none'
    start.cover.style.transform = `translateY(${Math.min(0, y)}px)`
  }

  const onTouchEndCapture = (event) => {
    const start = touch.current
    touch.current = null
    if (start?.direction !== 'up') return
    event.stopPropagation()
    const moved = start.y - event.changedTouches[0].clientY
    const quick = moved > 40 && moved / Math.max(1, Date.now() - start.at) > 0.5
    if (moved < THROW_PX && !quick) comeBack(start.cover)
    else void throwCover(start.cover)
  }

  const onTouchCancelCapture = () => {
    if (touch.current?.direction === 'up') comeBack(touch.current.cover)
    touch.current = null
  }

  const throwCover = async (cover) => {
    if (!flies) {
      comeBack(cover)
      void onThrow()
      return
    }
    flying.current = true
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (!calm) {
      cover.style.transition = `transform ${FLIGHT_MS}ms ease-in, opacity ${FLIGHT_MS}ms ease-in`
      cover.style.transform = 'translateY(-110vh) scale(.7)'
      cover.style.opacity = '0'
    }
    const flight = new Promise((resolve) => { setTimeout(resolve, calm ? 0 : FLIGHT_MS) })
    const [thrown] = await Promise.all([onThrow(), flight])
    flying.current = false
    if (!thrown) {
      comeBack(cover) // It did not arrive, so it falls back.
      return
    }
    // The song is still this one: its cover fades in again at its place.
    cover.style.transition = 'none'
    cover.style.transform = ''
    void cover.offsetHeight // Without this the browser would animate the way back too.
    comeBack(cover)
    setUsed(true)
    try {
      localStorage.setItem(USED_KEY, '1')
    } catch {
      // Then the hint is shown again next time.
    }
  }

  return { showHint: enabled && !used, onTouchStartCapture, onTouchMoveCapture, onTouchEndCapture, onTouchCancelCapture }
}

/** Gives the cover back to the style sheet, which slides it to its place. */
function comeBack(cover) {
  cover.style.transition = ''
  cover.style.transform = ''
  cover.style.opacity = ''
}
