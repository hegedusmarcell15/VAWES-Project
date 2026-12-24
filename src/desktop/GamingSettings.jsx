import { useEffect, useState } from 'react'
import { useCatalog } from '../CatalogContext.jsx'
import Dropdown from '../components/Dropdown.jsx'
import Icon from '../components/Icon.jsx'
import { Choices, SettingRow, Switch } from '../components/SettingRow.jsx'
import { usePlayerState } from '../PlayerContext.jsx'
import { useText } from '../text.js'
import { askApp } from './appLink.js'
import { DEFAULT_KEYS, changeGame, changeGaming, keyNames, setGamingStatus, shortcutFrom, useGaming } from './gaming.js'
import './desktop.css'

const TEXT = {
  shortcuts: { hu: 'Gyorsbillentyűk játék közben', en: 'Shortcuts while you play', zh: '游戏中的快捷键' },
  shortcutsText: { hu: 'Bármelyik programban működnek, akkor is, ha a VAWES be van zárva az óra mellé.', en: 'They work in every program, even when VAWES is closed to the icon by the clock.', zh: '在任何程序中都有效，即使 VAWES 已收起到时钟旁。' },
  toggle: { hu: 'Lejátszás / szünet', en: 'Play / pause', zh: '播放 / 暂停' },
  next: { hu: 'Következő dal', en: 'Next song', zh: '下一首' },
  previous: { hu: 'Előző dal', en: 'Previous song', zh: '上一首' },
  louder: { hu: 'Hangosabb', en: 'Louder', zh: '调高音量' },
  quieter: { hu: 'Halkabb', en: 'Quieter', zh: '调低音量' },
  change: { hu: 'Kattints, és nyomd le az új billentyűket', en: 'Click, then press the new keys', zh: '点击后按下新的按键' },
  press: { hu: 'Nyomd le… (Esc: mégse)', en: 'Press keys… (Esc cancels)', zh: '请按键…（Esc 取消）' },
  taken: { hu: 'Ezt már egy másik program használja. Válassz másikat.', en: 'Another program already uses this. Choose a different one.', zh: '已被其他程序占用，请换一个。' },
  reset: { hu: 'Eredeti billentyűk', en: 'Original keys', zh: '恢复默认按键' },
  card: { hu: 'Dalkártya a játék felett', en: 'Song card over the game', zh: '游戏上方的歌曲卡片' },
  cardText: { hu: 'Új dalnál pár másodpercre megjelenik a sarokban. A teljes képernyős játékokat állítsd „keret nélküli ablakra”, különben nem látszik.', en: 'Appears in the corner for a few seconds with each new song. Set full-screen games to “borderless window”, or it can’t be seen.', zh: '每首新歌会在角落显示几秒。全屏游戏请设为“无边框窗口”，否则无法显示。' },
  quiet: { hu: 'Halkítás, ha valaki beszél', en: 'Quieter when someone talks', zh: '有人说话时降低音量' },
  quietText: { hu: 'Discordon és TeamSpeaken működik. Csak a hangerőt figyeli, semmit sem vesz fel.', en: 'Works with Discord and TeamSpeak. It only checks how loud they are and records nothing.', zh: '适用于 Discord 和 TeamSpeak。只检测音量，不会录音。' },
  quiet1: { hu: 'Ki', en: 'Off', zh: '关' },
  quiet05: { hu: 'Kicsit', en: 'A bit', zh: '稍低' },
  quiet025: { hu: 'Nagyon', en: 'A lot', zh: '较低' },
  quiet008: { hu: 'Alig szól', en: 'Barely on', zh: '极低' },
  games: { hu: 'Lejátszási lista játékonként', en: 'A playlist for each game', zh: '每个游戏的歌单' },
  gamesText: { hu: 'Ha megnyitod a játékot, elindul a listája. Ha bezárod, visszaáll a hangerőd.', en: 'Open the game and its playlist starts. Close it and your volume goes back.', zh: '打开游戏时播放对应歌单，关闭后恢复音量。' },
  add: { hu: 'Játék hozzáadása', en: 'Add a game', zh: '添加游戏' },
  openNow: { hu: 'Most nyitva', en: 'Open now', zh: '当前打开' },
  known: { hu: 'Népszerű játékok', en: 'Popular games', zh: '热门游戏' },
  find: { hu: 'Játék keresése', en: 'Find a game', zh: '搜索游戏' },
  notFound: { hu: 'Nincs a listában? Indítsd el a játékot, és itt megjelenik.', en: 'Not here? Start the game and it will show up.', zh: '没有找到？启动游戏后就会显示。' },
  noList: { hu: 'Nem indít zenét', en: 'Doesn’t start music', zh: '不播放音乐' },
  running: { hu: 'Most fut', en: 'Running now', zh: '正在运行' },
  playlistFor: { hu: (game) => `Lista ehhez: ${game}`, en: (game) => `Playlist for ${game}`, zh: (game) => `${game} 的歌单` },
  ownVolume: { hu: 'Saját hangerő', en: 'Its own volume', zh: '单独音量' },
  remove: { hu: (game) => `${game} eltávolítása`, en: (game) => `Remove ${game}`, zh: (game) => `移除 ${game}` },
}

