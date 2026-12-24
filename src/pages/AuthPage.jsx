import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../AuthContext.jsx'
import { useLanguage } from '../LanguageContext.jsx'
import AuthLayout from '../components/AuthLayout.jsx'
import ConfirmCodeForm from '../components/ConfirmCodeForm.jsx'
import PasswordField from '../components/PasswordField.jsx'
import TurnstileWidget from '../components/TurnstileWidget.jsx'
import { apiGet } from '../api/client.js'

// At least 10 characters with a lowercase letter, an uppercase letter and a number.
const PASSWORD_PATTERN = '(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9]).{10,128}'

function passwordScore(password) {
  return [
    password.length >= 10,
    /[a-z]/.test(password) && /[A-Z]/.test(password),
    /\d/.test(password),
    /[^a-zA-Z0-9]/.test(password),
  ].filter(Boolean).length
}

export default function AuthPage() {
  const location = useLocation()
  const isRegister = location.pathname === '/register'
  // The page that asked for signing in.
  const next = location.state?.from ?? '/'
  const navigate = useNavigate()
  const { t, language } = useLanguage()
  const { login, register, authError } = useAuth()
  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [rememberMe, setRememberMe] = useState(false)
  const [visible, setVisible] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  // The address waiting for its 6-digit code; while set, the code screen replaces the form.
  const [pendingEmail, setPendingEmail] = useState('')
  // Spam guards on signup: Cloudflare's human check, a hidden trap field and how long the form was open.
  const [siteKey, setSiteKey] = useState('')
  const [humanToken, setHumanToken] = useState('')
  const [humanReset, setHumanReset] = useState(0)
  const [website, setWebsite] = useState('')
  const formOpenedAt = useRef(Date.now())

  useEffect(() => {
    if (!isRegister) return undefined
    formOpenedAt.current = Date.now()
    let cancelled = false
    apiGet('auth/signup-config')
      .then((config) => { if (!cancelled) setSiteKey(config?.turnstileSiteKey ?? '') })
      .catch(() => {})
    return () => { cancelled = true }
  }, [isRegister])
  const score = useMemo(() => passwordScore(password), [password])
  const strengthLabels = [t('authStrengthWeak'), t('authStrengthFair'), t('authStrengthGood'), t('authStrengthStrong')]

  const handleSubmit = async (event) => {
    event.preventDefault()
    setError('')
    setSuccess('')
    if (isRegister && password !== confirmPassword) {
      setError(t('authPasswordMismatch'))
      return
    }

    setBusy(true)
    try {
      if (isRegister) {
        const result = await register({
          username,
          email,
          password,
          turnstileToken: humanToken,
          website,
          formMs: Date.now() - formOpenedAt.current,
        })
        setPassword('')
        setConfirmPassword('')
        if (result?.needsConfirmation) setPendingEmail(result.email ?? email)
        else setSuccess(t('authRegisterSuccess'))
      } else {
        await login(identifier, password, rememberMe)
        navigate(next, { replace: true })
      }
    } catch (requestError) {
      if (requestError.code === 'email_unconfirmed' && requestError.email) {
        setPassword('')
        setPendingEmail(requestError.email)
      } else {
        setError(requestError.message)
      }
      // A Turnstile token works once, so a failed signup needs a fresh check.
      if (isRegister) setHumanReset((count) => count + 1)
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthLayout
      title={isRegister ? t('authRegisterTitle') : t('authLoginTitle')}
      text={isRegister ? '' : t('authWelcome')}
    >
      {pendingEmail ? (
        <ConfirmCodeForm
          email={pendingEmail}
          rememberMe={rememberMe}
          onConfirmed={() => navigate(next, { replace: true })}
          onBack={() => setPendingEmail('')}
        />
      ) : (
        <form className="auth-form" onSubmit={handleSubmit}>
          {isRegister ? (
            <>
              <label className="auth-field">
                <span>{t('authUsername')}</span>
                <input
                  type="text"
                  name="username"
                  autoComplete="username"
                  minLength={3}
                  maxLength={50}
                  pattern="[\p{L}\p{N}._\-]{3,50}"
                  value={username}
                  onChange={(event) => setUsername(event.target.value)}
                  required
                />
              </label>
              <label className="auth-field">
                <span>{t('authEmail')}</span>
                <input
                  type="email"
                  name="email"
                  autoComplete="email"
                  maxLength={255}
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  required
                />
              </label>
            </>
          ) : (
            <label className="auth-field">
              <span>{t('authEmailOrUsername')}</span>
              <input
                type="text"
                name="username"
                autoComplete="username"
                maxLength={255}
                value={identifier}
                onChange={(event) => setIdentifier(event.target.value)}
                required
              />
            </label>
          )}

          <PasswordField
            label={t('authPassword')}
            name="password"
            autoComplete={isRegister ? 'new-password' : 'current-password'}
            minLength={isRegister ? 10 : 1}
            pattern={isRegister ? PASSWORD_PATTERN : undefined}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            visible={visible}
            onToggle={() => setVisible(!visible)}
          />

          {isRegister && (
            <>
              <div className="auth-strength" aria-live="polite">
                <div className="auth-strength-heading">
                  <span>{t('authStrength')}</span>
                  <span>{password ? strengthLabels[Math.max(0, score - 1)] : ''}</span>
                </div>
                <div className="auth-strength-meter" role="progressbar" aria-label={t('authStrength')} aria-valuemin={0} aria-valuemax={4} aria-valuenow={score}>
                  {[0, 1, 2, 3].map((step) => <span key={step} className={step < score ? `level-${score}` : ''} />)}
                </div>
                <small>{t('authPasswordRule')}</small>
              </div>
              <PasswordField
                label={t('authConfirmPassword')}
                name="confirm-password"
                autoComplete="new-password"
                minLength={10}
                pattern={PASSWORD_PATTERN}
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                visible={visible}
                onToggle={() => setVisible(!visible)}
              />
            </>
          )}

          {!isRegister && (
            <div className="signin-options">
              <label className="auth-remember">
                <input type="checkbox" checked={rememberMe} onChange={(event) => setRememberMe(event.target.checked)} />
                <span>{t('authRememberMe')}</span>
              </label>
              <Link to="/forgot-password">{t('forgotTitle')}</Link>
            </div>
          )}

          {isRegister && (
            <>
              <div className="auth-trap" aria-hidden="true">
                <label>
                  Website
                  <input type="text" name="website" tabIndex={-1} autoComplete="off" value={website} onChange={(event) => setWebsite(event.target.value)} />
                </label>
              </div>
              <TurnstileWidget
                siteKey={siteKey}
                language={language === 'zh' ? 'zh-cn' : language}
                onToken={setHumanToken}
                resetKey={humanReset}
              />
            </>
          )}
          {(error || authError) && <p className="auth-feedback is-error" role="alert">{error || authError}</p>}
          {success && <p className="auth-feedback is-success" role="status">{success}</p>}
          <button className="auth-submit" type="submit" disabled={busy || (isRegister && Boolean(siteKey) && !humanToken)}>
            {busy ? '…' : isRegister ? t('authRegister') : t('authLogin')}
          </button>
        </form>
      )}

      <div className="signin-footer">
        <p>
          {isRegister ? t('authHaveAccount') : t('authNeedAccount')}{' '}
          <Link to={isRegister ? '/login' : '/register'}>{isRegister ? t('authLogin') : t('authRegister')}</Link>
        </p>
        {!isRegister && <p><Link to="/admin/login">{t('adminPortalLink')}</Link></p>}
      </div>
    </AuthLayout>
  )
}
