import { useMemo } from 'react'
import { usePrefs } from '../prefs/PrefsContext.jsx'
import { useText } from '../text.js'

const TEXT = {
  blocked: { hu: 'Letiltva: lejátszáskor kimarad', en: 'Blocked: skipped when playing', zh: '已屏蔽：播放时会跳过' },
  ai: { hu: 'MI-zene: a beállításod szerint kimarad', en: 'AI music: skipped because of your setting', zh: 'AI 音乐：按你的设置会跳过' },
  onlyAi: {
    hu: 'Itt csak MI-vel készült zene van, és azt most elrejted.',
    en: 'There is only AI-made music here, and you are hiding it.',
    zh: '这里只有 AI 制作的音乐，而你已将其隐藏。',
  },
}

/** How song lists treat hidden AI music and songs you blocked. */
export function useSongVisibility() {
  const { prefs, isHidden } = usePrefs()
  const say = useText(TEXT)
  return useMemo(() => ({
    withoutAi: (songs) => (prefs.hideAi ? songs.filter((song) => !song.is_ai) : songs),
    /** The tooltip of a dimmed row, or undefined for a normal song. */
    dimTitle: (song) => {
      if (!isHidden(song)) return undefined
      return isHidden({ ...song, is_ai: false }) ? say('blocked') : say('ai')
    },
    onlyAiText: say('onlyAi'),
  }), [prefs, isHidden, say])
}
