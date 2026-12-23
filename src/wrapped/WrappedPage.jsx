import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { apiGet } from '../api/client.js'
import { useAuth } from '../AuthContext.jsx'
import { useCatalog } from '../CatalogContext.jsx'
import { useLanguage } from '../LanguageContext.jsx'
import { useTheme } from '../ThemeContext.jsx'
import Icon from '../components/Icon.jsx'
import Modal from '../components/Modal.jsx'
import { notifyRecentChanged } from '../recentUtils.js'
import { useText } from '../text.js'
import { toast } from '../toast.js'
import { storyPalette } from './colours.js'
import { coverColour } from './images.js'
import Story from './Story.jsx'
import { TEXT } from './texts.js'
import { NEEDED_PLAYS, NEEDED_SECONDS, buildSlides, cleanWrapped, hasEnough, yearFromUrl } from './wrapped.js'
import './wrapped.css'

/** Your year in music, as a story you tap through. */
export default function WrappedPage() {
  const { year: yearParam } = useParams()
  const year = yearFromUrl(yearParam)
  const { user } = useAuth()
  const { catalog, status: catalogStatus } = useCatalog()
  const { language } = useLanguage()
  const { resolvedTheme } = useTheme()
  const navigate = useNavigate()
  const say = useText(TEXT)
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  const [attempt, setAttempt] = useState(0)
  const [coverColours, setCoverColours] = useState(null)
  const [deleting, setDeleting] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    setData(null)
    setError(null)
    setCoverColours(null)
    apiGet(`playback/wrapped/${year}?offset=${-new Date().getTimezoneOffset()}`, { signal: controller.signal })
      .then((result) => setData(cleanWrapped(result, year)))
      .catch((reason) => { if (!controller.signal.aborted) setError(reason) })
    return () => controller.abort()
  }, [year, attempt])

  const ready = Boolean(data) && catalogStatus === 'ready'
  const enough = ready && hasEnough(data)
  const slides = useMemo(
    () => (enough ? buildSlides(data, catalog.songs, catalog.artists) : []),
    [enough, data, catalog.songs, catalog.artists],
  )

  // The story takes its colours from the covers of your top songs.
  const coverUrls = (slides.find((slide) => slide.id === 'share')?.topSongs ?? []).map(({ song }) => song.cover_url).join('\n')
  useEffect(() => {
    if (!enough) return undefined
    let active = true
    Promise.all(coverUrls.split('\n').map(coverColour)).then((colours) => { if (active) setCoverColours(colours) })
    return () => { active = false }
  }, [enough, coverUrls])
  const palette = useMemo(() => {
    const { violet, cyan, pink, orange, blue } = resolvedTheme.palette
    return storyPalette(coverColours ?? [], [violet, cyan, pink, orange, blue])
  }, [coverColours, resolvedTheme])

  // Back to where you came from; opened from a link there is nothing behind it, so go home.
  const close = () => {
    if (window.history.state?.idx > 0) navigate(-1)
    else navigate('/')
  }
  const retry = () => setAttempt((value) => value + 1)
  const years = [...new Set([year, ...(data?.years ?? [])])].sort((a, b) => b - a)

  let content
  if (error) content = <Problem error={error} say={say} onRetry={retry} />
  else if (!ready || (enough && !coverColours)) content = <div className="wr-message" role="status"><span className="wr-loading" aria-hidden="true" /><p>{say('loading')}</p></div>
  else if (!enough) content = <NotEnough data={data} say={say} />
  else {
    content = (
      <Story
        key={`${data.year}-${attempt}`}
        slides={slides}
        data={data}
        palette={palette}
        name={user?.username ?? ''}
        say={say}
        language={language}
        blocked={deleting}
        onClose={close}
      />
    )
  }

  return (
    <div className="wr">
      <div className="wr-layout">
        <div className="wr-side">
          <h1>{say('title')}</h1>
          {years.length > 1 && (
            <nav className="wr-years" aria-label={say('chooseYear')}>
              {years.map((item) => (
                <Link key={item} to={`/wrapped/${item}`} replace className={item === year ? 'is-on' : ''} aria-current={item === year ? 'page' : undefined}>{item}</Link>
              ))}
            </nav>
          )}
        </div>
        {content}
        <footer className="wr-privacy">
          <p><Icon name="lock" size={16} />{say('privacy')}</p>
          <button type="button" onClick={() => setDeleting(true)}>{say('deleteData')}</button>
        </footer>
      </div>
      {deleting && <DeleteData say={say} onClose={() => setDeleting(false)} onDeleted={retry} />}
    </div>
  )
}

function Problem({ error, say, onRetry }) {
  // An older server has no such address.
  const missing = error.status === 404 || error.status === 405
  return (
    <div className="wr-message" role="alert">
      <h2>{say(missing ? 'missing' : 'failed')}</h2>
      <p>{say(missing ? 'missingHint' : 'failedHint')}</p>
      <button type="button" className="modal-button is-main" onClick={onRetry}>{say('retry')}</button>
    </div>
  )
}

function NotEnough({ data, say }) {
  const rows = [
    { label: say('fewPlays'), value: data.playCount, needed: NEEDED_PLAYS },
    { label: say('fewMinutes'), value: Math.floor(data.totalSeconds / 60), needed: NEEDED_SECONDS / 60 },
  ]
  return (
    <div className="wr-message">
      <h2>{say('fewTitle', data.year)}</h2>
      <p>{say('fewText')}</p>
      <dl className="wr-needed">
        {rows.map((row) => (
          <div key={row.label}>
            <dt>{row.label}</dt>
            <dd>{Math.min(row.value, row.needed)} / {row.needed}</dd>
            <span aria-hidden="true"><i style={{ transform: `scaleX(${Math.min(1, row.value / row.needed)})` }} /></span>
          </div>
        ))}
      </dl>
      <Link className="modal-button is-main" to="/">{say('listen')}</Link>
    </div>
  )
}

function DeleteData({ say, onClose, onDeleted }) {
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)

  const remove = async () => {
    setBusy(true)
    setFailed(false)
    try {
      await apiGet('playback/wrapped', { method: 'DELETE' })
      toast(say('deleted'))
      notifyRecentChanged()
      onDeleted()
      onClose()
    } catch {
      setFailed(true)
      setBusy(false)
    }
  }

  return (
    <Modal title={say('deleteTitle')} onClose={() => { if (!busy) onClose() }}>
      <p>{say('deleteText')}</p>
      <p>{say('deleteKeeps')}</p>
      {failed && <p role="alert"><strong>{say('deleteFailed')}</strong></p>}
      <div className="wr-modal-actions">
        <button type="button" className="modal-button" autoFocus disabled={busy} onClick={onClose}>{say('cancel')}</button>
        <button type="button" className="modal-button is-danger" disabled={busy} onClick={remove}>{say(busy ? 'deleting' : 'deleteYes')}</button>
      </div>
    </Modal>
  )
}
