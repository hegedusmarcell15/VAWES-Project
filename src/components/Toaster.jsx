import { useEffect, useRef, useState } from 'react'
import Icon from './Icon.jsx'
import { toastEventName } from '../toast.js'

let nextId = 0

export default function Toaster() {
  const [items, setItems] = useState([])
  const timers = useRef(new Map())

  useEffect(() => {
    const dismiss = (id) => {
      const timer = timers.current.get(id)
      if (timer) window.clearTimeout(timer)
      timers.current.delete(id)
      setItems((current) => current.filter((item) => item.id !== id))
    }
    const onToast = (event) => {
      const { message, tone = 'success', action = null } = event.detail ?? {}
      if (!message) return
      const id = ++nextId
      // The same message again takes the place of the old one.
      setItems((current) => [...current.filter((item) => item.message !== message).slice(-2), { id, message, tone, action }])
      timers.current.set(id, window.setTimeout(() => dismiss(id), action ? 7000 : 2800))
    }
    window.addEventListener(toastEventName, onToast)
    return () => {
      window.removeEventListener(toastEventName, onToast)
      timers.current.forEach((timer) => window.clearTimeout(timer))
      timers.current.clear()
    }
  }, [])

  if (!items.length) return null

  return (
    <div className="toaster" aria-live="polite" aria-atomic="false">
      {items.map((item) => (
        <div key={item.id} className={`toast glass toast-${item.tone}`} role="status">
          <span className="toast-icon"><Icon name={item.tone === 'error' ? 'close' : 'check'} size={14} /></span>
          <span>{item.message}</span>
          {item.action && (
            <button
              className="toast-action"
              type="button"
              onClick={() => {
                item.action.run()
                setItems((current) => current.filter((other) => other.id !== item.id))
              }}
            >
              {item.action.label}
            </button>
          )}
        </div>
      ))}
    </div>
  )
}
