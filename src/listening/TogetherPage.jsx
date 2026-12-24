import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { apiGet } from '../api/client.js'
import { useAuth } from '../AuthContext.jsx'
import { resolveCoverSrc } from '../components/Cover.jsx'
import Icon from '../components/Icon.jsx'
import ListeningNowCard from '../components/ListeningNowCard.jsx'
import { isDesktop } from '../desktop/appLink.js'
import { useText } from '../text.js'
import { toast } from '../toast.js'
import './together.css'

const TEXT = {
  title: { hu: (name) => `Hallgassátok együtt: ${name}`, en: (name) => `Listen along with ${name}`, zh: (name) => `和 ${name} 一起听` },
  self: { hu: 'Ez a te gombod: a barátaid ide érkeznek a Discordról.', en: 'This is your own button: friends land here from Discord.', zh: '这是你自己的按钮：好友会从 Discord 来到这里。' },
  ready: { hu: 'Ha szól valami, itt látod, és egy kattintással ugyanott hallgatod.', en: 'When something is playing you see it here, and one click puts you on the same second.', zh: '有歌曲播放时会显示在这里，点一下即可同步收听。' },
  follow: { hu: 'Kövessétek egymást, és utána együtt hallgathattok.', en: 'Follow each other first, then you can listen together.', zh: '互相关注后即可一起听。' },
  waiting: { hu: (name) => `Már követed. Amint ${name} visszakövet, csatlakozhatsz.`, en: (name) => `You follow them. As soon as ${name} follows back, you can join.`, zh: (name) => `你已关注。${name} 回关后即可加入。` },
  followButton: { hu: 'Követés', en: 'Follow', zh: '关注' },
  profile: { hu: 'Profil megnyitása', en: 'Open profile', zh: '打开个人主页' },
  app: { hu: 'Megnyitás az asztali appban', en: 'Open in the desktop app', zh: '在桌面应用中打开' },
  gone: { hu: 'Ez a link már nem működik. Kérj újat a barátodtól.', en: 'This link no longer works. Ask your friend for a new one.', zh: '此链接已失效，请向好友索取新链接。' },
}
const onWindows = !isDesktop && /Windows/.test(navigator.userAgent)

/** Where the "Listen along" button on Discord leads: /egyutt/:id. */
export default function TogetherPage() {
  const { id } = useParams()
  const { user } = useAuth()
  const say = useText(TEXT)
  const [person, setPerson] = useState(null)
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    setPerson(null)
    setFailed(false)
    apiGet(`profiles/${encodeURIComponent(id)}`, { signal: controller.signal })
      .then(setPerson)
      .catch(() => { if (!controller.signal.aborted) setFailed(true) })
    return () => controller.abort()
  }, [id])

  if (failed) return <p className="empty">{say('gone')}</p>
  if (!person) return null

  const isSelf = String(user?.id) === String(person.id)
  const follow = async () => {
    setBusy(true)
    try {
      const result = await apiGet(`profiles/${encodeURIComponent(person.id)}/follow`, { method: 'POST' })
      setPerson((now) => ({ ...now, isFollowing: result.followed, isFriend: Boolean(result.followed && now.followsYou) }))
    } catch (error) {
      toast(error.message, 'error')
    } finally {
      setBusy(false)
    }
  }
  const text = isSelf ? say('self') : person.isFriend ? say('ready') : person.isFollowing ? say('waiting', person.username) : say('follow')

  return (
    <section className="together">
      <span className="together-photo">
        {person.avatarUrl
          ? <img src={resolveCoverSrc(person.avatarUrl)} alt="" referrerPolicy="no-referrer" />
          : <span aria-hidden="true">{(person.username ?? '?').charAt(0).toUpperCase()}</span>}
      </span>
      <h1>{say('title', person.username)}</h1>
      <p>{text}</p>
      {(isSelf || person.isFriend) && <ListeningNowCard key={person.id} userId={person.id} name={person.username} isSelf={isSelf} />}
      <div className="together-actions">
        {!isSelf && !person.isFollowing && <button type="button" className="chip on" disabled={busy} onClick={follow}><Icon name="plus" size={16} />{say('followButton')}</button>}
        <Link className="chip" to={`/u/${person.id}`}>{say('profile')}</Link>
        {onWindows && <a className="chip" href={`vawes://egyutt/${person.id}`}><Icon name="external" size={16} />{say('app')}</a>}
      </div>
    </section>
  )
}
