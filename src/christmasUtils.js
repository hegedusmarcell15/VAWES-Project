// Date + song helpers for the festive banner.

// Seasonal track matcher. Titles/artists/albums are checked in EN + HU + ZH.
// Keep diacritics variants so both accented and plain spellings match.
const FESTIVE = /christmas|xmas|x-mas|jingle|santa|sleigh|rudolph|frosty|holly jolly|holly and the ivy|first noel|noël|silent night|karácsony|karacsony|mikulás|mikulas|betlehem|csendes éj|圣诞/i

export const isFestiveSong = (song) =>
  FESTIVE.test(`${song?.title ?? ''} ${song?.artist ?? ''} ${song?.album ?? ''}`)

/** Returns { phase: 'countdown' | 'tomorrow' | 'christmas' | 'newyear' | 'holidays', days }. */
export function christmasPhase(now = new Date()) {
  const month = now.getMonth()
  const day = now.getDate()
  if (month === 11 && day === 25) return { phase: 'christmas', days: 0 }
  if (month === 11 && day > 25) return { phase: 'newyear', days: 0 }
  if (month === 0 && day <= 6) return { phase: 'newyear', days: 0 }
  if (month === 11) {
    const days = 25 - day
    return { phase: days === 1 ? 'tomorrow' : 'countdown', days }
  }
  return { phase: 'holidays', days: 0 }
}
