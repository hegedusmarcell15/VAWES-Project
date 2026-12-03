import { useTheme } from '../ThemeContext.jsx'
import ChristmasLights from './ChristmasLights.jsx'
import Snowfall from './Snowfall.jsx'

// Everything that floats above the app in festive mode. Renders nothing when it is off.
export default function ChristmasOverlay() {
  const { christmas } = useTheme()
  if (!christmas) return null
  return (
    <>
      <Snowfall />
      <ChristmasLights />
    </>
  )
}
