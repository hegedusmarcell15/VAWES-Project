import { useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { norm } from '../catalogUtils.js'
import { useCatalog } from '../CatalogContext.jsx'
import CatalogSkeleton from '../components/CatalogSkeleton.jsx'
import Icon from '../components/Icon.jsx'
import { useLanguage } from '../LanguageContext.jsx'
import { useText } from '../text.js'
import { toast } from '../toast.js'
import SplitColumn from './SplitColumn.jsx'
import { addSongs, removeSongs, reorderSongs, sameOrder, stepSongs } from './splitUtils.js'
import '../library/library.css'
import './split.css'

const TEXT = {
  title: { hu: 'Két lista egymás mellett', en: 'Two playlists side by side', zh: '并排编辑两个歌单' },
  hint: {
    hu: 'Húzd át a számokat, vagy jelöld ki őket, és használd a nyilakat.',
    en: 'Drag songs across, or select them and use the arrows.',
    zh: '拖动歌曲，或选中后使用箭头按钮。',
  },
  mode: { hu: 'Mi történjen az áthúzott számokkal?', en: 'What happens to songs you drag across', zh: '拖动歌曲时的操作' },
  copy: { hu: 'Másolás', en: 'Copy', zh: '复制' },
  move: { hu: 'Áthelyezés', en: 'Move', zh: '移动' },
  toRight: { hu: 'A kijelöltek átvitele a másodikba', en: 'Send the selected songs to the second playlist', zh: '将所选歌曲发送到第二个歌单' },
  toLeft: { hu: 'A kijelöltek átvitele az elsőbe', en: 'Send the selected songs to the first playlist', zh: '将所选歌曲发送到第一个歌单' },
  already: {
    hu: (count) => (count === 1 ? 'Ez a szám már benne van.' : 'Ezek a számok már benne vannak.'),
    en: (count) => (count === 1 ? 'That song is already there.' : 'Those songs are already there.'),
    zh: () => '这些歌曲已在其中。',
  },
  none: {
    hu: 'Ehhez legalább egy saját lejátszási lista kell.',
    en: 'You need at least one playlist of your own for this.',
    zh: '你需要至少一个自己的歌单。',
  },
  toLibrary: { hu: 'Ugrás a könyvtárba', en: 'Go to your library', zh: '前往音乐库' },
}

const LIKED = 'liked'
const NO_SONGS = new Set()

/** Two playlists side by side. */
export default function SplitPage() {
  const { catalog, favorites, status, updatePlaylist, addSongsToPlaylist, removeSongsFromPlaylist } = useCatalog()
  const { t } = useLanguage()
  const say = useText(TEXT)
  const [params, setParams] = useSearchParams()
  const [mode, setMode] = useState('copy')
  const [queries, setQueries] = useState({ a: '', b: '' })
  const [selected, setSelected] = useState({ a: NO_SONGS, b: NO_SONGS })
  // Lists that are still being saved, so the page doesn't wait for the server: { playlistId: ids }
  const [drafts, setDrafts] = useState({})
  const dragging = useRef(null) // { side, songs }
  const saving = useRef({ queue: Promise.resolve(), waiting: 0, round: 0 })

  const songsById = useMemo(() => new Map(catalog.songs.map((song) => [String(song.id), song])), [catalog.songs])
  const lists = useMemo(() => [
    ...catalog.playlists
      .filter((playlist) => playlist.type === 'mine' && playlist.can_edit !== false)
      .map((playlist) => ({ id: String(playlist.id), name: playlist.name, ids: (playlist.song_ids ?? []).map(String), editable: true })),
    { id: LIKED, name: t('favorites'), ids: favorites.map(String), editable: false },
  ], [catalog.playlists, favorites, t])

  const columnOf = (side) => {
    const list = lists.find((item) => item.id === params.get(side))
    if (!list || (side === 'b' && list.id === params.get('a'))) return { side, list: null, ids: [], shown: [], picked: [] }
    const ids = drafts[list.id] ?? list.ids
    const search = norm(queries[side])
    const shown = ids
      .map((id) => songsById.get(id))
      .filter((song) => song && (!search || norm(`${song.title} ${song.artist}`).includes(search)))
    // Only what you can see is ever copied or moved.
    const picked = shown.map((song) => String(song.id)).filter((id) => selected[side].has(id))
    return { side, list, ids, shown, picked }
  }
  const a = columnOf('a')
  const b = columnOf('b')

  if (status === 'loading') return <CatalogSkeleton rows={8} />
  if (lists.length < 2) {
    return (
      <div className="lib-empty">
        <Icon name="library" size={34} strokeWidth={1.3} />
        <p>{say('none')}</p>
        <Link className="lib-button" to="/konyvtar">{say('toLibrary')}</Link>
      </div>
    )
  }

  const choose = (side, id) => {
    const next = new URLSearchParams(params)
    next.set(side, id)
    setParams(next, { replace: true })
    setQueries((current) => ({ ...current, [side]: '' }))
    setSelected((current) => ({ ...current, [side]: NO_SONGS }))
  }

  // Shows the change at once and saves one after the other. changes: [{ id, ids, run }]
  // The catalog shows the message with its Undo button.
  const save = (changes) => {
    const job = saving.current
    const { round } = job
    setDrafts((current) => ({ ...current, ...Object.fromEntries(changes.map((change) => [change.id, change.ids])) }))
    job.waiting += 1
    job.queue = job.queue.then(async () => {
      // An earlier save failed, so this change was made to a list that doesn't exist.
      if (round !== job.round) return
      try {
        for (const change of changes) await change.run()
      } catch (error) {
        job.round += 1
        setDrafts({})
        toast(error.message, 'error')
      }
    }).then(() => {
      job.waiting -= 1
      if (job.waiting === 0) setDrafts({})
    })
  }

  const transfer = (from, to, songs, beforeId = null) => {
    if (!to.list?.editable || !songs.length) return
    const moving = mode === 'move' && from.list.editable
    const { ids, added } = addSongs(to.ids, songs, beforeId)
    // The new place is saved first: if that fails, nothing is taken out of the old one.
    // Adding and removing load the list first, so a collaborator's newer changes stay.
    // Only a drop between two songs has to save the whole order.
    const changes = []
    if (added.length || moving) {
      const id = to.list.id
      changes.push({ id, ids, run: () => (beforeId == null || !added.length ? addSongsToPlaylist(id, songs) : updatePlaylist(id, { song_ids: ids })) })
    }
    if (moving) changes.push({ id: from.list.id, ids: removeSongs(from.ids, songs), run: () => removeSongsFromPlaylist(from.list.id, songs) })
    if (!changes.length) {
      toast(say('already', songs.length), 'info')
      return
    }
    save(changes)
    setSelected((current) => ({ ...current, [from.side]: NO_SONGS }))
  }

  const arrange = (column, ids) => {
    if (!sameOrder(ids, column.ids)) save([{ id: column.list.id, ids, run: () => updatePlaylist(column.list.id, { song_ids: ids }) }])
  }

  const drop = (column, beforeId) => {
    const drag = dragging.current
    dragging.current = null
    if (!drag) return
    if (drag.side === column.side) arrange(column, reorderSongs(column.ids, drag.songs, beforeId))
    else transfer(column.side === 'a' ? b : a, column, drag.songs, beforeId)
  }

  const renderColumn = (column, other) => (
    <SplitColumn
      key={`${column.side}-${column.list?.id}`}
      column={column}
      otherIds={other.ids}
      options={lists.filter((list) => list.id !== other.list?.id)}
      query={queries[column.side]}
      selected={selected[column.side]}
      dragging={dragging}
      dropEffect={mode}
      onChoose={(id) => choose(column.side, id)}
      onQuery={(query) => setQueries((current) => ({ ...current, [column.side]: query }))}
      onSelect={(songs) => setSelected((current) => ({ ...current, [column.side]: songs }))}
      onStep={(direction) => arrange(column, stepSongs(column.ids, column.shown.map((song) => String(song.id)), column.picked, direction))}
      onDrop={(beforeId) => drop(column, beforeId)}
    />
  )

  return (
    <div className="split-page">
      <header className="page-head split-head">
        <div>
          <h1>{say('title')}</h1>
          <p>{say('hint')}</p>
        </div>
        <div className="lib-switch" role="group" aria-label={say('mode')}>
          <button type="button" aria-pressed={mode === 'copy'} onClick={() => setMode('copy')}>{say('copy')}</button>
          <button type="button" aria-pressed={mode === 'move'} onClick={() => setMode('move')}>{say('move')}</button>
        </div>
      </header>
      <div className="split-columns">
        {renderColumn(a, b)}
        <div className="split-arrows">
          <button type="button" disabled={!a.picked.length || !b.list?.editable} aria-label={say('toRight')} title={say('toRight')} onClick={() => transfer(a, b, a.picked)}><Icon name="arrowRight" size={20} /></button>
          <button className="is-back" type="button" disabled={!b.picked.length || !a.list?.editable} aria-label={say('toLeft')} title={say('toLeft')} onClick={() => transfer(b, a, b.picked)}><Icon name="arrowRight" size={20} /></button>
        </div>
        {renderColumn(b, a)}
      </div>
    </div>
  )
}
