import { Link } from 'react-router-dom'
import { useTheme } from '../ThemeContext.jsx'
import Waves from './Waves.jsx'
import { Snow } from '../christmas/ChristmasScene.jsx'
import '../auth.css'
import '../signin.css'

/** The frame around every sign-in page: the big logo in the waves, and the form next to it. */
export default function AuthLayout({ title, text, children }) {
  const { christmas } = useTheme()

  return (
    <main className="signin">
      <div className="signin-art">
        <Waves name="back" />
        <Link className="signin-brand" to="/">VAWES</Link>
        <Waves name="front" />
        {christmas && <Snow />}
      </div>

      <section className="signin-panel" aria-labelledby="signin-title">
        <div className="signin-box glass">
          <h1 id="signin-title">{title}</h1>
          {text && <p className="signin-text">{text}</p>}
          {children}
        </div>
      </section>
    </main>
  )
}
