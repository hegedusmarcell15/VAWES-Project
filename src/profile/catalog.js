// Every profile customization option. Ids must match backend/Vawes/Services/ProfileStyle.cs
// (a test checks this). Ids starting with "owner-" are owner-only; the server enforces it too.
//
// Option flags:
//   music  - reacts to whatever the viewer is playing
//   owner  - owner-only
//   round  - avatar frame that only works on a circle (the avatar is shown round while it's on)
//   layers - how many empty layer elements the component renders for the CSS to paint
//   canvas - id of the canvas draw in src/profile/canvas (instead of, or as well as, layers)
//   split  - name effect that needs the letters as separate elements
//   color  - accent colour value

import { normalizeTags } from './tags.js'

const L = (hu, en, zh) => ({ hu, en, zh })
const o = (id, en, hu, zh, flags = {}) => ({ id, label: L(hu, en, zh), ...flags })
const NONE = o('none', 'None', 'Nincs', '无')

export const DEFAULT_STYLE = {
  avatarShape: 'circle',
  avatarFrame: 'none',
  aura: 'none',
  avatarExtra: 'none',
  backdrop: 'none',
  bannerFrame: 'none',
  bannerEffect: 'none',
  nameEffect: 'none',
  accent: 'violet',
  showOwnerTag: true,
  tags: null, // tags chosen to show (src/profile/tags.js); null = automatic
}

export const TABS = [
  { key: 'avatar', title: L('Profilkép', 'Avatar', '头像') },
  { key: 'banner', title: L('Borító', 'Banner', '横幅') },
  { key: 'name', title: L('Név', 'Name', '名称') },
  { key: 'page', title: L('Oldal', 'Page', '页面') },
]

const M = { music: true }
const R = { round: true }
const OW = { owner: true }

