import { useMemo } from 'react'
import { useLanguage } from '../LanguageContext.jsx'
import { usePlayerState } from '../PlayerContext.jsx'
import Icon from '../components/Icon.jsx'
import { upcomingOf } from '../player/queue.js'
import { toggleSidePanel, useSidePanel } from './panelState.js'

/** The queue button of the desktop player bar. It opens and closes the side panel. */
export default function SidePanelButton() {
  const { t } = useLanguage()
  const { open, tab } = useSidePanel()
  const { queue, current } = usePlayerState()
  const count = useMemo(() => upcomingOf(queue, current).length, [queue, current])
  const showsQueue = open && tab === 'queue'

  return (
    <button
      type="button"
      className={`player-extra side-panel-button ${showsQueue ? 'is-active' : ''}`}
      aria-label={count ? `${t('queue')} (${count})` : t('queue')}
      aria-pressed={showsQueue}
      title={`${t('queue')} (Q)`}
      onClick={() => toggleSidePanel('queue')}
    >
      <Icon name="queue" />
      {count > 0 && <span className="queue-badge" aria-hidden="true">{count > 99 ? '99+' : count}</span>}
    </button>
  )
}
