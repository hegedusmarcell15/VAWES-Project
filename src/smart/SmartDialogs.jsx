import { useEffect, useState } from 'react'
import Modal from '../components/Modal.jsx'
import { usePlayerActions, usePlayerState } from '../PlayerContext.jsx'
import { upcomingOf } from '../player/queue.js'
import { usePrefs } from '../prefs/PrefsContext.jsx'
import { useText } from '../text.js'
import { toast } from '../toast.js'
import TrimDialog from './TrimDialog.jsx'
import './smart.css'

const TEXT = {
  title: { hu: 'Miért ez a dal?', en: 'Why this song?', zh: '为什么播放这首歌？' },
  artist: {
    hu: (from) => `Mert ezt hallgattad: ${from}, és ez a dal ugyanattól az előadótól van.`,
    en: (from) => `Because you played ${from}, and this is by the same artist.`,
    zh: (from) => `因为你播放了《${from}》，而这首歌来自同一位艺人。`,
  },
  album: {
    hu: (from) => `Mert ezt hallgattad: ${from}, és ez a dal ugyanazon az albumon van.`,
    en: (from) => `Because you played ${from}, and this is on the same album.`,
    zh: (from) => `因为你播放了《${from}》，而这首歌在同一张专辑中。`,
  },
  playlist: {
    hu: (from, name) => `Mert ezt hallgattad: ${from}, és mindkét dal rajta van ezen a listán: ${name}.`,
    en: (from, name) => `Because you played ${from}, and both songs are on the playlist ${name}.`,
    zh: (from, name) => `因为你播放了《${from}》，而这两首歌都在播放列表“${name}”中。`,
  },
  mix: {
    hu: (from) => `A sor véget ért ennél a dalnál: ${from}. Nem maradt hozzá közeli dal, ezért ezt véletlenszerűen választottuk.`,
    en: (from) => `Your queue ended with ${from}. No closely related songs were left, so this one was picked at random.`,
    zh: (from) => `你的队列在《${from}》后结束。没有更相近的歌曲了，因此随机选择了这首。`,
  },
  none: {
    hu: 'Azért van itt, mert te vagy az általad elindított lista tette a sorba.',
    en: 'It is here because you, or a list you started, put it in the queue.',
    zh: '它在这里，是因为你或你播放的列表将它加入了队列。',
  },
  less: { hu: 'Kevesebb ilyet', en: 'Less like this', zh: '少播放这类歌曲' },
  lessHint: { hu: (artist) => `${artist} dalai ritkábban kerülnek elő maguktól.`, en: (artist) => `Songs by ${artist} will be picked for you less often.`, zh: (artist) => `将减少自动播放 ${artist} 的歌曲。` },
  lessUndo: { hu: 'Mégis jöhet több ilyen', en: 'Undo “less like this”', zh: '取消“少播放这类歌曲”' },
  lessUndoHint: { hu: (artist) => `Most ritkábban választjuk ${artist} dalait.`, en: (artist) => `Songs by ${artist} are picked less often now.`, zh: (artist) => `目前较少播放 ${artist} 的歌曲。` },
  song: { hu: 'Soha ne szóljon ez a dal', en: 'Never play this song', zh: '不再播放这首歌' },
  songUndo: { hu: 'Szólhat újra ez a dal', en: 'Allow this song again', zh: '允许播放这首歌' },
  artistBlock: { hu: 'Soha ne szóljon ez az előadó', en: 'Never play this artist', zh: '不再播放这位艺人' },
  artistUndo: { hu: 'Szólhat újra ez az előadó', en: 'Allow this artist again', zh: '允许播放这位艺人' },
  remove: { hu: 'Eltávolítás a sorból', en: 'Remove from queue', zh: '从队列中移除' },
  saved: { hu: 'Megjegyeztük. A beállításokban bármikor módosíthatod.', en: 'Saved. You can change it any time in Settings.', zh: '已保存，可随时在设置中更改。' },
  removed: { hu: 'Eltávolítva a sorból.', en: 'Removed from the queue.', zh: '已从队列中移除。' },
  undo: { hu: 'Visszavonás', en: 'Undo', zh: '撤销' },
}

/** Why this song, and skip the intro. */
export default function SmartDialogs() {
  const [dialog, setDialog] = useState(null) // { kind: 'why' | 'trim', song }

  useEffect(() => {
    const openWhy = (event) => { if (event.detail?.song) setDialog({ kind: 'why', song: event.detail.song }) }
    const openTrim = (event) => { if (event.detail?.song) setDialog({ kind: 'trim', song: event.detail.song }) }
    window.addEventListener('vawes-why-song', openWhy)
    window.addEventListener('vawes-trim-song', openTrim)
    return () => {
      window.removeEventListener('vawes-why-song', openWhy)
      window.removeEventListener('vawes-trim-song', openTrim)
    }
  }, [])

  if (!dialog) return null
  const close = () => setDialog(null)
  if (dialog.kind === 'trim') return <TrimDialog key={dialog.song.id} song={dialog.song} onClose={close} />
  return <WhyDialog song={dialog.song} onClose={close} />
}

function WhyDialog({ song, onClose }) {
  const say = useText(TEXT)
  const { current, queue, reasons } = usePlayerState()
  const { removeFromQueue } = usePlayerActions()
  const { prefs, toggleBlockedArtist, toggleBlockedSong, toggleLessArtist } = usePrefs()
  const reason = reasons[String(song.id)]
  const artistId = String(song.artist_id)
  const hasArtist = song.artist_id != null
  const less = prefs.lessArtists.includes(artistId)
  const songBlocked = prefs.blockedSongs.includes(String(song.id))
  const artistBlocked = prefs.blockedArtists.includes(artistId)
  const queued = upcomingOf(queue, current).some((item) => String(item.id) === String(song.id))

  const choose = (change) => {
    change()
    toast(say('saved'), 'success', { label: say('undo'), run: change })
    onClose()
  }

  return (
    <Modal title={say('title')} onClose={onClose}>
      <p className="smart-song"><strong>{song.title}</strong> · {song.artist}</p>
      <p className="smart-reason">{reason?.from ? say(reason.kind, reason.from.title, reason.name) : say('none')}</p>
      <div className="smart-actions">
        {hasArtist && (
          <button type="button" onClick={() => choose(() => toggleLessArtist(artistId))}>
            <span>{say(less ? 'lessUndo' : 'less')}</span>
            <small>{say(less ? 'lessUndoHint' : 'lessHint', song.artist)}</small>
          </button>
        )}
        <button type="button" onClick={() => choose(() => toggleBlockedSong(song.id))}>{say(songBlocked ? 'songUndo' : 'song')}</button>
        {hasArtist && (
          <button type="button" onClick={() => choose(() => toggleBlockedArtist(artistId))}>
            <span>{say(artistBlocked ? 'artistUndo' : 'artistBlock')}</span>
            <small>{song.artist}</small>
          </button>
        )}
        {queued && (
          <button
            type="button"
            onClick={() => {
              removeFromQueue(song.id)
              toast(say('removed'), 'info')
              onClose()
            }}
          >
            {say('remove')}
          </button>
        )}
      </div>
    </Modal>
  )
}
