import { useState } from 'react'
import { useLanguage } from '../LanguageContext.jsx'
import Icon from './Icon.jsx'
import ProfileAvatar from '../profile/ProfileAvatar.jsx'
import ProfileBackdrop from '../profile/ProfileBackdrop.jsx'
import ProfileBanner from '../profile/ProfileBanner.jsx'
import ProfileName from '../profile/ProfileName.jsx'
import { GROUPS, TABS, isOwnerOnly, labelFor, uiText } from '../profile/catalog.js'

const AVATAR_GROUPS = new Set(['avatarShape', 'avatarFrame', 'aura'])
const BANNER_GROUPS = new Set(['bannerFrame', 'bannerEffect'])

// A small live sample of each option, so people choose by looking. Samples stay still (one rest
// frame, no animation loop) unless the option is hovered, focused or selected.
function Swatch({ group, option, initial, draft, still }) {
  const id = option.id
  if (group === 'accent') return <span className="pfc-dot" data-accent={id} />
  if (AVATAR_GROUPS.has(group)) {
    // Each sample shows only its own group on the shape picked so far.
    const style = { avatarShape: draft.avatarShape, accent: draft.accent, [group]: id }
    return (
      <ProfileAvatar style={style} size={44} still={still} className="pfc-avatar">
        <span className="pfc-initial">{initial}</span>
      </ProfileAvatar>
    )
  }
  if (BANNER_GROUPS.has(group)) {
    const style = { bannerFrame: 'none', bannerEffect: 'none', accent: draft.accent, [group]: id }
    return <ProfileBanner as="span" style={style} still={still} className="pfc-banner" />
  }
  if (group === 'backdrop') {
    return <span className="pfc-back"><ProfileBackdrop backdrop={id} still={still} /></span>
  }
  return <ProfileName as="span" name="Aa" effect={id} still={still} className="pfc-name" />
}

/** The little marks in an option's corner: reacts to music, makes the avatar round, owner only. */
function Badges({ option, language }) {
  const owner = option.owner || isOwnerOnly(option.id)
  if (!option.music && !option.round && !owner) return null
  return (
    <span className="pfc-badges">
      {option.music && <span title={uiText('music', language)} aria-label={uiText('music', language)}>♪</span>}
      {option.round && <span title={uiText('round', language)} aria-label={uiText('round', language)}>◯</span>}
      {owner && <span className="pfc-crown" title={uiText('ownerOnly', language)} aria-label={uiText('ownerOnly', language)}>♛</span>}
    </span>
  )
}

export default function ProfileCustomizer({ draft, isOwner, initial, busy, dirty, onChange, onSave, onCancel, onReset }) {
  const { language } = useLanguage()
  const [tab, setTab] = useState('avatar')
  const [live, setLive] = useState('') // "group:id" of the hovered or focused option
  const groups = GROUPS.filter((group) => group.tab === tab)
  return (
    <aside className="pf-customizer" role="dialog" aria-label={uiText('title', language)}>
      <header className="pfc-head">
        <div>
          <strong>{uiText('title', language)}</strong>
          <small>{uiText('hint', language)}</small>
        </div>
        <button className="pfc-close" type="button" onClick={onCancel} aria-label={uiText('cancel', language)}><Icon name="close" size={16} /></button>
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
              {group.options.map((option) => {
                const owner = option.owner || isOwnerOnly(option.id)
                const locked = owner && !isOwner
                const selected = draft[group.key] === option.id
                const key = `${group.key}:${option.id}`
                const label = labelFor(option.label, language)
                return (
                  <button
                    key={option.id}
                    type="button"
                    className={`pfc-option ${selected ? 'selected' : ''} ${locked ? 'locked' : ''}`}
                    aria-pressed={selected}
                    disabled={locked}
                    title={locked ? uiText('ownerOnly', language) : label}
                    onClick={() => onChange({ [group.key]: option.id })}
                    onPointerEnter={() => setLive(key)}
                    onPointerLeave={() => setLive((current) => (current === key ? '' : current))}
                    onFocus={() => setLive(key)}
                    onBlur={() => setLive((current) => (current === key ? '' : current))}
                  >
                    <Swatch group={group.key} option={option} initial={initial} draft={draft} still={!selected && live !== key} />
                    <span className="pfc-label">{label}</span>
                    <Badges option={option} language={language} />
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
        <button className="chip" type="button" onClick={onCancel} disabled={busy}>{uiText('cancel', language)}</button>
        <button className="chip on" type="button" onClick={onSave} disabled={busy || !dirty}>{uiText('save', language)}</button>
      </footer>
    </aside>
  )
}
