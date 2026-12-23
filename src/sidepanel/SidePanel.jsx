import { lazy, Suspense, useEffect } from 'react'
import { useLanguage } from '../LanguageContext.jsx'
import { usePlayerState } from '../PlayerContext.jsx'
import Icon from '../components/Icon.jsx'
import { useText } from '../text.js'
import { closeSidePanel, showSidePanel, toggleSidePanel, useIsDesktop, useSidePanel } from './panelState.js'
import './sidepanel.css'

// Each tab is downloaded the first time it is opened.
const QueueTab = lazy(() => import('./QueueTab.jsx'))
const LyricsPanel = lazy(() => import('../nowplaying/LyricsPanel.jsx'))
const FriendsTab = lazy(() => import('./FriendsTab.jsx'))

const TABS = ['queue', 'lyrics', 'friends']
const TEXT = {
  panel: { hu: 'Oldalsó panel', en: 'Side panel', zh: '侧边面板' },
  close: { hu: 'Panel bezárása', en: 'Close panel', zh: '关闭面板' },
  queue: { hu: 'Sor', en: 'Queue', zh: '队列' },
  lyrics: { hu: 'Dalszöveg', en: 'Lyrics', zh: '歌词' },
  friends: { hu: 'Barátok', en: 'Friends', zh: '好友' },
}

/** Queue, lyrics and friends beside the page. Phones use the full-screen player instead. */
export default function SidePanel() {
  const { open, tab } = useSidePanel()
  const desktop = useIsDesktop()
  const { current } = usePlayerState()

  useEffect(() => {
    const onToggle = (event) => toggleSidePanel(event.detail?.tab)
    window.addEventListener('vawes-side-panel', onToggle)
    return () => window.removeEventListener('vawes-side-panel', onToggle)
  }, [])

  if (!open || !desktop || !current) return null
  return <Panel tab={tab} current={current} />
}

function Panel({ tab, current }) {
  const { t } = useLanguage()
  const say = useText(TEXT)

  const onTabKey = (event) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key]
    if (!step) return
    // The arrows would also seek in the song.
    event.preventDefault()
    event.stopPropagation()
    const next = TABS[(TABS.indexOf(tab) + step + TABS.length) % TABS.length]
    showSidePanel(next)
    document.getElementById(`side-panel-tab-${next}`)?.focus()
  }

  return (
    <aside className="side-panel glass" aria-label={say('panel')}>
      <header className="side-panel-head">
        <div className="side-panel-tabs" role="tablist" aria-label={say('panel')} onKeyDown={onTabKey}>
          {TABS.map((name) => (
            <button
              key={name}
              id={`side-panel-tab-${name}`}
              type="button"
              role="tab"
              aria-selected={tab === name}
              aria-controls="side-panel-body"
              tabIndex={tab === name ? 0 : -1}
              onClick={() => showSidePanel(name)}
            >
              {say(name)}
            </button>
          ))}
        </div>
        <button className="side-panel-close" type="button" aria-label={say('close')} title={t('close')} onClick={closeSidePanel}>
          <Icon name="close" size={18} />
        </button>
      </header>
      <div className="side-panel-body" id="side-panel-body" role="tabpanel" aria-labelledby={`side-panel-tab-${tab}`}>
        <Suspense fallback={null}>
          {tab === 'queue' && <QueueTab />}
          {tab === 'lyrics' && <LyricsPanel song={current} />}
          {tab === 'friends' && <FriendsTab />}
        </Suspense>
      </div>
    </aside>
  )
}
