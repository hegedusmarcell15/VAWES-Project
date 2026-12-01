export const COLORS = {
  violet: '#7c5cff',
  cyan: '#2dd4ff',
  pink: '#ff4fd8',
  orange: '#ff8c5a',
  green: '#5fd35f',
  blue: '#4f6bff',
  yellow: '#ffcf4a',
  red: '#e5484d',
}

export const fmt = (seconds) => {
  const totalSeconds = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0
  return `${Math.floor(totalSeconds / 60)}:${String(totalSeconds % 60).padStart(2, '0')}`
}

export const norm = (value) => String(value ?? '')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLowerCase()
  .replace(/[^\p{L}\p{N}]+/gu, ' ')
  .trim()
  .replace(/\s+/g, ' ')

export const shuffleSongs = (songs) => {
  const shuffled = [...songs]
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const target = Math.floor(Math.random() * (index + 1))
    ;[shuffled[index], shuffled[target]] = [shuffled[target], shuffled[index]]
  }
  return shuffled
}

export const totalMinutes = (songs) => Math.round(
  songs.reduce((total, song) => total + (Number(song.duration_sec) || 0), 0) / 60,
)

export const fmtClock = (milliseconds) => {
  const total = Math.max(0, Math.ceil((Number(milliseconds) || 0) / 1000))
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
}
