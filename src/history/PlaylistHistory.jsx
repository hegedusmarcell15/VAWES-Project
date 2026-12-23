import { useCallback, useEffect, useMemo, useState } from 'react'
import { apiGet } from '../api/client.js'
import { useAuth } from '../AuthContext.jsx'
import { useCatalog } from '../CatalogContext.jsx'
import Icon from '../components/Icon.jsx'
import Modal from '../components/Modal.jsx'
import { useLanguage } from '../LanguageContext.jsx'
import { useText } from '../text.js'
import { toast } from '../toast.js'
import { describeChange, readTime, relativeTime } from './historyUtils.js'
import './history.css'

const songs = (count) => `${count} ${count === 1 ? 'song' : 'songs'}`

// `name` is empty for your own changes.
const TEXT = {
  title: { hu: 'A lista előzményei', en: 'Playlist history', zh: '歌单历史记录' },
  loading: { hu: 'Betöltés…', en: 'Loading…', zh: '加载中…' },
  empty: { hu: 'Itt fogod látni, ki és mikor változtatott a listán.', en: 'Changes to this playlist will show up here, with who made them and when.', zh: '这个歌单的每次更改都会显示在这里。' },
  failed: { hu: 'Az előzményeket most nem sikerült betölteni.', en: 'The history could not be loaded.', zh: '无法加载历史记录。' },
  retry: { hu: 'Újra', en: 'Try again', zh: '重试' },
  now: { hu: 'az imént', en: 'just now', zh: '刚刚' },
  someone: { hu: 'Egy törölt felhasználó', en: 'A deleted user', zh: '已注销的用户' },
  added: {
    hu: (name, added) => (name ? `${name} hozzáadott ${added} számot` : `Hozzáadtál ${added} számot`),
    en: (name, added) => `${name || 'You'} added ${songs(added)}`,
    zh: (name, added) => `${name || '你'}添加了 ${added} 首歌`,
  },
  removed: {
    hu: (name, added, removed) => (name ? `${name} eltávolított ${removed} számot` : `Eltávolítottál ${removed} számot`),
    en: (name, added, removed) => `${name || 'You'} removed ${songs(removed)}`,
    zh: (name, added, removed) => `${name || '你'}移除了 ${removed} 首歌`,
  },
  both: {
    hu: (name, added, removed) => (name ? `${name} hozzáadott ${added}, és eltávolított ${removed} számot` : `Hozzáadtál ${added}, és eltávolítottál ${removed} számot`),
    en: (name, added, removed) => `${name || 'You'} added ${songs(added)} and removed ${removed}`,
    zh: (name, added, removed) => `${name || '你'}添加了 ${added} 首、移除了 ${removed} 首歌`,
  },
  reordered: {
    hu: (name) => (name ? `${name} átrendezte a számokat` : 'Átrendezted a számokat'),
    en: (name) => `${name || 'You'} changed the order`,
    zh: (name) => `${name || '你'}调整了顺序`,
  },
  renamed: {
    hu: (name) => (name ? `${name} átnevezte a listát` : 'Átnevezted a listát'),
    en: (name) => `${name || 'You'} renamed the playlist`,
    zh: (name) => `${name || '你'}重命名了歌单`,
  },
  restored: {
    hu: (name) => (name ? `${name} visszaállított egy korábbi állapotot` : 'Visszaállítottál egy korábbi állapotot'),
    en: (name) => `${name || 'You'} went back to an earlier version`,
    zh: (name) => `${name || '你'}恢复到了之前的版本`,
  },
  showSongs: { hu: 'Mely számok?', en: 'Which songs?', zh: '查看歌曲' },
  addedList: { hu: 'Hozzáadva', en: 'Added', zh: '已添加' },
  removedList: { hu: 'Eltávolítva', en: 'Removed', zh: '已移除' },
  goneSong: { hu: 'Már nem elérhető szám', en: 'A song that is no longer available', zh: '已下架的歌曲' },
  restore: { hu: 'Vissza az ez előtti állapothoz', en: 'Go back to before this', zh: '恢复到此更改之前' },
  confirm: {
    hu: 'A lista számai és neve olyanok lesznek, mint e módosítás előtt. A későbbi módosítások is eltűnnek a listából, de az előzményekben megmaradnak.',
    en: 'The songs and the name will be as they were before this change. Later changes are taken back too, but they stay in the history.',
    zh: '歌曲和名称将恢复到此更改之前的样子。之后的更改也会撤回，但仍保留在历史记录中。',
  },
  // Only the owner can change the name.
  confirmSongs: {
    hu: 'A lista számai olyanok lesznek, mint e módosítás előtt; a neve nem változik. A későbbi módosítások is eltűnnek a listából, de az előzményekben megmaradnak.',
    en: 'The songs will be as they were before this change; the name stays the same. Later changes are taken back too, but they stay in the history.',
    zh: '歌曲将恢复到此更改之前的样子，名称保持不变。之后的更改也会撤回，但仍保留在历史记录中。',
  },
  confirmYes: { hu: 'Visszaállítás', en: 'Go back', zh: '恢复' },
  busy: { hu: 'Visszaállítás…', en: 'Going back…', zh: '正在恢复…' },
  reload: { hu: 'A lista visszaállítva. Frissítsd az oldalt, hogy lásd.', en: 'The playlist is back to how it was. Reload the page to see it.', zh: '歌单已恢复，请刷新页面查看。' },
}

