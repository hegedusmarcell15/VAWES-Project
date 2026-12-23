import { useState } from 'react'
import { useCatalog } from '../CatalogContext.jsx'
import Icon from '../components/Icon.jsx'
import { useText } from '../text.js'
import { toast } from '../toast.js'
import { pushUndo, undoEntry } from '../undo.js'
import { TEXT } from './text.js'
import { usePlayVersion } from './useVersions.js'

/** The saved remixes: play, rename, delete. */
export default function MyVersions({ versions, changeVersions }) {
  const say = useText(TEXT)
  const { catalog } = useCatalog()
  const playVersion = usePlayVersion()
  const [editing, setEditing] = useState(null) // { id, name }

  const rename = (event) => {
    event.preventDefault()
    if (!editing.name.trim()) return
    changeVersions((list) => list.map((item) => (item.id === editing.id ? { ...item, name: editing.name } : item)))
    setEditing(null)
  }

  const remove = (version) => {
    const at = versions.indexOf(version)
    changeVersions((list) => list.filter((item) => item.id !== version.id))
    const entry = pushUndo({ undo: () => changeVersions((list) => [...list.slice(0, at), version, ...list.slice(at)]) })
    toast(say('removed'), 'info', { label: say('undo'), run: () => undoEntry(entry) })
  }

  return (
    <>
      <h3>{say('mine')}</h3>
      <ul className="rx-versions">
        {versions.map((version) => {
          const song = catalog.songs.find((item) => String(item.id) === version.songId)
          if (editing?.id === version.id) {
            return (
              <li key={version.id}>
                <form className="pop-form" onSubmit={rename}>
                  <input className="pop-input" autoFocus maxLength={60} value={editing.name} aria-label={say('name')} onChange={(event) => setEditing({ ...editing, name: event.target.value })} />
                  <button type="submit" className="pop-button is-main" disabled={!editing.name.trim()}>{say('saveShort')}</button>
                </form>
              </li>
            )
          }
          return (
            <li key={version.id}>
              <button type="button" className="rx-play" disabled={!song} aria-label={say('play', version.name)} onClick={() => playVersion(song, version.remix)}>
                <Icon name="play" size={16} />
                <span><strong>{version.name}</strong><small>{song ? `${song.title} · ${song.artist}` : say('gone')}</small></span>
              </button>
              <button type="button" className="pop-icon" aria-label={say('rename', version.name)} onClick={() => setEditing({ id: version.id, name: version.name })}><Icon name="edit" size={16} /></button>
              <button type="button" className="pop-icon" aria-label={say('remove', version.name)} onClick={() => remove(version)}><Icon name="trash" size={16} /></button>
            </li>
          )
        })}
      </ul>
    </>
  )
}
