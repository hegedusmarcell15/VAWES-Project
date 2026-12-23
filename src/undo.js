// Everything Ctrl+Z can take back, newest last. Each entry is { undo() }.
const LIMIT = 30
let entries = []

export function pushUndo(entry) {
  entries = [...entries, entry].slice(-LIMIT)
  return entry
}

/** Undoes one entry (the Undo button on a message). Returns false if it was already undone. */
export function undoEntry(entry) {
  if (!entries.includes(entry)) return false
  entries = entries.filter((item) => item !== entry)
  entry.undo()
  return true
}

/** Undoes the newest entry (Ctrl+Z). Returns false when there is nothing left. */
export function undoLast() {
  return entries.length > 0 && undoEntry(entries[entries.length - 1])
}

export function clearUndo() {
  entries = []
}
