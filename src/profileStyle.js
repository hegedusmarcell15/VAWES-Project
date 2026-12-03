// Profile customization options. Ids must match backend/Vawes/Services/ProfileStyle.cs.
// Ids starting with "owner-" are owner-only; the server enforces this too.

export const DEFAULT_STYLE = {
  avatarShape: 'circle',
  avatarFrame: 'none',
  avatarGear: 'none',
  backdrop: 'none',
  bannerFrame: 'none',
  bannerEffect: 'none',
  nameEffect: 'none',
  accent: 'violet',
  showOwnerTag: true,
}

const L = (hu, en, zh) => ({ hu, en, zh })

export const TABS = [
  { key: 'avatar', title: L('Profilkép', 'Avatar', '头像') },
  { key: 'banner', title: L('Borító', 'Banner', '横幅') },
  { key: 'name', title: L('Név', 'Name', '名称') },
  { key: 'page', title: L('Oldal', 'Page', '页面') },
]

const NONE = ['none', L('Nincs', 'None', '无')]

export const OPTION_GROUPS = [
  {
    key: 'avatarShape', tab: 'avatar',
    title: L('Profilkép alak', 'Avatar shape', '头像形状'),
    options: [
      ['circle', L('Kör', 'Circle', '圆形')], ['squircle', L('Lekerekített', 'Squircle', '圆角方形')],
      ['hexagon', L('Hatszög', 'Hexagon', '六边形')], ['diamond', L('Gyémánt', 'Diamond', '菱形')],
      ['star', L('Csillag', 'Star', '星形')], ['blob', L('Folt', 'Blob', '气泡')],
    ],
  },
  {
    key: 'avatarFrame', tab: 'avatar',
    title: L('Profilkép keret', 'Avatar frame', '头像边框'),
    options: [
      NONE, ['fire', L('Tűz', 'Fire', '火焰')], ['sakura', L('Cseresznyevirág', 'Sakura', '樱花')],
      ['cyber', L('Kiber', 'Cyber HUD', '赛博')], ['frost', L('Fagy', 'Frost', '冰霜')],
      ['galaxy', L('Galaxis', 'Galaxy', '星河')], ['storm', L('Vihar', 'Storm', '雷暴')],
      ['hearts', L('Szívek', 'Hearts', '爱心')], ['gilded', L('Aranyozott', 'Gilded', '鎏金')],
      ['owner-inferno', L('Pokol', 'Inferno', '炼狱')], ['owner-royal', L('Királyi', 'Royal', '皇家')],
    ],
  },
  {
    key: 'avatarGear', tab: 'avatar',
    title: L('Kiegészítő', 'Accessory', '配饰'),
    options: [
      NONE, ['halo', L('Glória', 'Halo', '光环')], ['ears', L('Macskafül', 'Cat ears', '猫耳')],
      ['headphones', L('Fejhallgató', 'Headphones', '耳机')], ['horns', L('Szarvak', 'Horns', '恶魔角')],
      ['party', L('Party sapka', 'Party hat', '派对帽')], ['wings', L('Angyalszárny', 'Angel wings', '天使之翼')],
      ['flowers', L('Virágkoszorú', 'Flower crown', '花环')],
      ['owner-crown', L('Korona', 'Crown', '皇冠')], ['owner-wings', L('Arany szárny', 'Golden wings', '金色之翼')],
    ],
  },
  {
    key: 'bannerFrame', tab: 'banner',
    title: L('Borító keret', 'Banner border', '横幅边框'),
    options: [
      NONE, ['glow', L('Ragyogás', 'Glow', '光晕')],
      ['aurora', L('Sarki fény', 'Aurora', '极光')], ['neon', L('Neon', 'Neon', '霓虹')],
      ['gold', L('Arany', 'Gold', '金')], ['rainbow', L('Szivárvány', 'Rainbow', '彩虹')],
      ['hazard', L('Figyelmeztető', 'Caution tape', '警示带')], ['double', L('Dupla vonal', 'Double line', '双线')],
      ['corners', L('Keresőkeret', 'Viewfinder', '取景框')],
      ['sunset', L('Naplemente', 'Sunset', '日落')], ['ice', L('Jég', 'Ice', '寒冰')],
      ['film', L('Filmszalag', 'Film strip', '胶片')], ['ants', L('Menetelő hangyák', 'Marching ants', '行进虚线')],
      ['pixel', L('Pixel', 'Pixel', '像素')],
      ['owner-royal', L('Királyi', 'Royal', '皇家')], ['owner-inferno', L('Pokol', 'Inferno', '炼狱')],
    ],
  },
  {
    key: 'bannerEffect', tab: 'banner',
    title: L('Borító effekt', 'Banner effect', '横幅特效'),
    options: [
      NONE, ['aurora', L('Sarki fény', 'Aurora', '极光')],
      ['sparkle', L('Csillogás', 'Sparkle', '闪烁')], ['scanlines', L('Szkennelés', 'Scanlines', '扫描线')],
      ['vignette', L('Vignetta', 'Vignette', '暗角')], ['rain', L('Eső', 'Rain', '雨')],
      ['snow', L('Hóesés', 'Snow', '雪')], ['waves', L('Hullámok', 'Waves', '波浪')],
      ['grid', L('Synthwave', 'Synthwave', '合成波')], ['grain', L('Filmszemcse', 'Film grain', '胶片颗粒')],
      ['halftone', L('Raszter', 'Halftone', '半色调')],
      ['stars', L('Csillagmező', 'Starfield', '星空')], ['fireflies', L('Szentjánosbogarak', 'Fireflies', '萤火虫')],
      ['petals', L('Szirmok', 'Falling petals', '花瓣飘落')], ['lightning', L('Villám', 'Lightning', '闪电')],
      ['holo', L('Hologram', 'Holographic', '全息')], ['bokeh', L('Bokeh', 'Bokeh', '散景')],
      ['embers', L('Parázs', 'Embers', '余烬')], ['clouds', L('Felhők', 'Clouds', '云朵')],
      ['owner-supernova', L('Szupernóva', 'Supernova', '超新星')],
    ],
  },
  {
    key: 'nameEffect', tab: 'name',
    title: L('Név effekt', 'Name effect', '名称特效'),
    options: [
      NONE, ['gradient', L('Színátmenet', 'Gradient', '渐变')],
      ['glow', L('Ragyogás', 'Glow', '发光')], ['shimmer', L('Csillámlás', 'Shimmer', '闪光')],
      ['outline', L('Körvonal', 'Outline', '描边')], ['retro3d', L('Retró 3D', 'Retro 3D', '复古3D')],
      ['glitch', L('Glitch', 'Glitch', '故障')], ['typewriter', L('Írógép', 'Typewriter', '打字机')],
      ['wave', L('Hullám', 'Wave', '波浪')], ['rainbow', L('Szivárvány', 'Rainbow', '彩虹')],
      ['chrome', L('Króm', 'Chrome', '镀铬')], ['flicker', L('Neon cső', 'Neon sign', '霓虹灯管')],
      ['serif', L('Elegáns', 'Elegant', '优雅')], ['script', L('Kézírás', 'Handwritten', '手写')],
      ['owner-flame', L('Láng', 'Flame', '火焰')],
    ],
  },
  {
    key: 'accent', tab: 'page',
    title: L('Kiemelő szín', 'Accent color', '强调色'),
    options: [
      ['violet', L('Lila', 'Violet', '紫')], ['cyan', L('Ciánkék', 'Cyan', '青')],
      ['pink', L('Rózsaszín', 'Pink', '粉')], ['orange', L('Narancs', 'Orange', '橙')],
      ['green', L('Zöld', 'Green', '绿')], ['red', L('Piros', 'Red', '红')],
      ['gold', L('Arany', 'Gold', '金')], ['white', L('Fehér', 'White', '白')],
    ],
  },
  {
    key: 'backdrop', tab: 'page',
    title: L('Oldal háttér', 'Page backdrop', '页面背景'),
    options: [
      NONE, ['dots', L('Pontok', 'Dots', '圆点')], ['grid', L('Rács', 'Grid', '网格')],
      ['stripes', L('Csíkok', 'Stripes', '条纹')], ['plasma', L('Plazma', 'Plasma', '等离子')],
      ['confetti', L('Konfetti', 'Confetti', '彩纸')],
    ],
  },
]

