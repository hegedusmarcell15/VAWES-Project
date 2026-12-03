import { useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { resolveCoverSrc } from '../components/Cover.jsx'
import { norm } from '../catalogUtils.js'
import { useCatalog } from '../CatalogContext.jsx'
import CatalogSkeleton from '../components/CatalogSkeleton.jsx'
import SortPicker from '../components/SortPicker.jsx'
import { useLanguage } from '../LanguageContext.jsx'
import { useAuth } from '../AuthContext.jsx'
import { importPlaylistJson } from '../api/playlistIO.js'

export default function Library() {
  const { catalog, status, createPlaylist, updatePlaylist, playlistError } = useCatalog()
  const { user } = useAuth()
  const { t, playlistName } = useLanguage()
  const [filter, setFilter] = useState('all')
  const [sort, setSort] = useState('recent')
  const [q, setQ] = useState('')
  const [creating, setCreating] = useState(false)
  const [newName, setNewName] = useState('')
  const [actionMessage, setActionMessage] = useState('')
  const [importing, setImporting] = useState(false)
  const fileInputRef = useRef(null)

  const handleCreatePlaylist = async (event) => {
    event.preventDefault()
    const name = newName.trim()
    if (!name) return
    try {
      await createPlaylist(name)
      setNewName('')
      setCreating(false)
      setFilter('mine')
      setActionMessage(t('playlistCreated'))
    } catch (error) {
      setActionMessage(error.message)
    }
  }

  const handleImport = async (event) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setImporting(true)
    setActionMessage('')
    try {
      const text = await file.text()
      const result = await importPlaylistJson(text, catalog.songs, { createPlaylist, updatePlaylist })
      setFilter('mine')
      if (result.unmatched.length > 0) {
        setActionMessage(t('importDonePartial', result.matched, result.total, result.unmatched.length))
      } else {
        setActionMessage(t('importDone', result.matched))
      }
    } catch (error) {
      setActionMessage(error.message || t('importFailed'))
    } finally {
      setImporting(false)
    }
  }

  const list = useMemo(() => catalog.playlists
    .filter((p) => (filter === 'all' || p.type === filter) && norm(p.name).includes(norm(q.trim())))
    .sort((a, b) =>
      sort === 'name' ? a.name.localeCompare(b.name, 'hu')
      : sort === 'length' ? b.minutes - a.minutes
      : a.recent - b.recent), [catalog.playlists, filter, q, sort])

  if (status === 'loading') return <CatalogSkeleton rows={6} />

  return (
    <>
      <div className="page-head">
        <h1>{t('library')}</h1>
        <div className="library-heading-actions">
          <p className="meta">{t('libraryCount', list.length)}</p>
          {user ? (
            <>
              <button type="button" className="chip on" onClick={() => setCreating((value) => !value)}>{t('createPlaylist')}</button>
              <button type="button" className="chip" disabled={importing} onClick={() => fileInputRef.current?.click()}>{importing ? t('importing') : t('importPlaylist')}</button>
              <input ref={fileInputRef} type="file" accept=".json,application/json" style={{ display: 'none' }} onChange={handleImport} />
            </>
          ) : <Link className="chip" to="/login">{t('authLogin')}</Link>}
        </div>
      </div>

      {creating && (
        <form className="playlist-create-form" onSubmit={handleCreatePlaylist}>
          <label className="playlist-create-field">
            <span>{t('newPlaylist')}</span>
            <input className="field" value={newName} maxLength={150} onChange={(event) => setNewName(event.target.value)} required autoFocus />
          </label>
          <button className="chip on" type="submit">{t('save')}</button>
          <button className="chip" type="button" onClick={() => setCreating(false)}>{t('cancel')}</button>
        </form>
      )}
      {(actionMessage || playlistError) && <p className="inline-notice" role="status">{actionMessage || playlistError}</p>}

      <div className="tools">
        {[[ 'all', t('all') ], ['mine', t('mine')], ['vawes', t('vawesMix')]].map(([key, label]) => (
          <button key={key} className={`chip ${filter === key ? 'on' : ''}`} onClick={() => setFilter(key)}>{label}</button>
        ))}
        <SortPicker
          value={sort}
          onChange={setSort}
          options={[['recent', t('recent')], ['name', t('byName')], ['length', t('byLength')]]}
          label={t('recent')}
        />
        <input className="field" type="search" value={q} onChange={(e) => setQ(e.target.value)}
               placeholder={t('librarySearch')} aria-label={t('librarySearch')} />
      </div>

      <section className="grid">
        {list.map((p) => (
          <Link key={p.id} className="card" to={`/lista/${p.id}`}>
            <div className="art" style={{ '--c': `var(--${p.color})` }}>
              {p.cover_url && <img src={resolveCoverSrc(p.cover_url)} alt="" loading="lazy" decoding="async" />}
            </div>
            <h3>{playlistName(p.id)}</h3>
            <p className="muted">{t('tracks', p.tracks, p.minutes)}</p>
          </Link>
        ))}
      </section>
      {list.length === 0 && <p className="empty">{t('noLibrary')}</p>}
    </>
  )
}
