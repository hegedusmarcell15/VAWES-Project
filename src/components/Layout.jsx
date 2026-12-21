import { useEffect, useRef, useState } from 'react'
import { NavLink, Link, Outlet, useLocation, useNavigate, useNavigationType } from 'react-router-dom'
import Cover, { resolveCoverSrc } from './Cover.jsx'
import Player from './Player.jsx'
import Toaster from './Toaster.jsx'
import FollowAlongBar from './FollowAlongBar.jsx'
import ShareListeningToggle from './ShareListeningToggle.jsx'
import CoverBackdrop, { CoverBackdropSwitch } from './CoverBackdrop.jsx'
import PlaybackSettings from './PlaybackSettings.jsx'
import { useCatalog } from '../CatalogContext.jsx'
import { useLanguage } from '../LanguageContext.jsx'
import Icon from './Icon.jsx'
import ColorPicker from './ColorPicker.jsx'
import { useAuth } from '../AuthContext.jsx'
import { isAllowedAdmin } from '../adminAccess.js'
import { useTheme } from '../ThemeContext.jsx'
import { usePlayerActions, usePlayerState } from '../PlayerContext.jsx'
import { fmtClock } from '../catalogUtils.js'
import { toast } from '../toast.js'
import { clearProfileImage, imageProblem, shrinkImage, uploadProfileImage } from '../api/profile.js'
import { SongDragProvider, useDropTarget } from '../drag/SongDrag.jsx'

const SLEEP_OPTIONS = [0, 15, 30, 60]
const SPEED_OPTIONS = [0.75, 1, 1.25, 1.5]

