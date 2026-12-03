const EVENT = 'vawes-toast'

export function toast(message, tone = 'success') {
  if (!message) return
  window.dispatchEvent(new CustomEvent(EVENT, { detail: { message, tone } }))
}

export const toastEventName = EVENT
