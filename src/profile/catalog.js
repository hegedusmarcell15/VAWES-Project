// Every profile customization option. Ids must match backend/Vawes/Services/ProfileStyle.cs
// (a test checks this).
//
// Option flags:
//   round  - avatar frame that only works on a circle (the avatar is shown round while it's on)
//   layers - how many empty layer elements the component renders for the CSS to paint
//   color  - accent colour value

import { normalizeTags } from './tags.js'

const L = (hu, en, zh) => ({ hu, en, zh })
const o = (id, en, hu, zh, flags = {}) => ({ id, label: L(hu, en, zh), ...flags })
const NONE = o('none', 'None', 'Nincs', '无')

export const DEFAULT_STYLE = {
  avatarShape: 'circle',
  avatarFrame: 'none',
  nameEffect: 'none',
  accent: 'violet',
  showOwnerTag: true,
  tags: null, // tags chosen to show (src/profile/tags.js); null = automatic
}

export const GROUPS = [
  {
    key: 'accent', title: L('Kiemelő szín', 'Accent colour', '强调色'),
    options: [
      o('violet', 'Violet', 'Lila', '紫', { color: '#7c5cff' }),
      o('blue', 'Blue', 'Kék', '蓝', { color: '#3b82f6' }),
      o('cyan', 'Cyan', 'Ciánkék', '青', { color: '#2dd4ff' }),
      o('green', 'Green', 'Zöld', '绿', { color: '#4ade80' }),
      o('gold', 'Gold', 'Arany', '金', { color: '#f5c542' }),
      o('orange', 'Orange', 'Narancs', '橙', { color: '#ff8c5a' }),
      o('red', 'Red', 'Piros', '红', { color: '#ff4d5e' }),
      o('pink', 'Pink', 'Rózsaszín', '粉', { color: '#ff4fd8' }),
    ],
  },
  {
    key: 'avatarShape', title: L('Profilkép alakja', 'Avatar shape', '头像形状'),
    options: [
      o('circle', 'Circle', 'Kör', '圆形'),
      o('squircle', 'Rounded', 'Lekerekített', '圆角方形'),
      o('hexagon', 'Hexagon', 'Hatszög', '六边形'),
      o('flower', 'Flower', 'Virág', '花形'),
      o('arch', 'Arch', 'Boltív', '拱形'),
    ],
  },
  {
    key: 'avatarFrame', title: L('Profilkép kerete', 'Avatar frame', '头像边框'),
    options: [
      NONE,
      o('vinyl', 'Vinyl', 'Bakelit', '黑胶', { round: true, layers: 3 }),
      o('waveform', 'Sound bars', 'Hangsávok', '声波条', { round: true }),
      o('tide', 'Tide', 'Hullámzás', '潮汐', { round: true }),
      o('lumen', 'Light ring', 'Fénygyűrű', '光环', { layers: 3 }),
      o('glass', 'Liquid glass', 'Folyékony üveg', '液态玻璃', { layers: 2 }),
    ],
  },
  {
    key: 'nameEffect', title: L('Név stílusa', 'Name style', '名称样式'),
    options: [
      NONE,
      o('gradient', 'Gradient', 'Színátmenet', '渐变'),
      o('gold', 'Gold', 'Arany', '黄金'),
      o('silver', 'Silver', 'Ezüst', '白银'),
      o('neon', 'Neon', 'Neon', '霓虹'),
      o('wave', 'Wave', 'Hullám', '波浪'),
    ],
  },
]

const UI = {
  customize: L('Profil testreszabása', 'Customize profile', '自定义资料'),
  title: L('Profil testreszabása', 'Customize profile', '自定义资料'),
  hint: L('Az előnézet élőben látszik a profilodon.', 'Changes preview live on your profile.', '更改会在你的资料页实时预览。'),
  round: L('Ez a keret mindig kör alakú.', 'This frame is always round.', '此边框始终为圆形。'),
  tags: L('Címkék', 'Tags', '标签'),
  tagsHint: L('Legfeljebb 3 látszik', 'Up to 3 show', '最多显示 3 个'),
  tagsLocked: L('Még megszerezhető', 'Still to earn', '待解锁'),
  reset: L('Alaphelyzet', 'Reset', '重置'),
  cancel: L('Mégse', 'Cancel', '取消'),
  save: L('Mentés', 'Save', '保存'),
  saved: L('Megjelenés mentve.', 'Appearance saved.', '外观已保存。'),
}

export const uiText = (key, language) => UI[key]?.[language] ?? UI[key]?.en ?? key
export const labelFor = (label, language) => label?.[language] ?? label?.en ?? ''

export function optionOf(groupKey, id) {
  const group = GROUPS.find((item) => item.key === groupKey)
  return group?.options.find((option) => option.id === id)
}

/** Keeps the choices that still exist. Anything unknown or removed goes back to the default. */
export function normalizeStyle(raw) {
  const style = { ...DEFAULT_STYLE }
  for (const { key } of GROUPS) {
    if (optionOf(key, raw?.[key])) style[key] = raw[key]
  }
  style.showOwnerTag = raw?.showOwnerTag !== false
  style.tags = normalizeTags(raw?.tags)
  return style
}

export const styleEquals = (a, b) => JSON.stringify(a) === JSON.stringify(b)
