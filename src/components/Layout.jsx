import { useEffect, useRef, useState } from 'react'
import { NavLink, Link, Outlet, useLocation, useNavigate, useNavigationType } from 'react-router-dom'
import { resolveCoverSrc } from './Cover.jsx'
import Player from './Player.jsx'
import Toaster from './Toaster.jsx'
import UndoKeys from './UndoKeys.jsx'
import SidePanel from '../sidepanel/SidePanel.jsx'
import SongMenus from '../menu/SongMenus.jsx'
import QuickSearch from '../quicksearch/QuickSearch.jsx'
import SmartDialogs from '../smart/SmartDialogs.jsx'
import FollowAlongBar from './FollowAlongBar.jsx'
import CoverBackdrop from './CoverBackdrop.jsx'
import ChristmasScene from '../christmas/ChristmasScene.jsx'
import SettingsModal from './SettingsModal.jsx'
import { useCatalog } from '../CatalogContext.jsx'
import { useLanguage } from '../LanguageContext.jsx'
import Icon from './Icon.jsx'
import { useAuth } from '../AuthContext.jsx'
import { useTheme } from '../ThemeContext.jsx'
import { isAllowedAdmin } from '../adminAccess.js'
import { toast } from '../toast.js'
import { uploadProfileImage } from '../api/profile.js'
import { SongDragProvider } from '../drag/SongDrag.jsx'
import SidebarPlaylists from '../library/SidebarPlaylists.jsx'

export default function Layout() {
  const { status, error } = useCatalog()
  const { user, logout, refreshUser } = useAuth()
  const { language, setLanguage, t } = useLanguage()
  const { christmas } = useTheme()
  const navigate = useNavigate()
  const location = useLocation()
  const navigationType = useNavigationType()
  const [languageOpen, setLanguageOpen] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)
  // The photo now lives on the server (shared with the public profile page).
  // `legacyAvatar` is the old browser-only copy, kept only until it is migrated.
  const [legacyAvatar, setLegacyAvatar] = useState(() => localStorage.getItem('vawes-avatar') ?? '')
  const avatar = user?.avatarUrl ? resolveCoverSrc(user.avatarUrl) : (user ? legacyAvatar : '')
  const [profileError, setProfileError] = useState('')
  // The open settings tab: 'appearance', 'playback', 'shortcuts', 'games' or 'app'. Empty means closed.
  const [settingsTab, setSettingsTab] = useState('')
  const [online, setOnline] = useState(() => navigator.onLine !== false)
  const languageRef = useRef(null)
  const profileRef = useRef(null)
  // Phone layout: the avatar sits at the top right of the page instead of in the tab bar.
  const phoneAvatarRef = useRef(null)
  const isTabPage = ['/', '/kereses', '/konyvtar', '/kedvencek'].includes(location.pathname)
  const contentRef = useRef(null)
  const languages = [['hu', 'Magyar'], ['en', 'English'], ['zh', '中文']]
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
    const openShortcuts = () => setSettingsTab('shortcuts')
    const openSettings = (event) => setSettingsTab(event.detail)
    const focusSearch = () => {
      navigate('/kereses')
      window.setTimeout(() => window.dispatchEvent(new CustomEvent('vawes-focus-search-input')), 120)
    }
    window.addEventListener('vawes-shortcuts', openShortcuts)
    window.addEventListener('vawes-open-settings', openSettings)
    window.addEventListener('vawes-focus-search', focusSearch)
    return () => {
      window.removeEventListener('vawes-shortcuts', openShortcuts)
      window.removeEventListener('vawes-open-settings', openSettings)
      window.removeEventListener('vawes-focus-search', focusSearch)
    }
  }, [navigate])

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
        setSettingsTab('')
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

  return (
    <SongDragProvider>
    <div className="app">
      {christmas ? <ChristmasScene /> : (
        <>
          <div className="blob b1" /><div className="blob b2" /><div className="blob b3" />
          <CoverBackdrop />
        </>
      )}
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
          <SidebarPlaylists />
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
                    <button type="button" className="profile-option" role="menuitem" onClick={() => {
                      setProfileOpen(false)
                      setSettingsTab('appearance')
                    }}>
                      <Icon name="settings" size={15} /><span>{t('preferences')}</span>
                    </button>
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
        <SidePanel />
      </div>
      <FollowAlongBar />
      <Player />
      {settingsTab && <SettingsModal tab={settingsTab} onTabChange={setSettingsTab} onClose={() => setSettingsTab('')} />}
      <SongMenus />
      <QuickSearch />
      <SmartDialogs />
      <UndoKeys />
      <Toaster />
    </div>
    </SongDragProvider>
  )
}
