import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { apiGet, emptyCatalog, loadCatalog, loadCatalogStamp } from './api/client.js'
import { useAuth } from './AuthContext.jsx'
import { songChange, undoSongChange } from './menu/playlistChanges.js'
import { toast } from './toast.js'
import { pushUndo, undoEntry } from './undo.js'

const CatalogContext = createContext(null)

// How often an open page looks for newly released music.
const NEW_MUSIC_CHECK_MS = 30_000

const TEXT = {
  undo: { hu: 'Visszavonás', en: 'Undo', zh: '撤销' },
  added: {
    hu: (count, name) => (count === 1 ? `Hozzáadva ehhez: ${name}` : `${count} szám hozzáadva ehhez: ${name}`),
    en: (count, name) => (count === 1 ? `Added to ${name}` : `${count} songs added to ${name}`),
    zh: (count, name) => (count === 1 ? `已添加到“${name}”` : `已将 ${count} 首歌曲添加到“${name}”`),
  },
  removed: {
    hu: (count, name) => (count === 1 ? `Eltávolítva innen: ${name}` : `${count} szám eltávolítva innen: ${name}`),
    en: (count, name) => (count === 1 ? `Removed from ${name}` : `${count} songs removed from ${name}`),
    zh: (count, name) => (count === 1 ? `已从“${name}”移除` : `已从“${name}”移除 ${count} 首歌曲`),
  },
  moved: { hu: 'Új sorrend mentve', en: 'New order saved', zh: '新顺序已保存' },
  renamed: { hu: (name) => `Új név: ${name}`, en: (name) => `Renamed to ${name}`, zh: (name) => `已重命名为“${name}”` },
  changed: { hu: (name) => `${name} módosítva`, en: (name) => `${name} updated`, zh: (name) => `“${name}”已更新` },
  tooLate: {
    hu: 'A lista azóta megváltozott, ezt már nem lehet visszavonni.',
    en: 'The playlist has changed since then, so this can no longer be undone.',
    zh: '播放列表已有新的更改，无法再撤销此操作。',
  },
}
// The language provider sits inside this one, so the language is read where it is saved.
const say = (key, ...values) => {
  const text = TEXT[key][localStorage.getItem('vawes-language') ?? 'hu'] ?? TEXT[key].en
  return typeof text === 'function' ? text(...values) : text
}

