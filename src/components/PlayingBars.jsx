export default function PlayingBars({ active = false, className = '' }) {
  return (
    <span className={`playing-bars ${active ? 'is-playing' : ''} ${className}`.trim()} aria-hidden="true">
      {[0, 1, 2, 3].map((index) => (
        <i
          key={index}
          style={{
            animationDelay: `${index * -0.17}s`,
            animationDuration: `${0.78 + index * 0.09}s`,
          }}
        />
      ))}
    </span>
  )
}
