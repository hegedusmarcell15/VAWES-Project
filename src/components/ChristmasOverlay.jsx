import { useLocation } from 'react-router-dom'
import { useTheme } from '../ThemeContext.jsx'
import ChristmasLights from './ChristmasLights.jsx'
import Snowfall from './Snowfall.jsx'

// Sign-in pages, where the snow would fall across the form.
const AUTH_PAGES = ['/login', '/register', '/forgot-password', '/reset-password', '/admin/login']

// Everything that floats above the app in festive mode. Renders nothing when it is off.
export default function ChristmasOverlay() {
  const { christmas } = useTheme()
  const location = useLocation()
  if (!christmas) return null

  // On phones the snow redraws the whole screen while you type, so the sign-in pages skip it.
  const isPhone = window.matchMedia('(max-width: 720px)').matches
  const hideSnow = isPhone && AUTH_PAGES.includes(location.pathname)

  return (
    <>
      {!hideSnow && <Snowfall />}
      <ChristmasLights />
    </>
  )
}
