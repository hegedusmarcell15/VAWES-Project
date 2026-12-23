import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { apiGet } from '../api/client.js'
import { useCatalog } from '../CatalogContext.jsx'
import { useListening } from '../ListeningContext.jsx'
import Cover, { resolveCoverSrc } from '../components/Cover.jsx'
import Icon from '../components/Icon.jsx'
import PlayingBars from '../components/PlayingBars.jsx'
import { sameSongId } from '../listening/live.js'
import { useText } from '../text.js'

const TEXT = {
  now: { hu: 'Most hallgatják', en: 'Listening now', zh: '正在收听' },
  others: { hu: 'Most nem hallgatnak zenét', en: 'Not listening right now', zh: '目前没有在听' },
  join: { hu: 'Hallgasd vele', en: 'Listen along', zh: '一起听' },
  leave: { hu: 'Kilépés', en: 'Leave', zh: '离开' },
  paused: { hu: 'Szünetel', en: 'Paused', zh: '已暂停' },
  loading: { hu: 'Barátok betöltése…', en: 'Loading friends…', zh: '正在加载好友…' },
  failed: { hu: 'Most nem sikerült betölteni a barátaidat.', en: 'Your friends could not be loaded right now.', zh: '暂时无法加载好友。' },
  retry: { hu: 'Újra', en: 'Try again', zh: '重试' },
  noneTitle: { hu: 'Még nincsenek barátaid itt', en: 'No friends here yet', zh: '这里还没有好友' },
  none: {
    hu: 'Akivel kölcsönösen követitek egymást, az itt jelenik meg. Láthatod, mit hallgat, és együtt is hallgathatjátok.',
    en: 'People you follow who also follow you back show up here. You can see what they play and listen along.',
    zh: '与你互相关注的人会显示在这里。你可以看到他们在听什么，并一起听。',
  },
  find: { hu: 'Ismerősök keresése', en: 'Find people', zh: '查找用户' },
}

/** Friends (you follow each other), the ones playing something first. */
export default function FriendsTab() {
  const say = useText(TEXT)
  const { catalog } = useCatalog()
  const { watch, connected, following, join, leave } = useListening() ?? {}
  const [friends, setFriends] = useState(null) // null while loading
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [live, setLive] = useState({}) // friend id -> what they play

  useEffect(() => {
    const controller = new AbortController()
    setFailed(false)
    apiGet('profiles/me/friends', { signal: controller.signal })
      .then((items) => setFriends(Array.isArray(items) ? items : []))
      .catch(() => { if (!controller.signal.aborted) setFailed(true) })
    return () => controller.abort()
  }, [attempt])

  useEffect(() => {
    if (!watch || !friends) return undefined
    const stops = friends.map((friend) => watch(friend.id, (state) => {
      setLive((before) => ({ ...before, [friend.id]: state }))
    }))
    return () => stops.forEach((stop) => stop())
  }, [watch, friends, connected])

  if (failed) {
    return (
      <div className="side-panel-empty">
        <p>{say('failed')}</p>
        <button type="button" className="side-panel-action" onClick={() => setAttempt(attempt + 1)}>{say('retry')}</button>
      </div>
    )
  }
  if (!friends) return <p className="side-panel-empty" role="status">{say('loading')}</p>
  if (friends.length === 0) {
    return (
      <div className="side-panel-empty">
        <strong>{say('noneTitle')}</strong>
        <p>{say('none')}</p>
        <Link className="side-panel-action" to="/kereses?people=1"><Icon name="search" size={16} />{say('find')}</Link>
      </div>
    )
  }

  const songOf = (friend) => live[friend.id] && catalog.songs.find((song) => sameSongId(song.id, live[friend.id].songId))
  const listening = friends.filter(songOf)
  const quiet = friends.filter((friend) => !songOf(friend))

  return (
    <div className="side-panel-friends">
      {listening.length > 0 && <h3>{say('now')}</h3>}
      <ul>
        {listening.map((friend) => {
          const state = live[friend.id]
          const song = songOf(friend)
          const joined = following && String(following.hostId) === String(state.hostId)
          return (
            <li key={friend.id} className="side-panel-friend is-listening">
              <FriendLink friend={friend} />
              <div className="side-panel-now">
                <Cover size="sm" image={song.cover_url} />
                <div>
                  <strong>{song.title}</strong>
                  <small>{song.artist}</small>
                </div>
                {state.playing ? <PlayingBars active /> : <small className="side-panel-paused">{say('paused')}</small>}
              </div>
              {joined ? (
                <button type="button" className="side-panel-action" onClick={leave}><Icon name="close" size={16} />{say('leave')}</button>
              ) : (
                <button
                  type="button"
                  className="side-panel-action"
                  aria-label={`${say('join')}: ${friend.username}`}
                  disabled={!connected}
                  onClick={() => join(friend.id, friend.username)}
                >
                  <Icon name="music" size={16} />{say('join')}
                </button>
              )}
            </li>
          )
        })}
      </ul>
      {quiet.length > 0 && <h3>{say('others')}</h3>}
      <ul>
        {quiet.map((friend) => <li key={friend.id} className="side-panel-friend"><FriendLink friend={friend} /></li>)}
      </ul>
    </div>
  )
}

function FriendLink({ friend }) {
  return (
    <Link className="side-panel-person" to={`/u/${friend.id}`}>
      <span className="fl-avatar">
        {friend.avatarUrl
          ? <img src={resolveCoverSrc(friend.avatarUrl)} alt="" loading="lazy" referrerPolicy="no-referrer" />
          : <span aria-hidden="true">{(friend.username ?? '?').charAt(0).toUpperCase()}</span>}
      </span>
      {friend.username}
    </Link>
  )
}
