// Illustrated avatar decorations (accessories + ornate frames) as layered SVG.
// Canvas is 160x170 with the avatar circle at (80,92) r=50. Every piece returns
// { back, front }: "back" is drawn behind the avatar (so ears, horns, wings and
// flames grow out of its edge), "front" is drawn on top. Ids use the __ID__ token,
// which the component swaps for a per-instance prefix so several can coexist.

export const CX = 80
export const CY = 92
const R = 50

const ACC = 'var(--pf-accent,#7c5cff)'
const accLight = `color-mix(in srgb,${ACC} 60%,#fff)`
const accDark = `color-mix(in srgb,${ACC} 60%,#000)`
const accDeep = `color-mix(in srgb,${ACC} 35%,#000)`

const n = (v) => Math.round(v * 100) / 100
const rad = (d) => (d * Math.PI) / 180
const pt = (deg, r) => [n(CX + r * Math.cos(rad(deg))), n(CY + r * Math.sin(rad(deg)))]
const rnd = (seed) => {
  let t = seed >>> 0
  return () => {
    t += 0x6d2b79f5
    let r = Math.imul(t ^ (t >>> 15), 1 | t)
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r)
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296
  }
}

const U = (id) => `url(#__ID__${id})`
const stops = (list) => list.map(([o, c]) => `<stop offset="${o}" style="stop-color:${c}"/>`).join('')
const lg = (id, list, a = 'x1="0" y1="0" x2="0" y2="1"') => `<linearGradient id="__ID__${id}" ${a}>${stops(list)}</linearGradient>`
const rg = (id, list, a = 'cx=".5" cy=".5" r=".5"') => `<radialGradient id="__ID__${id}" ${a}>${stops(list)}</radialGradient>`
const blur = (id, s) => `<filter id="__ID__${id}" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="${s}"/></filter>`
const SHADOW = '<filter id="__ID__sh" x="-25%" y="-25%" width="150%" height="150%"><feDropShadow dx="0" dy="1.6" stdDeviation="1.7" flood-color="#000" flood-opacity=".5"/></filter>'
const mirror = (inner) => `<g transform="translate(160 0) scale(-1 1)">${inner}</g>`

// four-point concave sparkle
const sparkle = (x, y, r, fill = '#fff', delay = 0) =>
  `<g transform="translate(${x} ${y})"><path class="gx-twinkle" style="--d:${delay}s" d="M0 ${-r}Q0 0 ${r} 0Q0 0 0 ${r}Q0 0 ${-r} 0Q0 0 0 ${-r}Z" fill="${fill}"/></g>`

const GOLD = [[0, '#fff4b8'], [0.28, '#ffd24a'], [0.55, '#c8921b'], [0.78, '#ffe08a'], [1, '#a8740f']]

/* ------------------------------------------------------------------ accessories */

const halo = {
  front: `<defs>${lg('h', [[0, '#fff6c8'], [0.3, '#ffd24a'], [0.55, '#b9831a'], [0.8, '#ffd24a'], [1, '#fff6c8']], 'x1="0" y1="0" x2="1" y2="0"')}${blur('hb', 3.4)}</defs>
<g class="gx-bob">
  <ellipse cx="80" cy="30" rx="32" ry="9.5" fill="none" stroke="#ffd966" stroke-width="10" opacity=".55" filter="${U('hb')}"/>
  <ellipse cx="80" cy="31.4" rx="32" ry="9.5" fill="none" stroke="#6b470a" stroke-width="6" opacity=".4"/>
  <ellipse cx="80" cy="30" rx="32" ry="9.5" fill="none" stroke="${U('h')}" stroke-width="5.4"/>
  <path d="M52 24.8A32 9.5 0 0 1 108 24.8" fill="none" stroke="#fff" stroke-width="1.5" stroke-linecap="round" opacity=".85" transform="translate(0 -1.3)"/>
  ${sparkle(46, 22, 4.6, '#fff', 0)}${sparkle(116, 17, 3.6, '#ffe9a0', 0.7)}${sparkle(100, 40, 3, '#fff', 1.3)}
</g>`,
}

const earShape = `
<g class="gx-twitch" style="transform-origin:52px 68px">
<path d="M32 80C25 57 29 36 37 17C50 26 62 37 72 51Z" fill="${U('ear')}" stroke="${U('eas')}" stroke-width="1.8" stroke-linejoin="round" filter="${U('sh')}"/>
<path d="M42 68C40 54 41.5 42 45.5 31.5C52.5 37 59 43.5 65 52Z" fill="${U('inn')}"/>
<path d="M46 54c3-1 6 0 8 2.2M48 46.5c2-1 4 0 6 1.6M44 61c2-.5 4 0 6 1.2" stroke="#b8466f" stroke-width="1" stroke-linecap="round" opacity=".5" fill="none"/>
<path d="M30.5 60C29 46 31 33 37.5 20.5" stroke="#fff" stroke-width="1.7" stroke-linecap="round" opacity=".45" fill="none"/>
<path d="M39 22l-2 7M41 26l-1.5 6" stroke="${accLight}" stroke-width="1" stroke-linecap="round" opacity=".7"/>
</g>`
const ears = {
  back: `<defs>${SHADOW}${lg('ear', [[0, accDeep], [0.55, ACC], [1, accLight]], 'x1=".25" y1="1" x2=".55" y2="0"')}${lg('eas', [[0, accDeep], [1, accDark]])}${lg('inn', [[0, '#ff8fb8'], [1, '#ffd0e2']])}</defs>
${earShape}${mirror(earShape)}`,
}

