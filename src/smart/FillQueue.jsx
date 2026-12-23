import { useEffect, useMemo, useState } from 'react'
import { useCatalog } from '../CatalogContext.jsx'
import Icon from '../components/Icon.jsx'
import { useLanguage } from '../LanguageContext.jsx'
import { useListening } from '../ListeningContext.jsx'
import { usePlayerActions, usePlayerState, usePlayerTime } from '../PlayerContext.jsx'
import { upcomingOf } from '../player/queue.js'
import { usePrefs } from '../prefs/PrefsContext.jsx'
import { useText } from '../text.js'
import { toast } from '../toast.js'
import { pushUndo, undoEntry, undoLast } from '../undo.js'
import { fillCandidates, pickForTime, playSeconds } from './fill.js'
import './smart.css'

const TEXT = {
  open: { hu: 'Sor feltöltése adott időre', en: 'Fill the queue for a set time', zh: '按时长填充队列' },
  hint: {
    hu: 'Kedvelt és hasonló dalokból. A most következő dalokat lecseréli.',
    en: 'From songs you like and similar ones. Replaces what is up next.',
    zh: '选用你喜欢的和相似的歌曲，并替换接下来的歌曲。',
  },
  minutes: { hu: 'perc', en: 'minutes', zh: '分钟' },
  own: { hu: 'Saját idő percben', en: 'Your own time in minutes', zh: '自定义分钟数' },
  fill: { hu: (count) => `${count} perc feltöltése`, en: (count) => `Fill ${count} minutes`, zh: (count) => `填充 ${count} 分钟` },
  wrong: { hu: '1 és 600 perc között adj meg időt.', en: 'Enter a time between 1 and 600 minutes.', zh: '请输入 1 到 600 分钟。' },
  filled: { hu: (time) => `Kész a sor, kb. ${time}-ig tart.`, en: (time) => `Queue filled. It ends about ${time}.`, zh: (time) => `队列已填充，约 ${time} 结束。` },
  few: {
    hu: (time) => `Csak ennyi dal volt, a sor kb. ${time}-ig tart.`,
    en: (time) => `There were only this many songs. The queue ends about ${time}.`,
    zh: (time) => `歌曲数量有限，队列约 ${time} 结束。`,
  },
  long: {
    hu: 'A mostani dal önmagában kitölti ezt az időt, ezért utána nincs több dal a sorban.',
    en: 'The current song fills that time by itself, so nothing is queued after it.',
    zh: '当前歌曲已足够填满这段时间，因此后面没有添加歌曲。',
  },
  none: { hu: 'Nincs dal, amivel feltölthetnénk a sort.', en: 'There are no songs to fill the queue with.', zh: '没有可用于填充队列的歌曲。' },
  undo: { hu: 'Visszavonás', en: 'Undo', zh: '撤销' },
  changed: { hu: 'A sor azóta megváltozott. A Ctrl+Z lépésenként visszavonja.', en: 'The queue has changed since. Ctrl+Z goes back step by step.', zh: '队列已发生变化。可用 Ctrl+Z 逐步撤销。' },
  ends: { hu: (time) => `A sor vége kb. ${time}.`, en: (time) => `Ends about ${time}.`, zh: (time) => `约 ${time} 结束。` },
  endsStop: { hu: (time) => `Kb. ${time}-kor ér véget, és megáll a zene.`, en: (time) => `Ends about ${time}, then the music stops.`, zh: (time) => `约 ${time} 结束，然后停止播放。` },
  goesOn: { hu: 'Utána hasonló dalok jönnek.', en: 'Similar songs follow after that.', zh: '之后会继续播放相似歌曲。' },
  repeats: { hu: 'Utána elölről kezdődik.', en: 'It starts over after that.', zh: '之后会从头开始。' },
  repeatsOne: { hu: 'Most viszont egyetlen dal ismétlődik.', en: 'But one song is on repeat now.', zh: '但目前正在单曲循环。' },
  stop: { hu: 'Inkább álljon meg', en: 'Stop there instead', zh: '改为到此停止' },
  goOn: { hu: 'Szóljon tovább hasonló dalokkal', en: 'Keep going with similar songs', zh: '继续播放相似歌曲' },
}
const MINUTES = [15, 30, 45, 60, 90]

/** Fills the queue for a number of minutes. */
export default function FillQueue() {
  const say = useText(TEXT)
  const [open, setOpen] = useState(false)
  const { current } = usePlayerState()
  const { following } = useListening()
  // While you follow someone, that person decides what plays.
  if (!current || following) return null
  return (
    <div className="smart-fill">
      <button type="button" className="smart-fill-open" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span>{say('open')}</span>
        <Icon name={open ? 'up' : 'down'} size={16} />
      </button>
      {open && <FillForm say={say} onDone={() => setOpen(false)} />}
      <QueueEnd say={say} />
    </div>
  )
}

/** How long each song takes with the current settings. */
function useSongSeconds() {
  const { speed, remix, crossfade } = usePlayerState()
  const { prefs } = usePrefs()
  const { trims } = prefs
  return useMemo(() => {
    const later = remix && !remix.songId ? remix.speed : speed // A remix of one song ends with that song.
    return {
      later: (song) => playSeconds(song, { trims, crossfade, speed: later }),
      now: (song, from, duration) => playSeconds(song, { trims, crossfade, speed: remix?.speed ?? speed, from, duration }),
    }
  }, [crossfade, remix, speed, trims])
}

