import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { apiGet } from '../api/client.js'
import { useLanguage } from '../LanguageContext.jsx'
import AuthLayout from '../components/AuthLayout.jsx'
import PasswordField from '../components/PasswordField.jsx'

export default function ResetPassword() {
  const { t } = useLanguage()
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const token = searchParams.get('token') || ''

  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [visible, setVisible] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const redirectTimer = useRef(null)

  useEffect(() => {
    return () => {
      if (redirectTimer.current) {
        clearTimeout(redirectTimer.current)
      }
    }
  }, [])

  const handleSubmit = async (event) => {
    event.preventDefault()
    setError('')
    setSuccess('')

    if (password !== confirmPassword) {
      setError(t('authPasswordMismatch'))
      return
    }

    setBusy(true)

    try {
      await apiGet('auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, newPassword: password }),
      })

      setSuccess(t('resetSuccess'))
      setPassword('')
      setConfirmPassword('')

      redirectTimer.current = setTimeout(
        () => navigate('/login', { replace: true }),
        2500
      )
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthLayout title={t('resetTitle')} text={t('resetDescription')}>
      {!token ? (
        <>
          <p className="auth-feedback is-error" role="alert">{t('resetMissingToken')}</p>
          <p className="signin-footer">
            <Link to="/forgot-password">{t('resetRequestNew')}</Link>
          </p>
        </>
      ) : (
        <form className="auth-form" onSubmit={handleSubmit}>
          <PasswordField
            label={t('resetNewPassword')}
            autoComplete="new-password"
            minLength={10}
            pattern="(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9]).{10,128}"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            disabled={busy || !!success}
            visible={visible}
            onToggle={() => setVisible(!visible)}
          />

          <PasswordField
            label={t('resetConfirmPassword')}
            autoComplete="new-password"
            minLength={10}
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
            disabled={busy || !!success}
            visible={visible}
            onToggle={() => setVisible(!visible)}
          />

          <small className="auth-strength">{t('resetStrength')}</small>

          {error && <p className="auth-feedback is-error" role="alert">{error}</p>}
          {success && <p className="auth-feedback is-success" role="status">{success}</p>}

          <button className="auth-submit" type="submit" disabled={busy || !!success}>
            {busy ? t('resetSending') : t('resetSubmit')}
          </button>
        </form>
      )}

      <p className="signin-footer">
        <Link to="/login">{t('resetBackToSignIn')}</Link>
      </p>
    </AuthLayout>
  )
}