const cupShape = `
<rect x="7" y="66" width="31" height="58" rx="15.5" fill="${U('cup')}" stroke="#0a0b10" stroke-width="1.5"/>
<path d="M11 82C11 73 15 68.5 22 67.5" fill="none" stroke="#fff" stroke-width="1.7" stroke-linecap="round" opacity=".5"/>
<rect x="33" y="80" width="9" height="30" rx="4.5" fill="#12131a" stroke="#0a0b10"/>
<circle cx="22.5" cy="95" r="12" fill="${U('cin')}" stroke="#0a0b10" stroke-width="1"/>
<circle cx="22.5" cy="95" r="8.4" fill="none" stroke="${accLight}" stroke-width="5" opacity=".4" filter="${U('glow')}" class="gx-pulse"/>
<circle cx="22.5" cy="95" r="8.4" fill="none" stroke="${accLight}" stroke-width="2.2" class="gx-pulse"/>
<circle cx="22.5" cy="95" r="3.4" fill="${U('cup')}" stroke="#0a0b10" stroke-width=".8"/>
<circle cx="21.4" cy="93.8" r="1" fill="#fff" opacity=".7"/>`
const note = (x, y, d) => `<g transform="translate(${x} ${y})"><g class="gx-note" style="--d:${d}s"><circle cx="0" cy="0" r="2.5" fill="#fff"/><path d="M2.3 0V-10Q6.5-9 6.5-5" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/></g></g>`
const headphones = {
  front: `<defs>${SHADOW}${blur('glow', 2.2)}${lg('band', [[0, '#5a6078'], [0.45, '#2c2f3f'], [1, '#14151d']])}${lg('cup', [[0, '#575d75'], [0.5, '#2a2d3c'], [1, '#13141c']], 'x1="0" y1="0" x2="1" y2="1"')}${lg('cin', [[0, '#1b1c26'], [1, '#2e3142']])}</defs>
<g filter="${U('sh')}">
  <path d="M29 98C26 14 134 14 131 98" fill="none" stroke="#0b0c11" stroke-width="12" stroke-linecap="round"/>
  <path d="M29 98C26 14 134 14 131 98" fill="none" stroke="${U('band')}" stroke-width="9.6" stroke-linecap="round"/>
  <path d="M33 96C31 24 129 24 127 96" fill="none" stroke="${accLight}" stroke-width="1.8" stroke-linecap="round" opacity=".95"/>
  ${cupShape}${mirror(cupShape)}
</g>
${note(138, 62, 0)}${note(148, 74, 1.1)}`,
}

const hornShape = `
<g>
<path d="M54 74C34 70 22 46 34 12C43 33 56 46 74 56Z" fill="${U('hn')}" stroke="#2a050c" stroke-width="1.7" stroke-linejoin="round" filter="${U('sh')}"/>
<path d="M40 58C45 56 50 57 54 60M34.5 47C39 45 44 46.5 47.5 50M33.5 36C37 34.5 41 35.5 43.5 38M34 26C36.5 25 38.5 26 40 27.5" fill="none" stroke="#2a050c" stroke-width="1.4" stroke-linecap="round" opacity=".4"/>
<path d="M38 55C33 45 34 31 38 20" fill="none" stroke="#fff" stroke-width="1.9" stroke-linecap="round" opacity=".5"/>
<circle cx="34" cy="13" r="2.4" fill="#ffc4a0" opacity=".9" class="gx-pulse"/>
</g>`
const ember = (x, y, tx, ty, d, r = 1.5) => `<g transform="translate(${x} ${y})"><circle class="gx-spark" style="--tx:${tx}px;--ty:${ty}px;--d:${d}s" r="${r}" fill="#ffb25a"/></g>`
const horns = {
  back: `<defs>${SHADOW}${lg('hn', [[0, '#ff7a55'], [0.35, '#d1262f'], [1, '#5a0a18']], 'x1=".2" y1="0" x2=".7" y2="1"')}</defs>
${hornShape}${mirror(hornShape)}
${ember(33, 15, -6, -22, 0)}${ember(37, 19, 4, -26, 0.9, 1.1)}${ember(127, 15, 6, -22, 0.45)}${ember(123, 19, -4, -24, 1.3, 1.1)}`,
}

const confetti = [[22, 36, '#ff5fa8', 0], [132, 44, '#4de0ff', 0.5], [18, 70, '#ffd24a', 1], [140, 76, '#7cff8a', 1.5], [44, 8, '#c58bff', 0.3], [112, 10, '#ff8c5a', 0.8]]
const party = {
  front: `<defs>${SHADOW}${lg('cone', [[0, accLight], [0.5, ACC], [1, accDark]], 'x1="0" y1="0" x2="1" y2="1"')}${rg('pom', [[0, '#ffffff'], [1, '#d9dffa']], 'cx=".4" cy=".35" r=".7"')}
  <clipPath id="__ID__cl"><path d="M55 54C66 38 78 20 90 5C96 20 101 36 105 52Z"/></clipPath></defs>
<g transform="rotate(7 80 50)" filter="${U('sh')}">
  <path d="M55 54C66 38 78 20 90 5C96 20 101 36 105 52Z" fill="${U('cone')}"/>
  <g clip-path="${U('cl')}">
    <path d="M40 46L120 12M40 58L120 24M40 34L120 0M40 70L120 36" stroke="#fff" stroke-width="5.5" opacity=".85"/>
    <circle cx="78" cy="38" r="2.2" fill="#ffd24a"/><circle cx="92" cy="30" r="2" fill="#ffd24a"/><circle cx="86" cy="46" r="2" fill="#ff5fa8"/><circle cx="72" cy="48" r="1.8" fill="#4de0ff"/>
    <path d="M64 50C74 36 84 22 92 8" fill="none" stroke="#fff" stroke-width="2" opacity=".35" stroke-linecap="round"/>
  </g>
  <path d="M55 54C66 38 78 20 90 5C96 20 101 36 105 52Z" fill="none" stroke="${accDeep}" stroke-width="1.4" stroke-linejoin="round" opacity=".8"/>
  <ellipse cx="80" cy="53.5" rx="26" ry="5.2" fill="#fff6dc" stroke="#d9c79a" stroke-width="1"/>
  ${Array.from({ length: 9 }, (_, i) => `<circle cx="${n(56 + i * 6)}" cy="${n(54 + Math.sin(i * 1.1) * 1.2)}" r="3" fill="#fff"/>`).join('')}
  <circle cx="90" cy="5" r="6.8" fill="${U('pom')}" stroke="#c9d0f2" stroke-width=".8"/>
  ${[0, 45, 90, 135, 180, 225, 270, 315].map((a) => `<circle cx="${n(90 + Math.cos(rad(a)) * 6)}" cy="${n(5 + Math.sin(rad(a)) * 6)}" r="2.1" fill="#fff"/>`).join('')}
</g>
${confetti.map(([x, y, c, d]) => `<g transform="translate(${x} ${y}) rotate(${n(d * 60)})"><rect class="gx-fall" style="--d:${d}s" width="3.4" height="6" rx=".8" fill="${c}"/></g>`).join('')}`,
}

