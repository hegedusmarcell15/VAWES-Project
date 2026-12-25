import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { findAlbum } from '../albums.js'
import { apiGet } from '../api/client.js'
import { artistNames, findArtist, songsOfArtist } from '../artists.js'
import { useAuth } from '../AuthContext.jsx'
import { shuffleSongs } from '../catalogUtils.js'
import { useCatalog } from '../CatalogContext.jsx'
import { useLanguage } from '../LanguageContext.jsx'
import { rememberPlayed } from '../library/libraryUtils.js'
import { usePlayerActions } from '../PlayerContext.jsx'
import { usePrefs } from '../prefs/PrefsContext.jsx'
import { useText } from '../text.js'
import { toast } from '../toast.js'
import Menu, { MenuItem } from './Menu.jsx'
import PlaylistChoice from './PlaylistChoice.jsx'
import { clearSelection, getSelection, idsIn, isSelected, listOf, setSelection } from './selectionStore.js'
import { usePlaylistHere, useSongActions } from './useSongActions.js'

const TEXT = {
  songs: { hu: (count) => `${count} szám`, en: (count) => `${count} songs`, zh: (count) => `${count} 首歌曲` },
  menu: { hu: 'Műveletek', en: 'Actions', zh: '操作' },
  select: { hu: 'Kijelölés', en: 'Select', zh: '选择' },
  unselect: { hu: 'Kijelölés megszüntetése', en: 'Clear selection', zh: '取消选择' },
  toArtist: { hu: 'Ugrás az előadóhoz', en: 'Go to artist', zh: '前往艺人' },
  toAlbum: { hu: 'Ugrás az albumhoz', en: 'Go to album', zh: '前往专辑' },
  open: { hu: 'Megnyitás', en: 'Open', zh: '打开' },
  device: { hu: 'Lejátszás másik eszközön…', en: 'Play on another device…', zh: '在其他设备上播放…' },
  trim: { hu: 'Intró átugrása…', en: 'Skip the intro…', zh: '跳过前奏…' },
  less: { hu: 'Kevesebb ettől az előadótól', en: 'Less from this artist', zh: '减少推荐该艺人' },
  usual: { hu: 'Megint a szokásos mennyiség tőle', en: 'Back to the usual amount', zh: '恢复正常推荐' },
  blockSong: { hu: 'Szám letiltása', en: 'Never play this song', zh: '不再播放这首歌' },
  allowSong: { hu: 'Szám tiltásának feloldása', en: 'Allow this song again', zh: '重新允许这首歌' },
  blockSongs: { hu: 'Számok letiltása', en: 'Never play these songs', zh: '不再播放这些歌曲' },
  blockArtist: { hu: 'Előadó letiltása', en: 'Never play this artist', zh: '不再播放该艺人' },
  allowArtist: { hu: 'Előadó tiltásának feloldása', en: 'Allow this artist again', zh: '重新允许该艺人' },
}

const dispatch = (name, song) => window.dispatchEvent(new CustomEvent(name, { detail: { song } }))

