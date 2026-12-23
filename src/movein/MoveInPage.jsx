import { useEffect, useMemo, useRef, useState } from 'react'
import { useCatalog } from '../CatalogContext.jsx'
import CatalogSkeleton from '../components/CatalogSkeleton.jsx'
import Icon from '../components/Icon.jsx'
import { useText } from '../text.js'
import { toast } from '../toast.js'
import MovePlaylist from './MovePlaylist.jsx'
import { buildIndex, chosenIds, matchRows } from './matchSongs.js'
import { decodeText, parseMoveFile } from './parseFiles.js'
import '../library/library.css'
import './movein.css'

const TEXT = {
  title: { hu: 'Listáid áthozása Spotifyról', en: 'Bring your playlists from Spotify', zh: '从 Spotify 导入歌单' },
  intro: {
    hu: 'Megkeressük a számaidat a VAWES-ben, és egy kattintással létrehozzuk a listáidat.',
    en: 'We look for your songs on VAWES and create your playlists in one click.',
    zh: '我们会在 VAWES 中查找你的歌曲，并一键创建歌单。',
  },
  step1: { hu: 'Kérd le a listáidat', en: 'Get your playlists', zh: '获取你的歌单' },
  step1Text: {
    hu: 'Gyorsan: mentsd le őket CSV-fájlként az Exportify vagy a TuneMyMusic oldalán. Vagy a Spotify-fiókodban, az adatvédelmi beállításoknál kérd le a fiókadataidat; ezt néhány nap múlva kapod meg e-mailben.',
    en: 'Fast: save them as CSV files with Exportify or TuneMyMusic. Or request your account data in the privacy settings of your Spotify account; it arrives by email in a few days.',
    zh: '快捷方式：用 Exportify 或 TuneMyMusic 将歌单保存为 CSV 文件。也可以在 Spotify 账户的隐私设置中申请账户数据，几天后会通过邮件收到。',
  },
  step2: { hu: 'Csomagold ki', en: 'Unzip it', zh: '解压' },
  step2Text: {
    hu: 'Ha ZIP-fájlt kaptál, csomagold ki. A fiókadatokból a Playlist1.json és a YourLibrary.json kell.',
    en: 'If you got a ZIP file, unzip it. From the account data you need Playlist1.json and YourLibrary.json.',
    zh: '如果收到的是 ZIP 文件，请先解压。账户数据中需要 Playlist1.json 和 YourLibrary.json。',
  },
  step3: { hu: 'Húzd ide', en: 'Drop it here', zh: '拖到这里' },
  step3Text: {
    hu: 'Előbb megmutatjuk, mit találtunk. A fájlt csak a böngésződ olvassa be, nem töltjük fel sehova.',
    en: 'You see what we found first. The file is only read in your browser and is never uploaded.',
    zh: '你会先看到匹配结果。文件只在你的浏览器中读取，不会上传。',
  },
  drop: { hu: 'Húzd ide a fájlokat, vagy kattints a kiválasztáshoz', en: 'Drop your files here, or click to choose them', zh: '将文件拖到这里，或点击选择' },
  dropMore: { hu: 'További fájlok hozzáadása', en: 'Add more files', zh: '添加更多文件' },
  kinds: { hu: 'CSV vagy JSON, egyszerre több is lehet', en: 'CSV or JSON, several at once is fine', zh: 'CSV 或 JSON，可同时选择多个' },
  reading: { hu: 'Számok keresése…', en: 'Looking for your songs…', zh: '正在查找歌曲…' },
  liked: { hu: 'Kedvenc számok (Spotify)', en: 'Liked songs (Spotify)', zh: '喜欢的歌曲（Spotify）' },
  untitled: { hu: 'Áthozott lista', en: 'Imported playlist', zh: '导入的歌单' },
  zip: { hu: 'Ez egy ZIP-fájl. Csomagold ki, és a benne lévő fájlokat húzd ide.', en: 'This is a ZIP file. Unzip it and drop the files inside it here.', zh: '这是 ZIP 文件，请解压后把里面的文件拖到这里。' },
  empty: { hu: 'Ebben a fájlban nincs egyetlen szám sem.', en: 'There are no songs in this file.', zh: '这个文件里没有歌曲。' },
  unknown: { hu: 'Ebben a fájlban nem találtunk lejátszási listát.', en: 'We could not find a playlist in this file.', zh: '在这个文件中找不到歌单。' },
  repeated: { hu: 'Ezt a listát már hozzáadtad.', en: 'You already added this playlist.', zh: '你已经添加过这个歌单。' },
  noCatalog: { hu: 'A VAWES zenéi most nem érhetők el. Próbáld újra később.', en: 'The music on VAWES is not available right now. Try again later.', zh: 'VAWES 的音乐暂时无法访问，请稍后再试。' },
  create: {
    hu: (count) => (count === 1 ? 'Lista létrehozása' : `${count} lista létrehozása`),
    en: (count) => (count === 1 ? 'Create playlist' : `Create ${count} playlists`),
    zh: (count) => `创建 ${count} 个歌单`,
  },
  progress: {
    hu: (done, total) => `Létrehozás: ${done} / ${total}. Maradj ezen az oldalon.`,
    en: (done, total) => `Creating: ${done} of ${total}. Keep this page open.`,
    zh: (done, total) => `正在创建：${done} / ${total}。请不要离开此页面。`,
  },
  created: {
    hu: (count) => `${count} lista elkészült.`,
    en: (count) => `${count} ${count === 1 ? 'playlist is' : 'playlists are'} ready.`,
    zh: (count) => `已创建 ${count} 个歌单。`,
  },
  someFailed: { hu: 'Nem minden lista készült el. Próbáld újra a gombbal.', en: 'Some playlists were not created. Use the button to try again.', zh: '部分歌单未能创建，请点按钮重试。' },
}

