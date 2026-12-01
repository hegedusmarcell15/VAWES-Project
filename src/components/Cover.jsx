import { memo } from 'react'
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
  return (
    <span
      className={`cover ${size}`}
      style={{
        '--c': `var(--${COLORS[color] ? color : 'violet'}, ${COLORS[color] ?? COLORS.violet})`,
        '--cover-image': 'none',
      }}
    >
      {image && <img src={resolveCoverSrc(image)} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" />}
    </span>
  )
}

export default memo(Cover)

