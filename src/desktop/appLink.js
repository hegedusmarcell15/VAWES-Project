// How the page and the desktop app talk to each other.
// The page asks with fetch; the app answers, and sends its own messages as 'vawes-app' events.

/** True inside the desktop app, false on the website. */
export const isDesktop = import.meta.env?.VITE_DESKTOP === '1'

/** Asks the app for something. With a body it is a POST. Gives back null if there is no answer. */
export async function askApp(path, body) {
  try {
    const response = await fetch(`/__vawes/${path}`, body === undefined ? { cache: 'no-store' } : {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    return response.ok && response.status === 200 ? await response.json() : null
  } catch {
    return null
  }
}

/** Runs `handlers[kind](value)` for every message of the app. Returns a function that stops it. */
export function listenToApp(handlers) {
  const onMessage = (event) => handlers[event.detail.kind]?.(event.detail.value)
  window.addEventListener('vawes-app', onMessage)
  return () => window.removeEventListener('vawes-app', onMessage)
}