const feather = (L, W) => `M0 0C${n(L * 0.2)} ${n(-W * 0.75)} ${n(L * 0.7)} ${n(-W * 0.66)} ${L} 0C${n(L * 0.7)} ${n(W * 0.66)} ${n(L * 0.2)} ${n(W * 0.75)} 0 0Z`
const wingSide = (pal) => {
  const rows = [
    { c: 8, a0: 166, a1: 256, l0: 66, l1: 50, w: 13.5, g: 'wp' },
    { c: 7, a0: 174, a1: 252, l0: 48, l1: 38, w: 12, g: 'wm' },
    { c: 6, a0: 186, a1: 246, l0: 32, l1: 24, w: 10.5, g: 'wc' },
  ]
  let out = ''
  for (const row of rows) {
    for (let i = 0; i < row.c; i += 1) {
      const t = i / (row.c - 1)
      const a = n(row.a0 + (row.a1 - row.a0) * t)
      const L = n(row.l0 + (row.l1 - row.l0) * t)
      out += `<g transform="translate(44 92) rotate(${a})"><path d="${feather(L, row.w)}" fill="${U(row.g)}" stroke="${pal.edge}" stroke-width=".9" stroke-linejoin="round"/><path d="M3 0L${n(L * 0.9)} 0" stroke="${pal.edge}" stroke-width=".7" opacity=".55"/></g>`
    }
  }
  return out
}
const wingsArt = (pal) => ({
  back: `<defs>${lg('wp', [[0, '#ffffff'], [0.55, pal.mid], [1, pal.tip]], 'x1="0" y1="0" x2="1" y2="0"')}${lg('wm', [[0, '#ffffff'], [1, pal.mid]], 'x1="0" y1="0" x2="1" y2="0"')}${lg('wc', [[0, '#ffffff'], [1, pal.cov]], 'x1="0" y1="0" x2="1" y2="0"')}${SHADOW}</defs>
<g filter="${U('sh')}"><g class="gx-flap" style="transform-origin:44px 92px">${wingSide(pal)}</g></g>
<g filter="${U('sh')}">${mirror(`<g class="gx-flap" style="transform-origin:44px 92px">${wingSide(pal)}</g>`)}</g>
${pal.spark ? `${sparkle(10, 46, 3.6, pal.spark, 0)}${sparkle(150, 54, 3, pal.spark, 0.8)}${sparkle(2, 88, 2.8, '#fff', 1.4)}${sparkle(158, 92, 3.2, pal.spark, 0.4)}` : ''}`,
})
const wings = wingsArt({ edge: '#9aa8dd', mid: '#e1e8ff', tip: '#b9c6f5', cov: '#f6f8ff' })
const ownerWings = wingsArt({ edge: '#b8821a', mid: '#fff0b3', tip: '#ffc93c', cov: '#fff8da', spark: '#ffe27a' })

const flowerArt = (x, y, s, rot, color, edge) =>
  `<g transform="translate(${x} ${y}) rotate(${rot}) scale(${s})" filter="${U('sh')}">${[0, 72, 144, 216, 288].map((a) => `<ellipse cx="0" cy="-5.6" rx="4.1" ry="6.2" transform="rotate(${a})" fill="${color}" stroke="${edge}" stroke-width=".55"/>`).join('')}${[0, 72, 144, 216, 288].map((a) => `<ellipse cx="0" cy="-5.2" rx="1.2" ry="3" transform="rotate(${a})" fill="#fff" opacity=".45"/>`).join('')}<circle r="2.7" fill="#ffd45c" stroke="#d99b1c" stroke-width=".5"/><circle cx="-.8" cy="-.8" r=".9" fill="#fff4b0"/></g>`
