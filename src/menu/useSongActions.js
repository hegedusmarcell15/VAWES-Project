import { useLocation } from 'react-router-dom'
import { useCatalog } from '../CatalogContext.jsx'
import { useLanguage } from '../LanguageContext.jsx'
import { usePlayerActions } from '../PlayerContext.jsx'
import { useText } from '../text.js'
import { toast } from '../toast.js'
import { isEditable } from './PlaylistChoice.jsx'
import { clearSelection } from './selectionStore.js'
import { useBlocking } from './Blocking.jsx'

const TEXT = {
  liked: { hu: (count) => `${count} szám a kedvencekhez adva`, en: (count) => `${count} songs added to favorites`, zh: (count) => `已收藏 ${count} 首歌曲` },
  unliked: { hu: (count) => `${count} szám eltávolítva a kedvencekből`, en: (count) => `${count} songs removed from favorites`, zh: (count) => `已取消收藏 ${count} 首歌曲` },
  failed: { hu: 'Nem sikerült minden kedvencet menteni.', en: 'Not every favorite could be saved.', zh: '部分收藏未能保存。' },
}

/** The playlist page that is open, if you can edit it. */
export function usePlaylistHere() {
  const { pathname } = useLocation()
  const { catalog } = useCatalog()
  const id = pathname.match(/^\/lista\/([^/]+)/)?.[1]
  if (!id) return null
  const playlist = catalog.playlists.find((item) => String(item.id) === decodeURIComponent(id))
  return isEditable(playlist) ? playlist : null
}

/** What the menu and the selection bar do with a list of songs. */
export function useSongActions() {
  const { setFavoriteSongs, removeSongsFromPlaylist } = useCatalog()
  const { playQueue, playManyNext, addManyToQueue } = usePlayerActions()
  const { t } = useLanguage()
  const say = useText(TEXT)
  const blocking = useBlocking()

  return {
    ...blocking,
    playAll: playQueue,
    playNext: (songs) => { playManyNext(songs); toast(t('playingNext')) },
    queue: (songs) => {
      const added = addManyToQueue(songs)
      toast(added ? t('addedToQueue') : t('alreadyQueued'), added ? 'success' : 'info')
    },
    like: async (songs, liked) => {
      const saved = await setFavoriteSongs(songs.map((song) => song.id), liked)
      if (!saved) toast(say('failed'), 'error')
      else if (songs.length > 1) toast(say(liked ? 'liked' : 'unliked', songs.length))
      else toast(t(liked ? 'addedToFavorites' : 'removedFromFavorites'))
    },
    removeFrom: async (playlist, songs) => {
      try {
        await removeSongsFromPlaylist(playlist.id, songs.map((song) => song.id))
        clearSelection()
      } catch (error) {
        toast(error.message, 'error')
      }
    },
  }
}
