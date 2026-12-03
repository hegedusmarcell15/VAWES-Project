// App version and the "What's new" log.
//
// Versioning is MAJOR.MINOR.PATCH:
//   - PATCH (1.0.0 -> 1.0.1): bug fixes only. No popup, so don't add a release entry.
//   - MINOR (1.0 -> 1.1): a batch of 5+ new features. Add a release entry at the top.
//   - MAJOR (1.x -> 2.0): a huge change, like a redesign. Add a release entry at the top.
// Keep APP_VERSION in sync with "version" in package.json.

export const APP_VERSION = '1.0.0'

const L = (hu, en, zh) => ({ hu, en, zh })

/** Newest first. Each entry is one feature release; users see the newest one once. */
export const RELEASES = [
  {
    version: '1.0.0',
    date: '2026-12-03',
    title: L('Üdv a VAWES 1.0-ban', 'Welcome to VAWES 1.0', '欢迎使用 VAWES 1.0'),
    intro: L(
      'Az első teljes kiadás. Íme, mi vár rád:',
      'Our first full release. Here’s what’s waiting for you:',
      '我们的首个正式版本。来看看有什么新内容：',
    ),
    features: [
      {
        icon: 'user',
        title: L('A profilod, a stílusod', 'Your profile, your style', '你的资料，你的风格'),
        text: L(
          'Keretek, kiegészítők, animált borítók és név effektek.',
          'Frames, accessories, animated banners and name effects.',
          '头像边框、配饰、动态横幅和名称特效。',
        ),
      },
      {
        icon: 'users',
        title: L('Kövess másokat', 'Follow people', '关注他人'),
        text: L(
          'Fedezd fel mások profilját és nyilvános lejátszási listáit.',
          'Discover other listeners’ profiles and public playlists.',
          '发现其他听众的个人资料和公开歌单。',
        ),
      },
      {
        icon: 'library',
        title: L('Közös lejátszási listák', 'Collaborative playlists', '协作歌单'),
        text: L(
          'Hívd meg a barátaidat, és szerkesszétek együtt.',
          'Invite friends and build playlists together.',
          '邀请好友一起编辑歌单。',
        ),
      },
      {
        icon: 'text',
        title: L('Dalszövegek', 'Lyrics', '歌词'),
        text: L(
          'Énekelj együtt a zenével, miközben szól.',
          'Sing along while the song plays.',
          '边听边跟着唱。',
        ),
      },
      {
        icon: 'edit',
        title: L('Témák és saját színek', 'Themes and custom colors', '主题与自定义颜色'),
        text: L(
          'Válassz témát, vagy keverd ki a saját színeidet.',
          'Pick a theme or mix your own colors.',
          '选择主题，或调出你自己的配色。',
        ),
      },
      {
        icon: 'sparkle',
        title: L('Karácsonyi hangulat', 'Christmas mood', '圣诞氛围'),
        text: L(
          'Hóesés, fényfüzér és ünnepi téma decemberben.',
          'Snowfall, string lights and a festive theme every December.',
          '每年十二月的飘雪、彩灯和节日主题。',
        ),
      },
    ],
  },
]

export const LATEST_RELEASE = RELEASES[0]

/** Compares "1.2.3"-style versions. Missing or bad values count as 0.0.0. */
export function compareVersions(a, b) {
  const parts = (value) => {
    const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(String(value ?? ''))
    return match ? match.slice(1).map(Number) : [0, 0, 0]
  }
  const [left, right] = [parts(a), parts(b)]
  for (let index = 0; index < 3; index += 1) {
    if (left[index] !== right[index]) return left[index] < right[index] ? -1 : 1
  }
  return 0
}

/** The release to show this user, or null if they've already seen the newest one. */
export function releaseToShow(lastSeenVersion, release = LATEST_RELEASE) {
  if (!release) return null
  return compareVersions(lastSeenVersion, release.version) < 0 ? release : null
}

export const pick = (text, language) => text?.[language] ?? text?.en ?? ''