/** Bring your playlists from Spotify. */
export default function MoveInPage() {
  const { catalog, status, createPlaylist, updatePlaylist } = useCatalog()
  const say = useText(TEXT)
  // { key, name, include, results, choices, playlist, status: '' | 'saving' | 'done' | 'error', error }
  const [items, setItems] = useState([])
  const [problems, setProblems] = useState([]) // files that could not be read: { name, reason }
  const [reading, setReading] = useState(false)
  const [progress, setProgress] = useState(null) // { done, total }
  const [over, setOver] = useState(false)
  const nextKey = useRef(1)
  const open = useRef(true)
  const index = useMemo(() => buildIndex(catalog.songs), [catalog.songs])

  useEffect(() => {
    open.current = true
    return () => { open.current = false }
  }, [])

  if (status === 'loading') return <CatalogSkeleton rows={6} />

  const change = (key, changes) => setItems((current) => current.map((item) => (item.key === key ? { ...item, ...changes } : item)))

  const readFiles = async (files) => {
    if (!files.length) return
    setReading(true)
    const added = []
    const failed = []
    const known = new Set(items.map((item) => item.source))
    for (const file of files) {
      try {
        const playlists = parseMoveFile(decodeText(await file.arrayBuffer()), file.name)
        for (const playlist of playlists) {
          const source = JSON.stringify([playlist.name, playlist.liked, playlist.rows.map((row) => row.title)])
          if (known.has(source)) {
            failed.push({ name: playlist.name || file.name, reason: 'repeated' })
            continue
          }
          known.add(source)
          const results = matchRows(index, playlist.rows)
          added.push({
            key: nextKey.current,
            source,
            name: (playlist.liked ? say('liked') : playlist.name || say('untitled')).slice(0, 150),
            include: results.some((result) => result.status !== 'missing'),
            results,
            choices: {},
            playlist: null,
            status: '',
            error: '',
          })
          nextKey.current += 1
        }
      } catch (error) {
        failed.push({ name: file.name, reason: ['zip', 'empty'].includes(error.message) ? error.message : 'unknown' })
      }
    }
    setItems((current) => [...current, ...added])
    setProblems(failed)
    setReading(false)
  }

  const ready = items.filter((item) => item.include && item.status !== 'done' && chosenIds(item.results, item.choices).length > 0)

  const createAll = async () => {
    setProgress({ done: 0, total: ready.length })
    let failed = 0
    for (const [at, item] of ready.entries()) {
      if (!open.current) return
      change(item.key, { status: 'saving', error: '' })
      try {
        // After a failed try the playlist may already exist; then only its songs are missing.
        const playlist = item.playlist ?? await createPlaylist(item.name.trim() || say('untitled'))
        change(item.key, { playlist })
        await updatePlaylist(playlist.id, { song_ids: chosenIds(item.results, item.choices) }, { undo: false })
        change(item.key, { status: 'done' })
      } catch (error) {
        failed += 1
        change(item.key, { status: 'error', error: error.message })
      }
      setProgress({ done: at + 1, total: ready.length })
    }
    setProgress(null)
    if (failed) toast(say('someFailed'), 'error')
    else toast(say('created', ready.length))
  }

  const dropZone = (
    <label
      className={`movein-drop ${over ? 'is-over' : ''} ${items.length ? 'is-small' : ''}`}
      onDragOver={(event) => { event.preventDefault(); setOver(true) }}
      onDragLeave={() => setOver(false)}
      onDrop={(event) => { event.preventDefault(); setOver(false); if (!reading && !progress) void readFiles([...event.dataTransfer.files]) }}
    >
      <Icon name="upload" size={items.length ? 20 : 30} strokeWidth={1.5} />
      <span role="status"><strong>{reading ? say('reading') : say(items.length ? 'dropMore' : 'drop')}</strong><small>{say('kinds')}</small></span>
      <input
        type="file"
        multiple
        accept=".csv,.tsv,.txt,.json,.zip"
        disabled={reading || Boolean(progress)}
        onChange={(event) => { const files = [...event.target.files]; event.target.value = ''; void readFiles(files) }}
      />
    </label>
  )

  return (
    <div className="movein">
      <header className="page-head movein-head">
        <div>
          <h1>{say('title')}</h1>
          <p>{say('intro')}</p>
        </div>
      </header>

      {catalog.songs.length === 0 ? <p className="movein-problems" role="alert">{say('noCatalog')}</p> : (
        <>
          {items.length === 0 && (
            <ol className="movein-steps">
              {['step1', 'step2', 'step3'].map((step) => <li key={step}><strong>{say(step)}</strong><p>{say(`${step}Text`)}</p></li>)}
            </ol>
          )}
          {dropZone}
          {problems.length > 0 && (
            <ul className="movein-problems" role="alert">
              {problems.map((problem, at) => <li key={at}><strong>{problem.name}</strong> {say(problem.reason)}</li>)}
            </ul>
          )}
          {items.map((item) => (
            <MovePlaylist
              key={item.key}
              item={item}
              locked={Boolean(progress)}
              onChange={(changes) => change(item.key, changes)}
              onRemove={() => setItems((current) => current.filter((other) => other.key !== item.key))}
            />
          ))}
          {(progress || ready.length > 0) && (
            <div className="movein-create">
              {progress ? (
                <>
                  <span role="status">{say('progress', progress.done, progress.total)}</span>
                  <progress value={progress.done} max={progress.total} />
                </>
              ) : <button className="lib-button is-main" type="button" onClick={createAll}>{say('create', ready.length)}</button>}
            </div>
          )}
        </>
      )}
    </div>
  )
}
