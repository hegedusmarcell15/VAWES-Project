import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../AuthContext.jsx'
import { isAllowedAdmin } from '../adminAccess.js'
import { useLanguage } from '../LanguageContext.jsx'
import AuthLayout from '../components/AuthLayout.jsx'
import PasswordField from '../components/PasswordField.jsx'

export default function AdminLogin() {
  const navigate = useNavigate()
  const { t } = useLanguage()
  const { login, logout } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [visible, setVisible] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const handleSubmit = async (event) => {
    event.preventDefault()
    setError('')
    setBusy(true)

    try {
      const user = await login(email.trim(), password, false)
      if (!isAllowedAdmin(user)) {
        await logout()
        setError(t('adminAccessDenied'))
        return
      }
      navigate('/admin', { replace: true })
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthLayout title={t('adminLoginTitle')} text={t('adminLoginDescription')}>
      <form className="auth-form" onSubmit={handleSubmit}>
        <label className="auth-field">
          <span>{t('adminEmail')}</span>
          <input
            type="email"
            name="email"
            autoComplete="username"
            maxLength={255}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />
        </label>

        <PasswordField
          label={t('authPassword')}
          name="password"
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          visible={visible}
          onToggle={() => setVisible(!visible)}
        />

        {error && (
          <div className="auth-feedback-group" role="alert">
            <p className="auth-feedback is-error">{error}</p>
            {error === t('adminAccessDenied') && (
              <p className="auth-feedback-hint">{t('adminAccessDeniedHint')}</p>
            )}
          </div>
        )}
        <button className="auth-submit" type="submit" disabled={busy}>
          {busy ? t('adminSigningIn') : t('adminLoginButton')}
        </button>
      </form>

      <p className="signin-footer">
        <Link to="/login">{t('adminBackToLogin')}</Link>
      </p>
    </AuthLayout>
  )
}
