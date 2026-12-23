import { useCallback } from 'react'
import { useLanguage } from './LanguageContext.jsx'

/**
 * Text that belongs to one feature: { key: { hu, en, zh } }. A value can be a function.
 * const say = useText(TEXT); say('title'); say('count', 3)
 */
export function useText(texts) {
  const { language } = useLanguage()
  return useCallback((key, ...values) => {
    const text = texts[key]?.[language] ?? texts[key]?.en ?? key
    return typeof text === 'function' ? text(...values) : text
  }, [texts, language])
}
