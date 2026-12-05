import { useEffect, useRef, useState } from 'react'
import { useAuth } from '../AuthContext.jsx'
import { useLanguage } from '../LanguageContext.jsx'
import { cleanCode, isCompleteCode } from '../auth/code.js'

const RESEND_SECONDS = 60

/** "Type the code we emailed you": shown after signup and after signing in to an unconfirmed account. */
export default function ConfirmCodeForm({ email, rememberMe, onConfirmed, onBack }) {
  const { confirmEmail, resendCode } = useAuth()
  const { t } = useLanguage()
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [wait, setWait] = useState(RESEND_SECONDS)
  const input = useRef(null)

  useEffect(() => { input.current?.focus() }, [])
  useEffect(() => {
    if (wait <= 0) return undefined
    const timer = setTimeout(() => setWait((left) => left - 1), 1000)
    return () => clearTimeout(timer)
  }, [wait])

  const submit = async (event) => {
    event.preventDefault()
    if (!isCompleteCode(code) || busy) return
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await confirmEmail(email, cleanCode(code), rememberMe)
      onConfirmed()
    } catch (requestError) {
      setError(requestError.message)
      setCode('')
      input.current?.focus()
    } finally {
      setBusy(false)
    }
  }

  const resend = async () => {
    setError('')
    setNotice('')
    setWait(RESEND_SECONDS)
    try {
      await resendCode(email)
      setNotice(t('authCodeResent'))
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  return (
    <form className="auth-form" onSubmit={submit}>
      <h2 className="auth-code-title">{t('authCodeTitle')}</h2>
      <p className="auth-description">{t('authCodeSent', email)}</p>
      <label className="auth-field">
        <span>{t('authCodeLabel')}</span>
        <input
          ref={input}
          className="auth-code-input"
          type="text"
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9 \-]*"
          maxLength={11}
          placeholder="••••••"
          value={code}
          onChange={(event) => setCode(event.target.value.replace(/[^\d\s-]/g, '').slice(0, 11))}
          required
        />
      </label>
      {error && <p className="auth-feedback is-error" role="alert">{error}</p>}
      {notice && <p className="auth-feedback is-success" role="status">{notice}</p>}
      <button className="auth-submit" type="submit" disabled={busy || !isCompleteCode(code)}>
        {busy ? '…' : t('authCodeConfirm')}
      </button>
      <div className="auth-code-actions">
        <button className="auth-link-button" type="button" onClick={resend} disabled={wait > 0}>
          {wait > 0 ? t('authCodeResendIn', wait) : t('authCodeResend')}
        </button>
        <button className="auth-link-button" type="button" onClick={onBack}>{t('authCodeBack')}</button>
      </div>
    </form>
  )
}
