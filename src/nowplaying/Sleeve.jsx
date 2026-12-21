import Waves from '../components/Waves.jsx'

// [background, waves and letters]
const COLORS = [
  ['#c8432b', '#ffd9b0'],
  ['#1f4e8c', '#a9d6ff'],
  ['#e0a526', '#3a2205'],
  ['#1d6b57', '#c5f0c9'],
  ['#5a2d82', '#f3b8e6'],
  ['#d9587a', '#2c0d24'],
  ['#2b2f77', '#ff9d6c'],
  ['#8fb8a8', '#12332f'],
]

/** A song always gets the same colours, because they are chosen from its title. */
export function sleeveColors(song) {
  let sum = 0
  for (const letter of song.title) sum += letter.codePointAt(0)
  return COLORS[sum % COLORS.length]
}

/** The sleeve for a song that has no cover picture. */
export default function Sleeve({ song }) {
  const [background, ink] = sleeveColors(song)
  return (
    <span className="np-sleeve" style={{ '--sleeve': background, '--sleeve-ink': ink }} aria-hidden="true">
      <Waves name="front" />
      <b>{song.title}</b>
    </span>
  )
}
