import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import SanctuaryBackButton from '../components/SanctuaryBackButton'
import { supabase } from '../lib/supabase'
import '../styles/sanctuary-account.css'
import '../styles/sanctuary-settings.css'

function roleLabel(person, t) {
  if (person.isFounder) return t('refresh.founder')
  if (person.tier === 'lifetime') return t('refresh.lifetime')
  if (person.tier === 'monthly') return t('refresh.supporter')
  return ''
}

function publicDisplayName(row) {
  const name = String(row?.display_name || '').trim()
  if (!name || name.includes('@') || name.toLowerCase() === 'member') return ''
  return name
}

function mapRow(row, userId) {
  return {
    id: row.id,
    name: publicDisplayName(row),
    isFounder: Boolean(row.is_founder ?? row.is_founding_member),
    tier: row.supporter_tier || 'free',
    isOwn: row.id === userId,
  }
}

export default function HallOfFaith() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const [people, setPeople] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    document.title = 'Anchored Together — Abiding Anchor'
  }, [])

  useEffect(() => {
    let cancelled = false
    async function load() {
      setLoading(true)
      setError('')
      try {
        const rpc = await supabase.rpc('list_anchored_together')
        if (rpc.error || !Array.isArray(rpc.data)) {
          throw rpc.error || new Error('directory-unavailable')
        }
        if (cancelled) return
        const seen = new Set()
        setPeople(rpc.data.map((row) => mapRow(row, user?.id)).filter((row) => {
          if (!row.name || seen.has(row.id)) return false
          seen.add(row.id)
          return true
        }))
      } catch (err) {
        console.error(err)
        if (!cancelled) {
          setError(typeof navigator !== 'undefined' && !navigator.onLine
            ? 'You are offline. Names will load when you reconnect.'
            : 'Anchored Together could not be loaded.')
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => {
      cancelled = true
    }
  }, [user?.id])

  const ordered = useMemo(
    () => [...people].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })),
    [people],
  )

  return (
    <div className="content-scroll content-scroll--nav-clear sanctuary-account sx-settings">
      <div className="sx-settings-column">
        <header className="sx-settings-top">
          <SanctuaryBackButton />
          <div>
            <p className="sx-settings-kicker">{t('refresh.friendsKicker')}</p>
            <h1>{t('refresh.anchoredTitle')}</h1>
            <p className="sx-settings-lede">{t('refresh.anchoredLede')}</p>
          </div>
        </header>
        <section className="sx-settings-card">
          <div className="sx-card-pad">
            {loading ? <p role="status">{t('refresh.loading')}</p> : null}
            {error ? <p role="alert">{t('refresh.directoryUnavailable')}</p> : null}
            {!loading && !error && ordered.length === 0 ? (
              <p>{t('refresh.anchoredEmpty')}</p>
            ) : null}
            {!loading && ordered.length > 0 ? (
              <ul className="anchored-list">
                {ordered.map((person) => {
                  const role = roleLabel(person, t)
                  return (
                    <li key={person.id}>
                      <span className="anchored-avatar" aria-hidden="true">{person.name.slice(0, 1).toUpperCase()}</span>
                      <span className="anchored-name">{person.name}{person.isOwn ? ` (${t('refresh.you')})` : ''}</span>
                      {role ? <small className="anchored-role">{role}</small> : null}
                    </li>
                  )
                })}
              </ul>
            ) : null}
            <p>
              <Link to="/settings/privacy">{t('refresh.recognition')}</Link>
            </p>
          </div>
        </section>
      </div>
    </div>
  )
}
