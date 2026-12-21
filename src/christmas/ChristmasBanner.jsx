import { useMemo } from 'react'
import { useCatalog } from '../CatalogContext.jsx'
import { useLanguage } from '../LanguageContext.jsx'
import { usePlayerActions } from '../PlayerContext.jsx'
import { useTheme } from '../ThemeContext.jsx'
import Icon from '../components/Icon.jsx'
import { christmasPhase, isFestiveSong } from '../christmasUtils.js'
import { Landscape } from './ChristmasScene.jsx'

const BULBS = Array.from({ length: 24 }, (_, index) => index)

/** The Christmas card on the Home page: a greeting, the days left and a button for festive songs. */
export default function ChristmasBanner() {
  const { christmas } = useTheme()
  const { t } = useLanguage()
  const { catalog } = useCatalog()
  const { play } = usePlayerActions()
  const festiveSongs = useMemo(() => catalog.songs.filter(isFestiveSong), [catalog.songs])
  if (!christmas) return null

  const { phase, days } = christmasPhase()
  const messages = {
    countdown: [t('xmasHolidays'), t('xmasCountdown', days)],
    tomorrow: [t('xmasTomorrow'), t('xmasMerrySub')],
    christmas: [t('xmasMerry'), t('xmasMerrySub')],
    newyear: [t('xmasNewYear'), t('xmasNewYearSub')],
    holidays: [t('xmasHolidays'), t('xmasMerrySub')],
  }
  const [title, text] = messages[phase]

  return (
    <section className="xmas-card" aria-label={title}>
      {/* The number comes first, so it stands behind the snow */}
      {phase === 'countdown' && <strong className="xmas-days" aria-hidden="true">{days}</strong>}
      <Landscape />
      <div className="xmas-lights" aria-hidden="true">
        {BULBS.map((bulb) => <span key={bulb} />)}
      </div>

      <div className="xmas-copy">
        <h2>{title}</h2>
        <p>{text}</p>
        {festiveSongs.length > 0 ? (
          <button className="xmas-play" type="button" onClick={() => play(festiveSongs[0], festiveSongs)}>
            <Icon name="play" size={18} />{t('xmasPlay', festiveSongs.length)}
          </button>
        ) : (
          <p className="xmas-hint">{t('xmasNoTracks')}</p>
        )}
      </div>
    </section>
  )
}