const flowers = (() => {
  const palette = [['#ff8fb8', '#d75a8d'], ['#ffffff', '#c9c9e0'], ['#ffc2d9', '#d98aab'], ['#c9a7ff', '#8f6bd1'], ['#ffd2a6', '#d99660']]
  const angles = [200, 218, 236, 254, 272, 290, 308, 326, 344]
  const sizes = [0.78, 1.0, 0.82, 1.15, 0.88, 1.12, 0.8, 1.0, 0.74]
  const leaves = angles.slice(0, -1).map((a, i) => {
    const m = (a + angles[i + 1]) / 2
    const [x, y] = pt(m, R + 1.5)
    return `<g transform="translate(${x} ${y}) rotate(${n(m + 90)})"><ellipse cx="-4.5" cy="0" rx="5.4" ry="2.4" transform="rotate(-24)" fill="${U('lf')}" stroke="#2f7a3b" stroke-width=".5"/><ellipse cx="4.5" cy="0" rx="5.4" ry="2.4" transform="rotate(24)" fill="${U('lf')}" stroke="#2f7a3b" stroke-width=".5"/></g>`
  }).join('')
  const blooms = angles.map((a, i) => {
    const [x, y] = pt(a, R + 1)
    const [c, e] = palette[i % palette.length]
    return flowerArt(x, y, sizes[i], n(a + 90), c, e)
  }).join('')
  const buds = [227, 281, 335].map((a) => { const [x, y] = pt(a, R + 6.5); return `<circle cx="${x}" cy="${y}" r="2.2" fill="#fff" stroke="#e0b8c8" stroke-width=".6"/>` }).join('')
  const [lx, ly] = pt(200, R + 1)
  const [rx, ry] = pt(344, R + 1)
  return {
    front: `<defs>${SHADOW}${lg('lf', [[0, '#7ddc7a'], [1, '#2f9a4a']], 'x1="0" y1="0" x2="1" y2="1"')}</defs>
<path d="M${lx} ${ly}A${R + 1} ${R + 1} 0 0 1 ${rx} ${ry}" fill="none" stroke="#2f7a3b" stroke-width="2.6" stroke-linecap="round"/>
${leaves}${buds}${blooms}
${[[34, 52, 0], [128, 40, 1.2], [20, 90, 2.1]].map(([x, y, d]) => `<g transform="translate(${x} ${y})"><path class="gx-petal" style="--d:${d}s;--tx:10px;--ty:40px;--r:160deg" d="M0 0C-3-2-3.6-6-1.3-7.5L0-6.2L1.3-7.5C3.6-6 3-2 0 0Z" fill="#ffc0d6"/></g>`).join('')}`,
  }
})()

const crownBody = 'M48 52L44 18L62 31L80 8L98 31L116 18L112 52Z'
const crown = {
  front: `<defs>${SHADOW}${lg('g', GOLD, 'x1="0" y1="0" x2="1" y2="1"')}${lg('gv', [[0, '#fff1a8'], [0.5, '#e0a21e'], [1, '#8f5f0c']])}
${rg('ruby', [[0, '#ff9aa8'], [0.5, '#e0183a'], [1, '#7a0720']], 'cx=".35" cy=".3" r=".8"')}${rg('sap', [[0, '#a9d4ff'], [0.55, '#2f7bff'], [1, '#12348a']], 'cx=".35" cy=".3" r=".8"')}${rg('emr', [[0, '#b4ffd0'], [0.55, '#25b868'], [1, '#0b5a30']], 'cx=".35" cy=".3" r=".8"')}
<linearGradient id="__ID__sw" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".85"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
<clipPath id="__ID__cc"><path d="${crownBody}"/></clipPath></defs>
<g class="gx-bob" filter="${U('sh')}">
  <path d="${crownBody}" fill="${U('gv')}" stroke="#7a4f08" stroke-width="1.6" stroke-linejoin="round"/>
  <path d="M52 49L49 25L62 35L80 14L98 35L111 25L108 49Z" fill="none" stroke="#fff3b0" stroke-width="1" opacity=".55" stroke-linejoin="round"/>
  <path d="M60 46L63 36M80 46L80 22M100 46L97 36" stroke="#8a5a0a" stroke-width="1.1" opacity=".45" stroke-linecap="round"/>
  <rect x="46" y="44" width="68" height="11" rx="3" fill="${U('g')}" stroke="#7a4f08" stroke-width="1.4"/>
  <path d="M48 47H112" stroke="#fff" stroke-width="1" opacity=".55"/>
  <g clip-path="${U('cc')}"><rect class="gx-sweep" x="-30" y="0" width="22" height="60" fill="${U('sw')}" transform="skewX(-20)"/></g>
  <circle cx="44" cy="18" r="4.4" fill="${U('ruby')}" stroke="#7a4f08" stroke-width=".9"/><circle cx="80" cy="8" r="5.2" fill="${U('ruby')}" stroke="#7a4f08" stroke-width=".9"/><circle cx="116" cy="18" r="4.4" fill="${U('ruby')}" stroke="#7a4f08" stroke-width=".9"/>
  <circle cx="80" cy="50" r="5.4" fill="${U('ruby')}" stroke="#7a4f08" stroke-width="1"/><circle cx="63" cy="50" r="3.7" fill="${U('sap')}" stroke="#7a4f08" stroke-width=".8"/><circle cx="97" cy="50" r="3.7" fill="${U('emr')}" stroke="#7a4f08" stroke-width=".8"/>
  <circle cx="78.4" cy="48.2" r="1.5" fill="#fff" opacity=".85"/><circle cx="62" cy="48.8" r="1" fill="#fff" opacity=".85"/><circle cx="95.8" cy="48.8" r="1" fill="#fff" opacity=".85"/>
  <circle cx="43" cy="16.6" r="1.2" fill="#fff" opacity=".8"/><circle cx="78.6" cy="6" r="1.4" fill="#fff" opacity=".8"/><circle cx="115" cy="16.6" r="1.2" fill="#fff" opacity=".8"/>
</g>
${sparkle(34, 12, 4.4, '#fff3b0', 0)}${sparkle(126, 8, 3.6, '#fff', 0.9)}${sparkle(80, -3, 3.4, '#ffe27a', 1.5)}`,
}

export const GEAR_ART = {
  halo,
  ears,
  headphones,
  horns,
  party,
  wings,
  flowers,
  'owner-crown': crown,
  'owner-wings': ownerWings,
}

/* ------------------------------------------------------------------ ornate frames */

const circle = (r, attrs) => `<circle cx="${CX}" cy="${CY}" r="${r}" fill="none" ${attrs}/>`
const heart = 'M0 4C-10 -3 -6.4 -11 0 -6.2C6.4 -11 10 -3 0 4Z'

