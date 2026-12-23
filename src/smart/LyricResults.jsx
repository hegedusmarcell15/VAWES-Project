import { useCatalog } from '../CatalogContext.jsx'
import { fmt } from '../catalogUtils.js'
import Cover from '../components/Cover.jsx'
import { usePlayerActions, usePlayerState } from '../PlayerContext.jsx'
import { shuffleQueue } from '../player/queue.js'
import { usePrefs } from '../prefs/PrefsContext.jsx'
import { useText } from '../text.js'
import AiLabel from './AiLabel.jsx'
import BlockedLabel from './BlockedLabel.jsx'
import { highlightParts } from './lyricSearch.js'
import './smart.css'

const TEXT = {
  title: { hu: 'A dalszövegben', en: 'In the lyrics', zh: '歌词匹配' },
  playFrom: {
    hu: (title, time) => `${title} lejátszása innen: ${time}`,
    en: (title, time) => `Play ${title} from ${time}`,
    zh: (title, time) => `从 ${time} 播放《${title}》`,
  },
  play: { hu: (title) => `${title} lejátszása`, en: (title) => `Play ${title}`, zh: (title) => `播放《${title}》` },
  looking: { hu: 'Keresés a dalszövegekben…', en: 'Looking through lyrics…', zh: '正在搜索歌词…' },
  nothing: {
    hu: (count) => `Az eddig átnézett ${count} dal szövegében nincs ilyen sor.`,
    en: (count) => `No such line in the ${count} songs checked so far.`,
    zh: (count) => `已检查的 ${count} 首歌曲中没有这句歌词。`,
  },
  left: {
    hu: (count) => `Még ${count} dal szövegét nem néztük meg.`,
    en: (count) => `Songs not checked yet: ${count}.`,
    zh: (count) => `还有 ${count} 首歌曲未检查。`,
  },
  more: { hu: 'További dalok átnézése', en: 'Check more songs', zh: '检查更多歌曲' },
  offline: {
    hu: 'Az új dalszövegek most nem érhetők el, ezért csak a már elmentettekben kerestünk.',
    en: 'New lyrics can’t be reached right now, so only saved ones were searched.',
    zh: '目前无法获取新歌词，仅搜索了已保存的歌词。',
  },
  retry: { hu: 'Újrapróbálás', en: 'Try again', zh: '重试' },
  limit: {
    hu: 'Most nem nézünk meg több új dalszöveget. Amelyik dal szövegét megnyitod, az kereshető lesz.',
    en: 'No more new lyrics will be checked for now. Songs whose lyrics you open become searchable.',
    zh: '暂时不再检查新歌词。你打开过歌词的歌曲会变为可搜索。',
  },
}

/** Songs found by a line you remember. `lyrics` comes from useLyricSearch. */
export default function LyricResults({ lyrics, query }) {
  const say = useText(TEXT)
  const { catalog } = useCatalog()
  const { isHidden } = usePrefs()
  const { shuffle } = usePlayerState()
  const { play, takeOver } = usePlayerActions()
  const { matches, status, checked, left, more } = lyrics
  if (!matches.length && status === 'off') return null

  const start = ({ song, time }) => {
    if (time == null) {
      play(song)
      return
    }
    const list = catalog.songs.filter((item) => String(item.id) === String(song.id) || !isHidden(item))
    takeOver({ song, position: Math.max(0, time - 2), queue: shuffle ? shuffleQueue(song, list) : list })
  }

  return (
    <section className="search-section">
      <h2>{say('title')}</h2>
      {matches.length > 0 && (
        <ul className="smart-lyrics">
          {matches.map((match) => (
            <li key={match.song.id}>
              <button
                type="button"
                className={isHidden(match.song) ? 'smart-dimmed' : ''}
                title={match.time == null ? say('play', match.song.title) : say('playFrom', match.song.title, fmt(match.time))}
                onClick={() => start(match)}
              >
                <Cover color="violet" size="sm" image={match.song.cover_url} />
                <span className="smart-lyrics-text">
                  <span className="smart-lyrics-line">
                    {highlightParts(match.text, query).map((part, index) => (part.hit ? <mark key={index}>{part.text}</mark> : part.text))}
                  </span>
                  <small>{match.song.title} · {match.song.artist}</small>
                </span>
                <AiLabel song={match.song} />
                <BlockedLabel song={match.song} />
                {match.time != null && <span className="smart-lyrics-time">{fmt(match.time)}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
      {!matches.length && (
        <div className="smart-note" role="status">
          {status === 'looking' && <p>{say('looking')}</p>}
          {status !== 'looking' && <p>{say('nothing', checked)} {status === 'done' && left > 0 && say('left', left)}</p>}
          {status === 'offline' && <p>{say('offline')}</p>}
          {status === 'limit' && <p>{say('limit')}</p>}
          {status === 'done' && left > 0 && <button type="button" className="smart-button" onClick={more}>{say('more')}</button>}
          {status === 'offline' && <button type="button" className="smart-button" onClick={more}>{say('retry')}</button>}
        </div>
      )}
    </section>
  )
}
