import { useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { useCatalog } from '../CatalogContext.jsx'
import { useListening } from '../ListeningContext.jsx'
import { usePlayerActions, usePlayerState } from '../PlayerContext.jsx'
import { useText } from '../text.js'
import { askApp, listenToApp } from './appLink.js'
import { changeGame, gameChanges, setGamingStatus, useGaming, wishesFor } from './gaming.js'
import { publicCover } from './presence.js'

const TEXT = {
  paused: { hu: 'Szünet', en: 'Paused', zh: '已暂停' },
  volume: { hu: (n) => `Hangerő: ${n}%`, en: (n) => `Volume: ${n}%`, zh: (n) => `音量：${n}%` },
}
const VOLUME_STEP = 0.1

/** Desktop app only: does what the app reports (shortcuts, games, talking) and shows the song card. */
export default function GameMode() {
  const { gaming, typing } = useGaming()
  const player = usePlayerState()
  const actions = usePlayerActions()
  const { catalog } = useCatalog()
  const listening = useListening()
  const navigate = useNavigate()
  const say = useText(TEXT)
  const latest = useRef({})
  latest.current = { gaming, player, actions, catalog, following: listening?.following, navigate, say }

  // Tell the app what to watch.
  const wishes = JSON.stringify(wishesFor(gaming, typing))
  useEffect(() => {
    let active = true
    askApp('gaming', JSON.parse(wishes)).then((reply) => {
      if (active && reply) setGamingStatus({ taken: reply.taken, running: reply.running })
    })
    return () => { active = false }
  }, [wishes])

  const showCard = (changes = {}) => {
    const { gaming: now, player: { current }, } = latest.current
    if (!now.card || !current?.title) return
    void askApp('card', { title: current.title, text: current.artist ?? '', cover: publicCover(current.cover_url), ...changes })
  }

  // The next song is known a moment after the shortcut, so its card waits for the change.
  const byShortcut = useRef(false)
  const { current, playing } = player
  const songId = current?.id
  useEffect(() => {
    if (!playing) return
    showCard({ only_in_games: !byShortcut.current })
    byShortcut.current = false
  }, [songId, playing])

  useEffect(() => {
    let volumeBefore = null

    const onShortcut = (action) => {
      const { player: now, actions: run, say: text } = latest.current
      if (action === 'toggle') {
        if (now.playing) showCard({ text: text('paused') })
        else byShortcut.current = true
        run.toggle()
      } else if (action === 'next' || action === 'previous') {
        byShortcut.current = true
        if (action === 'next') run.next()
        else run.prev()
      } else {
        const volume = Math.min(1, Math.max(0, now.volume + (action === 'louder' ? VOLUME_STEP : -VOLUME_STEP)))
        run.changeVolume(volume)
        showCard({ text: text('volume', Math.round(volume * 100)), volume })
      }
    }

    const openGame = (exe) => {
      const { gaming: now, player: { queue, playing: isPlaying, volume }, actions: run, catalog: music, following } = latest.current
      const game = now.games.find((item) => item.exe === exe)
      if (!game) return
      if (game.volume != null) {
        volumeBefore ??= volume
        run.changeVolume(game.volume)
      }
      const playlist = music.playlists.find((item) => String(item.id) === game.playlistId)
      const byId = new Map(music.songs.map((song) => [String(song.id), song]))
      const songs = (playlist?.song_ids ?? []).map((id) => byId.get(String(id))).filter(Boolean)
      // Listening with a friend goes on, and so does this playlist if it is already playing.
      const inQueue = new Set(queue.map((song) => String(song.id)))
      const already = isPlaying && songs.length === queue.length && songs.every((song) => inQueue.has(String(song.id)))
      if (songs.length && !following && !already) run.playQueue(songs)
    }

    const closeGame = (exe) => {
      const { gaming: now, player: { volume }, actions: run } = latest.current
      const game = now.games.find((item) => item.exe === exe)
      if (volumeBefore == null || game?.volume == null) return
      // Changed while playing: next time the game starts with that.
      changeGame(exe, { volume })
      run.changeVolume(volumeBefore)
      volumeBefore = null
    }

    let running = []
    return listenToApp({
      shortcut: onShortcut,
      talking: (talking) => latest.current.actions.setQuiet(talking ? latest.current.gaming.quiet : 1),
      games: (now) => {
        const { opened, closed } = gameChanges(running, now)
        running = now
        setGamingStatus({ running: now })
        closed.forEach(closeGame)
        opened.forEach(openGame)
      },
      open: (path) => latest.current.navigate(path),
      settings: (tab) => window.dispatchEvent(new CustomEvent('vawes-open-settings', { detail: tab })),
    })
  }, [])

  // Switched off while somebody was talking.
  useEffect(() => {
    if (gaming.quiet === 1) latest.current.actions.setQuiet(1)
  }, [gaming.quiet])

  return null
}