const tongue = (L, dx, w, fill) =>
  `<path d="M${n(-9 * w)} 3C${n(-11 * w)} -8 ${n(dx - 4 * w)} ${n(-L * 0.55)} ${n(dx)} ${n(-L)}C${n(dx + 4 * w)} ${n(-L * 0.55)} ${n(11 * w)} -8 ${n(9 * w)} 3Z" fill="${U(fill)}"/>`

const flameFrame = ({ fo, fm, fc, glow, spark, ring, count = 20, tall = 1, seed = 7 }) => {
  const r = rnd(seed)
  const lick = (th, scale) => {
    const up = (1 - Math.sin(rad(th))) / 2 // 0 at the bottom of the ring, 1 at the top
    // Flames rise: blend the outward direction with "up", more so at the sides.
    const vx = Math.cos(rad(th)) * 0.55
    const vy = Math.sin(rad(th)) * 0.55 - 0.95
    const ang = (Math.atan2(vy, vx) * 180) / Math.PI
    const L = (8 + r() * 7 + up * 24 + r() * up * 12) * tall * scale
    const dx = (r() - 0.5) * (6 + up * 8)
    const w = (0.85 + r() * 0.35) * (0.8 + up * 0.35) * scale
    const [x, y] = pt(th, 47)
    return `<g transform="translate(${x} ${y}) rotate(${n(ang + 90)})"><g class="gx-flame" style="--d:${n(-r() * 1.1)}s">${tongue(L, dx, w, 'fo')}${tongue(L * 0.72, dx * 0.7, w * 0.7, 'fm')}${tongue(L * 0.44, dx * 0.4, w * 0.44, 'fc')}</g></g>`
  }
  let tongues = ''
  // back row: fewer, bigger licks; front row: denser, smaller ones filling the gaps
  for (let i = 0; i < Math.round(count * 0.6); i += 1) tongues += lick((i / Math.round(count * 0.6)) * 360 + (r() - 0.5) * 10, 1.15)
  for (let i = 0; i < count; i += 1) tongues += lick((i / count) * 360 + 9 + (r() - 0.5) * 8, 0.8)
  const sparks = Array.from({ length: 14 }, () => {
    const th = 215 + r() * 110
    const [x, y] = pt(th, 60 + r() * 14)
    return `<g transform="translate(${x} ${y})"><circle class="gx-spark" style="--tx:${n((r() - 0.5) * 14)}px;--ty:${n(-16 - r() * 22)}px;--d:${n(r() * 2.4)}s" r="${n(0.8 + r() * 1.2)}" fill="${spark}"/></g>`
  }).join('')
  const grad = (id, [a, b, c]) => lg(id, [[0, a], [0.6, b], [1, c ?? b]], 'x1="0" y1="1" x2="0" y2="0"')
  return {
    back: `<defs>${grad('fo', fo)}${grad('fm', fm)}${grad('fc', fc)}${blur('gb', 5)}</defs>
<ellipse cx="${CX}" cy="${CY - 6}" rx="58" ry="62" fill="none" stroke="${glow}" stroke-width="12" opacity=".6" filter="${U('gb')}"/>${tongues}`,
    front: `<defs>${lg('rg', ring, 'x1="0" y1="0" x2="1" y2="1"')}${rg('ember', [[0, glow], [1, 'transparent']], 'cx=".5" cy="1" r=".55"')}</defs>
${circle(51.4, `stroke="${U('rg')}" stroke-width="2.4" opacity=".95"`)}
<path d="M${pt(150, 50.4).join(' ')}A50.4 50.4 0 0 0 ${pt(30, 50.4).join(' ')}" fill="none" stroke="${glow}" stroke-width="3" opacity=".55" class="gx-pulse"/>${sparks}`,
  }
}

const petalPath = 'M0 0C-5.5-3.5-6.5-11-2.4-13.6L0-11.4L2.4-13.6C6.5-11 5.5-3.5 0 0Z'
const blossom = (x, y, s, rot) =>
  `<g transform="translate(${x} ${y}) rotate(${rot}) scale(${s})" filter="${U('sh')}">${[0, 72, 144, 216, 288].map((a) => `<path d="${petalPath}" transform="rotate(${a})" fill="${U('pt')}" stroke="#e0628f" stroke-width=".5" stroke-opacity=".6"/>`).join('')}<circle r="2.4" fill="#ffd36e" stroke="#e0a02a" stroke-width=".4"/>${[36, 108, 180, 252, 324].map((a) => `<path d="M0 0L${n(Math.cos(rad(a)) * 4.6)} ${n(Math.sin(rad(a)) * 4.6)}" stroke="#d9486f" stroke-width=".45"/><circle cx="${n(Math.cos(rad(a)) * 4.6)}" cy="${n(Math.sin(rad(a)) * 4.6)}" r=".7" fill="#ff7aa6"/>`).join('')}</g>`
