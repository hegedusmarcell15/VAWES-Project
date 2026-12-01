import { useCallback, useEffect, useState } from 'react'
import { apiGet } from '../api/client.js'
import { resolveCoverSrc } from './Cover.jsx'
import Icon from './Icon.jsx'

export default function CollaboratorsPanel({ playlistId, t }) {
  const [collaborators, setCollaborators] = useState([])
  const [loading, setLoading] = useState(false)
  const [username, setUsername] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const items = await apiGet(`playlists/${encodeURIComponent(playlistId)}/collaborators`)
      setCollaborators(items ?? [])
    } catch {
      // Owner-only; ignore if it fails.
    } finally {
      setLoading(false)
    }
  }, [playlistId])

  useEffect(() => { void load() }, [load])

  const add = async (event) => {
    event.preventDefault()
    const name = username.trim()
    if (!name) return
    setBusy(true)
    setNotice('')
    try {
      const items = await apiGet(`playlists/${encodeURIComponent(playlistId)}/collaborators`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: name }),
      })
      setCollaborators(items ?? [])
      setUsername('')
      setNotice(t('collabAdded'))
    } catch (error) {
      setNotice(error.message || t('collabAddFailed'))
    } finally {
      setBusy(false)
    }
  }

  const remove = async (userId) => {
    setBusy(true)
    setNotice('')
    try {
      await apiGet(`playlists/${encodeURIComponent(playlistId)}/collaborators/${encodeURIComponent(userId)}`, { method: 'DELETE' })
      setCollaborators((current) => current.filter((c) => String(c.userId ?? c.UserId) !== String(userId)))
      setNotice(t('collabRemoved'))
    } catch (error) {
      setNotice(error.message || t('collabRemoveFailed'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="collaborators-panel">
      <h4 className="collaborators-head"><Icon name="users" size={14} />{t('collaborators')}</h4>
      <p className="edit-hint">{t('collaboratorsHint')}</p>

      <form className="collaborator-add" onSubmit={add}>
        <input
          className="field"
          value={username}
          placeholder={t('collabUsernamePlaceholder')}
          aria-label={t('collabUsernamePlaceholder')}
          onChange={(event) => setUsername(event.target.value)}
        />
        <button className="chip on" type="submit" disabled={busy || !username.trim()}>{t('collabAdd')}</button>
      </form>

      {notice && <p className="inline-notice" role="status">{notice}</p>}

      {loading ? (
        <p className="muted">…</p>
      ) : collaborators.length === 0 ? (
        <p className="muted collaborator-empty">{t('collabNone')}</p>
      ) : (
        <ul className="collaborator-list">
          {collaborators.map((c) => {
            const id = c.userId ?? c.UserId
            const name = c.username ?? c.Username
            const avatar = c.avatarUrl ?? c.AvatarUrl
            return (
              <li key={id} className="collaborator-row">
                <span className="collaborator-avatar">{avatar ? <img src={resolveCoverSrc(avatar)} alt="" /> : name?.charAt(0).toUpperCase()}</span>
                <span className="collaborator-name">{name}</span>
                <button className="icon-action" type="button" aria-label={`${t('collabRemove')}: ${name}`} disabled={busy} onClick={() => remove(id)}>
                  <Icon name="close" size={14} />
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