function useClock() {
  const { language } = useLanguage()
  return (seconds) => new Date(Date.now() + seconds * 1000).toLocaleTimeString(language, { hour: '2-digit', minute: '2-digit' })
}

function FillForm({ say, onDone }) {
  const { catalog, favorites } = useCatalog()
  const { current, duration, queue, recent } = usePlayerState()
  const { getSnapshot, playManyNext, setUpcoming } = usePlayerActions()
  const { prefs, isHidden } = usePrefs()
  const songSeconds = useSongSeconds()
  const clock = useClock()
  const [minutes, setMinutes] = useState('45')
  const count = Number(minutes)
  const valid = minutes !== '' && count >= 1 && count <= 600

  const fill = (event) => {
    event.preventDefault()
    if (!valid) return
    const candidates = fillCandidates({
      current, songs: catalog.songs, playlists: catalog.playlists, favorites, recent, less: prefs.lessArtists, isHidden,
    })
    if (!candidates.length) {
      toast(say('none'), 'info')
      return
    }
    const rest = songSeconds.now(current, getSnapshot().position, duration)
    const target = count * 60 - rest

    // Songs before the current one stay where they are, unless the time can't be filled without them.
    const before = queue.slice(0, queue.length - upcomingOf(queue, current).length)
    const earlier = new Set(before.map((song) => String(song.id)))
    let result = pickForTime(candidates.filter((song) => !earlier.has(String(song.id))), target, songSeconds.later)
    let moves = false
    if (Math.abs(target - result.seconds) > 30) {
      const all = pickForTime(candidates, target, songSeconds.later)
      moves = Math.abs(target - all.seconds) < Math.abs(target - result.seconds)
      if (moves) result = all
    }

    if (moves) playManyNext(result.songs)
    setUpcoming(result.songs)
    // One undo for the whole change.
    const entry = pushUndo({
      undo: () => {
        undoLast()
        if (moves) undoLast()
      },
    })
    const filled = getSnapshot().queue
    const undo = () => {
      if (getSnapshot().queue === filled) undoEntry(entry)
      else toast(say('changed'), 'info')
    }
    const time = clock(rest + result.seconds)
    const message = !result.songs.length ? say('long') : target - result.seconds > 120 ? say('few', time) : say('filled', time)
    toast(message, 'info', { label: say('undo'), run: undo })
    onDone()
  }

  return (
    <form className="smart-fill-form" onSubmit={fill}>
      <small>{say('hint')}</small>
      <div className="smart-fill-row">
        {MINUTES.map((value) => (
          <button key={value} type="button" className="smart-choice" aria-pressed={count === value} aria-label={`${value} ${say('minutes')}`} onClick={() => setMinutes(String(value))}>
            {value}
          </button>
        ))}
        <input
          className="smart-input"
          inputMode="numeric"
          maxLength={3}
          value={minutes}
          aria-label={say('own')}
          title={say('own')}
          aria-invalid={!valid}
          onChange={(event) => setMinutes(event.target.value.replace(/\D/g, ''))}
        />
        <small>{say('minutes')}</small>
      </div>
      {!valid && <p className="smart-error" role="alert">{say('wrong')}</p>}
      <button type="submit" className="smart-button is-main" disabled={!valid}>{valid ? say('fill', count) : say('open')}</button>
    </form>
  )
}

/** When the queue ends, and what happens then. */
function QueueEnd({ say }) {
  const { current, duration, queue, autoplay, repeat } = usePlayerState()
  const { elapsed } = usePlayerTime()
  const { cycleRepeat, setAutoplay } = usePlayerActions()
  const { isHidden } = usePrefs()
  const songSeconds = useSongSeconds()
  const clock = useClock()
  const [, setTick] = useState(0)

  // While paused the end moves further away.
  useEffect(() => {
    const timer = window.setInterval(() => setTick((value) => value + 1), 30000)
    return () => window.clearInterval(timer)
  }, [])

  const later = useMemo(() => {
    const songs = upcomingOf(queue, current).filter((song) => !isHidden(song))
    return songs.reduce((total, song) => total + songSeconds.later(song), 0)
  }, [current, isHidden, queue, songSeconds])

  if (!later || later > 12 * 3600) return null
  const time = clock(later + songSeconds.now(current, elapsed, duration))
  const stops = !autoplay && repeat === 'off'
  const stopThere = () => {
    setAutoplay(false)
    // Repeat goes off -> all -> one -> off.
    if (repeat === 'all') cycleRepeat()
    if (repeat !== 'off') cycleRepeat()
  }

  return (
    <p className="smart-fill-end">
      <span>
        {stops ? say('endsStop', time) : say('ends', time)}
        {!stops && ` ${say(repeat === 'one' ? 'repeatsOne' : repeat === 'all' ? 'repeats' : 'goesOn')}`}
      </span>
      {stops
        ? <button type="button" className="smart-link" onClick={() => setAutoplay(true)}>{say('goOn')}</button>
        : <button type="button" className="smart-link" onClick={stopThere}>{say('stop')}</button>}
    </p>
  )
}
