import { useText } from '../text.js'
import './smart.css'

const TEXT = {
  label: { hu: 'MI', en: 'AI', zh: 'AI' },
  title: { hu: 'Mesterséges intelligenciával készült', en: 'Made with AI', zh: '由 AI 制作' },
}

/** A quiet mark on songs made with AI. */
export default function AiLabel({ song }) {
  const say = useText(TEXT)
  if (!song?.is_ai) return null
  return <span className="smart-badge" role="img" title={say('title')} aria-label={say('title')}>{say('label')}</span>
}
