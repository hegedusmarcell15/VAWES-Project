import { useLanguage } from '../LanguageContext.jsx'
import Icon from './Icon.jsx'
import { OPTION_GROUPS, isOwnerOnly, labelFor, uiText } from '../profileStyle.js'

// Little visual sample for each option so people choose by looking, not reading.
function Swatch({ group, id, initial }) {
  if (group === 'accent') return <span className="pfc-dot" data-accent={id} />
  if (group === 'avatarFrame') {
    return <span className="pfc-avatar pf-ringed" data-frame={id}><span>{initial}</span></span>
  }
  if (group === 'bannerFrame') return <span className="pfc-banner pf-bannered" data-banner-frame={id} />
  if (group === 'bannerEffect') return <span className="pfc-banner pf-bannered" data-banner-fx={id} />
  return <span className="pfc-name" data-name-fx={id}>Aa</span>
}

export default function ProfileCustomizer({ draft, isOwner, initial, busy, dirty, onChange, onSave, onCancel, onReset }) {
  const { language } = useLanguage()
  return (
    <aside className="pf-customizer" role="dialog" aria-label={uiText('title', language)}>
      <header className="pfc-head">
        <div>
          <strong>{uiText('title', language)}</strong>
          <small>{uiText('hint', language)}</small>
        </div>
        <button className="pfc-close" type="button" onClick={onCancel} aria-label={uiText('close', language)}><Icon name="close" size={16} /></button>
      </header>

      <div className="pfc-body">
        {OPTION_GROUPS.map((group) => (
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
                    <Swatch group={group.key} id={id} initial={initial} />
                    <span className="pfc-label">{labelFor(label, language)}</span>
                    {isOwnerOnly(id) && <span className="pfc-crown" aria-hidden="true">♛</span>}
                  </button>
                )
              })}
            </div>
          </section>
        ))}

        {isOwner && (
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
