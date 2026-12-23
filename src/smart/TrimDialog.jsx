import { useEffect, useState } from 'react'
import Modal from '../components/Modal.jsx'
import { usePlayerActions, usePlayerState } from '../PlayerContext.jsx'
import { insertNext } from '../player/queue.js'
import { usePrefs } from '../prefs/PrefsContext.jsx'
import { useText } from '../text.js'
import { toast } from '../toast.js'
import { checkTrim, formatTime, MIN_LEFT, parseTime } from './trim.js'

const TEXT = {
  title: { hu: 'Intró átugrása', en: 'Skip the intro', zh: '跳过前奏' },
  text: {
    hu: 'Válaszd ki, honnan meddig szóljon ez a dal. Csak nálad változik.',
    en: 'Choose where this song starts and ends. It only changes for you.',
    zh: '选择这首歌从哪里开始、到哪里结束。仅对你生效。',
  },
  start: { hu: 'Kezdete', en: 'Start', zh: '开始' },
  end: { hu: 'Vége', en: 'End', zh: '结束' },
  toEnd: { hu: 'a dal vége', en: 'end of song', zh: '歌曲结尾' },
  startNow: { hu: 'Kezdet a mostani pontnál', en: 'Set start to now', zh: '将当前位置设为开始' },
  endNow: { hu: 'Vége a mostani pontnál', en: 'Set end to now', zh: '将当前位置设为结束' },
  notPlaying: { hu: 'A mostani pont akkor választható, ha ez a dal szól.', en: 'You can use the current position while this song plays.', zh: '播放这首歌时可使用当前位置。' },
  noLength: { hu: 'A dal hossza még nem ismert. Indítsd el, és megjelenik a csúszka.', en: 'The length of this song is not known yet. Play it and the slider appears.', zh: '尚不清楚歌曲时长。播放后将显示滑块。' },
  preview: { hu: 'Kezdet meghallgatása', en: 'Preview start', zh: '试听开头' },
  save: { hu: 'Mentés', en: 'Save', zh: '保存' },
  reset: { hu: 'Szóljon újra az egész dal', en: 'Play whole song again', zh: '恢复播放整首歌' },
  format: { hu: 'Így írd be az időt: 1:23', en: 'Write the time like this: 1:23', zh: '请按此格式输入时间：1:23' },
  late: { hu: 'A kezdet a dal vége után van.', en: 'The start is after the end of the song.', zh: '开始时间超出了歌曲长度。' },
  short: { hu: `Legalább ${MIN_LEFT} másodpercnek maradnia kell.`, en: `At least ${MIN_LEFT} seconds must remain.`, zh: `至少需要保留 ${MIN_LEFT} 秒。` },
  saved: { hu: 'Mentve. Legközelebb már így szól.', en: 'Saved. It will play like this from now on.', zh: '已保存，以后将按此播放。' },
  whole: { hu: 'Újra az egész dal szól.', en: 'The whole song plays again.', zh: '已恢复播放整首歌。' },
}

