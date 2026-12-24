import { useCallback, useEffect, useState } from 'react'
import Icon from '../components/Icon.jsx'
import { SettingRow, Switch } from '../components/SettingRow.jsx'
import { useText } from '../text.js'
import { askApp } from './appLink.js'
import { formatMegabytes } from './updateNotes.js'
import './desktop.css'

const TEXT = {
  version: { hu: (v) => `VAWES ${v}`, en: (v) => `VAWES ${v}`, zh: (v) => `VAWES ${v}` },
  looking: { hu: 'Frissítés keresése…', en: 'Looking for updates…', zh: '正在检查更新…' },
  newest: { hu: 'Ez a legújabb verzió.', en: 'This is the newest version.', zh: '已是最新版本。' },
  offline: { hu: 'A frissítések most nem érhetők el. Nézd meg az internetkapcsolatot, és próbáld újra.', en: 'Can’t check for updates right now. Check your internet connection and try again.', zh: '暂时无法检查更新。请检查网络后重试。' },
  available: { hu: (v) => `Megjelent a VAWES ${v}.`, en: (v) => `VAWES ${v} is out.`, zh: (v) => `VAWES ${v} 已发布。` },
  downloading: { hu: (n) => `Letöltés: ${n}`, en: (n) => `Downloading: ${n}`, zh: (n) => `正在下载：${n}` },
  installing: { hu: 'Telepítés… az app mindjárt újraindul.', en: 'Installing… the app restarts in a moment.', zh: '正在安装…应用即将重启。' },
  error: { hu: 'A frissítés nem sikerült. Próbáld újra.', en: 'The update failed. Try again.', zh: '更新失败，请重试。' },
  look: { hu: 'Frissítés keresése', en: 'Check for updates', zh: '检查更新' },
  install: { hu: 'Frissítés és újraindítás', en: 'Update and restart', zh: '更新并重启' },
  auto: { hu: 'Automatikus frissítés', en: 'Update automatically', zh: '自动更新' },
  autoText: { hu: 'Az új verziót az app indításakor telepíti, zene közben soha.', en: 'Installs a new version when the app starts, never while music is playing.', zh: '在应用启动时安装新版本，绝不会打断播放。' },
  discord: { hu: 'Dal mutatása Discordon', en: 'Show the song on Discord', zh: '在 Discord 上显示歌曲' },
  discordText: { hu: 'A profilodon látszik, mit hallgatsz.', en: 'Your profile shows what you’re listening to.', zh: '你的个人资料会显示正在听的歌曲。' },
  join: { hu: '„Hallgassuk együtt” gomb Discordon', en: '“Listen along” button on Discord', zh: 'Discord 上的“一起听”按钮' },
  joinText: { hu: 'Bárki láthatja és megnyithatja, de csatlakozni csak az tud, akivel a VAWES-en követitek egymást. Te a saját gombodat nem látod.', en: 'Anyone can see and open it, but only people you follow on VAWES who follow you back can join. You can’t see your own button.', zh: '任何人都能看到并打开，但只有在 VAWES 上与你互相关注的人才能加入。你看不到自己的按钮。' },
}
const working = (state) => state === 'downloading' || state === 'installing'

/** Settings → App: updates and Discord. Desktop app only. */
export default function AppSettings() {
  const say = useText(TEXT)
  const [update, setUpdate] = useState(null)
  const [settings, setSettings] = useState(null)

  const refresh = useCallback(() => askApp('update').then((next) => { if (next) setUpdate(next) }), [])
  useEffect(() => {
    void refresh()
    void askApp('settings').then(setSettings)
    const timer = window.setInterval(refresh, 700)
    return () => window.clearInterval(timer)
  }, [refresh])

  const change = (changes) => {
    const next = { ...settings, ...changes }
    setSettings(next)
    void askApp('settings', next)
  }
  const run = (path) => void askApp(path, {}).then(refresh)

  if (!update || !settings) return null
  const { state, version, received, total, looking, offline } = update
  const text = state === 'downloading' ? say('downloading', total ? `${formatMegabytes(received)} / ${formatMegabytes(total)}` : formatMegabytes(received))
    : state === 'installing' ? say('installing')
      : looking ? say('looking')
        : state === 'error' ? say('error')
          : state === 'available' ? say('available', version)
            : offline ? say('offline') : say('newest')
  const canInstall = state === 'available' || state === 'error'

  return (
    <>
      <div className="as-version">
        <span><strong>{say('version', update.current)}</strong><small role="status">{text}</small></span>
        <button type="button" className={`gm-button ${canInstall ? 'is-main' : ''}`} disabled={looking || working(state)} onClick={() => run(canInstall ? 'update/install' : 'update/check')}>
          <Icon name="download" size={16} />{say(canInstall ? 'install' : 'look')}
        </button>
        {state === 'downloading' && total > 0 && <i style={{ width: `${(received / total) * 100}%` }} />}
      </div>
      <SettingRow title={say('auto')} text={say('autoText')}>
        <Switch label={say('auto')} on={settings.autoUpdate} onClick={() => change({ autoUpdate: !settings.autoUpdate })} />
      </SettingRow>
      <SettingRow title={say('discord')} text={say('discordText')}>
        <Switch label={say('discord')} on={settings.discordPresence} onClick={() => change({ discordPresence: !settings.discordPresence })} />
      </SettingRow>
      {settings.discordPresence && (
        <SettingRow title={say('join')} text={say('joinText')}>
          <Switch label={say('join')} on={settings.discordJoin} onClick={() => change({ discordJoin: !settings.discordJoin })} />
        </SettingRow>
      )}
    </>
  )
}
