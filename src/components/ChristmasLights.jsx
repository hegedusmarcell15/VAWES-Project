// A string of twinkling bulbs hanging from the top edge. Pure CSS animation.
const BULBS = 72

export default function ChristmasLights() {
  return (
    <div className="xmas-lights" aria-hidden="true">
      {Array.from({ length: BULBS }, (_, index) => <span key={index} className="xl-bulb" style={{ '--i': index }} />)}
    </div>
  )
}
