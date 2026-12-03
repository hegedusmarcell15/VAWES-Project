import { useEffect, useState } from 'react'
import { useCatalog } from '../CatalogContext.jsx'
import { useLanguage } from '../LanguageContext.jsx'
import { useListening } from '../ListeningContext.jsx'
import { fmt } from '../catalogUtils.js'
import { livePosition, sameSongId } from '../listening/live.js'
import Cover from './Cover.jsx'
import Icon from './Icon.jsx'
import PlayingBars from './PlayingBars.jsx'

const TEXT = {
  now: { hu: 'Most szól', en: 'Listening now', zh: '正在收听' },
  paused: { hu: 'Szünetel', en: 'Paused', zh: '已暂停' },
  join: { hu: 'Hallgasd vele', en: 'Listen along', zh: '一起听' },
  leave: { hu: 'Kilépés', en: 'Leave', zh: '离开' },
  joined: { hu: 'Együtt hallgatjátok', en: 'You’re listening along', zh: '你正在一起听' },
  listeners: { hu: (n) => `${n} hallgatja vele`, en: (n) => `${n} listening along`, zh: (n) => `${n} 人一起听` },
}
const say = (key, language, ...args) => {
  const value = TEXT[key]?.[language] ?? TEXT[key].en
  return typeof value === 'function' ? value(...args) : value
}

/** Live "Listening now" card on a profile, with a Listen along button for visitors. */
export default function ListeningNowCard({ userId, name, isSelf }) {
  const { catalog } = useCatalog()
  const { language } = useLanguage()
  const { watch, join, leave, following, connected } = useListening() ?? {}
  const [live, setLive] = useState(null) // { state, receivedAt }
  const [now, setNow] = useState(Date.now())
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!watch || userId == null) return undefined
    setLive(null)
    return watch(userId, (state, receivedAt) => setLive(state ? { state, receivedAt } : null))
  }, [watch, userId, connected])

  useEffect(() => {
    if (!live?.state?.playing) return undefined
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [live])

  if (!live) return null
  const { state, receivedAt } = live
  const song = catalog.songs.find((item) => sameSongId(item.id, state.songId))
  if (!song) return null

  const duration = Number(song.duration_sec) || 0
  const position = livePosition(state, receivedAt, now, duration)
  const progress = duration ? Math.min(100, (position / duration) * 100) : 0
  const isFollowingThisHost = following && String(following.hostId) === String(state.hostId)
  const color = catalog.playlists.find((p) => String(p.id) === String(song.playlist))?.color ?? 'violet'

  const onJoin = async () => {
    setBusy(true)
    try {
      await join(userId, name)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className={`ln-card ${state.playing ? 'is-playing' : ''}`} aria-label={say('now', language)}>
      <div className="ln-cover"><Cover color={color} size="md" image={song.cover_url} /></div>
      <div className="ln-body">
        <p className="ln-eyebrow">
          {state.playing ? <PlayingBars active /> : <Icon name="pause" size={11} />}
          {state.playing ? say('now', language) : say('paused', language)}
          {state.listeners > 0 && <span className="ln-count"><Icon name="users" size={12} />{say('listeners', language, state.listeners)}</span>}
        </p>
        <strong className="ln-title">{song.title}</strong>
        <span className="ln-artist">{song.artist}</span>
        <div className="ln-progress" aria-hidden="true"><i style={{ width: `${progress}%` }} /></div>
        <div className="ln-times"><span>{fmt(position)}</span><span>{fmt(duration)}</span></div>
      </div>
      {!isSelf && (
        isFollowingThisHost ? (
          <div className="ln-actions">
            <span className="ln-joined">{say('joined', language)}</span>
            <button className="chip" type="button" onClick={leave}>{say('leave', language)}</button>
          </div>
        ) : (
          <button className="ln-join" type="button" disabled={busy || !connected} onClick={onJoin}>
            <Icon name="music" size={16} />{say('join', language)}
          </button>
        )
      )}
    </section>
  )
}

export { say as listeningCardText }
