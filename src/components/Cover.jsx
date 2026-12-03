import { memo, useEffect, useState } from 'react'
import { COLORS } from '../catalogUtils.js'
import { apiBaseUrl } from '../api/client.js'

const apiOrigin = apiBaseUrl.replace(/\/api\/?$/, '')

// Uploaded covers are stored as API-relative paths; resolve them against the
// API origin. External (http/https) artwork URLs pass through untouched.
export function resolveCoverSrc(image) {
  if (!image) return image
  if (image.startsWith('/api/') || image.startsWith('/api')) return apiOrigin + image
  return image
}

function Cover({ color, size = 'md', image }) {
  // If the image can't be loaded (missing file, unreachable host) show the
  // colored placeholder instead of the browser's broken-image icon.
  const [failed, setFailed] = useState(false)
  useEffect(() => { setFailed(false) }, [image])
  return (
    <span
      className={`cover ${size}`}
      style={{
        '--c': `var(--${COLORS[color] ? color : 'violet'}, ${COLORS[color] ?? COLORS.violet})`,
        '--cover-image': 'none',
      }}
    >
      {image && !failed && <img src={resolveCoverSrc(image)} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setFailed(true)} />}
    </span>
  )
}

export default memo(Cover)

