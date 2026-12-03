import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useParams, useLocation } from 'react-router-dom'
import { apiGet } from '../api/client.js'
import { useCatalog } from '../CatalogContext.jsx'
import { useAuth } from '../AuthContext.jsx'
import { useLanguage } from '../LanguageContext.jsx'
import CatalogSkeleton from '../components/CatalogSkeleton.jsx'
import { resolveCoverSrc } from '../components/Cover.jsx'
import Icon from '../components/Icon.jsx'

export default function FollowListPage() {
  const { id } = useParams()
  const { pathname } = useLocation()
  const { t } = useLanguage()
  const { user } = useAuth()
  const { catalog } = useCatalog()
  const [status, setStatus] = useState('loading')
  const [users, setUsers] = useState([])
  const isFollowers = pathname.includes('/followers')
  const viewerId = user ? String(user.id) : null

  const title = isFollowers ? t('followers') : t('following')
  const emptyLabel = isFollowers ? t('profileNoFollowers') : t('profileNoFollowing')

  const load = useCallback(async () => {
    setStatus('loading')
    try {
      const result = await apiGet(
        `profiles/${encodeURIComponent(id)}/${isFollowers ? 'followers' : 'following'}`,
      )
      const items = Array.isArray(result) ? result : (result?.items ?? [])
      setUsers(items)
      setStatus('ready')
    } catch (error) {
      setStatus('error')
    }
  }, [id, isFollowers])

  useEffect(() => {
    void load()
  }, [load])

  // Whether the viewer follows each listed user, for follow/unfollow buttons.
  const followedByViewer = useMemo(() => {
    if (!viewerId) return new Set()
    return new Set(users.filter((u) => u.isFollowing).map((u) => String(u.Id)))
  }, [users, viewerId])

  const toggleFollow = async (targetUserId, currentlyFollowing) => {
    try {
      const result = await apiGet(
        `profiles/${encodeURIComponent(String(targetUserId))}/follow`,
        { method: currentlyFollowing ? 'DELETE' : 'POST' },
      )
      setUsers((current) =>
        current.map((u) => {
          if (String(u.Id) !== String(targetUserId)) return u
          return { ...u, isFollowing: result.followed, followers: result.followers }
        }))
    } catch {
      // Ignore transient follow errors.
    }
  }

  if (status === 'loading') return <CatalogSkeleton rows={6} />
  if (status === 'error' || users.length === 0) {
    return (
      <section className="profile-page">
        <h2>{title}</h2>
        <p className="empty">{emptyLabel}</p>
        <div><button className="chip" type="button" onClick={() => void load()}>{t('retry')}</button></div>
      </section>
    )
  }

  return (
    <section className="profile-page">
      <h2>{title}</h2>
      <div className="grid">
        {users.map((u) => {
          const isMe = viewerId && String(u.Id) === viewerId
          const avatarSrc = u.AvatarUrl ? resolveCoverSrc(u.AvatarUrl) : null
          const initial = (u.Username ?? '?').trim().charAt(0).toUpperCase() || '?'
          return (
            <div key={u.Id} className="card">
              <Link to={`/u/${u.Id}`}>
                <div className="art">
                  {avatarSrc ? <img src={avatarSrc} alt="" loading="lazy" /> : <span className="pf-initial" aria-hidden="true">{initial}</span>}
                </div>
                <h3>{u.Username}</h3>
                <p className="muted">{u.Followers} {t('followers')}</p>
              </Link>
              {!isMe && (
                <button
                  className={`chip ${followedByViewer.has(String(u.Id)) ? 'on' : ''}`}
                  type="button"
                  onClick={() => toggleFollow(u.Id, followedByViewer.has(String(u.Id)))}
                >
                  {followedByViewer.has(String(u.Id)) ? t('unfollow') : t('follow')}
                </button>
              )}
            </div>
          )
        })}
      </div>
    </section>
  )
}