/** Settings → Games. Desktop app only. */
export default function GamingSettings() {
  const { gaming, taken } = useGaming()
  const say = useText(TEXT)
  const changed = Object.entries(DEFAULT_KEYS).some(([action, key]) => gaming.keys[action] !== key)

  return (
    <>
      <SettingRow title={say('shortcuts')} text={say('shortcutsText')}>
        <Switch label={say('shortcuts')} on={gaming.shortcuts} onClick={() => changeGaming({ shortcuts: !gaming.shortcuts })} />
      </SettingRow>
      {gaming.shortcuts && (
        <div className="gm-keys">
          {Object.keys(DEFAULT_KEYS).map((action) => (
            <KeyRow key={action} action={action} label={say(action)} taken={taken.includes(action)} />
          ))}
          {changed && <button type="button" className="gm-link" onClick={() => changeGaming({ keys: DEFAULT_KEYS })}>{say('reset')}</button>}
        </div>
      )}
      <SettingRow title={say('card')} text={say('cardText')}>
        <Switch label={say('card')} on={gaming.card} onClick={() => changeGaming({ card: !gaming.card })} />
      </SettingRow>
      <SettingRow title={say('quiet')} text={say('quietText')}>
        <Choices
          label={say('quiet')}
          value={gaming.quiet}
          onChange={(quiet) => changeGaming({ quiet })}
          options={[[1, say('quiet1')], [0.5, say('quiet05')], [0.25, say('quiet025')], [0.08, say('quiet008')]]}
        />
      </SettingRow>
      <Games />
    </>
  )
}

function KeyRow({ action, label, taken }) {
  const { gaming } = useGaming()
  const say = useText(TEXT)
  const [typing, setTyping] = useState(false)

  useEffect(() => {
    if (!typing) return undefined
    setGamingStatus({ typing: true })
    const onKey = (event) => {
      event.preventDefault()
      event.stopPropagation()
      if (event.key === 'Escape') { setTyping(false); return }
      const shortcut = shortcutFrom(event)
      if (!shortcut) return
      // The same keys can't do two things: the other one gets this one's old keys.
      const other = Object.keys(gaming.keys).find((key) => key !== action && gaming.keys[key] === shortcut)
      changeGaming({ keys: { ...gaming.keys, ...(other && { [other]: gaming.keys[action] }), [action]: shortcut } })
      setTyping(false)
    }
    window.addEventListener('keydown', onKey, true)
    return () => {
      window.removeEventListener('keydown', onKey, true)
      setGamingStatus({ typing: false })
    }
  }, [typing])

  return (
    <div className="gm-key">
      <span>{label}{taken && !typing && <small role="alert">{say('taken')}</small>}</span>
      <button type="button" className={typing ? 'is-typing' : ''} title={say('change')} aria-label={`${label}: ${say('change')}`} onClick={() => setTyping(!typing)} onBlur={() => setTyping(false)}>
        {typing ? say('press') : keyNames(gaming.keys[action]).map((key) => <kbd key={key}>{key}</kbd>)}
      </button>
    </div>
  )
}