export const GROUPS = [
  {
    key: 'avatarShape', tab: 'avatar', title: L('Alak', 'Shape', '形状'),
    options: [
      o('circle', 'Circle', 'Kör', '圆形'), o('squircle', 'Squircle', 'Lekerekített', '圆角方形'),
      o('tile', 'Tile', 'Csempe', '圆角方块'), o('hexagon', 'Hexagon', 'Hatszög', '六边形'),
      o('octagon', 'Octagon', 'Nyolcszög', '八边形'), o('pentagon', 'Pentagon', 'Ötszög', '五边形'),
      o('diamond', 'Diamond', 'Gyémánt', '菱形'), o('shield', 'Shield', 'Pajzs', '盾形'),
      o('star', 'Star', 'Csillag', '星形'), o('burst', 'Seal', 'Pecsét', '徽章形'),
      o('scallop', 'Scallop', 'Csipkés', '扇贝形'), o('blob', 'Blob', 'Folt', '气泡'),
      o('drop', 'Drop', 'Csepp', '水滴'), o('leaf', 'Leaf', 'Levél', '叶形'),
      o('arch', 'Arch', 'Boltív', '拱形'), o('triangle', 'Triangle', 'Háromszög', '三角形'),
    ],
  },
  {
    key: 'avatarFrame', tab: 'avatar', title: L('Keret', 'Frame', '边框'),
    options: [
      NONE,
      o('prism', 'Prism', 'Prizma', '棱镜', { ...M, layers: 4 }),
      o('vinyl', 'Vinyl', 'Bakelit', '黑胶', { ...M, ...R, layers: 3 }),
      o('pulse', 'Pulse', 'Pulzus', '脉冲', { ...M, ...R, canvas: 'frame-pulse' }),
      o('aurora', 'Aurora', 'Sarki fény', '极光', { ...M, ...R, canvas: 'frame-aurora', layers: 1 }),
      o('chrome', 'Chrome', 'Króm', '镀铬', { layers: 3 }),
      o('lumen', 'Lumen', 'Fényív', '光弧', { layers: 3 }),
      o('goldleaf', 'Gold leaf', 'Aranyfüst', '金箔', { layers: 3 }),
      o('frost', 'Frosted glass', 'Dérüveg', '磨砂玻璃', { layers: 3 }),
      o('neon', 'Neon', 'Neon', '霓虹', { ...M, layers: 3 }),
      o('plasma', 'Plasma', 'Plazma', '等离子', { ...M, canvas: 'frame-plasma', layers: 1 }),
      o('duotone', 'Duotone', 'Kéttónusú', '双色', { layers: 2 }),
      o('starlight', 'Starlight', 'Csillagfény', '星光', { ...R, layers: 3 }),
      o('ember', 'Ember', 'Parázs', '余烬', { ...R, layers: 4 }),
      o('hud', 'HUD', 'Kijelző', '全息界面', { ...R, layers: 4 }),
      o('silk', 'Silk', 'Selyem', '丝绸', { ...R, layers: 3 }),
      o('facet', 'Facet', 'Csiszolt', '切面', { ...R, layers: 3 }),
      o('heartbeat', 'Heartbeat', 'Szívverés', '心跳', { ...M, ...R, canvas: 'frame-heartbeat' }),
      o('waveform', 'Waveform', 'Hullámforma', '波形', { ...M, ...R, canvas: 'frame-waveform' }),
      o('owner-sovereign', 'Sovereign', 'Uralkodó', '君主', { ...R, ...OW, layers: 5 }),
      o('owner-corona', 'Corona', 'Napkorona', '日冕', { ...M, ...R, ...OW, layers: 4 }),
    ],
  },
  {
    key: 'aura', tab: 'avatar', title: L('Aura', 'Aura', '光环效果'),
    options: [
      NONE,
      o('nebula', 'Nebula', 'Köd', '星云', { ...M, layers: 5 }),
      o('orbit', 'Orbit', 'Pálya', '轨道', { ...M, layers: 2 }),
      o('glow', 'Glow', 'Ragyogás', '光晕', { ...M, layers: 2 }),
      o('halo', 'Halo', 'Glória', '光环', { layers: 3 }),
      o('rays', 'Rays', 'Fénysugarak', '光束', { layers: 2 }),
      o('ripple', 'Ripple', 'Fodrozódás', '涟漪', { ...M, layers: 3 }),
      o('vortex', 'Vortex', 'Örvény', '漩涡', { ...M, layers: 2 }),
      o('chroma', 'Chroma', 'Színbontás', '色散', { ...M, layers: 3 }),
      o('backlight', 'Backlight', 'Ellenfény', '逆光', { layers: 2 }),
      o('smoke', 'Smoke', 'Füst', '烟雾', { layers: 3 }),
      o('bokeh', 'Bokeh', 'Bokeh', '散景', { layers: 2 }),
      o('field', 'Field lines', 'Erővonalak', '力场', { layers: 2 }),
      o('fireflies', 'Fireflies', 'Szentjánosbogarak', '萤火虫', { canvas: 'aura-fireflies' }),
      o('dust', 'Stardust', 'Csillámpor', '星尘', { canvas: 'aura-dust' }),
      o('soundstage', 'Soundstage', 'Hangszínpad', '声场', { ...M, canvas: 'aura-soundstage' }),
      o('rain', 'Light rain', 'Fényeső', '光雨', { canvas: 'aura-rain' }),
      o('constellation', 'Constellation', 'Csillagkép', '星座', { canvas: 'aura-constellation' }),
      o('owner-seraph', 'Seraph', 'Szeráf', '炽天使', { ...OW, layers: 3 }),
      o('owner-crownlight', 'Crown of light', 'Fénykorona', '光之冠', { ...OW, layers: 2 }),
    ],
  },
  {
    key: 'avatarExtra', tab: 'avatar', title: L('Kiegészítők', 'Extras', '装饰'),
    options: [
      NONE,
      o('cat-ears', 'Fluffy cat ears', 'Bolyhos cicafülek', '毛茸茸猫耳', { ...M, layers: 2 }),
      o('headphones', 'Headphones', 'Fejhallgató', '耳机', { ...M, layers: 3 }),
      o('santa-hat', 'Santa hat', 'Mikulássapka', '圣诞帽', { layers: 1 }),
      o('bunny-ears', 'Bunny ears', 'Nyuszifülek', '兔耳朵', { ...M, layers: 2 }),
      o('angel-halo', 'Angel halo', 'Angyalglória', '天使光环', { ...M, layers: 1 }),
      o('devil-horns', 'Devil horns', 'Ördögszarvak', '恶魔角', { layers: 2 }),
    ],
  },
  {
    key: 'bannerFrame', tab: 'banner', title: L('Keret', 'Border', '边框'),
    options: [
      NONE,
      o('glass', 'Glass', 'Üveg', '玻璃', { layers: 2 }),
      o('glow', 'Glow', 'Ragyogás', '光晕', { layers: 1 }),
      o('neon', 'Neon', 'Neon', '霓虹', { ...M, layers: 2 }),
      o('chrome', 'Chrome', 'Króm', '镀铬', { layers: 2 }),
      o('gold', 'Gold', 'Arany', '金', { layers: 2 }),
      o('prism', 'Prism', 'Prizma', '棱镜', { layers: 2 }),
      o('lightrun', 'Light run', 'Fényfutás', '流光', { layers: 2 }),
      o('ribbon', 'Ribbon', 'Szalag', '丝带', { layers: 2 }),
      o('holo', 'Holographic', 'Hologram', '全息', { layers: 2 }),
      o('velvet', 'Velvet', 'Bársony', '丝绒', { layers: 2 }),
      o('corners', 'Viewfinder', 'Keresőkeret', '取景框', { layers: 2 }),
      o('double', 'Double line', 'Dupla vonal', '双线', { layers: 2 }),
      o('deco', 'Art deco', 'Art deco', '装饰艺术', { layers: 2 }),
      o('blueprint', 'Blueprint', 'Tervrajz', '蓝图', { layers: 2 }),
      o('film', 'Film strip', 'Filmszalag', '胶片', { layers: 2 }),
      o('marquee', 'Marquee', 'Színházi izzók', '跑马灯', { ...M, layers: 1 }),
      o('dashflow', 'Dash flow', 'Szaggatott', '流动虚线', { layers: 1 }),
      o('pixel', 'Pixel', 'Pixel', '像素', { layers: 1 }),
      o('sunset', 'Sunset', 'Naplemente', '日落', { layers: 1 }),
      o('frost', 'Frost', 'Dér', '霜花', { layers: 2 }),
      o('spectrum', 'Spectrum', 'Spektrum', '频谱', { ...M, canvas: 'border-spectrum' }),
      o('waveform', 'Waveform', 'Hullámforma', '波形', { ...M, canvas: 'border-waveform' }),
      o('circuit', 'Circuit', 'Áramkör', '电路', { ...M, canvas: 'border-circuit' }),
      o('owner-regal', 'Regal', 'Királyi', '皇家', { ...OW, layers: 3 }),
      o('owner-solar', 'Solar', 'Napkitörés', '烈日', { ...M, ...OW, layers: 2 }),
    ],
  },
  {
    key: 'bannerEffect', tab: 'banner', title: L('Effekt', 'Effect', '特效'),
    options: [
      NONE,
      o('aurora', 'Aurora', 'Sarki fény', '极光', { ...M, canvas: 'fx-aurora' }),
      o('horizon', 'Horizon', 'Horizont', '地平线', { ...M, canvas: 'fx-horizon' }),
      o('equalizer', 'Equalizer', 'Ekvalizer', '均衡器', { ...M, canvas: 'fx-equalizer' }),
      o('particles', 'Particles', 'Részecskék', '粒子', { ...M, canvas: 'fx-particles' }),
      o('warp', 'Warp', 'Fénysebesség', '曲速', { ...M, canvas: 'fx-warp' }),
      o('tunnel', 'Tunnel', 'Alagút', '隧道', { ...M, canvas: 'fx-tunnel' }),
      o('waves', 'Waves', 'Hullámok', '波浪', { ...M, canvas: 'fx-waves' }),
      o('synthwave', 'Synthwave', 'Synthwave', '合成波', { ...M, layers: 3 }),
      o('lightning', 'Lightning', 'Villám', '闪电', { ...M, canvas: 'fx-lightning' }),
      o('halftone', 'Halftone', 'Raszter', '半色调', { ...M, layers: 1 }),
      o('starfield', 'Starfield', 'Csillagmező', '星空', { canvas: 'fx-starfield' }),
      o('meteors', 'Meteors', 'Hullócsillagok', '流星', { canvas: 'fx-meteors' }),
      o('bokeh', 'Bokeh', 'Bokeh', '散景', { canvas: 'fx-bokeh' }),
      o('fireflies', 'Fireflies', 'Szentjánosbogarak', '萤火虫', { canvas: 'fx-fireflies' }),
      o('embers', 'Embers', 'Parázs', '余烬', { canvas: 'fx-embers' }),
      o('glitter', 'Glitter', 'Csillogás', '闪粉', { canvas: 'fx-glitter' }),
      o('rain', 'Rain on glass', 'Eső', '雨', { canvas: 'fx-rain' }),
      o('snow', 'Snow', 'Hóesés', '雪', { canvas: 'fx-snow' }),
      o('caustics', 'Caustics', 'Vízalatti fény', '焦散', { canvas: 'fx-caustics' }),
      o('lava', 'Lava lamp', 'Lávalámpa', '熔岩灯', { canvas: 'fx-lava' }),
      o('clouds', 'Clouds', 'Felhők', '云雾', { layers: 3 }),
      o('smoke', 'Smoke', 'Füst', '烟雾', { layers: 3 }),
      o('silk', 'Silk', 'Selyem', '丝绸', { layers: 3 }),
      o('holo', 'Holographic', 'Hologram', '全息', { layers: 2 }),
      o('lightleaks', 'Light leaks', 'Fényszivárgás', '漏光', { layers: 3 }),
      o('spotlight', 'Spotlight', 'Reflektor', '聚光灯', { layers: 2 }),
      o('grain', 'Film grain', 'Filmszemcse', '胶片颗粒', { layers: 2 }),
      o('crt', 'CRT', 'Képcső', '显像管', { layers: 3 }),
      o('owner-supernova', 'Supernova', 'Szupernóva', '超新星', { ...M, ...OW, canvas: 'fx-supernova' }),
    ],
  },
  {
    key: 'nameEffect', tab: 'name', title: L('Név effekt', 'Name effect', '名称特效'),
    options: [
      NONE,
      o('foil', 'Foil', 'Fólia', '全息箔', M),
      o('chrome', 'Chrome', 'Króm', '镀铬'),
      o('gold', 'Gold', 'Arany', '黄金'),
      o('gradient', 'Gradient', 'Színátmenet', '渐变'),
      o('aurora', 'Aurora', 'Sarki fény', '极光'),
      o('glow', 'Glow', 'Ragyogás', '发光', M),
      o('neon', 'Neon sign', 'Neon cső', '霓虹灯管'),
      o('spectrum', 'Spectrum', 'Spektrum', '频谱', { ...M, split: true }),
      o('wave', 'Wave', 'Hullám', '波浪', { ...M, split: true }),
      o('echo', 'Echo', 'Visszhang', '回声', M),
      o('glitch', 'Glitch', 'Glitch', '故障', M),
      o('glint', 'Glint', 'Csillanás', '闪光', { split: true }),
      o('outline', 'Outline', 'Körvonal', '描边'),
      o('extrude', 'Extrude', 'Térhatású', '立体'),
      o('engraved', 'Engraved', 'Vésett', '雕刻'),
      o('frosted', 'Frosted', 'Dérüveg', '磨砂'),
      o('hologram', 'Hologram', 'Hologram', '全息'),
      o('editorial', 'Editorial', 'Elegáns', '优雅'),
      o('signature', 'Signature', 'Aláírás', '签名'),
      o('ink', 'Ink', 'Tinta', '水墨'),
      o('split', 'Split', 'Hasított', '错位', { split: true }),
      o('pixel', 'Pixel', 'Pixel', '像素'),
      o('typewriter', 'Typewriter', 'Írógép', '打字机'),
      o('owner-molten', 'Molten', 'Olvadt', '熔金', OW),
    ],
  },
  {
    key: 'accent', tab: 'page', title: L('Kiemelő szín', 'Accent colour', '强调色'),
    options: [
      o('violet', 'Violet', 'Lila', '紫', { color: '#7c5cff' }), o('indigo', 'Indigo', 'Indigó', '靛蓝', { color: '#5b6cff' }),
      o('blue', 'Blue', 'Kék', '蓝', { color: '#3b82f6' }), o('cyan', 'Cyan', 'Ciánkék', '青', { color: '#2dd4ff' }),
      o('teal', 'Teal', 'Kékeszöld', '蓝绿', { color: '#14b8a6' }), o('mint', 'Mint', 'Menta', '薄荷', { color: '#5eead4' }),
      o('green', 'Green', 'Zöld', '绿', { color: '#4ade80' }), o('lime', 'Lime', 'Limezöld', '青柠', { color: '#a3e635' }),
      o('gold', 'Gold', 'Arany', '金', { color: '#f5c542' }), o('amber', 'Amber', 'Borostyán', '琥珀', { color: '#f59e0b' }),
      o('orange', 'Orange', 'Narancs', '橙', { color: '#ff8c5a' }), o('coral', 'Coral', 'Korall', '珊瑚', { color: '#ff7a6b' }),
      o('red', 'Red', 'Piros', '红', { color: '#ff4d5e' }), o('crimson', 'Crimson', 'Bíbor', '深红', { color: '#e11d48' }),
      o('rose', 'Rose', 'Rózsa', '玫瑰', { color: '#fb7185' }), o('pink', 'Pink', 'Rózsaszín', '粉', { color: '#ff4fd8' }),
      o('lavender', 'Lavender', 'Levendula', '薰衣草', { color: '#c4b5fd' }), o('white', 'White', 'Fehér', '白', { color: '#f1f5f9' }),
    ],
  },
  {
    key: 'backdrop', tab: 'page', title: L('Oldal háttér', 'Page background', '页面背景'),
    options: [
      NONE,
      o('mesh', 'Mesh', 'Színháló', '网格渐变', { layers: 3 }),
      o('silk', 'Silk', 'Selyem', '丝绸', { layers: 2 }),
      o('plasma', 'Plasma', 'Plazma', '等离子', { layers: 2 }),
      o('waves', 'Sound waves', 'Hanghullámok', '声波', { ...M, canvas: 'page-waves' }),
      o('equalizer', 'Equalizer', 'Ekvalizer', '均衡器', { ...M, canvas: 'page-equalizer' }),
      o('stars', 'Stars', 'Csillagok', '星星', { canvas: 'page-stars' }),
      o('sparks', 'Sparks', 'Fénypontok', '光点', { canvas: 'page-sparks' }),
      o('rays', 'Rays', 'Napsugarak', '光芒', { layers: 1 }),
      o('shards', 'Glass shards', 'Üvegszilánkok', '玻璃碎片', { layers: 3 }),
      o('topo', 'Contours', 'Szintvonalak', '等高线', { layers: 1 }),
      o('dotmatrix', 'Dot matrix', 'Pontmátrix', '点阵', { layers: 1 }),
      o('blueprint', 'Blueprint', 'Tervrajz', '蓝图', { layers: 1 }),
      o('pinstripe', 'Pinstripe', 'Csíkos', '细条纹', { layers: 1 }),
      o('halftone', 'Halftone', 'Raszter', '半色调', { layers: 1 }),
      o('grain', 'Grain', 'Szemcse', '颗粒', { layers: 1 }),
    ],
  },
]