export default function Layout() {
  const { catalog, status, error } = useCatalog()
  const { user, logout, refreshUser } = useAuth()
  const { language, setLanguage, t, playlistName } = useLanguage()
  const { theme, setTheme, customTheme, updateCustomColor, themes, christmas, setChristmas } = useTheme()
  const { speed, sleepMinutes, sleepRemaining, resume } = usePlayerState()
  const { setSpeed, setSleepTimer, setResume } = usePlayerActions()
  const navigate = useNavigate()
  const location = useLocation()
  const navigationType = useNavigationType()
  const [languageOpen, setLanguageOpen] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)
  const [profileSettingsOpen, setProfileSettingsOpen] = useState(false)
  // The photo now lives on the server (shared with the public profile page).
  // `legacyAvatar` is the old browser-only copy, kept only until it is migrated.
  const [legacyAvatar, setLegacyAvatar] = useState(() => localStorage.getItem('vawes-avatar') ?? '')
  const [avatarBusy, setAvatarBusy] = useState(false)
  const avatar = user?.avatarUrl ? resolveCoverSrc(user.avatarUrl) : (user ? legacyAvatar : '')
  const [avatarError, setAvatarError] = useState('')
  const [profileError, setProfileError] = useState('')
  const [appearanceOpen, setAppearanceOpen] = useState(false)
  const [shortcutsOpen, setShortcutsOpen] = useState(false)
  const [playStyle, setPlayStyle] = useState(() => localStorage.getItem('vawes-play-style') ?? 'prism')
  const [online, setOnline] = useState(() => navigator.onLine !== false)
  const languageRef = useRef(null)
  const profileRef = useRef(null)
  // Phone layout: the avatar sits at the top right of the page instead of in the tab bar.
  const phoneAvatarRef = useRef(null)
  const isTabPage = ['/', '/kereses', '/konyvtar', '/kedvencek'].includes(location.pathname)
  const contentRef = useRef(null)
  const languages = [['hu', 'Magyar'], ['en', 'English'], ['zh', '中文']]
  const handleAvatarChange = async (event) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file || avatarBusy) return
    const problem = imageProblem(file)
    if (problem) {
      setAvatarError(t(problem))
      return
    }
    setAvatarBusy(true)
    try {
      await uploadProfileImage('avatar', await shrinkImage(file))
      localStorage.removeItem('vawes-avatar')
      setLegacyAvatar('')
      await refreshUser()
      setAvatarError('')
    } catch (error) {
      setAvatarError(error.message)
    } finally {
      setAvatarBusy(false)
    }
  }
  const removeAvatar = async () => {
    if (avatarBusy) return
    setAvatarBusy(true)
    try {
      if (user?.avatarUrl) await clearProfileImage('avatar')
      localStorage.removeItem('vawes-avatar')
      setLegacyAvatar('')
      await refreshUser()
      setAvatarError('')
    } catch (error) {
      setAvatarError(error.message)
    } finally {
      setAvatarBusy(false)
    }
  }
  // One-time move of the old browser-only photo to the account, so the public
  // profile shows the same picture as the sidebar.
  const migratedAvatarFor = useRef(null)
  useEffect(() => {
    if (!user || user.avatarUrl || migratedAvatarFor.current === user.id) return
    const legacy = localStorage.getItem('vawes-avatar')
    if (!legacy || !legacy.startsWith('data:image/')) return
    migratedAvatarFor.current = user.id
    void (async () => {
      try {
        const blob = await (await fetch(legacy)).blob()
        const extension = blob.type === 'image/png' ? 'png' : 'jpg'
        await uploadProfileImage('avatar', new File([blob], `avatar.${extension}`, { type: blob.type || 'image/jpeg' }))
        localStorage.removeItem('vawes-avatar')
        setLegacyAvatar('')
        await refreshUser()
      } catch {
        // Keep the local copy and try again on the next visit.
      }
    })()
  }, [user, refreshUser])
  const handleSignOut = async () => {
    setProfileError('')
    try {
      await logout()
      setProfileOpen(false)
    } catch (signOutError) {
      setProfileError(signOutError.message)
    }
  }

  useEffect(() => {
    const openShortcuts = () => setShortcutsOpen(true)
    const focusSearch = () => {
      navigate('/kereses')
      window.setTimeout(() => window.dispatchEvent(new CustomEvent('vawes-focus-search-input')), 120)
    }
    window.addEventListener('vawes-shortcuts', openShortcuts)
    window.addEventListener('vawes-focus-search', focusSearch)
    return () => {
      window.removeEventListener('vawes-shortcuts', openShortcuts)
      window.removeEventListener('vawes-focus-search', focusSearch)
    }
  }, [navigate])

  const choosePlayStyle = (next) => {
    setPlayStyle(next)
    localStorage.setItem('vawes-play-style', next)
    window.dispatchEvent(new CustomEvent('vawes-play-style-change', { detail: next }))
  }

  useEffect(() => {
    const closeLanguageMenu = (event) => {
      if (!languageRef.current?.contains(event.target)) setLanguageOpen(false)
      if (!profileRef.current?.contains(event.target) && !phoneAvatarRef.current?.contains(event.target)) setProfileOpen(false)
    }
    document.addEventListener('pointerdown', closeLanguageMenu)
    const closeAppearance = (event) => {
      if (event.key === 'Escape') {
        setLanguageOpen(false)
        setProfileOpen(false)
        setAppearanceOpen(false)
        setShortcutsOpen(false)
        setProfileSettingsOpen(false)
      }
    }
    document.addEventListener('keydown', closeAppearance)
    return () => {
      document.removeEventListener('pointerdown', closeLanguageMenu)
      document.removeEventListener('keydown', closeAppearance)
    }
  }, [])

  useEffect(() => {
    const goOnline = () => {
      setOnline(true)
      toast(t('backOnline'))
    }
    const goOffline = () => setOnline(false)
    window.addEventListener('online', goOnline)
    window.addEventListener('offline', goOffline)
    return () => {
      window.removeEventListener('online', goOnline)
      window.removeEventListener('offline', goOffline)
    }
  }, [t])

  // Restore the content scroll position on back/forward, and start fresh on links.
  useEffect(() => {
    const key = `vawes-scroll:${location.pathname}${location.search}`
    const saved = navigationType === 'POP'
      ? (() => {
          try {
            return JSON.parse(sessionStorage.getItem(key) ?? 'null')
          } catch {
            return null
          }
        })()
      : null
    const apply = () => {
      if (saved) {
        if (contentRef.current) contentRef.current.scrollTop = saved.content ?? 0
        window.scrollTo(0, saved.window ?? 0)
      } else {
        if (contentRef.current) contentRef.current.scrollTop = 0
        window.scrollTo(0, 0)
      }
    }
    apply()
    const first = window.setTimeout(apply, 60)
    const second = window.setTimeout(apply, 260)
    const third = window.setTimeout(apply, 620)
    return () => {
      window.clearTimeout(first)
      window.clearTimeout(second)
      window.clearTimeout(third)
    }
  }, [location.pathname, location.search, navigationType])

  useEffect(() => {
    const routeKey = `${location.pathname}${location.search}`
    const key = `vawes-scroll:${routeKey}`
    // Keep the last observed position in a closure value: the browser can reset
    // the scroll offset during the route commit, before this effect cleans up.
    const position = {
      content: contentRef.current?.scrollTop ?? 0,
      window: window.scrollY,
    }
    let frame = 0
    const write = () => {
      frame = 0
      try {
        sessionStorage.setItem(key, JSON.stringify(position))
      } catch {
        // Scroll memory is a convenience, not a requirement.
      }
    }
    const onScroll = () => {
      // Ignore the reset-to-top scroll the browser emits once the next route
      // has already changed the address.
      if (`${window.location.pathname}${window.location.search}` !== routeKey) return
      position.content = contentRef.current?.scrollTop ?? 0
      position.window = window.scrollY
      if (!frame) frame = window.requestAnimationFrame(write)
    }
    const content = contentRef.current
    content?.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      if (frame) window.cancelAnimationFrame(frame)
      content?.removeEventListener('scroll', onScroll)
      window.removeEventListener('scroll', onScroll)
      write()
    }
  }, [location.pathname, location.search])

  const chooseSleepTimer = (minutes) => {
    setSleepTimer(minutes)
    toast(minutes ? t('sleepSet', minutes) : t('sleepCleared'))
  }

  return (
    <SongDragProvider>
    <div className="app">
      <div className="blob b1" /><div className="blob b2" /><div className="blob b3" />
      <CoverBackdrop />
      <div className="main">
        <aside className="sidebar glass">
          <div className="brand">VAWES</div>
          <nav>
            <NavLink to="/" end><Icon name="home" size={17} /><span>{t('home')}</span></NavLink>
            <NavLink to="/kereses"><Icon name="search" size={17} /><span>{t('search')}</span></NavLink>
            <NavLink to="/konyvtar"><Icon name="library" size={17} /><span>{t('library')}</span></NavLink>
            <NavLink to="/kedvencek"><Icon name="heart" size={17} /><span>{t('favorites')}</span></NavLink>
            {user && isAllowedAdmin(user) && <NavLink to="/admin"><Icon name="shield" size={17} /><span>{t('adminNav')}</span></NavLink>}
          </nav>
          <p className="label">{t('playlists')}</p>
          {catalog.playlists.slice(0, 4).map((p) => (
            <SidebarPlaylist key={p.id} playlist={p} name={playlistName(p.id)} />
          ))}
          <div className={`language-picker ${languageOpen ? 'open' : ''}`} ref={languageRef}>
            <span className="language-label"><span className="language-icon"><Icon name="globe" size={15} /></span>{t('language')}</span>
            <div className="language-select">
              <button
                className="language-trigger"
                type="button"
                aria-expanded={languageOpen}
                aria-haspopup="listbox"
                aria-label={t('language')}
                onClick={() => setLanguageOpen((open) => !open)}
              >
                {languages.find(([code]) => code === language)?.[1]}
              </button>
              {languageOpen && (
                <div className="language-menu" role="listbox" aria-label={t('language')}>
                  {languages.map(([code, name]) => (
                    <button
                      key={code}
                      className={`language-option ${language === code ? 'selected' : ''}`}
                      type="button"
                      role="option"
                      aria-selected={language === code}
                      onClick={() => {
                        setLanguage(code)
                        setLanguageOpen(false)
                      }}
                    >
                      <span>{name}</span>
                      {language === code && <span className="language-check" aria-hidden="true"><Icon name="check" size={14} /></span>}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
          <div className={`profile-area ${profileOpen ? 'open' : ''}`} ref={profileRef}>
            {profileOpen && (
              <div className="profile-menu" role="menu" aria-label={t('accountSettings')}>
                <div className="profile-summary">
                  <span className="profile-avatar">{avatar ? <img src={avatar} alt="" /> : <Icon name="user" size={18} />}</span>
                  <span><strong>{user?.username ?? t('account')}</strong><small>{user ? t('account') : t('authWelcome')}</small></span>
                </div>
                {user ? (
                  <>
                    <Link className="profile-option" role="menuitem" to={`/u/${user?.id}`} onClick={() => setProfileOpen(false)}><Icon name="user" size={15} /><span>{t('viewProfile')}</span></Link>
                    {[
                      ['settings', 'preferences'],
                    ].map(([icon, label]) => (
                      <button key={label} type="button" className="profile-option" role="menuitem" onClick={() => {
                        setProfileOpen(false)
                        if (label === 'preferences') setAppearanceOpen(true)
                      }}>
                        <Icon name={icon} size={15} /><span>{t(label)}</span>
                      </button>
                    ))}
                    <button type="button" className="profile-option profile-signout" role="menuitem" onClick={handleSignOut}>
                      <Icon name="logout" size={15} /><span>{t('signOut')}</span>
                    </button>
                  </>
                ) : (
                  <div className="profile-auth-actions">
                    <Link to="/login" className="profile-option" role="menuitem" onClick={() => setProfileOpen(false)}>{t('authLogin')}</Link>
                    <Link to="/register" className="profile-option" role="menuitem" onClick={() => setProfileOpen(false)}>{t('authRegister')}</Link>
                  </div>
                )}
                {profileError && <p className="avatar-error" role="alert">{profileError}</p>}
              </div>
            )}
            <button
              className="profile-trigger"
              type="button"
              aria-expanded={profileOpen}
              aria-haspopup="menu"
              aria-label={t('account')}
              onClick={() => setProfileOpen((open) => !open)}
            >
              <span className="profile-avatar">{avatar ? <img src={avatar} alt="" /> : <Icon name="user" size={17} />}</span>
              <span className="profile-trigger-copy"><strong>{user?.username ?? t('account')}</strong><small>{user ? t('account') : t('authLogin')}</small></span>
              <Icon name="chevron" size={14} />
            </button>
          </div>
        </aside>
        <main className="content glass" ref={contentRef}>
          {isTabPage && <button
            ref={phoneAvatarRef}
            className="m-avatar m-only"
            type="button"
            aria-expanded={profileOpen}
            aria-haspopup="menu"
            aria-label={t('account')}
            onClick={() => setProfileOpen((open) => !open)}
          >
            {avatar ? <img src={avatar} alt="" /> : <Icon name="user" size={18} />}
          </button>}
          {!online && <p className="catalog-offline connection-offline" role="status"><Icon name="wifiOff" size={15} /><span>{t('offlineNotice')}</span></p>}
          {status === 'ready' && error && <p className="catalog-offline" role="status">{t('catalogOffline')}</p>}
          <Outlet />
        </main>
      </div>
      <FollowAlongBar />
      <Player />
      {appearanceOpen && (
        <div className="appearance-backdrop" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setAppearanceOpen(false)
        }}>
          <section className="appearance-modal glass" role="dialog" aria-modal="true" aria-labelledby="appearance-title">
            <div className="appearance-heading">
              <div><p className="eyebrow">{t('preferences')}</p><h2 id="appearance-title">{t('appearance')}</h2></div>
              <button className="appearance-close" type="button" aria-label={t('close')} onClick={() => setAppearanceOpen(false)}><Icon name="close" size={17} /></button>
            </div>
            <p className="appearance-copy">{t('appearanceDescription')}</p>
            <CoverBackdropSwitch />
            <div className="appearance-row xmas-row">
              <span><strong>🎄 {t('christmasMode')}</strong><small>{t('christmasModeDescription')}</small></span>
              <button
                type="button"
                role="switch"
                aria-checked={christmas}
                aria-label={t('christmasMode')}
                className={`switch ${christmas ? 'on' : ''}`}
                onClick={() => {
                  setChristmas(!christmas)
                  if (!christmas) toast(t('christmasOn'))
                }}
              >
                <span className="switch-thumb" />
              </button>
            </div>
            {christmas && <p className="appearance-copy xmas-note">{t('christmasThemeNote')}</p>}
            <div className="theme-grid">
              {Object.entries(themes).map(([id, option]) => (
                <button
                  key={id}
                  type="button"
                  className={`theme-option ${theme === id ? 'selected' : ''}`}
                  onClick={() => setTheme(id)}
                >
                  <span className="theme-preview" style={{ '--theme-bg': option.background, '--theme-violet': option.palette.violet, '--theme-cyan': option.palette.cyan, '--theme-pink': option.palette.pink }} />
                  <span>{t(option.labelKey)}</span>
                  {theme === id && <span className="theme-check"><Icon name="check" size={14} /></span>}
                </button>
              ))}
              <button
                type="button"
                className={`theme-option ${theme === 'custom' ? 'selected' : ''}`}
                onClick={() => setTheme('custom')}
              >
                <span className="theme-preview" style={{ '--theme-bg': customTheme.background, '--theme-violet': customTheme.violet, '--theme-cyan': customTheme.cyan, '--theme-pink': customTheme.pink }} />
                <span>{t('customTheme')}</span>
                {theme === 'custom' && <span className="theme-check"><Icon name="check" size={14} /></span>}
              </button>
            </div>
            <div className="custom-colors">
              <p className="appearance-label">{t('customColors')}</p>
              <ColorPicker
                colors={[
                  { key: 'background', label: t('backgroundColor'), value: customTheme.background },
                  { key: 'violet', label: t('primaryColor'), value: customTheme.violet },
                  { key: 'cyan', label: t('secondaryColor'), value: customTheme.cyan },
                  { key: 'pink', label: t('accentColor'), value: customTheme.pink },
                ]}
                onChange={updateCustomColor}
              />
            </div>
            <div className="play-style-section">
              <p className="appearance-label">{t('playButtonStyle')}</p>
              <div className="play-style-grid">
                {[
                  ['prism', t('stylePrism')],
                  ['halo', t('styleHalo')],
                  ['solid', t('styleSolid')],
                  ['minimal', t('styleMinimal')],
                ].map(([id, label]) => (
                  <button key={id} type="button" className={`play-style-option ${playStyle === id ? 'selected' : ''}`} onClick={() => choosePlayStyle(id)}>
                    <span className={`style-swatch play-style-${id}`}><Icon name="play" size={11} /></span><span>{label}</span>
                  </button>
                ))}
              </div>
            </div>
            <div className="playback-settings">
              <p className="appearance-label">{t('playbackSpeed')}</p>
              <div className="speed-grid">
                {SPEED_OPTIONS.map((option) => (
                  <button key={option} type="button" className={`speed-option ${speed === option ? 'selected' : ''}`} onClick={() => setSpeed(option)}>{option}×</button>
                ))}
              </div>
              <p className="appearance-label sleep-label">{t('sleepTimer')}</p>
              <div className="speed-grid">
                {SLEEP_OPTIONS.map((minutes) => (
                  <button
                    key={minutes}
                    type="button"
                    className={`speed-option ${(minutes === 0 ? !sleepMinutes : sleepMinutes === minutes) ? 'selected' : ''}`}
                    onClick={() => chooseSleepTimer(minutes)}
                  >
                    {minutes === 0 ? t('off') : `${minutes} ${t('minutesShort')}`}
                  </button>
                ))}
              </div>
              {sleepRemaining > 0 && <p className="sleep-remaining" role="status">{t('sleepEndsIn')} {fmtClock(sleepRemaining)}</p>}
            </div>
            <PlaybackSettings />
            <div className="appearance-row resume-row">
              <span><strong>{t('resumePlayback')}</strong><small>{t('resumePlaybackDescription')}</small></span>
              <button
                type="button"
                role="switch"
                aria-checked={resume}
                aria-label={t('resumePlayback')}
                className={`switch ${resume ? 'on' : ''}`}
                onClick={() => setResume(!resume)}
              >
                <span className="switch-thumb" />
              </button>
            </div>
            <button type="button" className="appearance-link" onClick={() => { setAppearanceOpen(false); setShortcutsOpen(true) }}>
              <Icon name="queue" size={15} /><span>{t('keyboardShortcuts')}</span>
            </button>
            <div className="appearance-row"><span><strong>{t('glassIntensity')}</strong><small>{t('glassIntensityDescription')}</small></span><span className="appearance-badge">{t('active')}</span></div>
          </section>
        </div>
      )}
      {shortcutsOpen && (
        <div className="appearance-backdrop" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setShortcutsOpen(false)
        }}>
          <section className="appearance-modal shortcuts-modal glass" role="dialog" aria-modal="true" aria-labelledby="shortcuts-title">
            <div className="appearance-heading">
              <div><p className="eyebrow">{t('preferences')}</p><h2 id="shortcuts-title">{t('keyboardShortcuts')}</h2></div>
              <button className="appearance-close" type="button" aria-label={t('close')} onClick={() => setShortcutsOpen(false)}><Icon name="close" size={17} /></button>
            </div>
            <p className="appearance-copy">{t('shortcutsDescription')}</p>
            <div className="shortcut-list">
              {[
                [['Space'], t('shortcutPlayPause')],
                [['←', '→'], t('shortcutSeek')],
                [['Shift', '←', '→'], t('shortcutSeekLong')],
                [['↑', '↓'], t('shortcutVolume')],
                [['N', 'P'], t('shortcutNextPrev')],
                [['M'], t('shortcutMute')],
                [['S'], t('shortcutShuffle')],
                [['R'], t('shortcutRepeat')],
                [['0', '–', '9'], t('shortcutJump')],
                [['Q'], t('shortcutQueue')],
                [['F'], t('shortcutFavorite')],
                [['/'], t('shortcutSearch')],
                [['?'], t('shortcutHelp')],
              ].map(([keys, label]) => (
                <div className="shortcut-row" key={label}>
                  <span>{label}</span>
                  <span className="shortcut-keys">{keys.map((key) => <kbd key={key}>{key}</kbd>)}</span>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
      {profileSettingsOpen && (
        <div className="appearance-backdrop" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setProfileSettingsOpen(false)
        }}>
          <section className="appearance-modal profile-settings-modal glass" role="dialog" aria-modal="true" aria-labelledby="profile-settings-title">
            <div className="appearance-heading">
              <div><p className="eyebrow">{t('account')}</p><h2 id="profile-settings-title">{t('profileSettings')}</h2></div>
              <button className="appearance-close" type="button" aria-label={t('close')} onClick={() => setProfileSettingsOpen(false)}><Icon name="close" size={17} /></button>
            </div>
            <p className="appearance-copy">{t('accountDescription')}</p>
            <div className="profile-editor">
              <span className="profile-avatar profile-avatar-large">{avatar ? <img src={avatar} alt="" /> : <Icon name="user" size={30} />}</span>
              <div><strong>{user?.username}</strong><small>{t('profilePhotoDescription')}</small></div>
            </div>
            <label className="upload-button">
              <Icon name="user" size={15} />{t('choosePhoto')}
              <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" disabled={avatarBusy} onChange={handleAvatarChange} />
            </label>
            {avatar && <button className="remove-photo" type="button" disabled={avatarBusy} onClick={removeAvatar}>{t('removePhoto')}</button>}
            {avatarError && <p className="avatar-error" role="alert">{avatarError}</p>}
            <p className="appearance-copy profile-file-hint">{t('imageHint')}</p>
            <ShareListeningToggle />
          </section>
        </div>
      )}
      <Toaster />
    </div>
    </SongDragProvider>
  )
}

/** A sidebar playlist link; your own playlists also take dropped songs. */
function SidebarPlaylist({ playlist, name }) {
  const dropRef = useDropTarget(playlist.type === 'mine' ? playlist.id : null)
  return (
    <Link ref={dropRef} className="pl-item" to={`/lista/${playlist.id}`}>
      <Cover color={playlist.color} size="xs" image={playlist.cover_url} />{name}
    </Link>
  )
}
