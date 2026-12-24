import { useRef } from 'react'
import { useLanguage } from '../LanguageContext.jsx'
import Icon from './Icon.jsx'

/** A search box with an X that clears it. Escape clears it too. */
export default function SearchField({ value, onChange, label, inputRef, autoFocus = false, onKeyDown }) {
  const { t } = useLanguage()
  const ownRef = useRef(null)
  const ref = inputRef ?? ownRef
  const clear = () => { onChange(''); ref.current?.focus() }

  return (
    <label className="lib-search">
      <Icon name="search" size={18} />
      <input
        ref={ref}
        value={value}
        autoFocus={autoFocus}
        autoComplete="off"
        enterKeyHint="search"
        placeholder={label}
        aria-label={label}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && value) { event.stopPropagation(); clear() } else onKeyDown?.(event)
        }}
      />
      {value && <button type="button" aria-label={t('libClearSearch')} onClick={clear}><Icon name="close" size={15} /></button>}
    </label>
  )
}
