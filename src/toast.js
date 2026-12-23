const EVENT = 'vawes-toast'

/** Shows a short message. `action` adds a button to it: { label, run }. */
export function toast(message, tone = 'success', action = null) {
  if (!message) return
  window.dispatchEvent(new CustomEvent(EVENT, { detail: { message, tone, action } }))
}

export const toastEventName = EVENT