function Games() {
  const { gaming, running } = useGaming()
  const { catalog } = useCatalog()
  const { volume } = usePlayerState()
  const say = useText(TEXT)
  const [adding, setAdding] = useState(false)
  const playlists = [
    { value: '', label: say('noList') },
    ...catalog.playlists.filter((list) => list.song_ids?.length).map((list) => ({ value: String(list.id), label: list.name })),
  ]

  return (
    <section className="gm-games">
      <SettingRow title={say('games')} text={say('gamesText')}>
        <button type="button" className="gm-button" aria-expanded={adding} onClick={() => setAdding(!adding)}><Icon name={adding ? 'close' : 'plus'} size={16} />{say('add')}</button>
      </SettingRow>
      {adding && (
        <GamePicker
          has={(exe) => gaming.games.some((game) => game.exe === exe)}
          onPick={({ exe, name }) => {
            changeGaming({ games: [...gaming.games, { exe, name }] })
            setAdding(false)
          }}
        />
      )}
      <ul>
        {gaming.games.map((game) => (
          <li key={game.exe} className="gm-game">
            <div className="gm-game-name">
              <strong>{game.name}</strong>
              {running.includes(game.exe) && <small>{say('running')}</small>}
            </div>
            <Dropdown
              value={game.playlistId ?? ''}
              options={playlists}
              ariaLabel={say('playlistFor', game.name)}
              onChange={(value) => changeGame(game.exe, { playlistId: value || null })}
            />
            <button type="button" className="gm-remove" aria-label={say('remove', game.name)} title={say('remove', game.name)} onClick={() => changeGaming({ games: gaming.games.filter((item) => item !== game) })}><Icon name="trash" size={17} /></button>
            <div className="gm-volume">
              <label>
                <input type="checkbox" checked={game.volume != null} onChange={() => changeGame(game.exe, { volume: game.volume == null ? volume : null })} />
                {say('ownVolume')}
              </label>
              {game.volume != null && (
                <>
                  <input
                    type="range"
                    className="setting-range"
                    min="0"
                    max="1"
                    step="0.05"
                    value={game.volume}
                    aria-label={`${say('ownVolume')}: ${game.name}`}
                    style={{ '--fill': `${game.volume * 100}%` }}
                    onChange={(event) => changeGame(game.exe, { volume: Number(event.target.value) })}
                  />
                  <b>{Math.round(game.volume * 100)}%</b>
                </>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}

function GamePicker({ has, onPick }) {
  const say = useText(TEXT)
  const [programs, setPrograms] = useState(null)
  const [query, setQuery] = useState('')

  // A game started now appears by itself.
  useEffect(() => {
    let active = true
    const load = () => askApp('programs').then((list) => { if (active && list) setPrograms(list) })
    void load()
    const timer = window.setInterval(load, 3000)
    return () => { active = false; window.clearInterval(timer) }
  }, [])

  if (!programs) return null
  const wanted = query.trim().toLowerCase()
  const fits = (program) => !has(program.exe) && (program.name.toLowerCase().includes(wanted) || program.exe.includes(wanted))
  const open = programs.open.filter(fits)
  const known = programs.games.filter((game) => fits(game) && !open.some((item) => item.exe === game.exe))
  const group = (title, list) => list.length > 0 && (
    <>
      <p>{title}</p>
      {list.map((program) => (
        <button key={program.exe} type="button" onClick={() => onPick(program)}><span>{program.name}</span><small>{program.exe}</small></button>
      ))}
    </>
  )

  return (
    <div className="gm-picker">
      <label><Icon name="search" size={16} /><input type="text" autoFocus value={query} placeholder={say('find')} aria-label={say('find')} onChange={(event) => setQuery(event.target.value)} /></label>
      <div>
        {group(say('openNow'), open)}
        {group(say('known'), known)}
        <p>{say('notFound')}</p>
      </div>
    </div>
  )
}