export function CatalogProvider({ children }) {
  const { user, status: authStatus } = useAuth()
  const userId = user?.id ?? null
  const [state, setState] = useState({
    catalog: emptyCatalog,
    status: 'loading',
    source: 'empty',
    error: null,
  })
  const [favorites, setFavorites] = useState([])
  const [favoriteError, setFavoriteError] = useState('')
  const [myPlaylists, setMyPlaylists] = useState([])
  const [playlistError, setPlaylistError] = useState('')
  // The newest values, for an undo that runs long after the change.
  const latest = useRef({ favorites: [], myPlaylists: [], playlists: [], songs: [] })
  const changeMyPlaylists = (change) => {
    latest.current.myPlaylists = change(latest.current.myPlaylists)
    setMyPlaylists(latest.current.myPlaylists)
  }
  const [playlistOverrides, setPlaylistOverrides] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('vawes-playlist-overrides') ?? '{}')
      return saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {}
    } catch {
      return {}
    }
  })

  useEffect(() => {
    const controller = new AbortController()
    loadCatalog(controller.signal).then((result) => {
      setState({ ...result, status: 'ready' })
    }).catch((error) => {
      if (!controller.signal.aborted) {
        setState({ catalog: emptyCatalog, status: 'ready', source: 'empty', error })
      }
    })
    return () => controller.abort()
  }, [])

  // New releases show up without a page refresh: a tiny request checks whether
  // songs or albums changed, and only then is the catalog reloaded in the background.
  const catalogReady = state.status === 'ready'
  useEffect(() => {
    if (!catalogReady) return undefined
    let stamp = null
    let busy = false
    let stopped = false
    const controller = new AbortController()
    const check = async () => {
      if (busy || stopped || document.visibilityState === 'hidden') return
      busy = true
      try {
        const next = await loadCatalogStamp(controller.signal)
        if (stamp !== null && next !== stamp) {
          const result = await loadCatalog(controller.signal)
          // A failed reload keeps the music already on screen and tries again next round.
          if (result.source !== 'api' || stopped) return
          setState((current) => ({ ...current, ...result, status: 'ready' }))
        }
        stamp = next
      } catch {
        // Offline or the server restarting: try again on the next round.
      } finally {
        busy = false
      }
    }
    void check()
    const timer = window.setInterval(check, NEW_MUSIC_CHECK_MS)
    const onVisible = () => { if (document.visibilityState === 'visible') void check() }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      stopped = true
      controller.abort()
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [catalogReady])

  useEffect(() => {
    let active = true
    if (authStatus !== 'ready') return () => { active = false }
    if (!userId) {
      setFavorites([])
      setFavoriteError('')
      return () => { active = false }
    }
    setFavorites([])
    setFavoriteError('')
    const loadFavorites = async () => {
      try {
        const songs = []
        let total = 0
        let page = 1
        do {
          const result = await apiGet(`favorites?page=${page}&pageSize=100`)
          if (!Array.isArray(result.items) || !Number.isFinite(result.total))
            throw new Error('The API returned an invalid favorites list.')
          songs.push(...result.items)
          total = result.total
          page += 1
        } while (songs.length < total)
        if (active) setFavorites(songs.map((song) => song.id))
      } catch (error) {
        if (active) setFavoriteError(error.message)
      }
    }
    loadFavorites()
    return () => { active = false }
  }, [authStatus, userId])

  useEffect(() => {
    let active = true
    if (authStatus !== 'ready') return () => { active = false }
    if (!userId) {
      changeMyPlaylists(() => [])
      setPlaylistError('')
      return () => { active = false }
    }
    changeMyPlaylists(() => [])
    setPlaylistError('')
    apiGet('playlists/mine').then((items) => {
      if (active) {
        changeMyPlaylists(() => items)
        setPlaylistError('')
      }
    }).catch((error) => {
      if (active) setPlaylistError(error.message)
    })
    return () => { active = false }
  }, [authStatus, userId])

  /** Saves likes without adding an undo step. Returns the ids that were saved. */
  const saveFavorites = async (songIds, liked) => {
    const saved = []
    let failed = null
    setFavoriteError('')
    // A few at a time, so liking a long list doesn't flood the server.
    for (let at = 0; at < songIds.length && !failed; at += 5) {
      await Promise.all(songIds.slice(at, at + 5).map((id) =>
        apiGet(`favorites/${encodeURIComponent(id)}`, { method: liked ? 'PUT' : 'DELETE' })
          .then(() => { saved.push(id) })
          .catch((error) => { failed = error })))
    }
    const changed = new Set(saved)
    setFavorites((current) => {
      const others = current.filter((id) => !changed.has(String(id)))
      return liked ? [...others, ...saved] : others
    })
    if (failed) setFavoriteError(failed.message)
    return saved
  }
  /** Likes or unlikes many songs as one undo step. Returns false if something could not be saved. */
  const setFavoriteSongs = async (songIds, liked) => {
    if (!user) return false
    const now = new Set(latest.current.favorites.map(String))
    const ids = [...new Set(songIds.map(String))].filter((id) => now.has(id) !== liked)
    const saved = await saveFavorites(ids, liked)
    if (saved.length) pushUndo({ undo: () => { void saveFavorites(saved, !liked) } })
    return saved.length === ids.length
  }
  const toggleFavorite = (songId) => {
    const isFavorite = latest.current.favorites.some((id) => String(id) === String(songId))
    return setFavoriteSongs([songId], !isFavorite)
  }

  const findPlaylist = (playlistId) =>
    latest.current.myPlaylists.find((playlist) => String(playlist.id) === String(playlistId))
    ?? latest.current.playlists.find((playlist) => String(playlist.id) === String(playlistId))

  /** The playlist as the server has it now: in a shared one somebody else may have changed it. */
  const loadPlaylist = async (playlistId) => {
    const local = findPlaylist(playlistId)
    if (!latest.current.myPlaylists.includes(local)) return local
    const saved = await apiGet(`playlists/${encodeURIComponent(playlistId)}`)
    return { ...local, name: saved.name, song_ids: saved.song_ids, is_public: saved.is_public }
  }

  /** Adds an undo step for a saved change, and shows it with an Undo button. */
  const rememberChange = (playlistId, before, changes) => {
    const beforeIds = before.song_ids ?? []
    const afterIds = changes.song_ids ?? beforeIds
    const { added, removed, moved } = songChange(beforeIds, afterIds)
    const songsChanged = added.length > 0 || removed.length > 0 || moved
    const renamed = changes.name != null && changes.name !== before.name
    if (!songsChanged && !renamed) return

    const undo = async () => {
      try {
        const now = await loadPlaylist(playlistId)
        if (!now) return
        const nowIds = (now.song_ids ?? []).map(String)
        const songIds = songsChanged ? undoSongChange(nowIds, beforeIds, afterIds) : nowIds
        if (!renamed && songIds.join() === nowIds.join()) {
          toast(say('tooLate'), 'info')
          return
        }
        await savePlaylist(playlistId, { name: renamed ? before.name : now.name, is_public: now.is_public, song_ids: songIds })
      } catch (error) {
        toast(error.message, 'error')
      }
    }
    const entry = pushUndo({ undo: () => { void undo() } })

    const name = changes.name ?? before.name
    const kinds = [added.length > 0, removed.length > 0, renamed].filter(Boolean).length
    const message = kinds > 1 ? say('changed', name)
      : renamed ? say('renamed', name)
        : added.length ? say('added', added.length, name)
          : removed.length ? say('removed', removed.length, name)
            : say('moved')
    toast(message, 'success', { label: say('undo'), run: () => undoEntry(entry) })
  }

  /** undo: false is for filling a playlist that was just made: no message and no undo step. */
  const updatePlaylist = async (playlistId, changes, { undo = true } = {}) => {
    const before = findPlaylist(playlistId)
    await savePlaylist(playlistId, changes)
    if (undo && before) rememberChange(playlistId, before, changes)
  }

  /** Saves a playlist without adding an undo step. */
  const savePlaylist = async (playlistId, changes) => {
    const personal = latest.current.myPlaylists.find((playlist) => String(playlist.id) === String(playlistId))
    if (personal && user) {
      const byId = new Map(latest.current.songs.map((song) => [String(song.id), song]))
      const next = { ...personal, ...changes }
      if (changes.song_ids) {
        const ids = changes.song_ids.map(String)
        const songs = ids.map((id) => byId.get(id)).filter(Boolean)
        next.song_ids = ids
        next.tracks = songs.length
        next.minutes = Math.round(songs.reduce((total, song) => total + song.duration_sec, 0) / 60)
      }
      try {
        setPlaylistError('')
        await apiGet(`playlists/${encodeURIComponent(playlistId)}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: next.name, songIds: next.song_ids ?? [], isPublic: next.is_public ?? false }),
        })
        changeMyPlaylists((current) => current.map((playlist) =>
          String(playlist.id) === String(playlistId) ? next : playlist))
      } catch (error) {
        setPlaylistError(error.message)
        throw error
      }
      return
    }

    setPlaylistOverrides((current) => {
      const key = String(playlistId)
      const previous = current[key] ?? {}
      const nextOverride = { ...previous, ...changes }
      if (changes.song_ids) {
        const byId = new Map(latest.current.songs.map((song) => [String(song.id), song]))
        const tracks = changes.song_ids.map((id) => byId.get(String(id))).filter(Boolean)
        nextOverride.tracks = tracks.length
        nextOverride.minutes = Math.round(tracks.reduce((total, song) => total + song.duration_sec, 0) / 60)
      }
      const next = { ...current, [key]: nextOverride }
      localStorage.setItem('vawes-playlist-overrides', JSON.stringify(next))
      return next
    })
  }

  const setPlaylistCover = async (playlistId, coverUrl) => {
    const key = String(playlistId)
    const previous = myPlaylists.find((playlist) => String(playlist.id) === key)
    const nextCover = coverUrl || null
    // Optimistic local update; persist via the dedicated cover endpoint.
    changeMyPlaylists((current) => current.map((playlist) =>
      String(playlist.id) === key ? { ...playlist, cover_url: nextCover } : playlist))
    try {
      setPlaylistError('')
      await apiGet(`playlists/${encodeURIComponent(playlistId)}/cover`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ coverUrl: nextCover ?? '' }),
      })
    } catch (error) {
      // Roll back on failure.
      changeMyPlaylists((current) => current.map((playlist) =>
        String(playlist.id) === key ? { ...playlist, cover_url: previous?.cover_url ?? null } : playlist))
      setPlaylistError(error.message)
      throw error
    }
  }

  const uploadPlaylistCover = async (playlistId, file) => {
    if (!file) return null
    const key = String(playlistId)
    const form = new FormData()
    form.append('file', file)
    try {
      setPlaylistError('')
      const result = await apiGet(`playlists/${encodeURIComponent(playlistId)}/cover/upload`, { method: 'POST', body: form })
      const uploaded = result?.coverUrl ?? result?.cover_url ?? null
      const nextCover = uploaded ? `${uploaded}${uploaded.includes('?') ? '&' : '?'}v=${Date.now()}` : null
      changeMyPlaylists((current) => current.map((playlist) =>
        String(playlist.id) === key ? { ...playlist, cover_url: nextCover } : playlist))
      return nextCover
    } catch (error) {
      setPlaylistError(error.message)
      throw error
    }
  }

  /** Adds many songs with one save and one undo step. Returns how many were new. */
  const addSongsToPlaylist = async (playlistId, songIds) => {
    try {
      setPlaylistError('')
      const before = await loadPlaylist(playlistId)
      const beforeIds = (before?.song_ids ?? []).map(String)
      const added = [...new Set(songIds.map(String))].filter((id) => !beforeIds.includes(id))
      const changes = { song_ids: [...beforeIds, ...added], name: before?.name, is_public: before?.is_public }
      if (before && added.length) {
        await savePlaylist(playlistId, changes)
        rememberChange(playlistId, before, changes)
      }
      return added.length
    } catch (error) {
      setPlaylistError(error.message)
      throw error
    }
  }
  const addToPlaylist = async (playlistId, songId) => {
    await addSongsToPlaylist(playlistId, [songId])
    return true
  }

  /** Removes many songs with one save and one undo step. */
  const removeSongsFromPlaylist = async (playlistId, songIds) => {
    try {
      setPlaylistError('')
      const before = await loadPlaylist(playlistId)
      const removing = new Set(songIds.map(String))
      const changes = {
        song_ids: (before?.song_ids ?? []).map(String).filter((id) => !removing.has(id)),
        name: before?.name,
        is_public: before?.is_public,
      }
      await savePlaylist(playlistId, changes)
      rememberChange(playlistId, before, changes)
    } catch (error) {
      setPlaylistError(error.message)
      throw error
    }
  }

  const createPlaylist = async (name) => {
    try {
      setPlaylistError('')
      const saved = await apiGet('playlists', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name }),
      })
      // The answer doesn't say who owns the new playlist, so without this it couldn't be edited until a reload.
      const created = { ...saved, is_owner: true, can_edit: true }
      changeMyPlaylists((current) => [...current, created])
      return created
    } catch (error) {
      setPlaylistError(error.message)
      throw error
    }
  }

  const deletePlaylist = async (playlistId) => {
    await apiGet(`playlists/${encodeURIComponent(playlistId)}`, { method: 'DELETE' })
    changeMyPlaylists((current) => current.filter((playlist) => String(playlist.id) !== String(playlistId)))
  }

  const refreshCatalog = async () => {
    const controller = new AbortController()
    try {
      const result = await loadCatalog(controller.signal)
      setState((current) => ({ ...current, ...result, status: 'ready' }))
    } catch (error) {
      if (!controller.signal.aborted) {
        setState((current) => ({ ...current, catalog: emptyCatalog, status: 'ready', error }))
      }
    }
  }

  const catalog = useMemo(() => ({
    ...state.catalog,
    playlists: [...state.catalog.playlists, ...myPlaylists.filter((playlist) =>
      !state.catalog.playlists.some((existing) => String(existing.id) === String(playlist.id)))].map((playlist) => ({
      ...playlist,
      ...playlistOverrides[String(playlist.id)],
    })),
  }), [myPlaylists, playlistOverrides, state.catalog])
  latest.current.favorites = favorites
  latest.current.playlists = catalog.playlists
  latest.current.songs = state.catalog.songs

  const value = useMemo(() => ({
    ...state,
    catalog,
    favorites,
    favoriteError,
    playlistError,
    toggleFavorite,
    setFavoriteSongs,
    updatePlaylist,
    createPlaylist,
    deletePlaylist,
    setPlaylistCover,
    addToPlaylist,
    addSongsToPlaylist,
    removeSongsFromPlaylist,
    uploadPlaylistCover,
    refreshCatalog,
  }), [catalog, favorites, favoriteError, myPlaylists, playlistError, playlistOverrides, state, refreshCatalog])
  return <CatalogContext.Provider value={value}>{children}</CatalogContext.Provider>
}

export const useCatalog = () => useContext(CatalogContext)

