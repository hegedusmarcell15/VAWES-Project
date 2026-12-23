import { useCatalog } from '../CatalogContext.jsx'
import Icon from '../components/Icon.jsx'
import { usePrefs } from '../prefs/PrefsContext.jsx'
import { useText } from '../text.js'
import { toast } from '../toast.js'
import { formatTime } from './trim.js'
import './smart.css'

const TEXT = {
  title: { hu: 'Mit hallasz', en: 'What you hear', zh: '你听到的内容' },
  offRecord: { hu: 'Nyom nélküli hallgatás', en: 'Listen off the record', zh: '无痕收听' },
  offRecordText: {
    hu: 'Amíg be van kapcsolva, a lejátszásaid nem kerülnek az előzményekbe és az éves összesítőbe, és mások sem látják, mit hallgatsz.',
    en: 'While this is on, what you play stays out of your history and yearly recap, and others can’t see it.',
    zh: '开启后，你的播放不会进入历史记录和年度回顾，其他人也看不到你在听什么。',
  },
  hideAi: { hu: 'MI-vel készült zene elrejtése', en: 'Hide music made by AI', zh: '隐藏 AI 制作的音乐' },
  hideAiText: {
    hu: 'Kihagyja azokat a dalokat, amelyeket a feltöltő MI-vel készültnek jelölt.',
    en: 'Skips songs that the uploader marked as made with AI.',
    zh: '跳过上传者标记为由 AI 制作的歌曲。',
  },
  blockedSongs: { hu: 'Letiltott dalok', en: 'Blocked songs', zh: '已屏蔽的歌曲' },
  blockedArtists: { hu: 'Letiltott előadók', en: 'Blocked artists', zh: '已屏蔽的艺人' },
  less: { hu: 'Ritkábban ajánlott előadók', en: 'Artists you want less of', zh: '减少播放的艺人' },
  trims: { hu: 'Dalok saját kezdettel vagy véggel', en: 'Songs with your own start or end', zh: '自定义起止时间的歌曲' },
  allow: { hu: 'Feloldás', en: 'Unblock', zh: '取消屏蔽' },
  normal: { hu: 'Visszaállítás', en: 'Reset', zh: '重置' },
  gone: { hu: 'Már nem elérhető', en: 'No longer available', zh: '已不可用' },
  toEnd: { hu: 'végéig', en: 'end', zh: '结尾' },
  empty: { hu: 'Itt jelennek meg a letiltott dalok és előadók. Letiltani a dalok menüjéből tudsz.', en: 'Songs and artists you block appear here. You can block them from a song’s menu.', zh: '屏蔽的歌曲和艺人会显示在这里。可在歌曲菜单中屏蔽。' },
  undone: { hu: 'Visszaállítva.', en: 'Back to normal.', zh: '已恢复。' },
}

/** Off the record, music made by AI, and everything you blocked or changed. */
export default function ListeningSettings() {
  const say = useText(TEXT)
  const { catalog } = useCatalog()
  const {
    prefs, offRecord, setHideAi, setOffRecord, setTrim, toggleBlockedArtist, toggleBlockedSong, toggleLessArtist,
  } = usePrefs()

  const songItem = (id) => {
    const song = catalog.songs.find((item) => String(item.id) === id)
    return { id, name: song?.title ?? say('gone'), detail: song?.artist ?? '' }
  }
  const artistItem = (id) => ({ id, name: catalog.artists.find((item) => String(item.id) === id)?.name ?? say('gone'), detail: '' })
  const trimItem = ([id, trim]) => {
    const item = songItem(id)
    const times = `${formatTime(trim.start)} – ${trim.end ? formatTime(trim.end) : say('toEnd')}`
    return { ...item, detail: item.detail ? `${item.detail} · ${times}` : times }
  }
  const lists = [
    { key: 'blockedSongs', items: prefs.blockedSongs.map(songItem), button: 'allow', run: toggleBlockedSong },
    { key: 'blockedArtists', items: prefs.blockedArtists.map(artistItem), button: 'allow', run: toggleBlockedArtist },
    { key: 'less', items: prefs.lessArtists.map(artistItem), button: 'normal', run: toggleLessArtist },
    { key: 'trims', items: Object.entries(prefs.trims).map(trimItem), button: 'normal', run: (id) => setTrim(id, null) },
  ].filter((list) => list.items.length > 0)

  return (
    <div className="smart-settings">
      <p className="appearance-label">{say('title')}</p>
      <Row title={say('offRecord')} text={say('offRecordText')} on={offRecord} onChange={setOffRecord} />
      <Row title={say('hideAi')} text={say('hideAiText')} on={prefs.hideAi} onChange={setHideAi} />
      {lists.length === 0 && <p className="smart-hint">{say('empty')}</p>}
      {lists.map((list) => (
        <details key={list.key} className="smart-list">
          <summary>
            <span>{say(list.key)}</span>
            <b>{list.items.length}</b>
            <Icon name="chevron" size={18} />
          </summary>
          <ul>
            {list.items.map((item) => (
              <li key={item.id}>
                <span><strong>{item.name}</strong>{item.detail && <small>{item.detail}</small>}</span>
                <button
                  type="button"
                  className="smart-button"
                  aria-label={`${say(list.button)}: ${item.name}`}
                  onClick={() => {
                    list.run(item.id)
                    toast(say('undone'))
                  }}
                >
                  {say(list.button)}
                </button>
              </li>
            ))}
          </ul>
        </details>
      ))}
    </div>
  )
}

function Row({ title, text, on, onChange }) {
  return (
    <div className="appearance-row">
      <span><strong>{title}</strong><small>{text}</small></span>
      <button type="button" role="switch" aria-checked={on} aria-label={title} className={`switch ${on ? 'on' : ''}`} onClick={() => onChange(!on)}>
        <span className="switch-thumb" />
      </button>
    </div>
  )
}
