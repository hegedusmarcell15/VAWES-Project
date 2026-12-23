import { useEffect } from 'react'
import { useAuth } from '../AuthContext.jsx'
import { useText } from '../text.js'
import { toast } from '../toast.js'
import { clearUndo, undoLast } from '../undo.js'

const TEXT = {
  undone: { hu: 'Visszavonva', en: 'Undone', zh: '已撤销' },
  nothing: { hu: 'Nincs mit visszavonni', en: 'Nothing to undo', zh: '没有可撤销的操作' },
}

/** Ctrl+Z (Cmd+Z on a Mac) anywhere except inside a text field. */
export default function UndoKeys() {
  const { user } = useAuth()
  const say = useText(TEXT)

  useEffect(() => clearUndo, [user?.id])

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key.toLowerCase() !== 'z' || !(event.ctrlKey || event.metaKey) || event.shiftKey || event.altKey) return
      if (event.target.closest?.('input, textarea, select, [contenteditable]')) return
      event.preventDefault()
      if (undoLast()) toast(say('undone'), 'info')
      else toast(say('nothing'), 'info')
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [say])

  return null
}
