import { CROSSFADE_MAX, usePlayerActions, usePlayerState } from '../PlayerContext.jsx'
import { useLanguage } from '../LanguageContext.jsx'
import EqCurve from './EqCurve.jsx'
import ListeningSettings from '../smart/ListeningSettings.jsx'
import { EQ_BANDS, EQ_LIMIT, EQ_PRESETS, presetFor } from '../player/eq.js'

const TEXT = {
  crossfade: { hu: 'Átúsztatás', en: 'Crossfade', zh: '淡入淡出' },
  crossfadeOff: { hu: 'Ki: a dalok egymás után szólnak.', en: 'Off: songs play back to back.', zh: '关闭：歌曲依次播放。' },
  crossfadeOn: { hu: 'A dalok ennyi ideig úsznak egymásba.', en: 'Songs blend into each other for this long.', zh: '歌曲之间的过渡时长。' },
  autoplay: { hu: 'Hasonló dalok automatikusan', en: 'Autoplay similar songs', zh: '自动播放相似歌曲' },
  autoplayText: { hu: 'Ha elfogy a lista, hasonló dalokkal folytatja.', en: 'When the queue ends, keep going with similar songs.', zh: '播放列表结束后继续播放相似歌曲。' },
  eq: { hu: 'Hangszínszabályzó', en: 'Equalizer', zh: '均衡器' },
  bass: { hu: 'Mély', en: 'Bass', zh: '低音' },
  mid: { hu: 'Közép', en: 'Mid', zh: '中音' },
  treble: { hu: 'Magas', en: 'Treble', zh: '高音' },
  flat: { hu: 'Semleges', en: 'Flat', zh: '平直' },
  bassPreset: { hu: 'Basszus', en: 'Bass boost', zh: '低音增强' },
  vocal: { hu: 'Ének', en: 'Vocal', zh: '人声' },
  treblePreset: { hu: 'Csillogó', en: 'Treble', zh: '高音增强' },
  loudness: { hu: 'Hangos', en: 'Loudness', zh: '响度' },
  custom: { hu: 'Egyéni', en: 'Custom', zh: '自定义' },
}
const PRESET_LABEL = { flat: 'flat', bass: 'bassPreset', vocal: 'vocal', treble: 'treblePreset', loudness: 'loudness' }

/** Crossfade, autoplay, "what you hear" and equalizer rows for the Settings window. */
export default function PlaybackSettings() {
  const { crossfade, autoplay, eq } = usePlayerState()
  const { setCrossfade, setAutoplay, setEq } = usePlayerActions()
  const { language } = useLanguage()
  const say = (key) => TEXT[key]?.[language] ?? TEXT[key].en
  const preset = presetFor(eq)
  const signed = (value) => (value > 0 ? `+${value}` : String(value))

  return (
    <div className="playback-settings">
      <div className="appearance-row crossfade-row">
        <span>
          <strong>{say('crossfade')} <b className="setting-value">{crossfade ? `${crossfade} s` : '—'}</b></strong>
          <small>{crossfade ? say('crossfadeOn') : say('crossfadeOff')}</small>
        </span>
      </div>
      <input
        className="setting-range"
        type="range"
        min="0"
        max={CROSSFADE_MAX}
        step="1"
        value={crossfade}
        aria-label={say('crossfade')}
        aria-valuetext={crossfade ? `${crossfade} s` : say('crossfadeOff')}
        style={{ '--fill': `${(crossfade / CROSSFADE_MAX) * 100}%` }}
        onChange={(event) => setCrossfade(event.target.value)}
      />

      <div className="appearance-row autoplay-row">
        <span><strong>{say('autoplay')}</strong><small>{say('autoplayText')}</small></span>
        <button
          type="button"
          role="switch"
          aria-checked={autoplay}
          aria-label={say('autoplay')}
          className={`switch ${autoplay ? 'on' : ''}`}
          onClick={() => setAutoplay(!autoplay)}
        >
          <span className="switch-thumb" />
        </button>
      </div>

      <ListeningSettings />

      <p className="appearance-label">{say('eq')}</p>
      <EqCurve eq={eq} />
      <div className="eq-presets" role="group" aria-label={say('eq')}>
        {Object.keys(EQ_PRESETS).map((key) => (
          <button key={key} type="button" className={`chip ${preset === key ? 'on' : ''}`} aria-pressed={preset === key} onClick={() => setEq(EQ_PRESETS[key])}>
            {say(PRESET_LABEL[key])}
          </button>
        ))}
        {preset === 'custom' && <span className="chip on is-static">{say('custom')}</span>}
      </div>
      <div className="eq-bands">
        {EQ_BANDS.map(({ key }) => (
          <label key={key} className="eq-band">
            <span className="eq-band-head"><span>{say(key)}</span><b>{signed(eq[key])} dB</b></span>
            <input
              className="setting-range"
              type="range"
              min={-EQ_LIMIT}
              max={EQ_LIMIT}
              step="1"
              value={eq[key]}
              style={{ '--fill': `${((eq[key] + EQ_LIMIT) / (EQ_LIMIT * 2)) * 100}%` }}
              onChange={(event) => setEq({ [key]: Number(event.target.value) })}
              onDoubleClick={() => setEq({ [key]: 0 })}
            />
          </label>
        ))}
      </div>
    </div>
  )
}
