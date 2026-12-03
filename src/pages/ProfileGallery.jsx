// Development-only page (/dev/profile-gallery): every profile option at every size, for checking
// the looks by eye. App.jsx only registers it when import.meta.env.DEV is true.
import { useState } from 'react'
import ProfileAvatar from '../profile/ProfileAvatar.jsx'
import { DEFAULT_STYLE, GROUPS } from '../profile/catalog.js'
import '../profile/profile.css'

const PHOTO = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'>
<defs><linearGradient id='bg' x1='0' y1='0' x2='1' y2='1'><stop offset='0' stop-color='#f0a35e'/><stop offset='1' stop-color='#7a3e8f'/></linearGradient>
<radialGradient id='skin' cx='.45' cy='.4' r='.6'><stop offset='0' stop-color='#f6d2b8'/><stop offset='1' stop-color='#b9846a'/></radialGradient></defs>
<rect width='100' height='100' fill='url(#bg)'/><circle cx='30' cy='22' r='18' fill='#fff' opacity='.18'/>
<path d='M14 100C16 78 30 68 50 68S84 78 86 100Z' fill='#2b2d42'/>
<ellipse cx='50' cy='44' rx='17' ry='21' fill='url(#skin)'/>
<path d='M32 42C31 24 42 17 52 18C64 19 70 28 68 42C64 33 58 30 50 31C43 31 36 34 32 42Z' fill='#3b2418'/></svg>`)}`

const SIZES = [168, 88, 44]
const XL_SIZES = [300, 44]
const ACCENTS = ['#7c5cff', '#2dd4ff', '#ff4fd8', '#f5c542', '#4ade80', '#ff4d5e', '#f1f5f9']
const group = (key) => GROUPS.find((item) => item.key === key)

const css = `
.xmas-snow,.xmas-lights{display:none!important}
.pgal{min-height:100vh;padding:28px 32px 80px;color:#e7eef0;font-family:"Segoe UI",system-ui,sans-serif}
.pgal[data-tone=dark]{background:radial-gradient(60vw 50vh at 12% 8%,color-mix(in srgb,var(--pf-accent) 20%,transparent),transparent 70%),#12161f}
.pgal[data-tone=light]{background:#eef1f6;color:#1b2030}
.pgal-bar{position:sticky;top:0;z-index:20;display:flex;flex-wrap:wrap;gap:14px;align-items:center;padding:10px 14px;margin:-10px -14px 24px;background:color-mix(in srgb,#12161f 80%,transparent);backdrop-filter:blur(10px);border-radius:12px;color:#e7eef0}
.pgal-bar button{font:inherit;padding:5px 11px;border-radius:999px;border:1px solid rgba(255,255,255,.2);background:transparent;color:inherit;cursor:pointer}
.pgal-bar button.on{background:#e7eef0;color:#12161f}
.pgal-dot{width:20px;height:20px;padding:0!important;border-radius:50%!important}
.pgal-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(360px,1fr));gap:24px 20px}
.pgal[data-xl] .pgal-grid{grid-template-columns:1fr}
.pgal-card{display:flex;flex-direction:column;gap:10px}
.pgal-row{display:flex;align-items:center;gap:40px;padding:64px 40px;border-radius:14px;background:rgba(127,127,127,.06)}
.pgal-card figcaption{font-size:13px;opacity:.8}
`

export default function ProfileGallery() {
  const [tab, setTab] = useState('avatarFrame')
  const [accent, setAccent] = useState(ACCENTS[0])
  const [shape, setShape] = useState('circle')
  const [still, setStill] = useState(false)
  const [tone, setTone] = useState('dark')
  const [only, setOnly] = useState('')
  const [xl, setXl] = useState(false)

  const options = group(tab).options.filter((option) => !only || option.id.includes(only))
  const styleFor = (id) => ({
    ...DEFAULT_STYLE,
    avatarShape: tab === 'avatarShape' ? id : shape,
    avatarFrame: tab === 'avatarFrame' ? id : tab === 'avatarShape' ? 'prism' : 'none',
    aura: tab === 'aura' ? id : 'none',
  })

  return (
    <div className="pgal" data-tone={tone} data-xl={xl ? '' : undefined} style={{ '--pf-accent': accent }}>
      <style>{css}</style>
      <div className="pgal-bar">
        {['avatarShape', 'avatarFrame', 'aura'].map((key) => (
          <button key={key} type="button" className={tab === key ? 'on' : ''} onClick={() => setTab(key)}>{group(key).title.en}</button>
        ))}
        <span>|</span>
        {ACCENTS.map((value) => (
          <button key={value} type="button" aria-label={value} className={`pgal-dot ${accent === value ? 'on' : ''}`} style={{ background: value }} onClick={() => setAccent(value)} />
        ))}
        <span>|</span>
        <select value={shape} onChange={(event) => setShape(event.target.value)}>
          {group('avatarShape').options.map((option) => <option key={option.id} value={option.id}>{option.id}</option>)}
        </select>
        <button type="button" className={still ? 'on' : ''} onClick={() => setStill(!still)}>Still</button>
        <button type="button" className={tone === 'light' ? 'on' : ''} onClick={() => setTone(tone === 'light' ? 'dark' : 'light')}>Light page</button>
        <button type="button" className={xl ? 'on' : ''} onClick={() => setXl(!xl)}>XL</button>
        <input placeholder="filter id" value={only} onChange={(event) => setOnly(event.target.value)} />
      </div>
      <div className="pgal-grid">
        {options.map((option) => (
          <figure key={option.id} className="pgal-card" data-id={option.id}>
            <div className="pgal-row">
              {(xl ? XL_SIZES : SIZES).map((size) => (
                <ProfileAvatar key={size} style={styleFor(option.id)} size={size} still={still}>
                  <img src={PHOTO} alt="" />
                </ProfileAvatar>
              ))}
            </div>
            <figcaption>{option.id} {option.music ? '♪' : ''}{option.round ? ' ◯' : ''}{option.owner ? ' ♛' : ''}</figcaption>
          </figure>
        ))}
      </div>
    </div>
  )
}