/** Who changed the playlist, when and what, with a way back to any earlier state. */
export default function PlaylistHistory({ playlist, onClose }) {
  const { user } = useAuth()
  const { catalog, updatePlaylist } = useCatalog()
  const { language, t } = useLanguage()
  const say = useText(TEXT)
  const [changes, setChanges] = useState(null)
  const [failed, setFailed] = useState(false)
  const [asking, setAsking] = useState(null) // id of the change waiting for a yes
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const path = `playlists/${encodeURIComponent(playlist.id)}/history`
  const songsById = useMemo(() => new Map(catalog.songs.map((song) => [String(song.id), song])), [catalog.songs])

  const load = useCallback((signal) => {
    setFailed(false)
    setChanges(null)
    apiGet(path, { signal })
      .then((items) => setChanges(items ?? []))
      .catch(() => { if (!signal?.aborted) setFailed(true) })
  }, [path])

  useEffect(() => {
    const controller = new AbortController()
    load(controller.signal)
    return () => controller.abort()
  }, [load])

  const restore = async (change) => {
    setBusy(true)
    setError('')
    let restored
    try {
      restored = await apiGet(`${path}/${encodeURIComponent(change.id)}/restore`, { method: 'POST' })
    } catch (problem) {
      setError(problem.message)
      setBusy(false)
      return
    }
    try {
      // The server already has this state. This shows it on every page, with a message that can undo it.
      await updatePlaylist(playlist.id, { name: restored.name, song_ids: restored.song_ids })
    } catch {
      toast(say('reload'), 'info')
    }
    onClose()
  }

  const songList = (title, ids) => ids.length > 0 && (
    <>
      <h3>{title}</h3>
      <ul>
        {ids.map((id) => {
          const song = songsById.get(String(id))
          return <li key={id}>{song ? <>{song.title} <small>{song.artist}</small></> : <small>{say('goneSong')}</small>}</li>
        })}
      </ul>
    </>
  )

  return (
    <Modal title={say('title')} onClose={onClose} className="history-modal">
      {failed && (
        <div className="history-state" role="alert">
          <p>{say('failed')}</p>
          <button className="modal-button" type="button" onClick={() => load()}>{say('retry')}</button>
        </div>
      )}
      {!failed && !changes && <p className="history-state" role="status">{say('loading')}</p>}
      {changes?.length === 0 && <p className="history-state">{say('empty')}</p>}
      {changes?.length > 0 && (
        <ol className="history-list">
          {changes.map((change) => {
            const { key, added, removed } = describeChange(change)
            const name = String(change.userId) === String(user?.id) ? '' : change.username || say('someone')
            const time = readTime(change.createdAt)
            return (
              <li key={change.id}>
                <p className="history-what">{say(key, name, added.length, removed.length)}</p>
                {change.oldName && change.newName && change.oldName !== change.newName && (
                  <p className="history-names">{change.oldName} <Icon name="arrowRight" size={14} /> {change.newName}</p>
                )}
                <time dateTime={change.createdAt} title={Number.isNaN(time) ? undefined : new Date(time).toLocaleString(language)}>
                  {relativeTime(change.createdAt, language, say('now'))}
                </time>
                {(added.length > 0 || removed.length > 0) && (
                  <details>
                    <summary>{say('showSongs')}<Icon name="chevron" size={16} /></summary>
                    {songList(say('addedList'), added)}
                    {songList(say('removedList'), removed)}
                  </details>
                )}
                {change.canRestore && asking !== change.id && (
                  <button className="history-restore" type="button" disabled={busy} onClick={() => { setAsking(change.id); setError('') }}>{say('restore')}</button>
                )}
                {asking === change.id && (
                  <div className="history-confirm">
                    <p>{say(playlist.is_owner === false ? 'confirmSongs' : 'confirm')}</p>
                    {error && <p className="history-error" role="alert">{error}</p>}
                    <div>
                      <button className="modal-button" type="button" disabled={busy} onClick={() => setAsking(null)}>{t('cancel')}</button>
                      <button className="modal-button is-main" type="button" autoFocus disabled={busy} onClick={() => restore(change)}>{busy ? say('busy') : say('confirmYes')}</button>
                    </div>
                  </div>
                )}
              </li>
            )
          })}
        </ol>
      )}
    </Modal>
  )
}
