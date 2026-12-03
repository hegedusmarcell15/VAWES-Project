import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { apiGet } from '../api/client.js'
import { useCatalog } from '../CatalogContext.jsx'
import { useLanguage } from '../LanguageContext.jsx'
import { useListening } from '../ListeningContext.jsx'
import { fmt } from '../catalogUtils.js'
import { livePosition, sameSongId } from '../listening/live.js'
import Cover, { resolveCoverSrc } from './Cover.jsx'
import Icon from './Icon.jsx'
import PlayingBars from './PlayingBars.jsx'

const TEXT = {
  eyebrow: { hu: 'Barátok', en: 'Friends', zh: '好友' },
  title: { hu: 'Most hallgatják', en: 'Listening now', zh: '正在收听' },
  join: { hu: 'Hallgasd vele', en: 'Listen along', zh: '一起听' },
  joined: { hu: 'Együtt hallgatjátok', en: 'Listening along', zh: '一起听中' },
}
const say = (key, language) => TEXT[key]?.[language] ?? TEXT[key].en

/** Home row: friends (mutual follows) who are playing something right now. Hidden when nobody is. */
export default function FriendsListening() {
  const { catalog } = useCatalog()
  const { language } = useLanguage()
  const listening = useListening()
  const [friends, setFriends] = useState([])
  const [live, setLive] = useState({}) // friendId -> { state, receivedAt }
  const [now, setNow] = useState(Date.now())

  useEffect(() => {
    const controller = new AbortController()
    apiGet('profiles/me/friends', { signal: controller.signal })
      .then((items) => setFriends(Array.isArray(items) ? items : []))
      .catch(() => {})
    return () => controller.abort()
  }, [])

  const watch = listening?.watch
  const connected = listening?.connected
  useEffect(() => {
    if (!watch) return undefined
    const stops = friends.map((friend) => watch(friend.id, (state, receivedAt) => {
      setLive((value) => {
        const next = { ...value }
        if (state) next[friend.id] = { state, receivedAt }
        else delete next[friend.id]
        return next
      })
    }))
    return () => stops.forEach((stop) => stop())
  }, [watch, friends, connected])

  const playingCount = Object.keys(live).length
  useEffect(() => {
    if (!playingCount) return undefined
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [playingCount])

  const cards = friends
    .map((friend) => ({ friend, entry: live[friend.id] }))
    .filter(({ entry }) => entry)
    .map(({ friend, entry }) => ({ friend, ...entry, song: catalog.songs.find((s) => sameSongId(s.id, entry.state.songId)) }))
    .filter((card) => card.song)
  if (!cards.length) return null

  return (
    <section className="discover-section friends-listening">
      <div className="section-heading">
        <div>
          <p className="eyebrow">{say('eyebrow', language)}</p>
          <h2>{say('title', language)}</h2>
        </div>
      </div>
      <div className="fl-row">
        {cards.map(({ friend, state, receivedAt, song }) => {
          const duration = Number(song.duration_sec) || 0
          const position = livePosition(state, receivedAt, now, duration)
          const color = catalog.playlists.find((p) => String(p.id) === String(song.playlist))?.color ?? 'violet'
          const following = listening?.following && String(listening.following.hostId) === String(state.hostId)
          return (
            <article key={friend.id} className={`fl-card glass ${state.playing ? 'is-playing' : ''}`}>
              <div className="fl-top">
                <div className="fl-cover"><Cover color={color} size="md" image={song.cover_url} /></div>
                <div className="fl-song">
                  <strong>{song.title}</strong>
                  <span>{song.artist}</span>
                </div>
              </div>
              <div className="fl-who">
                <Link to={`/u/${friend.id}`} className="fl-friend">
                  <span className="fl-avatar">
                    {friend.avatarUrl
                      ? <img src={resolveCoverSrc(friend.avatarUrl)} alt="" loading="lazy" referrerPolicy="no-referrer" />
                      : <span aria-hidden="true">{(friend.username ?? '?').charAt(0).toUpperCase()}</span>}
                  </span>
                  {friend.username}
                </Link>
                <span className="fl-time">{state.playing ? <PlayingBars active /> : <Icon name="pause" size={11} />}{fmt(position)}</span>
              </div>
              {following ? (
                <button className="fl-join is-joined" type="button" onClick={listening.leave}>{say('joined', language)} · <Icon name="close" size={12} /></button>
              ) : (
                <button className="fl-join" type="button" disabled={!connected} onClick={() => listening.join(friend.id, friend.username)}>
                  <Icon name="music" size={14} />{say('join', language)}
                </button>
              )}
            </article>
          )
        })}
      </div>
    </section>
  )
}