/** Old ids (before the 1.3 rework) mapped to their replacements. Ids not listed kept their name. */
export const LEGACY = {
  avatarFrame: {
    fire: 'ember', sakura: 'silk', cyber: 'hud', frost: 'frost', galaxy: 'starlight', storm: 'plasma',
    hearts: 'heartbeat', gilded: 'goldleaf', 'owner-inferno': 'owner-corona', 'owner-royal': 'owner-sovereign',
  },
  aura: {
    halo: 'halo', ears: 'glow', headphones: 'soundstage', horns: 'backlight', party: 'dust', wings: 'rays',
    flowers: 'fireflies', 'owner-crown': 'owner-crownlight', 'owner-wings': 'owner-seraph',
  },
  bannerFrame: {
    aurora: 'ribbon', rainbow: 'prism', hazard: 'marquee', ants: 'dashflow', ice: 'frost',
    'owner-royal': 'owner-regal', 'owner-inferno': 'owner-solar',
  },
  bannerEffect: {
    sparkle: 'glitter', scanlines: 'crt', vignette: 'spotlight', grid: 'synthwave', petals: 'silk', stars: 'starfield',
  },
  nameEffect: {
    shimmer: 'glint', retro3d: 'extrude', rainbow: 'spectrum', flicker: 'neon', serif: 'editorial',
    script: 'signature', 'owner-flame': 'owner-molten',
  },
  backdrop: { dots: 'dotmatrix', grid: 'blueprint', stripes: 'pinstripe', confetti: 'sparks' },
}

