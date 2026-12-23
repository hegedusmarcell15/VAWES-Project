// Splits a name into words and letters, so "Wave" can lift the letters one after another.
function Letters({ name }) {
  let index = 0
  return name.split(' ').map((word, w) => (
    <span key={w} aria-hidden="true">
      {w > 0 && ' '}
      <span className="pn-word">
        {[...new Intl.Segmenter().segment(word)].map(({ segment }) => {
          index += 1
          return <span key={index} className="pn-letter" style={{ '--i': index }}>{segment}</span>
        })}
      </span>
    </span>
  ))
}

/** The display name with its style (painted and animated by profile.css). */
export default function ProfileName({ name, effect = 'none', as: Tag = 'h1', className = '' }) {
  const split = effect === 'wave'
  return (
    <Tag className={`pn ${className}`.trim()} data-effect={effect} data-text={name} aria-label={split ? name : undefined}>
      {split ? <Letters name={name} /> : name}
    </Tag>
  )
}
