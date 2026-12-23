// Two icons for the playlist pages, drawn like the ones in components/Icon.jsx.
function Glyph({ size, children }) {
  return (
    <svg className="icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  )
}

export const ColumnsIcon = ({ size = 18 }) => <Glyph size={size}><rect x="3.6" y="5" width="7" height="14" rx="2" /><rect x="13.4" y="5" width="7" height="14" rx="2" /></Glyph>
export const HistoryIcon = ({ size = 18 }) => <Glyph size={size}><path d="M4.6 9.2a8 8 0 1 1-.5 4" /><path d="M4.2 4.8v4.6h4.6" /><path d="M12 8v4.4l3 1.8" /></Glyph>
