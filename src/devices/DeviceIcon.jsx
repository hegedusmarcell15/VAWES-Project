/** A phone or a computer. */
export default function DeviceIcon({ kind, size = 20 }) {
  return (
    <svg className="dev-icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {kind === 'phone'
        ? <><rect x="7" y="3" width="10" height="18" rx="2.4" /><path d="M11 17.8h2" /></>
        : <><rect x="3.5" y="4.8" width="17" height="11.4" rx="2" /><path d="M9 19.6h6M12 16.4v3" /></>}
    </svg>
  )
}
