import { useMemo } from 'react'
import { useLanguage } from '../LanguageContext.jsx'
import { usePlayerState } from '../PlayerContext.jsx'
import Cover from '../components/Cover.jsx'
import FavoriteButton from '../components/FavoriteButton.jsx'
import { AlbumLink, ArtistLink } from '../components/TrackLinks.jsx'
import UpNext, { WhyButton } from '../nowplaying/UpNext.jsx'
import { upcomingOf } from '../player/queue.js'
import FillQueue from '../smart/FillQueue.jsx'
import '../nowplaying/nowplaying.css'

/** The playing song and everything after it. */
export default function QueueTab() {
  const { t } = useLanguage()
  const { current, queue, reasons } = usePlayerState()
  const upcoming = useMemo(() => upcomingOf(queue, current), [queue, current])

  return (
    <>
      <h3>{t('nowPlaying')}</h3>
      <div className="side-panel-now">
        <Cover size="sm" image={current.cover_url} />
        <div>
          <strong><AlbumLink id={current.album_id}>{current.title}</AlbumLink></strong>
          <small><ArtistLink id={current.artist_id}>{current.artist}</ArtistLink></small>
        </div>
        {reasons[String(current.id)] && <WhyButton song={current} />}
        <FavoriteButton song={current} />
      </div>
      <h3>{t('upNext')}</h3>
      <UpNext songs={upcoming} list="side-queue" />
      <div className="side-panel-fill"><FillQueue /></div>
    </>
  )
}
