import { lazy, Suspense } from 'react'
import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom'
import { PlayerProvider } from './PlayerContext.jsx'
import Layout from './components/Layout.jsx'
import WhatsNew from './components/WhatsNew.jsx'
import { ListeningProvider } from './ListeningContext.jsx'
import { LanguageProvider } from './LanguageContext.jsx'
import { CatalogProvider } from './CatalogContext.jsx'
import { PrefsProvider } from './prefs/PrefsContext.jsx'
import DevicesProvider from './devices/DevicesProvider.jsx'
import { AuthProvider, useAuth } from './AuthContext.jsx'
import { ThemeProvider } from './ThemeContext.jsx'
import { isAllowedAdmin } from './adminAccess.js'

const Home = lazy(() => import('./pages/Home.jsx'))
const Search = lazy(() => import('./pages/Search.jsx'))
const Library = lazy(() => import('./pages/Library.jsx'))
const Artist = lazy(() => import('./pages/Artist.jsx'))
const Album = lazy(() => import('./pages/Album.jsx'))
const Playlist = lazy(() => import('./pages/Playlist.jsx'))
const Favorites = lazy(() => import('./pages/Favorites.jsx'))
const AuthPage = lazy(() => import('./pages/AuthPage.jsx'))
const AdminLogin = lazy(() => import('./pages/AdminLogin.jsx'))
const AdminDashboard = lazy(() => import('./pages/AdminDashboard.jsx'))
const ForgotPassword = lazy(() => import('./pages/ForgotPassword.jsx'))
const ResetPassword = lazy(() => import('./pages/ResetPassword.jsx'))
const ProfilePage = lazy(() => import('./pages/ProfilePage.jsx'))
const FollowListPage = lazy(() => import('./pages/FollowListPage.jsx'))
const AllSongs = lazy(() => import('./pages/AllSongs.jsx'))
const WrappedPage = lazy(() => import('./wrapped/WrappedPage.jsx'))
const SplitPage = lazy(() => import('./split/SplitPage.jsx'))
const MoveInPage = lazy(() => import('./movein/MoveInPage.jsx'))
const TogetherPage = lazy(() => import('./listening/TogetherPage.jsx'))
// Desktop app only (set by the vawes-desktop build): shows the song on Discord.
const DiscordPresence = import.meta.env.VITE_DESKTOP === '1' ? lazy(() => import('./desktop/DiscordPresence.jsx')) : null
// Desktop app only: popup for a new app version, with its changelog and an update button.
const UpdatePopup = import.meta.env.VITE_DESKTOP === '1' ? lazy(() => import('./desktop/UpdatePopup.jsx')) : null
// Desktop app only: shortcuts, playlists per game and auto quiet.
const GameMode = import.meta.env.VITE_DESKTOP === '1' ? lazy(() => import('./desktop/GameMode.jsx')) : null

function RouteFallback() {
  return <main className="auth-page" aria-busy="true" />
}

function RequireAuth() {
  const { user, status } = useAuth()
  const location = useLocation()

  if (status === 'loading') return <RouteFallback />
  // After signing in, this page opens again.
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />
  return <Outlet />
}

function RequireAdmin() {
  const { user, status } = useAuth()

  if (status === 'loading') return <RouteFallback />
  if (!user) return <Navigate to="/admin/login" replace />
  if (!isAllowedAdmin(user)) return <Navigate to="/" replace />
  return <Outlet />
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <CatalogProvider>
          <LanguageProvider>
            <PrefsProvider>
            <PlayerProvider>
             <ListeningProvider>
             <DevicesProvider>
              <Suspense fallback={<RouteFallback />}>
                <Routes>
                  <Route path="/login" element={<AuthPage />} />
                  <Route path="/register" element={<AuthPage />} />
                  <Route path="/forgot-password" element={<ForgotPassword />} />
                  <Route path="/reset-password" element={<ResetPassword />} />
                  <Route path="/admin/login" element={<AdminLogin />} />
                  <Route element={<RequireAdmin />}>
                    <Route path="/admin" element={<AdminDashboard />} />
                  </Route>
                  <Route element={<RequireAuth />}>
                    <Route element={<Layout />}>
                      <Route index element={<Home />} />
                      <Route path="lista/:id" element={<Playlist />} />
                      <Route path="kereses" element={<Search />} />
                      <Route path="konyvtar" element={<Library />} />
                      <Route path="kedvencek" element={<Favorites />} />
                      <Route path="u/:id" element={<ProfilePage />} />
                      <Route path="u/:id/followers" element={<FollowListPage />} />
                      <Route path="u/:id/following" element={<FollowListPage />} />
                        <Route path="felhasznalok" element={<Navigate to="/kereses?people=1" replace />} />
                      <Route path="dalok" element={<AllSongs />} />
                      <Route path="eloado/:id" element={<Artist />} />
                      <Route path="album/:id" element={<Album />} />
                      <Route path="wrapped" element={<WrappedPage />} />
                      <Route path="wrapped/:year" element={<WrappedPage />} />
                      <Route path="ket-lista" element={<SplitPage />} />
                      <Route path="atkoltozes" element={<MoveInPage />} />
                      <Route path="egyutt/:id" element={<TogetherPage />} />
                      <Route path="*" element={<Navigate to="/" replace />} />
                    </Route>
                  </Route>
                </Routes>
              </Suspense>
              <WhatsNew />
              {DiscordPresence && <Suspense fallback={null}><DiscordPresence /></Suspense>}
              {GameMode && <Suspense fallback={null}><GameMode /></Suspense>}
              {UpdatePopup && <Suspense fallback={null}><UpdatePopup /></Suspense>}
             </DevicesProvider>
             </ListeningProvider>
            </PlayerProvider>
            </PrefsProvider>
          </LanguageProvider>
        </CatalogProvider>
      </AuthProvider>
    </ThemeProvider>
  )
}

