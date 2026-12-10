import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { apiGet, emptyCatalog, loadCatalog, loadCatalogStamp } from './api/client.js'
import { useAuth } from './AuthContext.jsx'

const CatalogContext = createContext(null)

// How often an open page looks for newly released music.
const NEW_MUSIC_CHECK_MS = 30_000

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
      setMyPlaylists([])
      setPlaylistError('')
      return () => { active = false }
    }
    setMyPlaylists([])
    setPlaylistError('')
    apiGet('playlists/mine').then((items) => {
      if (active) {
        setMyPlaylists(items)
        setPlaylistError('')
      }
    }).catch((error) => {
      if (active) setPlaylistError(error.message)
    })
    return () => { active = false }
  }, [authStatus, userId])

  const toggleFavorite = async (songId) => {
    if (!user) return false
    const id = String(songId)
    const isFavorite = favorites.some((favoriteId) => String(favoriteId) === id)
    try {
      setFavoriteError('')
      await apiGet(`favorites/${encodeURIComponent(id)}`, { method: isFavorite ? 'DELETE' : 'PUT' })
      setFavorites((current) => isFavorite
        ? current.filter((favoriteId) => String(favoriteId) !== id)
        : [...current, id])
      return true
    } catch (error) {
      setFavoriteError(error.message)
      return false
    }
  }
  const updatePlaylist = async (playlistId, changes) => {
    const personal = myPlaylists.find((playlist) => String(playlist.id) === String(playlistId))
    if (personal && user) {
      const byId = new Map(state.catalog.songs.map((song) => [String(song.id), song]))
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
        setMyPlaylists((current) => current.map((playlist) =>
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
        const byId = new Map(state.catalog.songs.map((song) => [String(song.id), song]))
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
    setMyPlaylists((current) => current.map((playlist) =>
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
      setMyPlaylists((current) => current.map((playlist) =>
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
      setMyPlaylists((current) => current.map((playlist) =>
        String(playlist.id) === key ? { ...playlist, cover_url: nextCover } : playlist))
      return nextCover
    } catch (error) {
      setPlaylistError(error.message)
      throw error
    }
  }

  const addToPlaylist = async (playlistId, songId) => {
    const key = String(playlistId)
    try {
      setPlaylistError('')
      await apiGet(`playlists/${encodeURIComponent(playlistId)}/songs`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ songId: String(songId) }),
      })
      // Reflect addition locally if we have the song.
      const song = state.catalog.songs.find((item) => String(item.id) === String(songId))
      if (song) {
        setMyPlaylists((current) => current.map((playlist) => {
          if (String(playlist.id) !== key) return playlist
          const ids = playlist.song_ids ?? []
          if (ids.map(String).includes(String(songId))) return playlist
          const songIds = [...ids, songId]
          return { ...playlist, song_ids: songIds, tracks: songIds.length }
        }))
      }
      return true
    } catch (error) {
      setPlaylistError(error.message)
      throw error
    }
  }

  const createPlaylist = async (name) => {
    try {
      setPlaylistError('')
      const created = await apiGet('playlists', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name }),
      })
      setMyPlaylists((current) => [...current, created])
      return created
    } catch (error) {
      setPlaylistError(error.message)
      throw error
    }
  }

  const deletePlaylist = async (playlistId) => {
    await apiGet(`playlists/${encodeURIComponent(playlistId)}`, { method: 'DELETE' })
    setMyPlaylists((current) => current.filter((playlist) => String(playlist.id) !== String(playlistId)))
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
  const value = useMemo(() => ({
    ...state,
    catalog,
    favorites,
    favoriteError,
    playlistError,
    toggleFavorite,
    updatePlaylist,
    createPlaylist,
    deletePlaylist,
    setPlaylistCover,
    addToPlaylist,
    uploadPlaylistCover,
    refreshCatalog,
  }), [catalog, favorites, favoriteError, myPlaylists, playlistError, playlistOverrides, state, refreshCatalog])
  return <CatalogContext.Provider value={value}>{children}</CatalogContext.Provider>
}

export const useCatalog = () => useContext(CatalogContext)

