import { createPortal } from 'react-dom'
import { useLanguage } from '../LanguageContext.jsx'
import Icon from './Icon.jsx'
import ProfileAvatar from '../profile/ProfileAvatar.jsx'
import ProfileName from '../profile/ProfileName.jsx'
import TagPicker from './TagPicker.jsx'
import { GROUPS, labelFor, optionOf, uiText } from '../profile/catalog.js'

// A small sample of each option, so people choose by looking.
function Swatch({ group, id, initial, draft }) {
  if (group === 'accent') return <span className="pfc-dot" data-accent={id} />
  if (group === 'nameEffect') return <ProfileName as="span" name="Aa" effect={id} className="pfc-name" />
  const style = { avatarShape: draft.avatarShape, [group]: id }
  return (
    <ProfileAvatar style={style} size={54} playing className="pfc-avatar">
      <span className="pfc-initial">{initial}</span>
    </ProfileAvatar>
  )
}

export default function ProfileCustomizer({ draft, ownedTags = [], initial, busy, dirty, onChange, onSave, onCancel, onReset }) {
  const { language } = useLanguage()
  const roundFrame = optionOf('avatarFrame', draft.avatarFrame)?.round
  // Rendered on <body>, so the player and the phone tab bar can't cover it.
  return createPortal(
    <aside className="pf-customizer" role="dialog" aria-label={uiText('title', language)} data-accent={draft.accent}>
      <header className="pfc-head">
        <div>
          <strong>{uiText('title', language)}</strong>
          <small>{uiText('hint', language)}</small>
        </div>
        <button className="pfc-close" type="button" onClick={onCancel} aria-label={uiText('cancel', language)}><Icon name="close" size={16} /></button>
      </header>

      <div className="pfc-body">
        {GROUPS.map((group) => (
          <section key={group.key} className="pfc-group" data-group={group.key}>
            <h3>{labelFor(group.title, language)}</h3>
            <div className="pfc-options">
              {group.options.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  title={labelFor(option.label, language)}
                  className={`pfc-option ${draft[group.key] === option.id ? 'selected' : ''}`}
                  aria-pressed={draft[group.key] === option.id}
                  onClick={() => onChange({ [group.key]: option.id })}
                >
                  <Swatch group={group.key} id={option.id} initial={initial} draft={draft} />
                  <span className="pfc-label">{labelFor(option.label, language)}</span>
                </button>
              ))}
            </div>
            {group.key === 'avatarShape' && roundFrame && <p className="pfc-note">{uiText('round', language)}</p>}
          </section>
        ))}

        <TagPicker owned={ownedTags} draft={draft} onChange={onChange} language={language} />
      </div>

      <footer className="pfc-foot">
        <button className="chip" type="button" onClick={onReset} disabled={busy}>{uiText('reset', language)}</button>
        <span className="pfc-spacer" />
        <button className="chip" type="button" onClick={onCancel} disabled={busy}>{uiText('cancel', language)}</button>
        <button className="chip on" type="button" onClick={onSave} disabled={busy || !dirty}>{uiText('save', language)}</button>
      </footer>
    </aside>,
    document.body,
  )
}
