import { apiGet } from './client.js'

// Shared helpers for profile photos / banners, used by the profile page, the
// account menu and the sidebar so everything talks to the same server-side
// avatar instead of a copy that only lives in one browser.

const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif']
const MAX_IMAGE_BYTES = 5 * 1024 * 1024

/** Returns a translation key describing what is wrong with the file, or '' if it is fine. */
export function imageProblem(file) {
  if (!file) return 'avatarReadError'
  if (!IMAGE_TYPES.includes(file.type)) return 'imageTypeError'
  if (file.size > MAX_IMAGE_BYTES) return 'avatarSizeError'
  return ''
}

/**
 * Downscales large photos before upload so avatars load quickly everywhere.
 * GIFs (animation) and already-small images are sent untouched.
 */
export async function shrinkImage(file, maxSide = 512) {
  if (file.type === 'image/gif') return file
  const url = URL.createObjectURL(file)
  try {
    const image = await new Promise((resolve, reject) => {
      const element = new Image()
      element.onload = () => resolve(element)
      element.onerror = reject
      element.src = url
    })
    const scale = Math.min(1, maxSide / Math.max(image.naturalWidth, image.naturalHeight))
    if (scale === 1 && file.size <= 1024 * 1024) return file
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
    const context = canvas.getContext('2d')
    if (!context) return file
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    const keepPng = file.type === 'image/png' // keeps transparency
    const type = keepPng ? 'image/png' : 'image/jpeg'
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, type, 0.85))
    if (!blob || blob.size >= file.size) return file
    return new File([blob], keepPng ? 'avatar.png' : 'avatar.jpg', { type })
  } catch {
    return file
  } finally {
    URL.revokeObjectURL(url)
  }
}

/** kind: 'avatar' | 'banner'. Resolves with { url }. */
export function uploadProfileImage(kind, file) {
  const form = new FormData()
  form.append('file', file)
  return apiGet(`profiles/me/${kind}`, { method: 'POST', body: form })
}

export function clearProfileImage(kind) {
  const body = kind === 'avatar' ? { clearAvatar: true } : { clearCover: true }
  return apiGet('profiles/me', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

export function saveBio(bio) {
  return apiGet('profiles/me', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ bio }),
  })
}

export function saveProfileStyle(style) {
  return apiGet('profiles/me', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ style }),
  })
}
