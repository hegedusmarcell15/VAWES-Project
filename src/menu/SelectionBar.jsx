import { useEffect, useState } from 'react'
import Icon from '../components/Icon.jsx'
import { useCatalog } from '../CatalogContext.jsx'
import { useLanguage } from '../LanguageContext.jsx'
import { useText } from '../text.js'
import { clearSelection, openMenu } from './selectionStore.js'
import { usePlaylistHere, useSongActions } from './useSongActions.js'

const TEXT = {
  songs: { hu: (count) => `${count} szám`, en: (count) => `${count} ${count === 1 ? 'song' : 'songs'}`, zh: (count) => `${count} 首歌曲` },
  bar: { hu: 'Kijelölt számok', en: 'Selected songs', zh: '已选歌曲' },
  clear: { hu: 'Kijelölés megszüntetése (Esc)', en: 'Clear selection (Esc)', zh: '取消选择 (Esc)' },
}

function BarButton({ icon, label, showLabel = false, ...rest }) {
  return (
    <button type="button" aria-label={label} title={label} {...rest}>
      <Icon name={icon} size={18} />
      {showLabel && <span>{label}</span>}
    </button>
  )
}

/** The bar above the player while songs are selected. `inPage`: they are rows of the page, not of the queue. */
export default function SelectionBar({ songs, inPage }) {
  const { favorites } = useCatalog()
  const { t } = useLanguage()
  const say = useText(TEXT)
  const actions = useSongActions()
  const playlistHere = usePlaylistHere()
  const [place, setPlace] = useState(null)
  const likedIds = new Set(favorites.map(String))
  const liked = songs.every((song) => likedIds.has(String(song.id)))

  // In the middle of the page, just above the player (or the listening-along note over it).
  useEffect(() => {
    const content = document.querySelector('.content')
    const measure = () => {
      const box = content?.getBoundingClientRect()
      const below = document.querySelector('.fa-bar') ?? document.querySelector('.player')
      setPlace({
        left: box ? box.left + box.width / 2 : window.innerWidth / 2,
        bottom: below ? window.innerHeight - below.getBoundingClientRect().top + 12 : 16,
      })
    }
    measure()
    const observer = new ResizeObserver(measure)
    if (content) observer.observe(content)
    window.addEventListener('resize', measure)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [])

  const choosePlaylist = (event) => {
    const button = event.currentTarget
    const box = button.getBoundingClientRect()
    openMenu({ kind: 'song', songs, choosePlaylist: true }, { x: box.right, y: box.top, element: button, button, keyboard: event.detail === 0 })
  }

  return (
    <div className="sm-bar" role="toolbar" aria-label={say('bar')} style={place ?? { visibility: 'hidden' }}>
      <strong role="status">{say('songs', songs.length)}</strong>
      <BarButton icon="play" label={t('play')} showLabel onClick={() => { actions.playAll(songs); clearSelection() }} />
      <BarButton icon="next" label={t('playNext')} onClick={() => actions.playNext(songs)} />
      <BarButton icon="queue" label={t('addToQueue')} onClick={() => actions.queue(songs)} />
      <BarButton icon="plus" label={t('addToPlaylist')} showLabel aria-haspopup="menu" onClick={choosePlaylist} />
      <BarButton icon="heart" label={liked ? t('removeFavorite') : t('addFavorite')} aria-pressed={liked} onClick={() => actions.like(songs, !liked)} />
      {inPage && playlistHere && <BarButton icon="trash" label={t('removeFromPlaylist')} onClick={() => actions.removeFrom(playlistHere, songs)} />}
      <BarButton icon="close" label={say('clear')} onClick={clearSelection} />
    </div>
  )
}
