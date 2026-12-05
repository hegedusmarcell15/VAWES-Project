import { useEffect, useRef } from 'react'

const SCRIPT_URL = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
let scriptPromise = null

/** Loads Cloudflare's Turnstile script once for the whole app. */
function loadTurnstile() {
  if (window.turnstile) return Promise.resolve(window.turnstile)
  scriptPromise ??= new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = SCRIPT_URL
    script.async = true
    script.onload = () => resolve(window.turnstile)
    script.onerror = () => {
      scriptPromise = null
      reject(new Error('Turnstile failed to load'))
    }
    document.head.appendChild(script)
  })
  return scriptPromise
}

/**
 * Cloudflare's "are you human" check on the signup form. Most people see a quick tick; `onToken` gets
 * the token to send with the form ('' when it expires). Changing `resetKey` asks for a fresh check,
 * which is needed after every failed signup because a token works only once.
 */
export default function TurnstileWidget({ siteKey, language, onToken, resetKey = 0 }) {
  const box = useRef(null)
  const widget = useRef(null)
  const tokenHandler = useRef(onToken)
  tokenHandler.current = onToken

  useEffect(() => {
    if (!siteKey) return undefined
    let cancelled = false
    loadTurnstile().then((turnstile) => {
      if (cancelled || !box.current) return
      widget.current = turnstile.render(box.current, {
        sitekey: siteKey,
        theme: 'dark',
        language: language || 'auto',
        callback: (token) => tokenHandler.current(token),
        'expired-callback': () => tokenHandler.current(''),
        'error-callback': () => tokenHandler.current(''),
      })
    }).catch(() => tokenHandler.current(''))
    return () => {
      cancelled = true
      if (widget.current != null) window.turnstile?.remove(widget.current)
      widget.current = null
    }
  }, [siteKey, language])

  useEffect(() => {
    if (resetKey && widget.current != null) {
      tokenHandler.current('')
      window.turnstile?.reset(widget.current)
    }
  }, [resetKey])

  return <div className="auth-turnstile" ref={box} />
}