/** Choose where a song starts and ends. */
export default function TrimDialog({ song, onClose }) {
  const say = useText(TEXT)
  const { current, duration: playerDuration, playing } = usePlayerState()
  const { getSnapshot, seek, takeOver } = usePlayerActions()
  const { prefs, setTrim } = usePrefs()
  const saved = prefs.trims[String(song.id)]
  const isCurrent = current != null && String(current.id) === String(song.id)
  const duration = (isCurrent && playerDuration) || Number(song.duration_sec) || 0
  const [start, setStart] = useState(saved?.start ?? 0)
  const [end, setEnd] = useState(saved?.end ?? 0) // 0 = the end of the song
  const [badField, setBadField] = useState('')
  const result = checkTrim({ start, end, duration })
  const error = badField ? 'format' : result.error
  const lastStart = Math.max(0, (end || duration) - MIN_LEFT)

  const changeEnd = (value) => {
    setBadField('')
    setEnd(duration && value >= duration - 0.5 ? 0 : value)
  }
  const changeStart = (value) => {
    setBadField('')
    setStart(value)
  }
  const now = () => Math.round(getSnapshot().position * 10) / 10

  const preview = () => {
    if (isCurrent && playing) {
      seek(start)
      return
    }
    // Keeps your queue: the song only comes right after the current one.
    const { queue, song: active } = getSnapshot()
    takeOver({ song, position: start, queue: isCurrent ? queue : insertNext(queue, active, [song]) })
  }
  const save = () => {
    setTrim(song.id, result.trim)
    toast(say(result.trim ? 'saved' : 'whole'))
    onClose()
  }
  const reset = () => {
    setTrim(song.id, null)
    toast(say('whole'))
    onClose()
  }

  return (
    <Modal title={say('title')} onClose={onClose}>
      <p className="smart-song"><strong>{song.title}</strong> · {song.artist}</p>
      <p className="smart-reason">{say('text')}</p>

      {duration > MIN_LEFT ? (
        <div className="smart-range" style={{ '--from': start / duration, '--to': Math.min(1, (end || duration) / duration) }}>
          <span className="smart-range-track" aria-hidden="true" />
          <input
            type="range"
            min="0"
            max={duration}
            step="0.5"
            value={Math.min(start, duration)}
            className={start > duration / 2 ? 'is-top' : ''}
            aria-label={say('start')}
            aria-valuetext={formatTime(start)}
            onChange={(event) => changeStart(Math.min(Number(event.target.value), lastStart))}
          />
          <input
            type="range"
            min="0"
            max={duration}
            step="0.5"
            value={end || duration}
            aria-label={say('end')}
            aria-valuetext={end ? formatTime(end) : say('toEnd')}
            onChange={(event) => changeEnd(Math.max(Number(event.target.value), Math.min(duration, start + MIN_LEFT)))}
          />
        </div>
      ) : !duration && <p className="smart-hint">{say('noLength')}</p>}

      <div className="smart-times">
        <div>
          <TimeField label={say('start')} value={start} onChange={changeStart} onBad={() => setBadField('start')} />
          <button type="button" className="smart-button" disabled={!isCurrent} onClick={() => changeStart(now())}>{say('startNow')}</button>
        </div>
        <div>
          <TimeField label={say('end')} value={end} placeholder={duration ? formatTime(duration) : say('toEnd')} onChange={changeEnd} onBad={() => setBadField('end')} />
          <button type="button" className="smart-button" disabled={!isCurrent} onClick={() => changeEnd(now())}>{say('endNow')}</button>
        </div>
      </div>
      {!isCurrent && <p className="smart-hint">{say('notPlaying')}</p>}
      {error && <p className="smart-error" role="alert">{say(error)}</p>}

      <div className="smart-foot">
        <button type="button" className="modal-button" disabled={Boolean(error)} onClick={preview}>{say('preview')}</button>
        <button type="button" className="modal-button is-main" disabled={Boolean(error)} onClick={save}>{say('save')}</button>
        {saved && <button type="button" className="smart-link" onClick={reset}>{say('reset')}</button>}
      </div>
    </Modal>
  )
}

/** A time you can type, like 1:23. An empty end means the end of the song. */
function TimeField({ label, value, placeholder, onChange, onBad }) {
  const shown = placeholder && !value ? '' : formatTime(value)
  const [text, setText] = useState(shown)
  const [typing, setTyping] = useState(false)
  useEffect(() => { if (!typing) setText(shown) }, [shown, typing])

  return (
    <label>
      <span>{label}</span>
      <input
        className="smart-input"
        value={text}
        placeholder={placeholder}
        autoComplete="off"
        onFocus={() => setTyping(true)}
        onBlur={() => { setTyping(false); onChange(value) }} // Something that is not a time goes back to the last good one.
        onChange={(event) => {
          setText(event.target.value)
          const time = parseTime(event.target.value)
          if (time == null) onBad()
          else onChange(time)
        }}
      />
    </label>
  )
}
