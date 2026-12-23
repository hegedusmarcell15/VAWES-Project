import { usePlayerActions, usePlayerState } from '../PlayerContext.jsx'
import Cover from '../components/Cover.jsx'
import Icon from '../components/Icon.jsx'
import ShareSlide from './ShareSlide.jsx'
import { formatDay, formatNumber, formatTime, monthLetter, monthName } from './texts.js'
import { biggestIndex, chartHeights, dotColumns, hourWedge, parseDay, splitTime } from './wrapped.js'

// Every screen gets: slide, data (the year), colours, name, say, language. Classes: wr-in = part of the entrance.

function Opening({ data, name, say }) {
  const year = String(data.year)
  const running = data.year === new Date().getFullYear()
  return (
    <>
      <p className="wr-year wr-in"><span>{year.slice(0, 2)}</span><span>{year.slice(2)}</span></p>
      <div className="wr-panel wr-rise">
        {name && <h2 className="wr-big wr-in">{name}</h2>}
        <p className="wr-text wr-in">{say(running ? 'openingNow' : 'opening')}</p>
      </div>
    </>
  )
}

function Time({ slide, data, say, language }) {
  const { hours, minutes, allMinutes } = splitTime(data.totalSeconds)
  const inHours = hours >= 3
  const amount = inHours ? hours : allMinutes
  const { kind, amount: dots } = slide.compare
  const columns = dotColumns(dots)
  const rows = Math.ceil(dots / columns)
  const number = formatNumber(amount, language)
  return (
    <>
      <h2 className="wr-lead wr-in">{say('timeLead')}</h2>
      <p className="wr-number wr-in" style={{ '--letters': number.length }}>{number}</p>
      <p className="wr-big wr-in">{say(inHours ? 'hours' : 'minutes', amount)}{inHours && minutes > 0 && <small> {say('andMinutes', minutes)}</small>}</p>
      <p className="wr-small wr-in">{say('playsAndSongs', data.playCount, data.songCount)}</p>
      <div className="wr-panel wr-rise">
        {/* One dot is one day, one match or one pot of pasta. */}
        <svg className="wr-dots" viewBox={`0 0 ${columns} ${rows}`} aria-hidden="true">
          {Array.from({ length: dots }, (_, index) => (
            <circle key={index} cx={(index % columns) + 0.5} cy={Math.floor(index / columns) + 0.5} r="0.38" />
          ))}
        </svg>
        <p className="wr-text wr-in">{say(kind, dots)}</p>
      </div>
    </>
  )
}

function TopSong({ slide, say }) {
  const { current, playing } = usePlayerState()
  const { play, toggle } = usePlayerActions()
  const { song, plays } = slide
  const isCurrent = String(current?.id) === String(song.id)
  return (
    <>
      <div className="wr-hero wr-rise"><Cover size="wr-cover" image={song.cover_url} /></div>
      <p className="wr-lead wr-in">{say('topSong')}</p>
      <h2 className="wr-big wr-in" title={song.title}>{song.title}</h2>
      <p className="wr-text wr-one-line wr-in">{song.artist}</p>
      <div className="wr-actions wr-in">
        <button type="button" className="wr-button" onClick={() => (isCurrent ? toggle() : play(song, [song]))}>
          <Icon name={isCurrent && playing ? 'pause' : 'play'} size={18} />{say(isCurrent && playing ? 'pauseSong' : 'play')}
        </button>
        <strong>{say('plays', plays)}</strong>
      </div>
    </>
  )
}

function TopSongs({ slide, say }) {
  const { play } = usePlayerActions()
  const songs = slide.items.map((item) => item.song)
  return (
    <>
      <h2 className="wr-lead wr-in">{say('topSongs')}</h2>
      <ol className="wr-songs">
        {slide.items.map(({ song, plays }, index) => (
          <li key={song.id} className="wr-in">
            <button type="button" aria-label={`${index + 1}. ${say('playSong', `${song.title}, ${song.artist}`)}, ${say('plays', plays)}`} onClick={() => play(song, songs)}>
              <span className="wr-rank">{index + 1}</span>
              <Cover size="wr-cover" image={song.cover_url} />
              <span className="wr-row-text"><strong>{song.title}</strong><small>{song.artist}</small><small>{say('plays', plays)}</small></span>
            </button>
          </li>
        ))}
      </ol>
    </>
  )
}

