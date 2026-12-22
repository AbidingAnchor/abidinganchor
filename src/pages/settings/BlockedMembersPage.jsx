import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../../context/AuthContext'
import { supabase } from '../../lib/supabase'
import { Card, Notice, Pad, SettingsHeader, SettingsScreen } from './SettingsChrome'

export default function BlockedMembersPage() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const [blocks, setBlocks] = useState([])
  const [blockQuery, setBlockQuery] = useState('')
  const [blockMatches, setBlockMatches] = useState([])
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    if (!user?.id) return undefined
    let alive = true
    supabase.from('blocked_users').select('blocked_id, created_at').eq('blocker_id', user.id).then(async ({ data }) => {
      if (!alive) return
      const named = await Promise.all((data || []).map(async (row) => {
        const { data: visible } = await supabase.rpc('get_visible_profile', { p_id: row.blocked_id })
        return { ...row, name: visible?.display_name || visible?.username || t('settings.pages.hiddenProfile') }
      }))
      if (alive) setBlocks(named)
    })
    return () => {
      alive = false
    }
  }, [user?.id, t])

  const searchBlocks = async () => {
    setError('')
    const query = blockQuery.trim()
    if (query.includes('@') || query.length < 2) {
      setError(t('settings.pages.searchBlockedError'))
      return
    }
    const { data, error: searchError } = await supabase.rpc('search_profiles_public', { p_query: query })
    if (searchError) {
      setError(searchError.message)
      return
    }
    setBlockMatches((data || []).filter((row) => row.id !== user.id))
  }

  const blockPerson = async (row) => {
    const { error: insertError } = await supabase.from('blocked_users').insert({ blocker_id: user.id, blocked_id: row.id })
    if (insertError && insertError.code !== '23505') {
      setError(insertError.message)
      return
    }
    setBlocks((current) => (current.some((item) => item.blocked_id === row.id)
      ? current
      : [...current, { blocked_id: row.id, name: row.display_name || row.username || t('settings.pages.hiddenProfile') }]))
    setStatus(t('settings.pages.blockedDone'))
  }

  const unblockPerson = async (blockedId) => {
    const { error: deleteError } = await supabase.from('blocked_users').delete().eq('blocker_id', user.id).eq('blocked_id', blockedId)
    if (deleteError) {
      setError(deleteError.message)
      return
    }
    setBlocks((current) => current.filter((row) => row.blocked_id !== blockedId))
    setStatus(t('settings.pages.unblockedDone'))
  }

  return (
    <SettingsScreen>
      <SettingsHeader title={t('settings.pages.blockedTitle')} lede={t('settings.pages.blockedLede')} />
      <Card>
        <div className="sx-inline">
          <input value={blockQuery} onChange={(event) => setBlockQuery(event.target.value)} placeholder={t('settings.pages.searchName')} aria-label={t('settings.pages.searchName')} />
          <button type="button" className="sx-btn sx-btn-primary" onClick={searchBlocks}>{t('settings.pages.search')}</button>
        </div>
        {blockMatches.map((row) => (
          <div className="sx-person-row" key={row.id}>
            <span>{row.display_name || row.username}</span>
            <button type="button" className="sx-btn sx-btn-ghost" onClick={() => blockPerson(row)}>{t('settings.pages.block')}</button>
          </div>
        ))}
      </Card>
      <Card>
        <Pad>
          <h2>{t('settings.pages.blockedHeading')}</h2>
          {blocks.length === 0 ? <p>{t('settings.pages.noneBlocked')}</p> : null}
        </Pad>
        {blocks.map((row) => (
          <div className="sx-person-row" key={row.blocked_id}>
            <span>{row.name}</span>
            <button type="button" className="sx-btn sx-btn-ghost" onClick={() => unblockPerson(row.blocked_id)}>{t('settings.pages.unblock')}</button>
          </div>
        ))}
      </Card>
      <Notice tone="status">{status}</Notice>
      <Notice tone="error">{error}</Notice>
    </SettingsScreen>
  )
}
