import { useCallback, useEffect, useState } from 'react'
import { Link, NavLink, useLocation, useParams } from 'react-router-dom'
import { apiGet } from '../api/client.js'
import { useAuth } from '../AuthContext.jsx'
import { useLanguage } from '../LanguageContext.jsx'
import CatalogSkeleton from '../components/CatalogSkeleton.jsx'
import { resolveCoverSrc } from '../components/Cover.jsx'
import Icon from '../components/Icon.jsx'
import { applyFollowResult, followListItems } from './followList.js'

const TEXT = {
  followers: { hu: 'Követők', en: 'Followers', zh: '粉丝' },
  following: { hu: 'Követettek', en: 'Following', zh: '关注' },
  back: { hu: 'Vissza a profilhoz', en: 'Back to profile', zh: '返回个人主页' },
  failed: { hu: 'Nem sikerült betölteni a listát.', en: 'Couldn’t load the list.', zh: '无法加载列表。' },
  you: { hu: 'Te', en: 'You', zh: '你' },
}

const text = (key, language) => TEXT[key][language] ?? TEXT[key].en

/** Someone's followers or the people they follow, at /u/:id/followers and /u/:id/following. */
export default function FollowListPage() {
  const { id } = useParams()
  const { pathname } = useLocation()
  const { t, language } = useLanguage()
  const { user } = useAuth()
  const [status, setStatus] = useState('loading')
  const [owner, setOwner] = useState(null)
  const [users, setUsers] = useState([])
  const [busy, setBusy] = useState(null)
  const side = pathname.endsWith('/following') ? 'following' : 'followers'
  const viewerId = user ? String(user.id) : null

  const load = useCallback(async (signal) => {
    setStatus('loading')
    try {
      const [profile, list] = await Promise.all([
        apiGet(`profiles/${encodeURIComponent(id)}`, { signal }),
        apiGet(`profiles/${encodeURIComponent(id)}/${side}`, { signal }),
      ])
      setOwner(profile)
      setUsers(followListItems(list))
      setStatus('ready')
    } catch (error) {
      if (error?.name !== 'AbortError') setStatus('error')
    }
  }, [id, side])

  useEffect(() => {
    const controller = new AbortController()
    void load(controller.signal)
    return () => controller.abort()
  }, [load])

  const toggleFollow = async (person) => {
    if (busy) return
    setBusy(person.id)
    try {
      const result = await apiGet(`profiles/${encodeURIComponent(String(person.id))}/follow`, {
        method: person.isFollowing ? 'DELETE' : 'POST',
      })
      setUsers((current) => applyFollowResult(current, person.id, result))
    } catch {
      // Leave the button as it was; the next click tries again.
    } finally {
      setBusy(null)
    }
  }

  const heading = (
    <header className="follow-list-head">
      <Link className="follow-list-back" to={`/u/${id}`} aria-label={text('back', language)} title={text('back', language)}>
        <Icon name="chevronRight" size={16} />
        <span>{owner?.username ?? ''}</span>
      </Link>
      <nav className="follow-list-tabs" aria-label={owner?.username ?? ''}>
        <NavLink to={`/u/${id}/followers`} className={({ isActive }) => `chip ${isActive ? 'on' : ''}`} replace>
          {text('followers', language)}{owner && <strong>{owner.followers}</strong>}
        </NavLink>
        <NavLink to={`/u/${id}/following`} className={({ isActive }) => `chip ${isActive ? 'on' : ''}`} replace>
          {text('following', language)}{owner && <strong>{owner.following}</strong>}
        </NavLink>
      </nav>
    </header>
  )

  if (status === 'loading') return <section className="search-section follow-list">{heading}<CatalogSkeleton rows={6} /></section>

  if (status === 'error') {
    return (
      <section className="search-section follow-list">
        {heading}
        <p className="empty">{text('failed', language)}</p>
        <div><button className="chip" type="button" onClick={() => void load()}>{t('retry')}</button></div>
      </section>
    )
  }

  return (
    <section className="search-section follow-list">
      {heading}
      {users.length === 0 ? (
        <p className="empty">{side === 'followers' ? t('profileNoFollowers') : t('profileNoFollowing')}</p>
      ) : (
        <div className="entity-grid user-results">
          {users.map((person) => {
            const isMe = viewerId === String(person.id)
            return (
              <div key={person.id} className="entity-card glass user-result follow-card">
                <Link className="follow-card-link" to={`/u/${person.id}`}>
                  <span className="user-result-avatar">
                    {person.avatarUrl
                      ? <img src={resolveCoverSrc(person.avatarUrl)} alt="" loading="lazy" referrerPolicy="no-referrer" />
                      : <span aria-hidden="true">{(person.username ?? '?').trim().charAt(0).toUpperCase()}</span>}
                  </span>
                  <strong>{person.username}</strong>
                  <small>{person.followers} {t('followers')}</small>
                </Link>
                {isMe ? (
                  <span className="follow-card-you">{text('you', language)}</span>
                ) : viewerId && (
                  <button
                    className={`chip ${person.isFollowing ? '' : 'on'}`}
                    type="button"
                    disabled={busy === person.id}
                    onClick={() => void toggleFollow(person)}
                  >
                    {person.isFollowing ? t('unfollow') : t('follow')}
                  </button>
                )}
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}
