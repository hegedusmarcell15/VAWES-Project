import { useMemo } from 'react'
import { useCatalog } from '../CatalogContext.jsx'
import { useLanguage } from '../LanguageContext.jsx'
import { usePlayerActions } from '../PlayerContext.jsx'
import { useTheme } from '../ThemeContext.jsx'
import { christmasPhase, isFestiveSong } from '../christmasUtils.js'

// Festive greeting for the Home page, with a countdown and a one-tap festive queue.
export default function ChristmasBanner() {
  const { christmas } = useTheme()
  const { t } = useLanguage()
  const { catalog } = useCatalog()
  const { play } = usePlayerActions()
  const festive = useMemo(() => catalog.songs.filter(isFestiveSong), [catalog.songs])
  if (!christmas) return null

  const { phase, days } = christmasPhase()
  const title = {
    christmas: t('xmasMerry'),
    newyear: t('xmasNewYear'),
    tomorrow: t('xmasTomorrow'),
    countdown: t('xmasHolidays'),
    holidays: t('xmasHolidays'),
  }[phase]
  const subtitle = {
    christmas: t('xmasMerrySub'),
    newyear: t('xmasNewYearSub'),
    tomorrow: t('xmasMerrySub'),
    countdown: t('xmasCountdown', days),
    holidays: t('xmasMerrySub'),
  }[phase]

  return (
    <section className="xmas-banner" aria-label={title}>
      <span className="xmas-banner-tree" aria-hidden="true">🎄</span>
      <div className="xmas-banner-copy">
        <p className="eyebrow">{t('xmasEyebrow')}</p>
        <h2>{title}</h2>
        <p>{festive.length > 0 ? subtitle : t('xmasNoTracks')}</p>
      </div>
      {festive.length > 0 && (
        <button className="chip on xmas-play" type="button" onClick={() => play(festive[0], festive)}>
          {t('xmasPlay', festive.length)}
        </button>
      )}
    </section>
  )
}
