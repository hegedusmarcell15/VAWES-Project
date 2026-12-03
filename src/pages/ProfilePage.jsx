import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { apiGet } from '../api/client.js'
import { clearProfileImage, imageProblem, saveBio, saveProfileStyle, shrinkImage, uploadProfileImage } from '../api/profile.js'
import { fetchRecentlyPlayed } from '../api/client.js'
import { resolveRecentSongs } from '../recentUtils.js'
import { useAuth } from '../AuthContext.jsx'
import { useCatalog } from '../CatalogContext.jsx'
import { useLanguage } from '../LanguageContext.jsx'
import { usePlayerActions, usePlayerState } from '../PlayerContext.jsx'
import Cover, { resolveCoverSrc } from '../components/Cover.jsx'
import Icon from '../components/Icon.jsx'
import OwnerTag from '../components/OwnerTag.jsx'
import AvatarGear from '../components/AvatarGear.jsx'
import { ORNATE_FRAMES } from '../avatarArt.js'
import ProfileCustomizer from '../components/ProfileCustomizer.jsx'
import ListeningNowCard from '../components/ListeningNowCard.jsx'

const FRIEND_TEXT = {
  friends: { hu: 'Barátok', en: 'Friends', zh: '好友' },
  following: { hu: 'Követed', en: 'Following', zh: '已关注' },
  followBack: { hu: 'Visszakövetés', en: 'Follow back', zh: '回关' },
  unfollowHint: { hu: 'Kattints a követés visszavonásához', en: 'Click to unfollow', zh: '点击取消关注' },
  followsYou: { hu: 'Követ téged', en: 'Follows you', zh: '关注了你' },
}
const friendText = (key, language) => FRIEND_TEXT[key]?.[language] ?? FRIEND_TEXT[key].en
import { DEFAULT_STYLE, normalizeStyle, styleEquals, uiText } from '../profileStyle.js'
import CatalogSkeleton from '../components/CatalogSkeleton.jsx'
import { toast } from '../toast.js'

const BIO_LIMIT = 500
const IMAGE_ACCEPT = 'image/png,image/jpeg,image/webp,image/gif'

// An <img> that quietly falls back to `fallback` if the file can't be loaded.
function SafeImage({ src, fallback = null }) {
  const [failed, setFailed] = useState(false)
  useEffect(() => { setFailed(false) }, [src])
  if (!src || failed) return fallback
  return <img src={src} alt="" referrerPolicy="no-referrer" onError={() => setFailed(true)} />
}

