import { useState } from 'react'
import { Link } from 'react-router-dom'
import { downloadText } from '../api/playlistIO.js'
import { fmt } from '../catalogUtils.js'
import Cover from '../components/Cover.jsx'
import Icon from '../components/Icon.jsx'
import { useText } from '../text.js'
import { toast } from '../toast.js'
import { missingText } from './matchSongs.js'

const TEXT = {
  found: {
    hu: (found, total) => `${total} számból ${found} megvan`,
    en: (found, total) => `${found} of ${total} found`,
    zh: (found, total) => `${total} 首中找到 ${found} 首`,
  },
  name: { hu: 'A lista neve', en: 'Playlist name', zh: '歌单名称' },
  include: { hu: 'Lista létrehozása', en: 'Create this playlist', zh: '创建此歌单' },
  remove: { hu: 'Lista kihagyása', en: 'Remove from this page', zh: '从此页移除' },
  maybe: { hu: (count) => `Lehetséges találatok (${count})`, en: (count) => `Possible matches (${count})`, zh: (count) => `可能的匹配（${count}）` },
  maybeHint: {
    hu: 'Ezek hasonlítanak, de nem biztos, hogy ugyanazok. Kattints arra, amelyik jó.',
    en: 'These look similar but may not be the same song. Click the right one.',
    zh: '这些歌曲相似，但不一定相同。请点击正确的那首。',
  },
  matched: { hu: (count) => `Megtalált számok (${count})`, en: (count) => `Songs we found (${count})`, zh: (count) => `已找到的歌曲（${count}）` },
  missing: { hu: (count) => `Hiányzó számok (${count})`, en: (count) => `Missing songs (${count})`, zh: (count) => `缺少的歌曲（${count}）` },
  missingFile: { hu: 'hiányzik', en: 'missing', zh: 'missing' },
  copy: { hu: 'Másolás', en: 'Copy', zh: '复制' },
  copied: { hu: 'A hiányzó számok listája a vágólapon van.', en: 'The list of missing songs is copied.', zh: '缺少的歌曲列表已复制。' },
  copyFailed: { hu: 'Nem sikerült másolni. Töltsd le inkább.', en: 'Copying did not work. Download it instead.', zh: '复制失败，请改为下载。' },
  download: { hu: 'Letöltés', en: 'Download', zh: '下载' },
  saving: { hu: 'Létrehozás…', en: 'Creating…', zh: '正在创建…' },
  open: { hu: 'Lista megnyitása', en: 'Open playlist', zh: '打开歌单' },
  nothing: { hu: 'Ebből a listából egyetlen számot sem találtunk.', en: 'We did not find any song of this playlist.', zh: '没有找到这个歌单中的任何歌曲。' },
}

/** A list that opens on click. Its rows are only built once it's open, as there can be thousands. */
function Fold({ title, children }) {
  const [open, setOpen] = useState(false)
  return (
    <details onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>{title}<Icon name="chevron" size={16} /></summary>
      {open && children()}
    </details>
  )
}

/** What was found of one imported playlist. */
export default function MovePlaylist({ item, locked, onChange, onRemove }) {
  const say = useText(TEXT)
  const { results, choices } = item
  const rows = results.map((result, at) => ({ ...result, at }))
  const maybe = rows.filter((row) => row.status === 'maybe')
  const found = rows.filter((row) => row.song || choices[row.at] != null)
  const missing = rows.length - found.length
  const done = item.status === 'done'
  const editable = !done && !locked

  const choose = (at, id) => {
    const next = { ...choices }
    if (next[at] === id) delete next[at]
    else next[at] = id
    // The first choice in a list where nothing was sure also switches it on.
    onChange({ choices: next, include: item.include || next[at] != null })
  }
  const copyMissing = async () => {
    try {
      await navigator.clipboard.writeText(missingText(results, choices))
      toast(say('copied'))
    } catch {
      toast(say('copyFailed'), 'error')
    }
  }
  const songOf = (row) => row.song ?? row.options.find((song) => song.id === choices[row.at])

  return (
    <section className={`movein-list ${item.include || done ? '' : 'is-off'}`} aria-label={item.name}>
      <header>
        {!done && (
          <input type="checkbox" checked={item.include} disabled={!editable || !found.length} aria-label={`${say('include')}: ${item.name}`} onChange={(event) => onChange({ include: event.target.checked })} />
        )}
        <div className="movein-name">
          {done || item.playlist ? <strong>{item.name}</strong> : (
            <input type="text" value={item.name} maxLength={150} disabled={!editable} aria-label={say('name')} onChange={(event) => onChange({ name: event.target.value })} />
          )}
          <p>{say('found', found.length, rows.length)}</p>
        </div>
        {item.status === 'saving' && <span className="movein-state" role="status">{say('saving')}</span>}
        {done && <Link className="lib-button" to={`/lista/${item.playlist.id}`}><Icon name="check" size={17} />{say('open')}</Link>}
        {editable && <button className="movein-remove" type="button" aria-label={`${say('remove')}: ${item.name}`} title={say('remove')} onClick={onRemove}><Icon name="close" size={18} /></button>}
      </header>
      {item.error && <p className="movein-error" role="alert">{item.error}</p>}
      {!found.length && !maybe.length && <p className="movein-note">{say('nothing')}</p>}

      {maybe.length > 0 && !done && (
        <div className="movein-maybe">
          <h2>{say('maybe', maybe.length)}</h2>
          <p className="movein-note">{say('maybeHint')}</p>
          <ul>
            {maybe.map((row) => (
              <li key={row.at}>
                <span className="movein-wanted">{row.row.title}<small>{row.row.artist}{row.row.durationSec > 0 && ` · ${fmt(row.row.durationSec)}`}</small></span>
                <span className="movein-options">
                  {row.options.map((song) => (
                    <button key={song.id} type="button" aria-pressed={choices[row.at] === song.id} disabled={!editable} onClick={() => choose(row.at, song.id)}>
                      <Cover size="sm" image={song.cover_url} />
                      <span>{song.title}<small>{song.artist} · {fmt(song.duration_sec)}</small></span>
                      <Icon name={choices[row.at] === song.id ? 'check' : 'plus'} size={17} />
                    </button>
                  ))}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {found.length > 0 && (
        <Fold title={say('matched', found.length)}>
          {() => <ul className="movein-rows">{found.map((row) => { const song = songOf(row); return <li key={row.at}>{song.title}<small>{song.artist}</small></li> })}</ul>}
        </Fold>
      )}
      {missing > 0 && (
        <Fold title={say('missing', missing)}>
          {() => (
            <>
              <div className="movein-tools">
                <button className="lib-button" type="button" onClick={copyMissing}><Icon name="text" size={16} />{say('copy')}</button>
                <button className="lib-button" type="button" onClick={() => downloadText(`${item.name} - ${say('missingFile')}`, missingText(results, choices))}><Icon name="download" size={16} />{say('download')}</button>
              </div>
              <ul className="movein-rows">
                {rows.filter((row) => !row.song && choices[row.at] == null).map((row) => <li key={row.at}>{row.row.title}<small>{row.row.artist}</small></li>)}
              </ul>
            </>
          )}
        </Fold>
      )}
    </section>
  )
}