/** Everything you can do with one song, or with all selected songs. */
function SongItems({ target, onRun, onChoosePlaylist }) {
  const { songs, row, fromPlayer } = target
  const { catalog, favorites } = useCatalog()
  const { prefs } = usePrefs()
  const { t } = useLanguage()
  const say = useText(TEXT)
  const navigate = useNavigate()
  const { play, jumpTo } = usePlayerActions()
  const actions = useSongActions()
  const playlistHere = usePlaylistHere()

  const song = songs[0]
  const many = songs.length > 1
  const liked = songs.every((item) => favorites.some((id) => String(id) === String(item.id)))
  const songBlocked = prefs.blockedSongs.includes(String(song.id))
  const artistBlocked = prefs.blockedArtists.includes(String(song.artist_id))
  const lessArtist = prefs.lessArtists.includes(String(song.artist_id))
  // Rows of the page itself, not the queue beside it.
  const canRemove = playlistHere && row?.closest('.content')

  const playHere = () => {
    if (many) { actions.playAll(songs); return }
    if (['queue', 'side-queue'].includes(row?.dataset.reorderList)) { jumpTo(song); return }
    // Like a normal click: the rest of the list plays after it.
    const byId = new Map(catalog.songs.map((item) => [String(item.id), item]))
    const list = row ? idsIn(listOf(row)).map((id) => byId.get(id)).filter(Boolean) : []
    play(song, list.length ? list : undefined)
  }
  const select = () => {
    if (isSelected(row)) { clearSelection(); return }
    const list = listOf(row)
    const { ids, list: current } = getSelection()
    const id = String(song.id)
    setSelection({ ids: current === list ? [...ids, id] : [id], anchor: id, list })
  }

  return (
    <>
      {many && <p className="sm-title">{say('songs', songs.length)}</p>}
      {!fromPlayer && (
        <div role="group">
          <MenuItem icon="play" label={t('play')} onClick={() => onRun(playHere)} />
          <MenuItem icon="next" label={t('playNext')} onClick={() => onRun(() => actions.playNext(songs))} />
          <MenuItem icon="queue" label={t('addToQueue')} onClick={() => onRun(() => actions.queue(songs))} />
        </div>
      )}
      <div role="group">
        <MenuItem icon="plus" label={t('addToPlaylist')} more onClick={onChoosePlaylist} />
        {canRemove && <MenuItem icon="trash" label={t('removeFromPlaylist')} onClick={() => onRun(() => actions.removeFrom(playlistHere, songs))} />}
        <MenuItem icon="heart" label={liked ? t('removeFavorite') : t('addFavorite')} onClick={() => onRun(() => actions.like(songs, !liked))} />
        {row && <MenuItem icon={isSelected(row) ? 'close' : 'check'} label={isSelected(row) ? say('unselect') : say('select')} onClick={() => onRun(select)} />}
      </div>
      {!many && (song.artist_id || song.album_id) && (
        <div role="group">
          {song.artist_id && <MenuItem icon="user" label={say('toArtist')} onClick={() => onRun(() => navigate(`/eloado/${encodeURIComponent(artistNames(song.artist)[0])}`))} />}
          {song.album_id && <MenuItem icon="disc" label={say('toAlbum')} onClick={() => onRun(() => navigate(`/album/${encodeURIComponent(song.album_id)}`))} />}
        </div>
      )}
      {!many && (
        <div role="group">
          <MenuItem icon="external" label={say('device')} onClick={() => onRun(() => dispatch('vawes-throw-song', song))} />
          <MenuItem icon="arrowRight" label={say('trim')} onClick={() => onRun(() => dispatch('vawes-trim-song', song))} />
        </div>
      )}
      <div role="group">
        {!many && song.artist_id && <MenuItem icon="down" label={say(lessArtist ? 'usual' : 'less')} onClick={() => onRun(() => actions.setLessArtist(song.artist_id, song.artist, !lessArtist))} />}
        {many
          ? <MenuItem icon="eyeOff" label={say('blockSongs')} onClick={() => onRun(() => actions.blockSongs(songs, true))} />
          : <MenuItem icon={songBlocked ? 'eye' : 'eyeOff'} label={say(songBlocked ? 'allowSong' : 'blockSong')} onClick={() => onRun(() => actions.blockSongs(songs, !songBlocked))} />}
        {!many && song.artist_id && <MenuItem icon={artistBlocked ? 'eye' : 'eyeOff'} label={say(artistBlocked ? 'allowArtist' : 'blockArtist')} onClick={() => onRun(() => actions.blockArtist(song.artist_id, song.artist, !artistBlocked))} />}
      </div>
    </>
  )
}

const PATHS = { album: 'album', artist: 'eloado', playlist: 'lista' }

