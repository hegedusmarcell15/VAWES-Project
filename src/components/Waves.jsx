import '../waves.css'

// The outline of one wave. The second half repeats the first, so the movement can loop.
function wavePoints(top, height, shift) {
  const points = []
  for (let x = 0; x <= 1600; x += 10) {
    const angle = (x / 800) * 2 * Math.PI + shift
    const y = top + height * Math.sin(angle) + height * 0.35 * Math.sin(angle * 2)
    points.push(`${x},${y.toFixed(1)}`)
  }
  return `${points.join(' ')} 1600,800 0,800`
}

const WAVES = {
  back: [wavePoints(250, 60, 0), wavePoints(330, 55, 0.8), wavePoints(410, 50, 1.6)],
  front: [wavePoints(500, 34, 3), wavePoints(570, 38, 3.9), wavePoints(645, 34, 4.8), wavePoints(720, 28, 5.7)],
}

/** The moving VAWES waves. They fill their parent. name: 'back' or 'front'. */
export default function Waves({ name }) {
  return (
    <svg className={`waves waves-${name}`} viewBox="0 0 1600 800" preserveAspectRatio="none" aria-hidden="true">
      {WAVES[name].map((points) => <polygon key={points} points={points} />)}
    </svg>
  )
}
