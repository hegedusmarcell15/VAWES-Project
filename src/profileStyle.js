// Profile customization options. Ids must match backend/Vawes/Services/ProfileStyle.cs.
// Ids starting with "owner-" are owner-only; the server enforces this too.

export const DEFAULT_STYLE = {
  avatarFrame: 'none',
  bannerFrame: 'none',
  bannerEffect: 'none',
  nameEffect: 'none',
  accent: 'violet',
  showOwnerTag: true,
}

const L = (hu, en, zh) => ({ hu, en, zh })

export const OPTION_GROUPS = [
  {
    key: 'accent',
    title: L('Kiemelő szín', 'Accent color', '强调色'),
    options: [
      ['violet', L('Lila', 'Violet', '紫罗兰')], ['cyan', L('Ciánkék', 'Cyan', '青色')],
      ['pink', L('Rózsaszín', 'Pink', '粉色')], ['orange', L('Narancs', 'Orange', '橙色')],
      ['green', L('Zöld', 'Green', '绿色')], ['red', L('Piros', 'Red', '红色')],
      ['gold', L('Arany', 'Gold', '金色')], ['white', L('Fehér', 'White', '白色')],
    ],
  },
  {
    key: 'avatarFrame',
    title: L('Profilkép keret', 'Avatar frame', '头像边框'),
    options: [
      ['none', L('Nincs', 'None', '无')], ['aurora', L('Sarki fény', 'Aurora', '极光')],
      ['sunset', L('Naplemente', 'Sunset', '日落')], ['neon', L('Neon', 'Neon', '霓虹')],
      ['rainbow', L('Szivárvány', 'Rainbow', '彩虹')], ['pulse', L('Pulzus', 'Pulse', '脉冲')],
      ['ice', L('Jég', 'Ice', '冰')], ['gold', L('Arany', 'Gold', '金')],
      ['owner-inferno', L('Pokol', 'Inferno', '地狱火')], ['owner-royal', L('Királyi', 'Royal', '皇家')],
    ],
  },
  {
    key: 'bannerFrame',
    title: L('Borítókép keret', 'Banner border', '封面边框'),
    options: [
      ['none', L('Nincs', 'None', '无')], ['glow', L('Ragyogás', 'Glow', '光晕')],
      ['aurora', L('Sarki fény', 'Aurora', '极光')], ['neon', L('Neon', 'Neon', '霓虹')],
      ['gold', L('Arany', 'Gold', '金')], ['owner-royal', L('Királyi', 'Royal', '皇家')],
    ],
  },
  {
    key: 'bannerEffect',
    title: L('Borítókép effekt', 'Banner effect', '封面效果'),
    options: [
      ['none', L('Nincs', 'None', '无')], ['aurora', L('Sarki fény', 'Aurora', '极光')],
      ['sparkle', L('Csillogás', 'Sparkle', '闪光')], ['scanlines', L('Szkennelés', 'Scanlines', '扫描线')],
      ['vignette', L('Vignetta', 'Vignette', '暗角')],
    ],
  },
  {
    key: 'nameEffect',
    title: L('Név effekt', 'Name effect', '名称效果'),
    options: [
      ['none', L('Nincs', 'None', '无')], ['gradient', L('Színátmenet', 'Gradient', '渐变')],
      ['glow', L('Ragyogás', 'Glow', '光晕')], ['shimmer', L('Csillámlás', 'Shimmer', '微光')],
      ['owner-flame', L('Láng', 'Flame', '火焰')],
    ],
  },
]

const UI = {
  customize: L('Profil testreszabása', 'Customize profile', '自定义资料'),
  title: L('Profil testreszabása', 'Customize profile', '自定义资料'),
  ownerOnly: L('Csak tulajdonosnak', 'Owner only', '仅限所有者'),
  ownerTag: L('Tulajdonos jelvény megjelenítése', 'Show owner tag', '显示所有者徽章'),
  ownerTagLabel: L('TULAJDONOS', 'OWNER', '所有者'),
  reset: L('Alaphelyzet', 'Reset', '重置'),
  saved: L('Megjelenés mentve.', 'Appearance saved.', '外观已保存。'),
  hint: L('Az előnézet élőben látszik a profilodon.', 'Changes preview live on your profile.', '更改会实时预览在你的资料上。'),
  cancel: L('Mégse', 'Cancel', '取消'),
  save: L('Mentés', 'Save', '保存'),
  close: L('Bezárás', 'Close', '关闭'),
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