const sakura = (() => {
  const spots = [[205, 1.0, 12], [228, 0.75, 70], [252, 1.1, 130], [277, 0.8, 20], [302, 1.05, 200], [326, 0.78, 90], [348, 1.0, 160], [18, 0.7, 40], [150, 0.85, 110], [172, 0.7, 10]]
  const flowersOut = spots.map(([a, sc, rot]) => { const [x, y] = pt(a, 54); return blossom(x, y, sc, rot) }).join('')
  const falling = [[-30, 30, 0], [160, 40, 1.4], [120, 20, 2.6], [-8, 70, 3.4], [172, 80, 0.8]].map(([x, y, d], i) => `<g transform="translate(${x + 12} ${y}) scale(.7)"><path class="gx-petal" style="--d:${d}s;--tx:${i % 2 ? -26 : 22}px;--ty:${60 + i * 6}px;--r:${i % 2 ? -200 : 220}deg" d="${petalPath}" fill="#ffb3cf"/></g>`).join('')
  return {
    back: `<defs>${lg('br', [[0, '#8a5a44'], [1, '#4e3226']])}</defs>
${circle(53.5, 'stroke="#2a1810" stroke-width="4.6" opacity=".5"')}${circle(53.5, `stroke="${U('br')}" stroke-width="3.2"`)}
<path d="M30 60q-6-8-3-15M132 70q8-6 9-14M60 142q-2 9-9 12M118 138q4 8 11 8" fill="none" stroke="${U('br')}" stroke-width="1.6" stroke-linecap="round"/>`,
    front: `<defs>${SHADOW}${rg('pt', [[0, '#ff7fae'], [1, '#ffe6ef']], 'cx=".5" cy="1" r="1"')}</defs>${flowersOut}${falling}`,
  }
})()

const cyber = {
  front: `<g style="filter:drop-shadow(0 0 2.5px #28f0ff)">
  <g class="gx-spin" style="--t:70s">${circle(66, 'stroke="#28f0ff" stroke-width="5" stroke-dasharray="1.1 4.65" opacity=".6"')}</g>
  <g class="gx-spin" style="--t:9s">${circle(60, 'pathLength="360" stroke="#28f0ff" stroke-width="3" stroke-dasharray="64 12 22 262" stroke-linecap="butt"')}</g>
  <g class="gx-spin-rev" style="--t:7s">${circle(55.8, 'pathLength="360" stroke="#ff3df2" stroke-width="2" stroke-dasharray="96 24 40 200" opacity=".95"')}</g>
  ${circle(51.8, 'stroke="#28f0ff" stroke-width="1.1" class="gx-pulse"')}
  ${[0, 90, 180, 270].map((a) => { const [x1, y1] = pt(a, 62); const [x2, y2] = pt(a, 71); return `<path d="M${x1} ${y1}L${x2} ${y2}" stroke="#fff" stroke-width="1.6"/>` }).join('')}
  ${[45, 135, 225, 315].map((a) => { const [x, y] = pt(a, 66); return `<rect x="${n(x - 2.4)}" y="${n(y - 2.4)}" width="4.8" height="4.8" transform="rotate(45 ${x} ${y})" fill="#fff"/>` }).join('')}
</g>`,
}

const shard = (L, w, fillL, fillR) => `<path d="M${-w} 0L0 ${-L}L0 4Z" fill="${U(fillL)}"/><path d="M0 ${-L}L${w} 0L0 4Z" fill="${U(fillR)}"/><path d="M${-w} 0L0 ${-L}L${w} 0L0 4Z" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width=".6" stroke-linejoin="round"/>`
const snowflake = (x, y, s, d) => `<g transform="translate(${x} ${y}) scale(${s})"><g class="gx-twinkle" style="--d:${d}s">${[0, 60, 120].map((a) => `<path d="M0 -6V6M-2 -4L0 -2L2 -4M-2 4L0 2L2 4" transform="rotate(${a})" fill="none" stroke="#e8fbff" stroke-width="1" stroke-linecap="round"/>`).join('')}</g></g>`
const frost = (() => {
  const r = rnd(21)
  const shards = Array.from({ length: 20 }, (_, i) => {
    const th = (i / 20) * 360 + (r() - 0.5) * 6
    const L = (i % 2 ? 13 : 24) + r() * 6
    const [x, y] = pt(th, 47)
    return `<g transform="translate(${x} ${y}) rotate(${n(th + 90)})">${shard(L, 4.6 + r() * 1.4, 'fl', 'fr')}</g>`
  }).join('')
  return {
    back: `<defs>${lg('fl', [[0, '#3a86d8'], [1, '#b8ecff']], 'x1="0" y1="1" x2="0" y2="0"')}${lg('fr', [[0, '#7fc8ff'], [1, '#ffffff']], 'x1="0" y1="1" x2="0" y2="0"')}${blur('fb', 3.6)}</defs>
${circle(54, `stroke="#8fd8ff" stroke-width="9" opacity=".55" filter="${U('fb')}"`)}${shards}`,
    front: `${circle(51.8, 'stroke="#fff" stroke-width="1.6" opacity=".8"')}${circle(54, 'stroke="#bdeaff" stroke-width=".8" stroke-dasharray="2 5" opacity=".9"')}
${snowflake(36, 56, 1.1, 0)}${snowflake(128, 62, 0.9, 0.8)}${snowflake(50, 150, 1, 1.4)}${snowflake(124, 138, 0.85, 0.4)}${sparkle(80, 22, 4, '#fff', 0.6)}`,
  }
})()

const galaxy = (() => {
  const r = rnd(33)
  const stars = Array.from({ length: 38 }, () => {
    const th = r() * 360
    const [x, y] = pt(th, 51 + r() * 18)
    return `<circle class="gx-shimmer" style="--d:${n(r() * 2.4)}s" cx="${x}" cy="${y}" r="${n(0.5 + r() * 1.1)}" fill="#fff"/>`
  }).join('')
  return {
    back: `<defs>${lg('nb', [[0, '#5b2bd9'], [0.35, '#c04df2'], [0.7, '#2a8bff'], [1, '#ff5fa8']], 'x1="0" y1="0" x2="1" y2="1"')}${blur('nbl', 3.4)}${blur('nbl2', 1.2)}</defs>
${circle(57, `stroke="${U('nb')}" stroke-width="15" opacity=".9" filter="${U('nbl')}"`)}${circle(56, `stroke="${U('nb')}" stroke-width="5" opacity=".95" filter="${U('nbl2')}"`)}`,
    front: `<defs>${rg('pl', [[0, '#ffe3b8'], [1, '#c4762e']], 'cx=".35" cy=".3" r=".8"')}</defs>
${circle(51.4, 'stroke="#fff" stroke-width="1.1" opacity=".55"')}${stars}
<g class="gx-spin" style="--t:20s"><g transform="translate(80 24) rotate(-22)"><path d="M-10.5 0A10.5 3 0 0 1 10.5 0" fill="none" stroke="#e8c690" stroke-width="1.5" opacity=".7"/><circle r="5.4" fill="${U('pl')}"/><path d="M-10.5 0A10.5 3 0 0 0 10.5 0" fill="none" stroke="#f6dcae" stroke-width="1.6"/></g></g>
<g class="gx-spin-rev" style="--t:12s"><circle cx="80" cy="20" r="2.4" fill="#dfe8ff"/></g>
${sparkle(30, 44, 4.4, '#fff', 0)}${sparkle(132, 134, 3.8, '#ffd8ff', 1)}${sparkle(118, 40, 3, '#bfe0ff', 1.7)}`,
  }
})()