const UI = {
  customize: L('Profil testreszabása', 'Customize profile', '自定义资料'),
  title: L('Profil testreszabása', 'Customize profile', '自定义资料'),
  ownerOnly: L('Csak tulajdonosnak', 'Owner only', '仅限所有者'),
  ownerTag: L('Tulajdonos jelvény megjelenítése', 'Show owner tag', '显示所有者标签'),
  ownerTagLabel: L('TULAJDONOS', 'OWNER', '所有者'),
  reset: L('Alaphelyzet', 'Reset', '重置'),
  saved: L('Megjelenés mentve.', 'Appearance saved.', '外观已保存。'),
  hint: L('Az előnézet élőben látszik a profilodon.', 'Changes preview live on your profile.', '更改会在你的资料页实时预览。'),
}

export const uiText = (key, language) => (UI[key] ?? {})[language] ?? (UI[key] ?? {}).en ?? key
export const labelFor = (label, language) => label?.[language] ?? label?.en ?? ''

export const isOwnerOnly = (id) => String(id).startsWith('owner-')

/** Fills gaps and drops owner-only picks the viewer's profile isn't entitled to. */
export function normalizeStyle(style, isOwner) {
  const merged = { ...DEFAULT_STYLE, ...(style ?? {}) }
  for (const group of OPTION_GROUPS) {
    const known = group.options.map(([id]) => id)
    const value = merged[group.key]
    if (!known.includes(value) || (isOwnerOnly(value) && !isOwner)) merged[group.key] = DEFAULT_STYLE[group.key]
  }
  merged.showOwnerTag = merged.showOwnerTag !== false
  return merged
}

export const styleEquals = (a, b) => JSON.stringify(a) === JSON.stringify(b)
