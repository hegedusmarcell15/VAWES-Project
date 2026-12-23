import { useState } from 'react'
import { useLanguage } from '../LanguageContext.jsx'
import { usePlayerActions, usePlayerState, usePlayerTime } from '../PlayerContext.jsx'
import { useTheme } from '../ThemeContext.jsx'
import { fmtClock } from '../catalogUtils.js'
import { useText } from '../text.js'
import { toast } from '../toast.js'
import ColorPicker from './ColorPicker.jsx'
import { CoverBackdropSwitch } from './CoverBackdrop.jsx'
import Icon from './Icon.jsx'
import PlaybackSettings from './PlaybackSettings.jsx'
import '../settings.css'

const PLAYBACK_TITLE = { hu: 'Lejátszás', en: 'Playback', zh: '播放' }
const SHORTCUT_TEXT = {
  search: { hu: 'Gyorskereső', en: 'Quick search', zh: '快速搜索' },
  undo: { hu: 'Visszavonás', en: 'Undo', zh: '撤销' },
  duck: { hu: 'Halkabban, majd vissza', en: 'Play quieter, and back', zh: '调低音量 / 恢复' },
  queue: { hu: 'Lejátszási sor megnyitása vagy bezárása', en: 'Open or close the queue panel', zh: '打开或关闭播放队列' },
  menu: { hu: 'Dal, album vagy lista lehetőségei', en: 'Options for a song, album or playlist', zh: '歌曲、专辑或歌单的选项' },
  select: { hu: 'Több dal kijelölése', en: 'Select several songs', zh: '选择多首歌曲' },
  rightClick: { hu: 'Jobb klikk', en: 'Right-click', zh: '右键点击' },
  click: { hu: 'Kattintás', en: 'Click', zh: '点击' },
}
const SPEEDS = [0.75, 1, 1.25, 1.5]
const SLEEP_MINUTES = [0, 15, 30, 60]

/** The settings window. `tab` is 'appearance', 'playback' or 'shortcuts'. */
export default function SettingsModal({ tab, onTabChange, onClose }) {
  const { language, t } = useLanguage()
  const tabs = [
    { id: 'appearance', icon: 'eye', label: t('appearance') },
    { id: 'playback', icon: 'disc', label: PLAYBACK_TITLE[language] ?? PLAYBACK_TITLE.en },
    { id: 'shortcuts', icon: 'text', label: t('keyboardShortcuts') },
  ]

  const closeOnBackdrop = (event) => {
    if (event.target === event.currentTarget) onClose()
  }

  return (
    <div className="settings-backdrop" role="presentation" onMouseDown={closeOnBackdrop}>
      <section className="settings glass" role="dialog" aria-modal="true" aria-labelledby="settings-title">
        <header className="settings-header">
          <h2 id="settings-title">{t('preferences')}</h2>
          <button className="settings-close" type="button" aria-label={t('close')} onClick={onClose}>
            <Icon name="close" size={20} />
          </button>
        </header>

        <nav className="settings-nav" aria-label={t('preferences')}>
          {tabs.map(({ id, icon, label }) => (
            <button key={id} type="button" aria-current={tab === id ? 'page' : undefined} onClick={() => onTabChange(id)}>
              <Icon name={icon} size={18} />{label}
            </button>
          ))}
        </nav>

        <div className="settings-page" key={tab}>
          {tab === 'appearance' && <AppearancePage />}
          {tab === 'playback' && <PlaybackPage />}
          {tab === 'shortcuts' && <ShortcutsPage />}
        </div>
      </section>
    </div>
  )
}

function AppearancePage() {
  const { t } = useLanguage()
  const { theme, setTheme, themes, customTheme, updateCustomColor, christmas, setChristmas } = useTheme()
  const [playStyle, setPlayStyle] = useState(() => localStorage.getItem('vawes-play-style') ?? 'prism')

  const choosePlayStyle = (style) => {
    setPlayStyle(style)
    localStorage.setItem('vawes-play-style', style)
    window.dispatchEvent(new CustomEvent('vawes-play-style-change', { detail: style }))
  }

  const toggleChristmas = () => {
    setChristmas(!christmas)
    if (!christmas) toast(t('christmasOn'))
  }

  const customColors = [
    { key: 'background', label: t('backgroundColor'), value: customTheme.background },
    { key: 'violet', label: t('primaryColor'), value: customTheme.violet },
    { key: 'cyan', label: t('secondaryColor'), value: customTheme.cyan },
    { key: 'pink', label: t('accentColor'), value: customTheme.pink },
  ]

  return (
    <>
      <p className="settings-intro">{t('appearanceDescription')}</p>
      <div className="theme-list">
        {Object.entries(themes).map(([id, option]) => (
          <ThemeButton
            key={id}
            name={t(option.labelKey)}
            colors={[option.background, option.palette.violet, option.palette.cyan, option.palette.pink]}
            selected={theme === id}
            onClick={() => setTheme(id)}
          />
        ))}
        <ThemeButton
          name={t('customTheme')}
          colors={[customTheme.background, customTheme.violet, customTheme.cyan, customTheme.pink]}
          selected={theme === 'custom'}
          onClick={() => setTheme('custom')}
        />
      </div>
      {theme === 'custom' && <ColorPicker colors={customColors} onChange={updateCustomColor} />}

      <SettingRow title={t('playButtonStyle')}>
        <Choices
          label={t('playButtonStyle')}
          value={playStyle}
          onChange={choosePlayStyle}
          options={[
            ['prism', <PlayIcon style="prism" />, t('stylePrism')],
            ['halo', <PlayIcon style="halo" />, t('styleHalo')],
            ['solid', <PlayIcon style="solid" />, t('styleSolid')],
            ['minimal', <PlayIcon style="minimal" />, t('styleMinimal')],
          ]}
        />
      </SettingRow>
      <CoverBackdropSwitch />
      <SettingRow title={t('christmasMode')} text={christmas ? t('christmasThemeNote') : t('christmasModeDescription')}>
        <Switch label={t('christmasMode')} on={christmas} onClick={toggleChristmas} />
      </SettingRow>
    </>
  )
}

