import { useLanguage } from '../LanguageContext.jsx'
import { openMenu } from '../menu/selectionStore.js'
import Icon from './Icon.jsx'

/** Puts all of these songs in a playlist: it opens the same list as "Add to playlist" in the song menu. */
export default function AddToPlaylistButton({ songs }) {
  const { t } = useLanguage()
  const choose = (event) => {
    const button = event.currentTarget
    const box = button.getBoundingClientRect()
    openMenu({ kind: 'song', songs, choosePlaylist: true }, { x: box.right, y: box.bottom + 6, element: button, button, keyboard: event.detail === 0 })
  }
  return (
    <button className="lib-button" type="button" aria-haspopup="menu" disabled={!songs.length} onClick={choose}>
      <Icon name="plus" size={17} />{t('addToPlaylist')}
    </button>
  )
}
