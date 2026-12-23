import { splitTime } from './wrapped.js'

const LOCALES = { hu: 'hu-HU', en: 'en-GB', zh: 'zh-CN' }

export const formatNumber = (value, language) => new Intl.NumberFormat(LOCALES[language]).format(value)
export const formatDay = (date, language) => new Intl.DateTimeFormat(LOCALES[language], { month: 'long', day: 'numeric' }).format(date)
export const monthName = (month, language) => new Intl.DateTimeFormat(LOCALES[language], { month: 'long' }).format(new Date(2026, month, 1))
// Chinese short names ("12月") are too wide under a thin bar, the number alone is clear there.
export const monthLetter = (month, language) => (language === 'zh'
  ? String(month + 1)
  : new Intl.DateTimeFormat(LOCALES[language], { month: 'narrow' }).format(new Date(2026, month, 1)))

const plural = (value, one, many) => `${formatNumber(value, 'en')} ${value === 1 ? one : many}`

/** "3 hours 25 minutes" */
export function formatTime(seconds, language) {
  const { hours, minutes } = splitTime(seconds)
  const parts = []
  if (language === 'en') {
    if (hours) parts.push(plural(hours, 'hour', 'hours'))
    if (minutes || !hours) parts.push(plural(minutes, 'minute', 'minutes'))
  } else {
    if (hours) parts.push(`${formatNumber(hours, language)} ${language === 'zh' ? '小时' : 'óra'}`)
    if (minutes || !hours) parts.push(`${minutes} ${language === 'zh' ? '分钟' : 'perc'}`)
  }
  return parts.join(' ')
}

const hu = (value) => formatNumber(value, 'hu')
const zh = (value) => formatNumber(value, 'zh')