export default function ProfilePage() {
  const { id } = useParams()
  const { user, refreshUser } = useAuth()
  const { t, language } = useLanguage()
  const { catalog } = useCatalog()
  const { current } = usePlayerState()
  const { play } = usePlayerActions()
  const [profile, setProfile] = useState(null)
  const [status, setStatus] = useState('loading')
  const [loadError, setLoadError] = useState(null)
  const [notice, setNotice] = useState('')
  const [followBusy, setFollowBusy] = useState(false)
  const [uploading, setUploading] = useState('') // '' | 'avatar' | 'banner'
  const [recentTracks, setRecentTracks] = useState([])
  const [recentStatus, setRecentStatus] = useState('idle')

  const [editingBio, setEditingBio] = useState(false)
  const [bioDraft, setBioDraft] = useState('')
  const [savingBio, setSavingBio] = useState(false)
  const [styleDraft, setStyleDraft] = useState(null) // non-null while the customizer is open
  const [savingStyle, setSavingStyle] = useState(false)

  // Loads the profile. Aborts if the user navigates to another profile first,
  // so a slow response can never overwrite the page you're looking at now.
  const load = useCallback(async (signal) => {
    setStatus('loading')
    setLoadError(null)
    try {
      const data = await apiGet(`profiles/${encodeURIComponent(id)}`, { signal })
      setProfile(data)
      setStatus('ready')
    } catch (error) {
      if (signal?.aborted) return
      setLoadError({ notFound: error.status === 404, message: error.message })
      setStatus('error')
    }
  }, [id])

  useEffect(() => {
    const controller = new AbortController()
    setEditingBio(false)
    setStyleDraft(null)
    setNotice('')
    void load(controller.signal)
    return () => controller.abort()
  }, [load])

  // Fetch this profile's recently-played tracks (from the backend history).
  useEffect(() => {
    if (!profile) return
    let active = true
    setRecentStatus('loading')
    fetchRecentlyPlayed(profile.id, { page: 1, pageSize: 40 })
      .then((result) => {
        if (!active) return
        setRecentTracks(result.items ?? [])
        setRecentStatus('ready')
      })
      .catch(() => {
        if (!active) return
        setRecentStatus('error')
      })
    return () => { active = false }
  }, [profile])

  const recentSongs = resolveRecentSongs(recentTracks, catalog.songs, 6)
  if (status === 'loading') return <CatalogSkeleton rows={4} />
  if (status === 'error' || !profile) {
    return (
      <section className="profile-page">
        <p className="empty" role="alert">{loadError?.notFound ? t('userNotFound') : (loadError?.message || t('catalogEmpty'))}</p>
        <div><button className="chip" type="button" onClick={() => load()}>{t('retry')}</button></div>
      </section>
    )
  }

  const isSelf = Boolean(profile.isSelf || (user && String(user.id) === String(profile.id)))
  const avatarSrc = profile.avatarUrl ? resolveCoverSrc(profile.avatarUrl) : null
  const bannerSrc = profile.coverUrl ? resolveCoverSrc(profile.coverUrl) : null
  const initial = (profile.username ?? '?').trim().charAt(0).toUpperCase() || '?'
  const savedStyle = normalizeStyle(profile.style, profile.isOwner)
  const style = styleDraft ?? savedStyle
  const showOwnerTag = Boolean(profile.isOwner && style.showOwnerTag)
  // Illustrated frames are round artwork, so they always sit on a circular avatar.
  const ornateFrame = ORNATE_FRAMES.has(style.avatarFrame)
  const avatarShape = ornateFrame ? 'circle' : style.avatarShape
  const ringFrame = ornateFrame ? 'none' : style.avatarFrame

  const openCustomizer = () => { setEditingBio(false); setStyleDraft(savedStyle) }
  const closeCustomizer = () => setStyleDraft(null)
  const changeStyle = (patch) => setStyleDraft((draft) => normalizeStyle({ ...(draft ?? savedStyle), ...patch }, profile.isOwner))
  const submitStyle = async () => {
    if (savingStyle || !styleDraft) return
    setSavingStyle(true)
    setNotice('')
    try {
      const updated = await saveProfileStyle(styleDraft)
      setProfile(updated)
      setStyleDraft(null)
      toast(uiText('saved', language))
    } catch (error) {
      setNotice(error.message)
    } finally {
      setSavingStyle(false)
    }
  }

  const toggleFollow = async () => {
    if (followBusy) return
    setFollowBusy(true)
    setNotice('')
    try {
      const result = await apiGet(`profiles/${encodeURIComponent(profile.id)}/follow`, { method: profile.isFollowing ? 'DELETE' : 'POST' })
      setProfile((current) => current ? {
        ...current,
        isFollowing: result.followed,
        isFriend: Boolean(result.followed && current.followsYou),
        followers: result.followers,
      } : current)
    } catch (error) {
      setNotice(error.message)
    } finally {
      setFollowBusy(false)
    }
  }

  const submitBio = async () => {
    if (savingBio) return
    setSavingBio(true)
    setNotice('')
    try {
      // The API answers with the updated profile, so there is no need to reload the page.
      const updated = await saveBio(bioDraft)
      setProfile(updated)
      setEditingBio(false)
      toast(t('profileSaved'))
    } catch (error) {
      setNotice(error.message)
    } finally {
      setSavingBio(false)
    }
  }

  const changeImage = async (kind, file) => {
    if (!file || uploading) return
    const problem = imageProblem(file)
    if (problem) { setNotice(t(problem)); return }
    setUploading(kind)
    setNotice('')
    try {
      const ready = kind === 'avatar' ? await shrinkImage(file) : file
      const result = await uploadProfileImage(kind, ready)
      const field = kind === 'avatar' ? 'avatarUrl' : 'coverUrl'
      setProfile((current) => current ? { ...current, [field]: result?.url ?? current[field] } : current)
      if (kind === 'avatar') void refreshUser() // keeps the sidebar / account menu in sync
      toast(t('photoUpdated'))
    } catch (error) {
      setNotice(error.message)
    } finally {
      setUploading('')
    }
  }

  const removeImage = async (kind) => {
    if (uploading) return
    setUploading(kind)
    setNotice('')
    try {
      const updated = await clearProfileImage(kind)
      setProfile(updated)
      if (kind === 'avatar') void refreshUser()
      toast(t('photoRemoved'))
    } catch (error) {
      setNotice(error.message)
    } finally {
      setUploading('')
    }
  }

  const onFile = (kind) => (event) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    void changeImage(kind, file)
  }

  const onBioKeyDown = (event) => {
    if (event.key === 'Escape') setEditingBio(false)
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) { event.preventDefault(); void submitBio() }
  }

  return (
    <section className="profile-page" data-accent={style.accent} data-backdrop={style.backdrop}>
      <header className={`profile-banner pf-bannered ${uploading === 'banner' ? 'is-busy' : ''}`} data-banner-frame={style.bannerFrame} data-banner-fx={style.bannerEffect}>
        <SafeImage src={bannerSrc} />
        {isSelf && (
          <div className="profile-banner-actions">
            <label className="chip">
              <Icon name="upload" size={14} />{uploading === 'banner' ? t('uploading') : t('profileBanner')}
              <input type="file" accept={IMAGE_ACCEPT} disabled={Boolean(uploading)} onChange={onFile('banner')} />
            </label>
            {profile.coverUrl && (
              <button className="chip" type="button" disabled={Boolean(uploading)} onClick={() => removeImage('banner')}>{t('profileRemoveBanner')}</button>
            )}
          </div>
        )}
      </header>

      <div className="profile-head">
        {isSelf ? (
          <div className="pf-avatar-wrap pf-ringed" data-frame={ringFrame} data-shape={avatarShape} data-gear={style.avatarGear}>
            <AvatarGear frame={style.avatarFrame} gear={style.avatarGear} layer="back" />
            <label className={`pf-avatar is-editable ${uploading === 'avatar' ? 'is-busy' : ''}`} title={t('changePhoto')}>
              <SafeImage src={avatarSrc} fallback={<span className="pf-initial" aria-hidden="true">{initial}</span>} />
              <span className="pf-avatar-label"><Icon name="upload" size={13} />{uploading === 'avatar' ? t('uploading') : t('changePhoto')}</span>
              <input type="file" accept={IMAGE_ACCEPT} aria-label={t('changePhoto')} disabled={Boolean(uploading)} onChange={onFile('avatar')} />
            </label>
            {profile.avatarUrl && (
              <button className="pf-avatar-remove" type="button" aria-label={t('removePhoto')} title={t('removePhoto')} disabled={Boolean(uploading)} onClick={() => removeImage('avatar')}>
                <Icon name="close" size={12} />
              </button>
            )}
            <AvatarGear frame={style.avatarFrame} gear={style.avatarGear} layer="front" />
          </div>
        ) : (
          <div className="pf-avatar-wrap pf-ringed" data-frame={ringFrame} data-shape={avatarShape} data-gear={style.avatarGear}>
            <AvatarGear frame={style.avatarFrame} gear={style.avatarGear} layer="back" />
            <span className="pf-avatar">
              <SafeImage src={avatarSrc} fallback={<span className="pf-initial" aria-hidden="true">{initial}</span>} />
            </span>
            <AvatarGear frame={style.avatarFrame} gear={style.avatarGear} layer="front" />
          </div>
        )}

        <div className="profile-identity">
          <p className="profile-eyebrow">{t('profile')}</p>
          <div className="pf-name-row">
            <h1 data-name-fx={style.nameEffect} data-text={profile.username} aria-label={profile.username} style={{ '--n': [...profile.username].length }}>
              {style.nameEffect === 'wave'
                ? [...profile.username].map((ch, i) => <span key={i} aria-hidden="true" style={{ '--i': i }}>{ch === ' ' ? '\u00a0' : ch}</span>)
                : profile.username}
            </h1>
            {showOwnerTag && <OwnerTag />}
            {!isSelf && profile.followsYou && !profile.isFriend && <span className="follows-you-tag">{friendText('followsYou', language)}</span>}
          </div>
          <div className="profile-stats">
            <Link to={`/u/${profile.id}/followers`} className="stat-link">
              <span><strong>{profile.followers}</strong> {t('followers')}</span>
            </Link>
            <Link to={`/u/${profile.id}/following`} className="stat-link">
              <span><strong>{profile.following}</strong> {t('following')}</span>
            </Link>
            <span><strong>{profile.publicPlaylists}</strong> {t('publicPlaylists')}</span>
          </div>
        </div>

        <div className="profile-actions">
          {isSelf && (
            <button className="chip profile-customize-btn" type="button" onClick={styleDraft ? closeCustomizer : openCustomizer}>
              <Icon name="sparkle" size={14} />{uiText('customize', language)}
            </button>
          )}
          {!isSelf && (user ? (
            <button
              className={`chip follow-btn ${profile.isFriend ? 'is-friend' : profile.isFollowing ? '' : 'on'}`}
              type="button"
              disabled={followBusy}
              onClick={toggleFollow}
              title={profile.isFollowing ? friendText('unfollowHint', language) : undefined}
            >
              {profile.isFriend
                ? <><Icon name="check" size={14} />{friendText('friends', language)}</>
                : profile.isFollowing
                  ? friendText('following', language)
                  : profile.followsYou ? friendText('followBack', language) : t('follow')}
            </button>
          ) : <Link className="chip on" to="/login">{t('follow')}</Link>)}
        </div>
      </div>

      <ListeningNowCard userId={profile.id} name={profile.username} isSelf={isSelf} />

      {(profile.bio || isSelf) && (
        <div className="profile-bio">
          {editingBio ? (
            <div className="profile-bio-edit">
              <textarea
                value={bioDraft}
                maxLength={BIO_LIMIT}
                autoFocus
                aria-label={t('profileBio')}
                placeholder={t('profileBioPlaceholder')}
                onChange={(event) => setBioDraft(event.target.value)}
                onKeyDown={onBioKeyDown}
              />
              <div className="profile-bio-actions">
                <button className="chip on" type="button" disabled={savingBio} onClick={submitBio}>{t('save')}</button>
                <button className="chip" type="button" disabled={savingBio} onClick={() => setEditingBio(false)}>{t('cancel')}</button>
                <span className="profile-bio-count" aria-live="off">{bioDraft.length}/{BIO_LIMIT}</span>
              </div>
            </div>
          ) : (
            <>
              <p className={profile.bio ? 'profile-bio-text' : 'muted'}>
                {profile.bio || (isSelf ? t('profileBioSelfEmpty') : t('profileBioEmpty'))}
              </p>
              {isSelf && (
                <button className="chip" type="button" onClick={() => { setBioDraft(profile.bio ?? ''); setEditingBio(true) }}>
                  <Icon name="edit" size={14} />{profile.bio ? t('profileEditBio') : t('profileAddBio')}
                </button>
              )}
            </>
          )}
        </div>
      )}

      {isSelf && styleDraft && (
        <ProfileCustomizer
          draft={styleDraft}
          isOwner={Boolean(profile.isOwner)}
          initial={initial}
          busy={savingStyle}
          dirty={!styleEquals(styleDraft, savedStyle)}
          onChange={changeStyle}
          onSave={submitStyle}
          onCancel={closeCustomizer}
          onReset={() => setStyleDraft(normalizeStyle(DEFAULT_STYLE, profile.isOwner))}
        />
      )}

      {notice && <p className="inline-notice" role="alert">{notice}</p>}

      <section className="profile-section">
        <h2>{t('publicPlaylists')}</h2>
        {profile.playlists?.length ? (
          <div className="grid">
            {profile.playlists.map((p) => (
              <Link key={p.id} className="card" to={`/lista/${p.id}`}>
                <div className="art" style={{ '--c': `var(--${p.color || 'violet'})` }}>
                  {p.cover_url && <img src={resolveCoverSrc(p.cover_url)} alt="" loading="lazy" referrerPolicy="no-referrer" />}
                </div>
                <h3>{p.name}</h3>
                <p className="muted">{t('tracks', p.tracks, p.minutes)}</p>
              </Link>
            ))}
          </div>
        ) : <p className="empty">{isSelf ? t('profileNoPublicPlaylistsSelf') : t('profileNoPublicPlaylists')}</p>}
      </section>

      {recentSongs.length > 0 && (
        <section className="profile-section">
          <h2>{t('recent')}</h2>
          <div className="recent-row">
            {recentSongs.map((song) => {
              const playlist = catalog.playlists.find((p) => String(p.id) === String(song.playlist))
              return (
                <button key={song.id} type="button" className={`recent-card ${current.id === song.id ? 'active' : ''}`} onClick={() => play(song, recentSongs)}>
                  <Cover color={playlist?.color ?? 'violet'} size="md" image={song.cover_url} />
                  <strong>{song.title}</strong>
                  <small>{song.artist}</small>
                </button>
              )
            })}
          </div>
        </section>
      )}
    </section>
  )
}
