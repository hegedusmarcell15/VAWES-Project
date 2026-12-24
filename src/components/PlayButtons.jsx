import { shuffleSongs } from '../catalogUtils.js'
import { useLanguage } from '../LanguageContext.jsx'
import { isQueued } from '../library/libraryUtils.js'
import { usePlayerActions, usePlayerState } from '../PlayerContext.jsx'
import Icon from './Icon.jsx'

/** Play and shuffle for a list of songs. While the list plays, Play turns into Pause. */
export default function PlayButtons({ songs, onStart }) {
  const { playing, queue } = usePlayerState()
  const { playQueue, toggle } = usePlayerActions()
  const { t } = useLanguage()
  const isThis = isQueued(songs, queue)
  const label = t(isThis && playing ? 'pause' : 'play')

  const start = (list) => { playQueue(list); onStart?.() }

  return (
    <>
      <button className="lib-button is-main" type="button" disabled={!songs.length} onClick={() => (isThis ? toggle() : start(songs))}>
        <Icon name={isThis && playing ? 'pause' : 'play'} size={17} />{label}
      </button>
      <button className="lib-button is-icon" type="button" disabled={!songs.length} aria-label={t('shuffle')} title={t('shuffle')} onClick={() => start(shuffleSongs(songs))}>
        <Icon name="shuffle" size={18} />
      </button>
    </>
  )
}
