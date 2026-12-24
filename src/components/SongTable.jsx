import { fmt } from '../catalogUtils.js'
import { useSongDragProps } from '../drag/SongDrag.jsx'
import { useLanguage } from '../LanguageContext.jsx'
import { useSongVisibility } from '../menu/useSongVisibility.js'
import { usePlayerActions, usePlayerState } from '../PlayerContext.jsx'
import FavoriteButton from './FavoriteButton.jsx'
import Icon from './Icon.jsx'
import PlayingBars from './PlayingBars.jsx'
import TrackMenu from './TrackMenu.jsx'
import TrackTitle, { AlbumCell } from './TrackTitle.jsx'

/**
 * The list of songs that every page uses.
 * `onPlay(song)`: what a click does. Without it the song plays, and the rest of the list after it.
 * `reorder(index)`: for lists you can rearrange, see useSongDragProps.
 * `label(song)`: something extra next to the title.
 * `actions(song, index)`: other buttons in place of the usual ones, `extra(song)`: one more button.
 */
export default function SongTable({ songs, onPlay, showArtist = true, showAlbum = true, reorder, label, actions, extra }) {
  const dragProps = useSongDragProps()
  const { dimTitle } = useSongVisibility()
  const { current, playing } = usePlayerState()
  const { play } = usePlayerActions()
  const { t } = useLanguage()
  const start = onPlay ?? ((song) => play(song, songs))

  return (
    <table className={`song-table ${showAlbum ? '' : 'album-tracks'}`}>
      <thead>
        <tr>
          <th className="col-index">#</th>
          <th>{t('title')}</th>
          {showAlbum && <th className="col-album">{t('album')}</th>}
          <th className="col-time">{t('duration')}</th>
          <th />
        </tr>
      </thead>
      <tbody>
        {songs.map((song, index) => {
          const isCurrent = current?.id === song.id
          const dimmed = dimTitle(song)
          return (
            <tr
              key={song.id}
              className={`row ${isCurrent ? 'playing' : ''} ${dimmed ? 'is-dimmed' : ''}`}
              title={dimmed}
              onClick={() => start(song)}
              {...dragProps(song, reorder?.(index))}
            >
              <td className="col-index">
                {isCurrent
                  ? <PlayingBars active={playing} />
                  : <><span className="idx-num">{index + 1}</span><span className="idx-play"><Icon name="play" size={13} /></span></>}
              </td>
              <td><div className="song-title"><TrackTitle song={song} showBars={false} showArtist={showArtist} />{label?.(song)}</div></td>
              {showAlbum && <td className="col-album"><AlbumCell song={song} /></td>}
              <td className="col-time">{fmt(song.duration_sec)}</td>
              {/* The buttons mustn't start the song. */}
              <td className="track-actions" onClick={(event) => event.stopPropagation()}>
                {actions ? actions(song, index) : <><FavoriteButton song={song} />{extra?.(song)}<TrackMenu song={song} /></>}
              </td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}
