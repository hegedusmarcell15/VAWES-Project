import { useState } from 'react'
import { useLanguage } from '../LanguageContext.jsx'
import Icon from './Icon.jsx'
import AvatarGear from './AvatarGear.jsx'
import { OPTION_GROUPS, TABS, isOwnerOnly, labelFor, uiText } from '../profileStyle.js'

// Little visual sample for each option so people choose by looking, not reading.
function Swatch({ group, id, initial, draft }) {
  if (group === 'accent') return <span className="pfc-dot" data-accent={id} />
  if (group === 'avatarShape') return <span className="pfc-shape" data-shape={id} />
  if (group === 'avatarFrame' || group === 'avatarGear') {
    const frame = group === 'avatarFrame' ? id : 'none'
    const gear = group === 'avatarGear' ? id : 'none'
    return (
      <span className="pfc-avatar pfc-has-deco pf-ringed" data-frame="none" data-shape={group === 'avatarFrame' && id === 'none' ? draft.avatarShape : 'circle'}>
        <AvatarGear frame={frame} gear={gear} layer="back" />
        <span className="pfc-av-in"><span>{initial}</span></span>
        <AvatarGear frame={frame} gear={gear} layer="front" />
      </span>
    )
  }
  if (group === 'bannerFrame') return <span className="pfc-banner pf-bannered" data-banner-frame={id} />
  if (group === 'bannerEffect') return <span className="pfc-banner pf-bannered" data-banner-fx={id} />
  if (group === 'backdrop') return <span className="pfc-back" data-backdrop={id} />
  const text = id === 'wave'
    ? ['A', 'a'].map((ch, i) => <span key={i} style={{ '--i': i }}>{ch}</span>)
    : 'Aa'
  return <span className="pfc-name" data-name-fx={id} data-text="Aa" style={{ '--n': 2 }}>{text}</span>
}

export default function ProfileCustomizer({ draft, isOwner, initial, busy, dirty, onChange, onSave, onCancel, onReset }) {
  const { language } = useLanguage()
  const [tab, setTab] = useState('avatar')
  const groups = OPTION_GROUPS.filter((group) => group.tab === tab)
  return (
    <aside className="pf-customizer" role="dialog" aria-label={uiText('title', language)}>
      <header className="pfc-head">
        <div>
          <strong>{uiText('title', language)}</strong>
          <small>{uiText('hint', language)}</small>
        </div>
        <button className="pfc-close" type="button" onClick={onCancel} aria-label="Close"><Icon name="close" size={16} /></button>
      </header>

      <div className="pfc-tabs" role="tablist">
        {TABS.map((item) => (
          <button key={item.key} type="button" role="tab" aria-selected={tab === item.key} className={`pfc-tab ${tab === item.key ? 'on' : ''}`} onClick={() => setTab(item.key)}>
            {labelFor(item.title, language)}
          </button>
        ))}
      </div>

      <div className="pfc-body">
        {groups.map((group) => (
          <section key={group.key} className="pfc-group" data-group={group.key}>
            <h3>{labelFor(group.title, language)}</h3>
            <div className="pfc-options">
              {group.options.map(([id, label]) => {
                const locked = isOwnerOnly(id) && !isOwner
                const selected = draft[group.key] === id
                return (
                  <button
                    key={id}
                    type="button"
                    className={`pfc-option ${selected ? 'selected' : ''} ${locked ? 'locked' : ''} ${isOwnerOnly(id) ? 'owner' : ''}`}
                    aria-pressed={selected}
                    disabled={locked}
                    title={locked ? uiText('ownerOnly', language) : labelFor(label, language)}
                    onClick={() => onChange({ [group.key]: id })}
                  >
                    <Swatch group={group.key} id={id} initial={initial} draft={draft} />
                    <span className="pfc-label">{labelFor(label, language)}</span>
                    {isOwnerOnly(id) && <span className="pfc-crown" aria-hidden="true">♛</span>}
                  </button>
                )
              })}
            </div>
          </section>
        ))}

        {isOwner && tab === 'name' && (
          <label className="pfc-toggle">
            <input type="checkbox" checked={draft.showOwnerTag} onChange={(event) => onChange({ showOwnerTag: event.target.checked })} />
            <span>{uiText('ownerTag', language)}</span>
          </label>
        )}
      </div>

      <footer className="pfc-foot">
        <button className="chip" type="button" onClick={onReset} disabled={busy}>{uiText('reset', language)}</button>
        <span className="pfc-spacer" />
        <button className="chip" type="button" onClick={onCancel} disabled={busy}>{language === 'hu' ? 'Mégse' : language === 'zh' ? '取消' : 'Cancel'}</button>
        <button className="chip on" type="button" onClick={onSave} disabled={busy || !dirty}>{language === 'hu' ? 'Mentés' : language === 'zh' ? '保存' : 'Save'}</button>
      </footer>
    </aside>
  )
}
