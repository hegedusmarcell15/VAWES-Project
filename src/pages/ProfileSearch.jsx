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
  const [status, setStatus] = useState('idle')

  useEffect(() => {
    let active = true
    const q = query.trim()
    const controller = new AbortController()
    setStatus('loading')
    const handle = window.setTimeout(() => {
      apiGet(`profiles?search=${encodeURIComponent(q)}&pageSize=24`, { signal: controller.signal })
        .then((data) => { if (active) { setResults(data.items ?? []); setStatus('ready') } })
        .catch((error) => { if (active && !controller.signal.aborted) { setResults([]); setStatus(error.message) } })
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
      <div className="grid">
        {results.map((p) => (
          <Link key={p.id} className="card profile-card" to={`/u/${p.id}`}>
            <span className="profile-avatar-large">
              {p.avatarUrl ? <img src={resolveCoverSrc(p.avatarUrl)} alt="" loading="lazy" /> : <Icon name="user" size={28} />}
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
