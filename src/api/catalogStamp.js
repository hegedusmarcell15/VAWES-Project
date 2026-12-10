/** A short string that changes when a song or album is added or removed (lists are newest first). */
export function catalogStamp(songs, albums) {
  const newest = Array.isArray(songs?.items) ? songs.items[0] : null
  return [songs?.total, newest?.id, newest?.uploaded_at, albums?.total].join('|')
}