function PlaybackPage() {
  const { t } = useLanguage()
  const { speed, sleepMinutes, resume } = usePlayerState()
  const { sleepRemaining } = usePlayerTime()
  const { setSpeed, setSleepTimer, setResume } = usePlayerActions()

  const chooseSleepTimer = (minutes) => {
    setSleepTimer(minutes)
    toast(minutes ? t('sleepSet', minutes) : t('sleepCleared'))
  }

  return (
    <>
      <SettingRow title={t('playbackSpeed')}>
        <Choices
          label={t('playbackSpeed')}
          value={speed}
          onChange={setSpeed}
          options={SPEEDS.map((option) => [option, `${option}×`])}
        />
      </SettingRow>
      <SettingRow title={t('sleepTimer')} text={sleepRemaining > 0 ? `${t('sleepEndsIn')} ${fmtClock(sleepRemaining)}` : ''}>
        <Choices
          label={t('sleepTimer')}
          value={sleepMinutes || 0}
          onChange={chooseSleepTimer}
          options={SLEEP_MINUTES.map((minutes) => [minutes, minutes === 0 ? t('off') : `${minutes} ${t('minutesShort')}`])}
        />
      </SettingRow>
      <SettingRow title={t('resumePlayback')} text={t('resumePlaybackDescription')}>
        <Switch label={t('resumePlayback')} on={resume} onClick={() => setResume(!resume)} />
      </SettingRow>
      <PlaybackSettings />
    </>
  )
}

function ShortcutsPage() {
  const { t } = useLanguage()
  const say = useText(SHORTCUT_TEXT)
  const shortcuts = [
    [['Ctrl', 'K'], say('search')],
    [['Ctrl', 'Z'], say('undo')],
    [['Space'], t('shortcutPlayPause')],
    [['←', '→'], t('shortcutSeek')],
    [['Shift', '←', '→'], t('shortcutSeekLong')],
    [['↑', '↓'], t('shortcutVolume')],
    [['N', 'P'], t('shortcutNextPrev')],
    [['M'], t('shortcutMute')],
    [['D'], say('duck')],
    [['S'], t('shortcutShuffle')],
    [['R'], t('shortcutRepeat')],
    [['0', '–', '9'], t('shortcutJump')],
    [['Q'], say('queue')],
    [['F'], t('shortcutFavorite')],
    [['/'], t('shortcutSearch')],
    [['?'], t('shortcutHelp')],
    [[say('rightClick')], say('menu')],
    [['Ctrl / Shift', say('click')], say('select')],
  ]

  return (
    <>
      <p className="settings-intro">{t('shortcutsDescription')}</p>
      {shortcuts.map(([keys, label]) => (
        <div className="shortcut-row" key={label}>
          <span>{label}</span>
          <span className="shortcut-keys">{keys.map((key) => <kbd key={key}>{key}</kbd>)}</span>
        </div>
      ))}
    </>
  )
}

// ---- Small building blocks ----

function SettingRow({ title, text, children }) {
  return (
    <div className="appearance-row">
      <span><strong>{title}</strong>{text && <small>{text}</small>}</span>
      {children}
    </div>
  )
}

function Switch({ label, on, onClick }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} className={`switch ${on ? 'on' : ''}`} onClick={onClick}>
      <span className="switch-thumb" />
    </button>
  )
}

// A small picture of the play button in one of its styles.
function PlayIcon({ style }) {
  return <span className={`style-swatch play-style-${style}`}><Icon name="play" size={12} /></span>
}

// A row of buttons where one is picked. Each option is [value, content, name for screen readers].
// The name is only needed when the content is a picture.
function Choices({ label, value, options, onChange }) {
  return (
    <div className="choices" role="group" aria-label={label}>
      {options.map(([id, content, name]) => (
        <button key={id} type="button" title={name} aria-label={name} aria-pressed={value === id} onClick={() => onChange(id)}>{content}</button>
      ))}
    </div>
  )
}

// A theme shown as a tiny version of the app: menu, two covers and the player.
function ThemeButton({ name, colors, selected, onClick }) {
  const [background, main, second, accent] = colors

  return (
    <button type="button" className="theme-button" aria-pressed={selected} onClick={onClick}>
      <span className="mini-app" style={{ '--bg': background, '--main': main, '--second': second, '--pop': accent }}>
        <span className="mini-menu" />
        <span className="mini-cover" />
        <span className="mini-cover" />
        <span className="mini-player" />
      </span>
      <span className="theme-name">{name}{selected && <Icon name="check" size={16} />}</span>
    </button>
  )
}