/** Renamed keys: the old field name and the new one. */
export const LEGACY_KEYS = { avatarGear: 'aura' }

const UI = {
  customize: L('Profil testreszabása', 'Customize profile', '自定义资料'),
  title: L('Profil testreszabása', 'Customize profile', '自定义资料'),
  hint: L('Az előnézet élőben látszik a profilodon.', 'Changes preview live on your profile.', '更改会在你的资料页实时预览。'),
  ownerOnly: L('Csak tulajdonosnak', 'Owner only', '仅限所有者'),
  tags: L('Címkék', 'Tags', '标签'),
  tagsHint: L('Legfeljebb 3 látszik', 'Up to 3 show', '最多显示 3 个'),
  tagsLocked: L('Még megszerezhető', 'Still to earn', '待解锁'),
  music: L('A zenére reagál', 'Reacts to the music', '随音乐律动'),
  round: L('Csak kör alakú profilképpel', 'Shows your avatar as a circle', '头像将显示为圆形'),
  reset: L('Alaphelyzet', 'Reset', '重置'),
  cancel: L('Mégse', 'Cancel', '取消'),
  save: L('Mentés', 'Save', '保存'),
  saved: L('Megjelenés mentve.', 'Appearance saved.', '外观已保存。'),
}

export const uiText = (key, language) => UI[key]?.[language] ?? UI[key]?.en ?? key
export const labelFor = (label, language) => label?.[language] ?? label?.en ?? ''
export const isOwnerOnly = (id) => String(id).startsWith('owner-')

const BY_GROUP = new Map(GROUPS.map((group) => [group.key, new Map(group.options.map((option) => [option.id, option]))]))
export const optionOf = (groupKey, id) => BY_GROUP.get(groupKey)?.get(id)

/** Old keys and ids are carried over, unknown ids drop to the default, owner-only ids need an owner. */
export function normalizeStyle(raw, isOwner) {
  const input = { ...(raw ?? {}) }
  for (const [oldKey, newKey] of Object.entries(LEGACY_KEYS)) {
    if (input[newKey] == null && input[oldKey] != null) input[newKey] = input[oldKey]
  }
  const style = {}
  for (const key of Object.keys(DEFAULT_STYLE)) {
    if (key === 'tags') {
      style.tags = normalizeTags(input.tags)
      continue
    }
    if (key === 'showOwnerTag') {
      style.showOwnerTag = input.showOwnerTag !== false
      continue
    }
    const value = LEGACY[key]?.[input[key]] ?? input[key]
    const allowed = optionOf(key, value) && (!isOwnerOnly(value) || isOwner)
    style[key] = allowed ? value : DEFAULT_STYLE[key]
  }
  return style
}

export const styleEquals = (a, b) => JSON.stringify(a) === JSON.stringify(b)
