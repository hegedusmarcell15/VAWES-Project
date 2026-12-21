import './christmas.css'

/** Falling snow. It fills its parent and only ever moves, so the browser never has to redraw it. */
export function Snow() {
  return (
    <div className="snow" aria-hidden="true">
      <div className="snow-layer snow-far" />
      <div className="snow-layer snow-near" />
    </div>
  )
}

// One pine tree standing on (x, y).
function Tree({ x, y, size }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${size})`}>
      <path className="tree" d="M-5,8 V-10 H-34 L-14,-42 H-26 L-9,-72 H-18 L0,-106 L18,-72 H9 L26,-42 H14 L34,-10 H5 V8 Z" />
      <path className="tree-snow" d="M0,-106 L11,-86 Q5,-90 1,-84 Q-5,-90 -11,-86 Z M-20,-52 L-14,-62 Q-6,-54 0,-60 Q8,-54 14,-62 L20,-52 Q8,-46 0,-51 Q-10,-46 -20,-52 Z" />
    </g>
  )
}

/** Snowy hills with pine trees. Used behind the app and in the Home banner. */
export function Landscape() {
  return (
    <svg className="landscape" viewBox="0 0 1200 300" preserveAspectRatio="xMaxYMax slice" aria-hidden="true">
      <path className="hill-far" d="M0,170 C160,90 300,110 460,160 C640,215 760,90 930,110 C1050,125 1130,160 1200,140 V300 H0 Z" />
      <Tree x={90} y={186} size={0.8} />
      <Tree x={150} y={172} size={1.1} />
      <Tree x={470} y={200} size={0.7} />
      <Tree x={515} y={208} size={0.95} />
      <Tree x={735} y={190} size={0.75} />
      <Tree x={985} y={176} size={1.2} />
      <Tree x={1050} y={184} size={0.85} />
      <path className="hill-near" d="M0,220 C190,160 330,190 520,222 C720,256 860,176 1010,184 C1100,190 1160,210 1200,204 V300 H0 Z" />
    </svg>
  )
}

/** The winter night behind the whole app. */
export default function ChristmasScene() {
  return (
    <div className="winter-night" aria-hidden="true">
      <Landscape />
      <Snow />
    </div>
  )
}