const bolt = (th, len, seed) => {
  const rr = rnd(seed)
  const dx = Math.cos(rad(th))
  const dy = Math.sin(rad(th))
  const px = -dy
  const py = dx
  const [x0, y0] = pt(th, 52)
  const points = [[x0, y0]]
  for (let k = 1; k <= 5; k += 1) {
    const t = k / 5
    const off = (rr() - 0.5) * 9 * (k < 5 ? 1 : 0.3)
    points.push([n(x0 + dx * len * t + px * off), n(y0 + dy * len * t + py * off)])
  }
  const mid = points[2]
  const fork = [mid, [n(mid[0] + dx * 9 + px * 7), n(mid[1] + dy * 9 + py * 7)], [n(mid[0] + dx * 15 + px * 5), n(mid[1] + dy * 15 + py * 5)]]
  const str = (list) => list.map((q) => q.join(',')).join(' ')
  return `<g class="gx-bolt" style="--t:${n(2.2 + rr() * 1.4)}s;--d:${n(rr() * 2.6)}s"><polyline points="${str(points)}" fill="none" stroke="#6f7cff" stroke-width="5" stroke-linejoin="round" opacity=".7" filter="${U('bg')}"/><polyline points="${str(points)}" fill="none" stroke="#e8f2ff" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/><polyline points="${str(fork)}" fill="none" stroke="#cfe6ff" stroke-width="1.1" stroke-linejoin="round"/></g>`
}
const storm = {
  front: `<defs>${blur('bg', 2)}</defs>
${circle(52, `stroke="#7fb4ff" stroke-width="6" opacity=".55" filter="${U('bg')}" class="gx-pulse"`)}${circle(51.8, 'stroke="#d6e8ff" stroke-width="1.5"')}
${[0, 40, 85, 130, 170, 215, 255, 300, 335].map((a, i) => bolt(a, 15 + (i % 3) * 5, 100 + i * 13)).join('')}`,
}

const hearts = (() => {
  const items = Array.from({ length: 14 }, (_, i) => {
    const [x, y] = pt((i / 14) * 360, 59)
    const s = i % 2 ? 0.78 : 1.05
    return `<g transform="translate(${x} ${y}) rotate(${n((i / 14) * 360 + 90)}) scale(${s})"><g class="gx-heart" style="--d:${n(i * 0.12)}s"><path d="${heart}" fill="${U('hg')}" stroke="#a3103e" stroke-width=".7" stroke-linejoin="round"/><ellipse cx="-3" cy="-4.4" rx="1.8" ry="1" fill="#fff" opacity=".65" transform="rotate(-30 -3 -4.4)"/></g></g>`
  }).join('')
  const floaters = [[34, 56, -6, 0], [124, 50, 8, 0.9], [60, 150, -4, 1.7], [112, 142, 6, 0.4]].map(([x, y, tx, d]) => `<g transform="translate(${x} ${y}) scale(.55)"><path class="gx-spark" style="--tx:${tx}px;--ty:-30px;--d:${d}s" d="${heart}" fill="#ff6fa0"/></g>`).join('')
  return {
    back: `<defs>${blur('hb', 2.2)}</defs>${circle(55, 'stroke="#ff6fa0" stroke-width="7" opacity=".5" filter="url(#__ID__hb)"')}`,
    front: `<defs>${rg('hg', [[0, '#ffb3cf'], [0.5, '#ff3d7f'], [1, '#b3123f']], 'cx=".35" cy=".3" r=".85"')}</defs>
${circle(51.6, 'stroke="#ffd2e2" stroke-width="1.3" opacity=".8"')}<g class="gx-spin" style="--t:60s">${items}</g>${floaters}`,
  }
})()

