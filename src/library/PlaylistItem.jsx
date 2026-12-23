import { Link } from 'react-router-dom'
import Icon from '../components/Icon.jsx'
import PlayingBars from '../components/PlayingBars.jsx'
import { useLanguage } from '../LanguageContext.jsx'
import { coversOf } from './libraryUtils.js'
import PlaylistArt from './PlaylistArt.jsx'

/** One playlist: a glass tile in grid view, a row in list view (library.css draws both). */
export default function PlaylistItem({ row, active, playing, onPlay, onMenu }) {
  const { t } = useLanguage()
  const { playlist, songs, match, pinned, kind } = row
  const covers = coversOf(playlist, songs)
  const isPlaying = active && playing

  return (
    <li
      className={`lib-item ${active ? 'is-active' : ''}`}
      onContextMenu={(event) => {
        event.preventDefault()
        onMenu(row, { x: event.clientX, y: event.clientY })
      }}
    >
      <PlaylistArt color={playlist.color} covers={covers} />
      {/* The same picture again, blurred: this is the frosted glass behind the name. */}
      <PlaylistArt color={playlist.color} covers={covers} className="lib-frost" />

      <div className="lib-copy">
        <Link className="lib-name" to={`/lista/${playlist.id}`} title={playlist.name}>{playlist.name}</Link>
        <p className="lib-meta">
          {match ? t('libContains', match.title) : t('tracks', playlist.tracks, playlist.minutes)}
        </p>
      </div>

      {(pinned || kind === 'shared' || playlist.is_public) && (
        <span className="lib-badges">
          {pinned && <span title={t('libPinned')}><Icon name="pin" size={14} /></span>}
          {kind === 'shared' && <span title={t('libShared')}><Icon name="users" size={14} /></span>}
          {kind === 'mine' && playlist.is_public && <span title={t('visibilityPublic')}><Icon name="globe" size={14} /></span>}
        </span>
      )}

      <button
        className="lib-play"
        type="button"
        disabled={!songs.length}
        aria-label={`${isPlaying ? t('pause') : t('play')}: ${playlist.name}`}
        onClick={() => onPlay(row)}
      >
        {isPlaying && <PlayingBars active />}
        <Icon name={isPlaying ? 'pause' : 'play'} size={20} />
      </button>
      <button
        className="lib-more"
        type="button"
        aria-haspopup="menu"
        aria-label={`${t('libOptions')}: ${playlist.name}`}
        onClick={(event) => {
          const box = event.currentTarget.getBoundingClientRect()
          onMenu(row, { x: box.right, y: box.bottom + 6, button: event.currentTarget })
        }}
      >
        <Icon name="more" size={18} />
      </button>
    </li>
  )
}
