import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { apiGet } from '../api/client.js'
import { useAuth } from '../AuthContext.jsx'
import { useLanguage } from '../LanguageContext.jsx'
import Cover, { resolveCoverSrc } from '../components/Cover.jsx'
import Icon from '../components/Icon.jsx'
import CatalogSkeleton from '../components/CatalogSkeleton.jsx'

export default function ProfilePage() {
  const { id } = useParams()
  const { user } = useAuth()
  const { t } = useLanguage()
  const [profile, setProfile] = useState(null)
  const [status, setStatus] = useState('loading')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const [editing, setEditing] = useState(false)
  const [bioDraft, setBioDraft] = useState('')

  const load = async () => {
    setStatus('loading')
    try {
      const data = await apiGet(`profiles/${encodeURIComponent(id)}`)
      setProfile(data)
      setStatus('ready')
    } catch (err) {
      setError(err.message)
      setStatus('error')
    }
  }

  useEffect(() => { void load() }, [id]) // eslint-disable-line react-hooks/exhaustive-deps

  const toggleFollow = async () => {
    if (!profile || busy) return
    setBusy(true)
    try {
      const result = await apiGet(`profiles/${encodeURIComponent(profile.id)}/follow`, { method: profile.isFollowing ? 'DELETE' : 'POST' })
      setProfile((current) => current ? { ...current, isFollowing: result.followed, followers: result.followers } : current)
    } catch (err) { setError(err.message) } finally { setBusy(false) }
  }

  const saveBio = async () => {
    try {
      await apiGet('profiles/me', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ bio: bioDraft }) })
      setEditing(false)
      await load()
    } catch (err) { setError(err.message) }
  }

  const uploadImage = async (kind, file) => {
    if (!file) return
    const form = new FormData()
    form.append('file', file)
    try {
      await apiGet(`profiles/me/${kind}`, { method: 'POST', body: form })
      await load()
    } catch (err) { setError(err.message) }
  }

  const clearImage = async (kind) => {
    const field = kind === 'avatar' ? 'clearAvatar' : 'clearCover'
    try {
      await apiGet('profiles/me', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ [field]: true }) })
      await load()
    } catch (err) { setError(err.message) }
  }

  if (status === 'loading') return <CatalogSkeleton rows={4} />
  if (status === 'error' || !profile) return <p className="empty" role="alert">{error || t('catalogEmpty')}</p>

  const isSelf = Boolean(profile.isSelf || (user && String(user.id) === String(profile.id)))
  const avatarSrc = profile.avatarUrl ? resolveCoverSrc(profile.avatarUrl) : null
  const bannerSrc = profile.coverUrl ? resolveCoverSrc(profile.coverUrl) : null

  return (
    <section className="profile-page">
      <header className="profile-banner">
        {bannerSrc && <img src={bannerSrc} alt="" />}
        {isSelf && (
          <label className="profile-banner-edit chip">
            <Icon name="upload" size={14} />{t('profileBanner')}
            <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; void uploadImage('banner', f) }} />
          </label>
        )}
      </header>

      <div className="profile-head">
        <span className="profile-avatar-large">
          {avatarSrc ? <img src={avatarSrc} alt="" /> : <Icon name="user" size={32} />}
        </span>
        {isSelf && (
          <label className="profile-avatar-edit chip">
            <Icon name="upload" size={14} />{t('changePhoto')}
            <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; void uploadImage('avatar', f) }} />
          </label>
        )}
        <div className="profile-identity">
          <h1>{profile.username}</h1>
          <div className="profile-stats">
            <span><strong>{profile.followers}</strong> {t('followers')}</span>
            <span><strong>{profile.following}</strong> {t('following')}</span>
            <span><strong>{profile.publicPlaylists}</strong> {t('publicPlaylists')}</span>
          </div>
        </div>
        <div className="profile-actions">
          {!isSelf && user && (
            <button className={`chip ${profile.isFollowing ? '' : 'on'}`} type="button" disabled={busy} onClick={toggleFollow}>
              {profile.isFollowing ? t('unfollow') : t('follow')}
            </button>
          )}
        </div>
      </div>

      {profile.bio || isSelf ? (
        <div className="profile-bio">
          {editing ? (
            <div className="profile-bio-edit">
              <textarea value={bioDraft} maxLength={500} onChange={(e) => setBioDraft(e.target.value)} placeholder={t('profileBio')} />
              <div className="profile-bio-actions">
                <button className="chip on" type="button" onClick={saveBio}>{t('save')}</button>
                <button className="chip" type="button" onClick={() => setEditing(false)}>{t('cancel')}</button>
              </div>
            </div>
          ) : (
            <p>{profile.bio || <span className="muted">{t('profileBioEmpty')}</span>}</p>
          )}
          {isSelf && !editing && (
            <button className="text-button" type="button" onClick={() => { setBioDraft(profile.bio ?? ''); setEditing(true) }}>{t('profileEditBio')}</button>
          )}
        </div>
      ) : null}

      {isSelf && (profile.avatarUrl || profile.coverUrl) && (
        <div className="profile-photo-controls">
          {profile.avatarUrl && <button className="text-button" type="button" onClick={() => clearImage('avatar')}>{t('removePhoto')}</button>}
          {profile.coverUrl && <button className="text-button" type="button" onClick={() => clearImage('banner')}>{t('profileRemoveBanner')}</button>}
        </div>
      )}

      <section className="profile-section">
        <h2>{t('publicPlaylists')}</h2>
        {profile.playlists?.length ? (
          <div className="grid">
            {profile.playlists.map((p) => (
              <Link key={p.id} className="card" to={`/lista/${p.id}`}>
                <div className="art" style={{ '--c': `var(--${p.color || 'violet'})` }}>
                  {p.cover_url && <img src={resolveCoverSrc(p.cover_url)} alt="" loading="lazy" />}
                </div>
                <h3>{p.name}</h3>
                <p className="muted">{t('tracks', p.tracks, p.minutes)}</p>
              </Link>
            ))}
          </div>
        ) : <p className="empty">{t('profileNoPublicPlaylists')}</p>}
      </section>

      {error && <p className="inline-notice" role="alert">{error}</p>}
    </section>
  )
}
