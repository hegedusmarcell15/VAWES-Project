import { useLanguage } from '../LanguageContext.jsx'
import Icon from './Icon.jsx'

/** A password input with an eye button. Extra props (name, value, onChange...) go to the input. */
export default function PasswordField({ label, visible, onToggle, ...inputProps }) {
  const { t } = useLanguage()

  return (
    <label className="auth-field">
      <span>{label}</span>
      <span className="auth-password-wrap">
        <input type={visible ? 'text' : 'password'} maxLength={128} required {...inputProps} />
        <button
          type="button"
          className="auth-toggle-password"
          aria-label={visible ? t('authHidePassword') : t('authShowPassword')}
          onClick={onToggle}
          disabled={inputProps.disabled}
        >
          <Icon name={visible ? 'eyeOff' : 'eye'} size={20} />
        </button>
      </span>
    </label>
  )
}