function TopArtists({ slide, say }) {
  const [first, ...others] = slide.items
  return (
    <>
      <h2 className="wr-lead wr-in">{say('topArtists')}</h2>
      <ol className="wr-artists">
        <li className="wr-panel is-first wr-rise">
          {first.cover && <Cover size="wr-cover" image={first.cover} />}
          <strong className="wr-big">{first.name}</strong>
          <small>{say('plays', first.plays)}</small>
        </li>
        {others.map((artist, index) => (
          <li key={artist.id ?? artist.name} className="wr-in">
            <span className="wr-rank" aria-hidden="true">{index + 2}</span>
            <span className="wr-row-text"><strong>{artist.name}</strong><small>{say('plays', artist.plays)}</small></span>
          </li>
        ))}
      </ol>
    </>
  )
}

function ListenerType({ slide, data, say, language }) {
  const { when, taste } = slide
  const heights = chartHeights(data.hours)
  const average = formatNumber(Math.floor((data.playCount / Math.max(1, data.songCount)) * 10) / 10, language)
  return (
    <>
      <p className="wr-lead wr-in">{say('typeLead')}</p>
      <h2 className="wr-big wr-in">{say(when.id)}</h2>
      <svg className="wr-clock wr-rise" viewBox="-112 -112 224 224" role="img" aria-label={say('clock', biggestIndex(data.hours))}>
        <circle className="wr-clock-face" r="112" />
        {heights.map((height, hour) => (
          <path key={hour} d={hourWedge(hour, height)} className={when.hours.length === 0 || when.hours.includes(hour) ? 'is-on' : ''} />
        ))}
        <text y="-92">0</text><text x="97">6</text><text y="98">12</text><text x="-95">18</text>
      </svg>
      <p className="wr-text wr-in">
        {when.id === 'allday' ? say('alldayReason') : say('typeReason', when.percent, when.hours[0], (when.hours.at(-1) + 1) % 24)}
      </p>
      {taste && <p className="wr-small wr-in">{taste === 'loyal' ? say('loyal', average) : say(taste, data.songCount, data.artistCount)}</p>}
    </>
  )
}

function Months({ data, say, language }) {
  const heights = chartHeights(data.months)
  const best = biggestIndex(data.months)
  const day = parseDay(data.topDay?.date)
  const chartText = data.months
    .map((seconds, month) => (seconds > 0 ? `${monthName(month, language)}: ${formatTime(seconds, language)}` : null))
    .filter(Boolean).join(', ')
  return (
    <>
      <p className="wr-lead wr-in">{say('monthsLead')}</p>
      <h2 className="wr-big wr-month wr-in">{monthName(best, language)}</h2>
      <div className="wr-bars" role="img" aria-label={`${say('monthsChart')}. ${chartText}`}>
        {heights.map((height, month) => (
          <div key={month} className={month === best ? 'is-best' : ''}>
            <i style={{ height: `${Math.max(1.5, height * 100)}%`, '--order': month }} />
            <span>{monthLetter(month, language)}</span>
          </div>
        ))}
      </div>
      <dl className="wr-facts wr-in">
        {day && <div><dt>{say('bestDay')}</dt><dd>{formatDay(day, language)}</dd><dd className="wr-small">{formatTime(data.topDay.seconds, language)}</dd></div>}
        {data.longestStreakDays >= 2 && <div><dt>{say('streak')}</dt><dd>{say('streakDays', data.longestStreakDays)}</dd></div>}
      </dl>
    </>
  )
}

function First({ slide, say, language }) {
  const { play } = usePlayerActions()
  const { song, date } = slide
  return (
    <>
      <p className="wr-lead wr-in">{say('first')}</p>
      <p className="wr-big wr-in">{formatDay(date, language)}</p>
      <div className="wr-record wr-rise"><Cover size="wr-cover" image={song.cover_url} /></div>
      <h2 className="wr-big is-smaller wr-in" title={song.title}>{song.title}</h2>
      <p className="wr-text wr-one-line wr-in">{song.artist}</p>
      <div className="wr-actions wr-in">
        <button type="button" className="wr-button" aria-label={say('playSong', song.title)} onClick={() => play(song, [song])}><Icon name="play" size={18} />{say('play')}</button>
      </div>
    </>
  )
}

export const SLIDES = {
  opening: Opening,
  time: Time,
  topSong: TopSong,
  topSongs: TopSongs,
  topArtists: TopArtists,
  type: ListenerType,
  months: Months,
  first: First,
  share: ShareSlide,
}