/** The menu of an album, an artist or a playlist. */
function CollectionItems({ target, onRun }) {
  const { kind } = target
  const { catalog } = useCatalog()
  const artist = kind === 'artist' ? findArtist(catalog, target.id) : null
  const album = kind === 'album' ? findAlbum(catalog, target.id) : null
  const id = String(artist?.id ?? album?.id ?? target.id)
  const { user } = useAuth()
  const { prefs, isHidden } = usePrefs()
  const { t } = useLanguage()
  const say = useText(TEXT)
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const actions = useSongActions()
  const [remote, setRemote] = useState(null)

  const same = (item) => String(item.id) === id
  const local = artist ?? catalog[`${kind}s`].find(same)
  const known = Boolean(local)

  // Somebody else's public playlist isn't in the catalog.
  useEffect(() => {
    if (kind !== 'playlist' || known) return undefined
    const controller = new AbortController()
    apiGet(`playlists/${encodeURIComponent(id)}`, { signal: controller.signal }).then(setRemote).catch(() => {})
    return () => controller.abort()
  }, [kind, id, known])

  const item = local ?? remote
  let songs = []
  if (kind === 'album') songs = catalog.songs.filter((song) => String(song.album_id) === id)
  if (artist) songs = songsOfArtist(catalog.songs, artist)
  if (kind === 'playlist') {
    const byId = new Map(catalog.songs.map((song) => [String(song.id), song]))
    songs = (item?.song_ids ?? []).map((songId) => byId.get(String(songId))).filter(Boolean)
  }
  const wanted = songs.filter((song) => !isHidden(song))
  const name = item?.title ?? item?.name ?? ''
  const path = `/${PATHS[kind]}/${encodeURIComponent(id)}`
  const isOpen = [id, name, target.id].some((part) => decodeURIComponent(pathname) === `/${PATHS[kind]}/${part}`)
  const blocked = prefs.blockedArtists.includes(id)
  const less = prefs.lessArtists.includes(id)

  const start = (list) => {
    actions.playAll(list)
    if (kind === 'playlist') rememberPlayed(user?.id, id)
  }
  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(`${import.meta.env.VITE_PUBLIC_ORIGIN || window.location.origin}${path}`)
      const hidden = item?.type === 'mine' && !item.is_public
      toast(hidden ? t('libLinkPrivate') : t('linkCopied'), hidden ? 'info' : 'success')
    } catch {
      toast(t('libCopyFailed'), 'error')
    }
  }

  return (
    <>
      {name && <p className="sm-title">{name}</p>}
      {wanted.length > 0 && (
        <div role="group">
          <MenuItem icon="play" label={t('play')} onClick={() => onRun(() => start(wanted))} />
          <MenuItem icon="shuffle" label={t('shuffle')} onClick={() => onRun(() => start(shuffleSongs(wanted)))} />
          <MenuItem icon="next" label={t('playNext')} onClick={() => onRun(() => actions.playNext(wanted))} />
          <MenuItem icon="queue" label={t('addToQueue')} onClick={() => onRun(() => actions.queue(wanted))} />
        </div>
      )}
      <div role="group">
        {!isOpen && <MenuItem icon="arrowRight" label={say('open')} onClick={() => onRun(() => navigate(path))} />}
        <MenuItem icon="external" label={t('copyLink')} onClick={() => onRun(copyLink)} />
      </div>
      {/* Blocking needs an artist the server knows, not one who is only ever a guest. */}
      {catalog.artists.includes(artist) && (
        <div role="group">
          <MenuItem icon="down" label={say(less ? 'usual' : 'less')} onClick={() => onRun(() => actions.setLessArtist(id, name, !less))} />
          <MenuItem icon={blocked ? 'eye' : 'eyeOff'} label={say(blocked ? 'allowArtist' : 'blockArtist')} onClick={() => onRun(() => actions.blockArtist(id, name, !blocked))} />
        </div>
      )}
    </>
  )
}

/** The one menu of the app: right click and the "..." buttons both open it. */
export default function SongMenu({ target, at, onClose }) {
  const say = useText(TEXT)
  const [choosing, setChoosing] = useState(Boolean(target.choosePlaylist))
  const run = (action) => { onClose(); action() }
  const label = target.songs?.length === 1 ? `${say('menu')}: ${target.songs[0].title}` : say('menu')

  return (
    <Menu title={label} at={at} view={choosing ? 'playlists' : 'main'} onClose={onClose}>
      {choosing
        ? <PlaylistChoice songs={target.songs} onClose={onClose} />
        : target.kind === 'song'
          ? <SongItems target={target} onRun={run} onChoosePlaylist={() => setChoosing(true)} />
          : <CollectionItems target={target} onRun={run} />}
    </Menu>
  )
}