export const TEXT = {
  title: { hu: 'Éves összefoglaló', en: 'Your year in music', zh: '年度音乐回顾' },
  chooseYear: { hu: 'Melyik év?', en: 'Choose a year', zh: '选择年份' },
  loading: { hu: 'Összerakjuk az évedet…', en: 'Putting your year together…', zh: '正在整理你的这一年…' },
  retry: { hu: 'Újra', en: 'Try again', zh: '重试' },
  failed: { hu: 'Most nem sikerült betölteni az évedet.', en: 'Your year could not be loaded.', zh: '暂时无法加载你的年度回顾。' },
  failedHint: { hu: 'Nézd meg a kapcsolatot, aztán próbáld újra.', en: 'Check your connection and try again.', zh: '请检查网络后重试。' },
  missing: { hu: 'Az összefoglaló itt még nem érhető el.', en: 'Your year in music is not available here yet.', zh: '年度回顾暂未开放。' },
  missingHint: { hu: 'A szerver még nem tudja összeállítani. Nézz vissza később.', en: 'The server cannot put it together yet. Come back a little later.', zh: '服务器暂时还不支持，请稍后再来。' },

  fewTitle: { hu: (year) => `${year}: még kevés a zene`, en: (year) => `${year} needs a little more music`, zh: (year) => `${year} 年的音乐还不够多` },
  fewText: {
    hu: 'Legalább 10 lejátszás és 30 perc zene kell hozzá. Hallgass még egy kicsit, és összerakjuk.',
    en: 'It takes at least 10 plays and 30 minutes of music. Listen a little more and your year will be here.',
    zh: '至少需要 10 次播放和 30 分钟的收听时间。再多听一会儿，你的年度回顾就会出现在这里。',
  },
  fewPlays: { hu: 'Lejátszás', en: 'Plays', zh: '播放次数' },
  fewMinutes: { hu: 'Perc', en: 'Minutes', zh: '分钟' },
  listen: { hu: 'Zenét hallgatok', en: 'Find something to play', zh: '去听音乐' },

  privacy: {
    hu: 'Ezt csak te látod. A nyom nélkül hallgatott dalok nincsenek benne.',
    en: 'Only you can see this. Songs you played off the record are not in it.',
    zh: '仅你自己可见。无痕收听的歌曲不会计入。',
  },
  deleteData: { hu: 'Hallgatási adataim törlése', en: 'Delete my listening data', zh: '删除我的收听数据' },
  deleteTitle: { hu: 'Törlöd a hallgatási adataidat?', en: 'Delete your listening data?', zh: '删除你的收听数据？' },
  deleteText: {
    hu: 'Minden eddigi lejátszásod és hallgatási időd törlődik, az összes évből, az előzményekkel együtt. Ezt nem lehet visszavonni.',
    en: 'Every play and all listening time saved for you will be deleted, for all years, together with your history. This cannot be undone.',
    zh: '你所有年份的播放记录、收听时长以及播放历史都将被删除，且无法恢复。',
  },
  deleteKeeps: { hu: 'A kedvenceid és a lejátszási listáid megmaradnak.', en: 'Your favourites and playlists stay.', zh: '你的收藏和歌单会保留。' },
  deleteYes: { hu: 'Végleges törlés', en: 'Delete for good', zh: '永久删除' },
  deleting: { hu: 'Törlés…', en: 'Deleting…', zh: '正在删除…' },
  cancel: { hu: 'Mégse', en: 'Cancel', zh: '取消' },
  deleted: { hu: 'A hallgatási adataid törölve', en: 'Your listening data is deleted', zh: '收听数据已删除' },
  deleteFailed: { hu: 'Nem sikerült törölni. Próbáld újra.', en: 'Could not delete it. Try again.', zh: '删除失败，请重试。' },

  close: { hu: 'Bezárás', en: 'Close', zh: '关闭' },
  next: { hu: 'Következő', en: 'Next', zh: '下一页' },
  back: { hu: 'Előző', en: 'Back', zh: '上一页' },
  pause: { hu: 'Megállítás', en: 'Pause the story', zh: '暂停' },
  resume: { hu: 'Folytatás', en: 'Continue the story', zh: '继续' },
  position: { hu: (index, all) => `${all}/${index}. oldal`, en: (index, all) => `Page ${index} of ${all}`, zh: (index, all) => `第 ${index} 页，共 ${all} 页` },

  opening: { hu: 'Ez volt a zenei éved.', en: 'This was your year in music.', zh: '这是你的音乐之年。' },
  openingNow: { hu: 'Ilyen eddig a zenei éved.', en: 'This is your year in music so far.', zh: '这是你今年到目前为止的音乐。' },
  timeLead: { hu: 'Ennyit hallgattál', en: 'You listened for', zh: '你一共听了' },
  hours: { hu: 'óra', en: (n) => (n === 1 ? 'hour' : 'hours'), zh: '小时' },
  minutes: { hu: 'perc', en: (n) => (n === 1 ? 'minute' : 'minutes'), zh: '分钟' },
  andMinutes: { hu: (n) => `és ${n} perc`, en: (n) => `and ${plural(n, 'minute', 'minutes')}`, zh: (n) => `${n} 分钟` },
  playsAndSongs: {
    hu: (plays, songs) => `${hu(plays)} lejátszás, ${hu(songs)} különböző dal`,
    en: (plays, songs) => `${plural(plays, 'play', 'plays')}, ${plural(songs, 'different song', 'different songs')}`,
    zh: (plays, songs) => `${zh(plays)} 次播放，${zh(songs)} 首不同的歌曲`,
  },
  days: {
    hu: (n) => `Több mint ${hu(n)} teljes nap, éjjel-nappal, szünet nélkül.`,
    en: (n) => `More than ${n} full days, day and night, without a break.`,
    zh: (n) => `相当于不分昼夜、连续播放超过 ${zh(n)} 整天。`,
  },
  matches: {
    hu: (n) => `Ennyi idő alatt ${hu(n)} teljes, 90 perces focimeccs lement volna.`,
    en: (n) => `Long enough for ${n} full 90-minute football matches.`,
    zh: (n) => `足够看完 ${zh(n)} 场 90 分钟的足球比赛。`,
  },
  pasta: {
    hu: (n) => `Ennyi idő alatt ${hu(n)} adag tészta főtt volna meg egymás után, adagonként 10 perccel.`,
    en: (n) => `Long enough to cook ${n} pots of pasta one after another, ten minutes each.`,
    zh: (n) => `足够一锅接一锅煮 ${zh(n)} 锅意面，每锅十分钟。`,
  },
  topSong: { hu: 'A legtöbbet játszott dalod', en: 'Your most played song', zh: '你播放最多的歌曲' },
  plays: { hu: (n) => `${hu(n)} lejátszás`, en: (n) => plural(n, 'play', 'plays'), zh: (n) => `${zh(n)} 次播放` },
  play: { hu: 'Lejátszás', en: 'Play', zh: '播放' },
  pauseSong: { hu: 'Szünet', en: 'Pause', zh: '暂停' },
  playSong: { hu: (title) => `Lejátszás: ${title}`, en: (title) => `Play ${title}`, zh: (title) => `播放 ${title}` },
  topSongs: { hu: 'A dalok, amikhez visszatértél', en: 'The songs you came back to', zh: '你反复聆听的歌曲' },
  topArtists: { hu: 'Akiket a legtöbbet hallgattál', en: 'The artists you played most', zh: '你听得最多的歌手' },

  night: { hu: 'Éjszakai bagoly', en: 'Night owl', zh: '夜猫子' },
  early: { hu: 'Korán kelő', en: 'Early bird', zh: '早起的鸟儿' },
  morning: { hu: 'Délelőtti hallgató', en: 'Morning listener', zh: '上午听众' },
  lunch: { hu: 'Ebédszünetes', en: 'Lunch-break listener', zh: '午休听众' },
  afternoon: { hu: 'Délutáni hallgató', en: 'Afternoon listener', zh: '午后听众' },
  evening: { hu: 'Esti hallgató', en: 'Evening listener', zh: '傍晚听众' },
  allday: { hu: 'Egész napos hallgató', en: 'All-day listener', zh: '全天候听众' },
  typeLead: { hu: 'Ilyen hallgató vagy', en: 'What kind of listener you are', zh: '你是哪种听众' },
  typeReason: {
    hu: (percent, from, to) => `A zenéd ${percent}%-a ${from}:00 és ${to}:00 között szólt.`,
    en: (percent, from, to) => `${percent}% of your listening was between ${from}:00 and ${to}:00.`,
    zh: (percent, from, to) => `你有 ${percent}% 的收听时间在 ${from}:00 到 ${to}:00 之间。`,
  },
  alldayReason: { hu: 'Egyik napszak sem emelkedik ki, a zenéd az egész napon eloszlik.', en: 'No part of the day stands out. Your music is spread across all of it.', zh: '没有哪个时段特别突出，你的音乐分布在一整天里。' },
  explorer: {
    hu: (songs, artists) => `Felfedező is vagy: ${hu(songs)} különböző dal ${hu(artists)} előadótól, kevés ismétléssel.`,
    en: (songs, artists) => `Also an explorer: ${songs} different songs by ${artists} artists, with few repeats.`,
    zh: (songs, artists) => `你也是探索者：${zh(artists)} 位歌手的 ${zh(songs)} 首歌曲，很少重复。`,
  },
  loyal: {
    hu: (average) => `És hűséges: egy dalt átlagosan ${average} alkalommal játszottál le.`,
    en: (average) => `And a loyal one: you played each song ${average} times on average.`,
    zh: (average) => `而且很专一：每首歌平均播放了 ${average} 次。`,
  },
  balanced: {
    hu: (songs, artists) => `${hu(songs)} dal és ${hu(artists)} előadó fért bele az évedbe.`,
    en: (songs, artists) => `${plural(songs, 'song', 'songs')} and ${plural(artists, 'artist', 'artists')} made it into your year.`,
    zh: (songs, artists) => `这一年你听了 ${zh(artists)} 位歌手的 ${zh(songs)} 首歌曲。`,
  },
  clock: {
    hu: (hour) => `A nap 24 órája. A legtöbb zene ${hour}:00 és ${(hour + 1) % 24}:00 között szólt.`,
    en: (hour) => `The 24 hours of the day. You listened most between ${hour}:00 and ${(hour + 1) % 24}:00.`,
    zh: (hour) => `一天的 24 小时。${hour}:00 到 ${(hour + 1) % 24}:00 听得最多。`,
  },

  monthsLead: { hu: 'A legzeneibb hónapod', en: 'Your biggest month', zh: '你听得最多的月份' },
  monthsChart: { hu: 'Hallgatás hónaponként', en: 'Listening by month', zh: '每月收听时长' },
  bestDay: { hu: 'A legzeneibb napod', en: 'Your biggest day', zh: '听得最多的一天' },
  streak: { hu: 'Leghosszabb sorozatod', en: 'Your longest streak', zh: '最长连续收听' },
  streakDays: { hu: (n) => `${hu(n)} nap egymás után`, en: (n) => `${n} days in a row`, zh: (n) => `连续 ${zh(n)} 天` },

  first: { hu: 'Ezzel a dallal kezdted az évet', en: 'The first song of your year', zh: '这一年你听的第一首歌' },

  shareTitle: { hu: 'Vidd magaddal', en: 'Take it with you', zh: '带走这一年' },
  cardAlt: { hu: (year) => `Megosztható kép, ${year}`, en: (year) => `Shareable picture of your ${year}`, zh: (year) => `你的 ${year} 年分享图` },
  save: { hu: 'Kép mentése', en: 'Save image', zh: '保存图片' },
  share: { hu: 'Megosztás', en: 'Share', zh: '分享' },
  copy: { hu: 'Másolás', en: 'Copy', zh: '复制' },
  copied: { hu: 'Kép a vágólapon', en: 'Image copied', zh: '图片已复制' },
  shareFailed: { hu: 'Ez most nem sikerült. Mentsd el inkább a képet.', en: 'That did not work. Try saving the image instead.', zh: '操作失败，请尝试保存图片。' },
  cardFailed: { hu: 'A képet nem sikerült elkészíteni.', en: 'The image could not be made.', zh: '无法生成图片。' },
  cardSongs: { hu: 'Dalok', en: 'Songs', zh: '歌曲' },
  cardArtists: { hu: 'Előadók', en: 'Artists', zh: '歌手' },
  cardLead: { hu: 'Ennyi zenét hallgattam', en: 'I listened for', zh: '我一共听了' },

  entryText: { hu: 'Dalok, előadók és szokások. Csak te látod.', en: 'Songs, artists and habits. Only you can see it.', zh: '歌曲、歌手和习惯，仅你自己可见。' },
}
