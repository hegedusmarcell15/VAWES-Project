// The building blocks of the settings pages.

/** One setting: its name on the left, its control on the right. */
export function SettingRow({ title, text, children }) {
  return (
    <div className="appearance-row">
      <span><strong>{title}</strong>{text && <small>{text}</small>}</span>
      {children}
    </div>
  )
}

export function Switch({ label, on, onClick }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} className={`switch ${on ? 'on' : ''}`} onClick={onClick}>
      <span className="switch-thumb" />
    </button>
  )
}

/**
 * A row of buttons where one is picked. Each option is [value, content, name for screen readers].
 * The name is only needed when the content is a picture.
 */
export function Choices({ label, value, options, onChange }) {
  return (
    <div className="choices" role="group" aria-label={label}>
      {options.map(([id, content, name]) => (
        <button key={id} type="button" title={name} aria-label={name} aria-pressed={value === id} onClick={() => onChange(id)}>{content}</button>
      ))}
    </div>
  )
}
