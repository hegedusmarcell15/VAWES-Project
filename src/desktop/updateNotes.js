// The changelog of a desktop update, from latest.json "notes".
// The release script writes it as JSON in the same shape as a What's new entry:
//   { title: {hu,en}, intro: {hu,en}, features: [{ icon, title: {hu,en}, text: {hu,en} }] }
// Plain text also works: every "- line" becomes one item.

const ICONS = new Set(['sparkle', 'music', 'heart', 'shield', 'lock', 'download', 'settings', 'users', 'disc', 'queue', 'globe', 'check', 'edit', 'upload', 'text', 'search', 'library', 'volume'])

const text = (value) => (typeof value === 'string' ? { hu: value, en: value } : value && typeof value === 'object' ? value : null)

export function parseUpdateNotes(notes) {
  if (!notes || typeof notes !== 'string') return { title: null, intro: null, features: [] }
  try {
    const parsed = JSON.parse(notes)
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      const features = Array.isArray(parsed.features) ? parsed.features : []
      return {
        title: text(parsed.title),
        intro: text(parsed.intro),
        features: features
          .filter((item) => item && (item.title || item.text))
          .slice(0, 8)
          .map((item) => ({
            icon: ICONS.has(item.icon) ? item.icon : 'sparkle',
            title: text(item.title) ?? { hu: '', en: '' },
            text: text(item.text) ?? { hu: '', en: '' },
          })),
      }
    }
  } catch { /* not JSON: plain text below */ }
  const lines = notes.split(/\r?\n/).map((line) => line.trim()).filter(Boolean)
  const items = lines.filter((line) => /^[-*•]\s+/.test(line)).map((line) => line.replace(/^[-*•]\s+/, ''))
  const intro = lines.filter((line) => !/^[-*•]\s+/.test(line)).join(' ')
  return {
    title: null,
    intro: intro ? text(intro) : null,
    features: items.slice(0, 8).map((item) => ({ icon: 'sparkle', title: text(item), text: { hu: '', en: '' } })),
  }
}

export function formatMegabytes(bytes) {
  return `${(Math.max(0, bytes) / (1024 * 1024)).toFixed(1)} MB`
}
