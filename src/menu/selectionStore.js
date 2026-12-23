import { useSyncExternalStore } from 'react'

// The selected songs live outside React, so selecting never redraws a page with thousands of rows.
// `list` is the element the rows are in: a selection belongs to one list.
const EMPTY = { ids: [], anchor: null, list: null }
let selection = EMPTY
const listeners = new Set()

export const getSelection = () => selection
export function setSelection(next) {
  selection = next.ids.length ? next : EMPTY
  listeners.forEach((listener) => listener())
}
export const clearSelection = () => { if (selection !== EMPTY) setSelection(EMPTY) }

const subscribe = (listener) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
export const useSelection = () => useSyncExternalStore(subscribe, getSelection)

/** The list a song element is in. */
export const listOf = (row) => row.closest('tbody, ol, ul') ?? row.parentElement
export const rowsIn = (list) => [...(list?.querySelectorAll('[data-song-id]') ?? [])]
/** The song ids of a list, in the order on screen. */
export const idsIn = (list) => [...new Set(rowsIn(list).map((row) => row.dataset.songId))]

/** True when this row is one of the selected ones. */
export const isSelected = (row) => Boolean(row)
  && selection.ids.includes(row.dataset.songId) && Boolean(selection.list?.contains(row))

/**
 * Opens the menu. target: { kind: 'song', songs, row } or { kind: 'album'|'artist'|'playlist', id }.
 * at: { x, y, element, button, keyboard }. onClose is optional.
 */
export const openMenu = (target, at, onClose) =>
  window.dispatchEvent(new CustomEvent('vawes-open-menu', { detail: { target, at, onClose } }))
