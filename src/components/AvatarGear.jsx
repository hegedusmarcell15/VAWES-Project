// Accessories drawn around the avatar. One SVG overlay; the avatar circle sits at
// centre (60,76) with radius 50 in this 120x136 box, so every piece lines up.
const ACCENT = 'var(--pf-accent, #7c5cff)'

const mirror = (children) => <g transform="translate(120 0) scale(-1 1)">{children}</g>

const earLeft = (
  <>
    <polygon points="20,52 24,10 58,30" fill={ACCENT} stroke="rgba(0,0,0,.35)" strokeWidth="2" strokeLinejoin="round" />
    <polygon points="28,44 29,23 46,33" fill="#ffb3d1" />
  </>
)
const hornLeft = (
  <path d="M34 40C20 34 15 18 24 3C32 14 44 22 53 30Z" fill="#ff3b4f" stroke="#8c0f1f" strokeWidth="2" strokeLinejoin="round" />
)

const GEARS = {
  halo: (
    <g className="gear-bob">
      <ellipse cx="60" cy="15" rx="27" ry="7" fill="none" stroke="#ffd45a" strokeWidth="5.5" />
      <ellipse cx="60" cy="13.6" rx="27" ry="7" fill="none" stroke="#fff4c2" strokeWidth="1.8" opacity=".9" />
    </g>
  ),
  ears: <>{earLeft}{mirror(earLeft)}</>,
  headphones: (
    <>
      <path d="M8 82A52 52 0 0 1 112 82" fill="none" stroke="#1b1b24" strokeWidth="8" strokeLinecap="round" />
      <path d="M12 80A48 48 0 0 1 108 80" fill="none" stroke={ACCENT} strokeWidth="2" strokeLinecap="round" opacity=".9" />
      <rect x="0" y="66" width="17" height="34" rx="8" fill="#1b1b24" />
      <rect x="3" y="72" width="8" height="22" rx="4" fill={ACCENT} />
      <rect x="103" y="66" width="17" height="34" rx="8" fill="#1b1b24" />
      <rect x="109" y="72" width="8" height="22" rx="4" fill={ACCENT} />
    </>
  ),
  horns: <>{hornLeft}{mirror(hornLeft)}</>,
  party: (
    <g transform="rotate(10 60 34)" className="gear-bob">
      <polygon points="60,3 39,34 81,34" fill={ACCENT} stroke="rgba(0,0,0,.3)" strokeWidth="2" strokeLinejoin="round" />
      <path d="M54 17H66M47 27H73" stroke="#fff" strokeWidth="4" strokeLinecap="round" />
      <ellipse cx="60" cy="34" rx="23" ry="4" fill="#fff" />
      <circle cx="60" cy="3" r="5" fill="#fff" />
    </g>
  ),
  'owner-crown': (
    <g className="gear-bob">
      <path d="M32 38L35 10L48 24L60 4L72 24L85 10L88 38Z" fill="#ffd34d" stroke="#b8821a" strokeWidth="2.5" strokeLinejoin="round" />
      <rect x="32" y="32" width="56" height="7" rx="2" fill="#e0a21e" stroke="#b8821a" strokeWidth="1.5" />
      <circle cx="35" cy="10" r="3.6" fill="#ff4fd8" />
      <circle cx="60" cy="4" r="3.6" fill="#2dd4ff" />
      <circle cx="85" cy="10" r="3.6" fill="#ff4fd8" />
    </g>
  ),
}

export default function AvatarGear({ id }) {
  const art = GEARS[id]
  if (!art) return null
  return (
    <svg className="pf-gear" viewBox="0 0 120 136" aria-hidden="true" focusable="false">
      {art}
    </svg>
  )
}
