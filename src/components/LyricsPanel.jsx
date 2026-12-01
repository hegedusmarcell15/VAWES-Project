import { useEffect, useState } from 'react'
import { fetchLyrics, parseSyncedLyrics } from '../api/lyrics.js'
import { useLanguage } from '../LanguageContext.jsx'
import Icon from './Icon.jsx'

export default function LyricsPanel({ song, elapsed }) {
  const { t } = useLanguage()
  const [lyrics, setLyrics] = useState(null) // { syncedLyrics, plainLyrics }
  const [parsed, setParsed] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(false)
  const [currentLine, setCurrentLine] = useState(-1)

  // Fetch lyrics when the song changes.
  useEffect(() => {
    setLyrics(null)
    setParsed([])
    setError(false)
    setCurrentLine(-1)

    if (!song) {
      setLoading(false)
      return
    }

    let active = true
    setLoading(true)
    void (async () => {
      const result = await fetchLyrics(song)
      if (!active) return
      setLoading(false)
      if (!result) {
        setError(true)
        return
      }
      setLyrics(result)
      setParsed(parseSyncedLyrics(result.syncedLyrics))
    })()
    return () => { active = false }
  }, [song])

  // Highlight the current line based on playback position.
  useEffect(() => {
    if (!parsed.length) return
    let index = -1
    for (let i = parsed.length - 1; i >= 0; i--) {
      if (elapsed >= parsed[i].time) {
        index = i
        break
      }
    }
    setCurrentLine(index)
  }, [elapsed, parsed])

  const lineCount = parsed.length

  if (!lyrics && !loading && !error) return null

  return (
    <section className="lyrics-panel glass">
      <div className="lyrics-head">
        <h3>{t('lyrics')}</h3>
        <span className="lyrics-source">LRCLib</span>
      </div>

      {loading && (
        <div className="lyrics-loading">{t('lyricsLoading')}</div>
      )}

      {error && !lyrics && (
        <div className="lyrics-empty">{t('lyricsNotFound')}</div>
      )}

      {lyrics && !loading && (
        <div className="lyrics-content">
          {parsed.length > 0 ? (
            <ol className="lyrics-list">
              {parsed.map((line, index) => (
                <li
                  key={index}
                  className={`lyrics-line ${index === currentLine ? 'is-current' : ''}`}
                >
                  {line.text}
                </li>
              ))}
            </ol>
          ) : (
            <div className="lyrics-plain">{lyrics.plainLyrics}</div>
          )}
          <p className="lyrics-lines">{lineCount} {lineCount === 1 ? t('lyricLine') : t('lyricLines')}</p>
        </div>
      )}
    </section>
  )
}
