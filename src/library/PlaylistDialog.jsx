import { useEffect, useRef, useState } from 'react'
import Icon from '../components/Icon.jsx'
import { useLanguage } from '../LanguageContext.jsx'

/**
 * The small window for a new playlist, renaming one, or deleting one.
 * mode: 'create', 'rename' or 'delete'. `onSubmit(name)` does the work and may fail.
 */
export default function PlaylistDialog({ mode, playlist, onSubmit, onImport, onClose }) {
  const { t } = useLanguage()
  const dialogRef = useRef(null)
  const [name, setName] = useState(playlist?.name ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const title = { create: t('createPlaylist'), rename: t('rename'), delete: t('deletePlaylist') }[mode]
  const button = { create: t('libCreate'), rename: t('save'), delete: t('libDelete') }[mode]

  useEffect(() => {
    dialogRef.current.showModal()
  }, [])

  const run = async (work) => {
    setBusy(true)
    setError('')
    try {
      await work()
      onClose()
    } catch (problem) {
      setError(problem.message || t('importFailed'))
      setBusy(false)
    }
  }

  const submit = (event) => {
    event.preventDefault()
    if (mode !== 'delete' && !name.trim()) {
      setError(t('playlistNameRequired'))
      return
    }
    void run(() => onSubmit(name.trim()))
  }

  const importFile = (event) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (file) void run(() => onImport(file))
  }

  return (
    <dialog
      ref={dialogRef}
      className="lib-dialog"
      aria-labelledby="lib-dialog-title"
      onClose={onClose}
      onMouseDown={(event) => { if (event.target === dialogRef.current) onClose() }}
    >
      <form onSubmit={submit}>
        <h2 id="lib-dialog-title">{title}</h2>
        {mode === 'delete' ? <p>{t('libDeleteText', playlist.name)}</p> : (
          <label>
            <span>{t('libNameLabel')}</span>
            <input value={name} maxLength={150} autoFocus onFocus={(event) => event.target.select()} onChange={(event) => setName(event.target.value)} />
          </label>
        )}
        {error && <p className="lib-dialog-error" role="alert">{error}</p>}
        <div className="lib-dialog-actions">
          <button className="lib-button" type="button" onClick={onClose}>{t('cancel')}</button>
          <button className={`lib-button ${mode === 'delete' ? 'is-danger' : 'is-main'}`} type="submit" disabled={busy}>{button}</button>
        </div>
      </form>
      {mode === 'create' && (
        <label className="lib-import">
          <Icon name="upload" size={18} />
          <span><strong>{busy ? t('importing') : t('libImport')}</strong><small>{t('libImportHint')}</small></span>
          <input type="file" accept=".json,application/json" disabled={busy} onChange={importFile} />
        </label>
      )}
    </dialog>
  )
}