const gilded = (pal) => {
  const beads = Array.from({ length: 30 }, (_, i) => { const [x, y] = pt((i / 30) * 360, 53.6); return `<circle cx="${x}" cy="${y}" r="1.35" fill="${pal.bead}" stroke="${pal.edge}" stroke-width=".4"/>` }).join('')
  const leaves = [28, 42, 56, 70, 84].flatMap((a) => [a, 180 - a]).map((a) => {
    const [x, y] = pt(a, 59.5)
    const tilt = a < 90 ? 100 : 80
    return `<g transform="translate(${x} ${y}) rotate(${a + tilt})"><ellipse rx="7.4" ry="2.9" fill="${U('lf')}" stroke="${pal.leafEdge}" stroke-width=".6"/><path d="M-6 0H6" stroke="${pal.leafEdge}" stroke-width=".5" opacity=".7"/></g>`
  }).join('')
  const gems = pal.gems.map(([a, fill]) => { const [x, y] = pt(a, 53.6); return `<g transform="translate(${x} ${y})"><circle r="4.1" fill="${U(fill)}" stroke="${pal.edge}" stroke-width="1"/><circle cx="-1.2" cy="-1.3" r="1.1" fill="#fff" opacity=".85"/></g>` }).join('')
  const curlL = `<path d="M30 86C20 84 15 94 22 99C26 102 31 98 28 94" fill="none" stroke="${pal.edge}" stroke-width="2" stroke-linecap="round"/><path d="M30 86C20 84 15 94 22 99C26 102 31 98 28 94" fill="none" stroke="${pal.bead}" stroke-width=".8" stroke-linecap="round" opacity=".8"/>`
  return {
    back: `<defs>${blur('gl', 3.4)}</defs>${circle(55, `stroke="${pal.glow}" stroke-width="9" opacity=".5" filter="${U('gl')}"`)}`,
    front: `<defs>${SHADOW}${lg('ring', pal.ring, 'x1="0" y1="0" x2="1" y2="1"')}${lg('lf', pal.leaf, 'x1="0" y1="0" x2="1" y2="1"')}${lg('dm', [[0, '#d8f6ff'], [0.5, '#5db4ff'], [1, '#2257c9']], 'x1="0" y1="0" x2="1" y2="1"')}${lg('am', [[0, '#f0d4ff'], [0.5, '#a259ff'], [1, '#4a1a96']], 'x1="0" y1="0" x2="1" y2="1"')}${lg('rb', [[0, '#ffb3bd'], [0.5, '#e0183a'], [1, '#6c0620']], 'x1="0" y1="0" x2="1" y2="1"')}</defs>
<g filter="${U('sh')}">${circle(53.6, `stroke="${U('ring')}" stroke-width="7.4"`)}</g>
${circle(57.2, 'stroke="#fff" stroke-width=".8" opacity=".55"')}${circle(50.2, `stroke="${pal.edge}" stroke-width=".9" opacity=".75"`)}${beads}
<g class="gx-spin" style="--t:6s">${circle(53.6, 'pathLength="360" stroke="#fff" stroke-width="7" stroke-dasharray="12 348" opacity=".5"')}</g>
${leaves}${curlL}${mirror(curlL)}
${pal.top}${gems}`,
  }
}
const GOLD_LEAF = [[0, '#fff0a8'], [0.5, '#d9a52a'], [1, '#8f5f0c']]
const gildedArt = gilded({
  ring: GOLD, bead: '#fff6c8', edge: '#8a5a0a', glow: '#ffcc4a', leaf: [[0, '#b9e87a'], [0.5, '#4fa84a'], [1, '#27682d']], leafEdge: '#1f5424',
  top: `<g transform="translate(80 33)"><path d="M0 -9L7.5 -1.5L0 10L-7.5 -1.5Z" fill="${U('dm')}" stroke="#8a5a0a" stroke-width="1.2" stroke-linejoin="round"/><path d="M-7.5 -1.5H7.5M0 -9L-2.6 -1.5L0 10L2.6 -1.5Z" fill="none" stroke="#fff" stroke-width=".6" opacity=".7"/><path d="M-3 -4L-1 -6.5" stroke="#fff" stroke-width="1.2" stroke-linecap="round"/></g>${sparkle(80, 14, 3.6, '#fff', 0.2)}`,
  gems: [[180, 'rb'], [0, 'rb']],
})
const royalArt = gilded({
  ring: [[0, '#ead6ff'], [0.3, '#9b5cff'], [0.6, '#43188f'], [0.85, '#b57aff'], [1, '#ead6ff']], bead: '#ffe27a', edge: '#e0a21e', glow: '#a259ff', leaf: GOLD_LEAF, leafEdge: '#7a4f08',
  top: `<g transform="translate(80 31)" filter="${U('sh')}"><path d="M-11 6L-12 -8L-5 -2L0 -11L5 -2L12 -8L11 6Z" fill="${U('ring')}" stroke="#e0a21e" stroke-width="1.2" stroke-linejoin="round"/><path d="M-11 6H11" stroke="#ffe27a" stroke-width="2.4"/><circle cx="0" cy="-12" r="2.2" fill="#ffe27a"/><circle cx="-12" cy="-9" r="1.8" fill="#ffe27a"/><circle cx="12" cy="-9" r="1.8" fill="#ffe27a"/><circle cx="0" cy="1.6" r="2.2" fill="${U('rb')}" stroke="#7a4f08" stroke-width=".5"/></g>${sparkle(52, 30, 4, '#fff', 0)}${sparkle(108, 28, 3.4, '#ffe9a0', 0.8)}`,
  gems: [[180, 'am'], [0, 'am'], [135, 'am'], [45, 'am']],
})

export const FRAME_ART = {
  fire: flameFrame({ fo: ['#b3100a', '#ff4a0a', '#ff9a00'], fm: ['#ff5a00', '#ffa81a', '#ffd84a'], fc: ['#ffc400', '#ffe680', '#fffbe0'], glow: '#ff6a10', spark: '#ffb03a', ring: [[0, '#ffd24a'], [1, '#ff5a1a']], count: 20, seed: 7 }),
  sakura,
  cyber,
  frost,
  galaxy,
  storm,
  hearts,
  gilded: gildedArt,
  'owner-inferno': flameFrame({ fo: ['#c9780a', '#ffb81c', '#ffe27a'], fm: ['#ffc933', '#ffe680', '#fff6c8'], fc: ['#fff3c0', '#ffffff', '#ffffff'], glow: '#ffc233', spark: '#fff1a8', ring: [[0, '#fff3b8'], [0.5, '#ffd24a'], [1, '#c8921b']], count: 24, tall: 1.2, seed: 19 }),
  'owner-royal': royalArt,
}

/** Frames drawn as SVG art. They are circular, so the avatar shape is forced to a circle. */
export const ORNATE_FRAMES = new Set(Object.keys(FRAME_ART))
