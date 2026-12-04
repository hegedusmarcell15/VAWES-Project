// The tags shown next to a name on a profile. Ids and rank order must match
// backend/Vawes/Services/ProfileTags.cs (a test checks this). Nobody picks a tag for themselves:
//   role   - comes with the account (owner, admin)
//   given  - given out by the owner or an admin from the admin dashboard
//   earned - worked out by the server from real activity
// People only choose which of their own tags to show (style.tags).
//
// glyph - SVG paths on a 24x24 grid, drawn as separate <path class="g1..gN"> so the CSS can move parts
// bits  - how many empty <i> elements the tag's animation uses (sparks, bubbles, rings)

const L = (hu, en, zh) => ({ hu, en, zh })

export const MAX_SHOWN = 3

export const TAGS = [
  {
    id: 'owner', kind: 'role', label: L('TULAJDONOS', 'OWNER', '所有者'), bits: 3,
    glyph: ['M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5L3 8Z'],
  },
  {
    id: 'admin', kind: 'role', label: L('ADMIN', 'ADMIN', '管理员'), bits: 0,
    glyph: [
      'M12 2.5 20 5.5v6.2c0 4.9-3.4 8.6-8 10.1-4.6-1.5-8-5.2-8-10.1V5.5Z',
      'M10.6 15.6 7.4 12.4l1.4-1.4 1.8 1.8 4.6-4.6 1.4 1.4Z',
    ],
  },
  {
    id: 'vip', kind: 'given', label: L('VIP', 'VIP', 'VIP'), bits: 2,
    glyph: [
      'M6.5 4h11l4 5L12 20.5 2.5 9Z',
      'M2.5 9h19M9 4 7.5 9 12 20.5 16.5 9 15 4',
    ],
  },
  {
    id: 'artist', kind: 'given', label: L('ELŐADÓ', 'ARTIST', '艺术家'), bits: 0,
    glyph: ['M1.5 12c1.6 0 1.6-5 3.2-5s1.6 10 3.2 10 1.6-14 3.2-14 1.6 18 3.2 18 1.6-12 3.2-12 1.6 6 3.2 6 1.6-3 2.6-3'],
  },
  {
    id: 'supporter', kind: 'given', label: L('TÁMOGATÓ', 'SUPPORTER', '支持者'), bits: 1,
    glyph: ['M12 20.6S3.4 15.1 3.4 9.3A4.4 4.4 0 0 1 12 7.1a4.4 4.4 0 0 1 8.6 2.2c0 5.8-8.6 11.3-8.6 11.3Z'],
  },
  {
    id: 'beta', kind: 'given', label: L('BÉTA', 'BETA', '内测'), bits: 3,
    glyph: [
      'M9 3h6v1.6h-1v4.5l5.3 8.6A2.2 2.2 0 0 1 17.4 21H6.6a2.2 2.2 0 0 1-1.9-3.3L10 9.1V4.6H9Z',
      'M7.3 15.2h9.4l1.5 2.6a.9.9 0 0 1-.8 1.4H6.6a.9.9 0 0 1-.8-1.4Z',
    ],
  },
  {
    id: 'early', kind: 'earned', label: L('ÚTTÖRŐ', 'EARLY', '先行者'), bits: 1,
    hint: L('Az első 100 fiók egyike', 'One of the first 100 accounts', '前 100 个注册账户之一'),
    glyph: [
      'M5 16.5a7 7 0 0 1 14 0Z',
      'M2.5 18.6h19v1.7h-19Z',
    ],
  },
  {
    id: 'veteran', kind: 'earned', label: L('VETERÁN', 'VETERAN', '资深'), bits: 0,
    hint: L('Legyen egyéves a fiókod', 'Have your account for a year', '注册满一年'),
    glyph: [
      'M12 21.6c-3.4 0-6-2.6-6.9-6.6l.9-.2c.8 3.5 3 5.8 6 5.8ZM7.8 19.6c-1.9.3-3.3-.5-4-2 1.9-.3 3.3.5 4 2ZM5.9 16.6c-1.8-.4-2.8-1.6-2.9-3.3 1.8.4 2.8 1.6 2.9 3.3ZM5 13.1c-1.4-.9-2-2.3-1.6-3.9 1.4.9 2 2.3 1.6 3.9ZM5.2 9.6c-.9-1.4-.9-2.9 0-4.3.9 1.4.9 2.9 0 4.3Z',
      'M12 21.6c3.4 0 6-2.6 6.9-6.6l-.9-.2c-.8 3.5-3 5.8-6 5.8ZM16.2 19.6c1.9.3 3.3-.5 4-2-1.9-.3-3.3.5-4 2ZM18.1 16.6c1.8-.4 2.8-1.6 2.9-3.3-1.8.4-2.8 1.6-2.9 3.3ZM19 13.1c1.4-.9 2-2.3 1.6-3.9-1.4.9-2 2.3-1.6 3.9ZM18.8 9.6c.9-1.4.9-2.9 0-4.3-.9 1.4-.9 2.9 0 4.3Z',
    ],
  },
  {
    id: 'rising', kind: 'earned', label: L('FELTÖRŐ', 'RISING STAR', '新星'), bits: 3,
    hint: L('Szerezz 25 követőt', 'Get 25 followers', '获得 25 位关注者'),
    glyph: ['M12 2.8l2.7 5.8 6.3.7-4.7 4.3 1.3 6.2L12 16.6l-5.6 3.2 1.3-6.2L3 9.3l6.3-.7Z'],
  },
  {
    id: 'curator', kind: 'earned', label: L('KURÁTOR', 'CURATOR', '策展人'), bits: 0,
    hint: L('Készíts 5 nyilvános lejátszási listát', 'Make 5 public playlists', '创建 5 个公开歌单'),
    glyph: [
      'M8 5h8a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z',
      'M8 5h8a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z',
      'M8 5h8a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z',
    ],
  },
  {
    id: 'repeat', kind: 'earned', label: L('ISMÉTLÉSEN', 'ON REPEAT', '循环中'), bits: 0,
    hint: L('Hallgass meg 1000 dalt', 'Play 1,000 songs', '播放 1000 首歌曲'),
    glyph: ['M3 12h3.2v8H3Z', 'M7.9 6h3.2v14H7.9Z', 'M12.9 10h3.2v10h-3.2Z', 'M17.8 4h3.2v16h-3.2Z'],
  },
]

const BY_ID = new Map(TAGS.map((tag) => [tag.id, tag]))

export const tagOf = (id) => BY_ID.get(id)

export const GIVEN_TAGS = TAGS.filter((tag) => tag.kind === 'given').map((tag) => tag.id)

/** A saved pick: known ids, once each, at most three, in the chosen order. Anything else is automatic (null). */
export function normalizeTags(raw) {
  if (!Array.isArray(raw)) return null
  return [...new Set(raw.filter((id) => BY_ID.has(id)))].slice(0, MAX_SHOWN)
}

/**
 * The tags to show next to the name: the person's pick if they made one, else their best three by rank
 * (leaving OWNER out if the old "show owner tag" switch was off). Only tags they still have, at most three.
 */
export function shownTags(owned, style) {
  const have = new Set(owned ?? [])
  const pick = Array.isArray(style?.tags)
    ? style.tags
    : TAGS.map((tag) => tag.id).filter((id) => !(id === 'owner' && style?.showOwnerTag === false))
  return pick.filter((id) => have.has(id)).slice(0, MAX_SHOWN)
}
