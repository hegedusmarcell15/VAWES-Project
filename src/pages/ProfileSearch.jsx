import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { apiGet } from '../api/client.js'
import { useLanguage } from '../LanguageContext.jsx'
import { resolveCoverSrc } from '../components/Cover.jsx'
import Icon from '../components/Icon.jsx'

export default function ProfileSearch() {
  const { t } = useLanguage()
  const [query, setQuery] = useState('')
  const [results, setResults] = useState([])
  const [status, setStatus] = useState('loading') // loading | ready | error
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    const q = query.trim()
    const controller = new AbortController()
    setStatus('loading')
    const handle = window.setTimeout(() => {
      apiGet(`profiles?search=${encodeURIComponent(q)}&pageSize=24`, { signal: controller.signal })
        .then((data) => { if (active) { setResults(data.items ?? []); setError(''); setStatus('ready') } })
        .catch((failure) => {
          if (active && !controller.signal.aborted) { setResults([]); setError(failure.message); setStatus('error') }
        })
    }, q ? 220 : 0)
    return () => { active = false; controller.abort(); window.clearTimeout(handle) }
  }, [query])

  return (
    <section className="profile-search">
      <div className="page-head"><h1>{t('findUsers')}</h1></div>
      <label className="field profile-search-field">
        <Icon name="search" size={16} />
        <input type="search" value={query} placeholder={t('searchUsers')} aria-label={t('searchUsers')} onChange={(e) => setQuery(e.target.value)} />
      </label>
      {status === 'error' && <p className="inline-notice" role="alert">{error}</p>}
      <div className={`grid ${status === 'loading' && results.length ? 'is-refreshing' : ''}`}>
        {results.map((p) => (
          <Link key={p.id} className="card profile-card" to={`/u/${p.id}`}>
            <span className="pf-avatar">
              {p.avatarUrl
                ? <img src={resolveCoverSrc(p.avatarUrl)} alt="" loading="lazy" referrerPolicy="no-referrer" />
                : <span className="pf-initial" aria-hidden="true">{(p.username ?? '?').trim().charAt(0).toUpperCase()}</span>}
            </span>
            <h3>{p.username}</h3>
            <p className="muted">{p.followers} {t('followers')}</p>
          </Link>
        ))}
      </div>
      {status === 'ready' && results.length === 0 && <p className="empty">{t('noUsers')}</p>}
    </section>
  )
}
