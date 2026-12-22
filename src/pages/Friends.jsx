import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import '../styles/sanctuary-tools.css'

function otherUserId(row, me) {
  return row.requester_id === me ? row.addressee_id : row.requester_id
}

export default function Friends() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const uid = user?.id
  const [tab, setTab] = useState('friends')
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [searchResults, setSearchResults] = useState([])
  const [searching, setSearching] = useState(false)
  const [incoming, setIncoming] = useState([])
  const [friendsList, setFriendsList] = useState([])

  const loadExcluded = useCallback(async () => {
    if (!uid) return new Set()
    try {
      const { data, error } = await supabase
        .from('friendships')
        .select('requester_id, addressee_id, status')
        .or(`requester_id.eq.${uid},addressee_id.eq.${uid}`)
      if (error) throw error
      const ex = new Set()
      for (const row of data || []) {
        if (row.status === 'pending' || row.status === 'accepted') {
          ex.add(otherUserId(row, uid))
        }
      }
      ex.add(uid)
      return ex
    } catch {
      return new Set([uid])
    }
  }, [uid])

  const loadIncoming = useCallback(async () => {
    if (!uid) return
    try {
      const { data: rows, error } = await supabase
        .from('friendships')
        .select('*')
        .eq('addressee_id', uid)
        .eq('status', 'pending')
        .order('created_at', { ascending: false })
      if (error) throw error
      const ids = [...new Set((rows || []).map((r) => r.requester_id))]
      if (ids.length === 0) {
        setIncoming([])
        return
      }
      const { data: profs, error: e2 } = await supabase.from('profiles').select('id, full_name, username, display_name').in('id', ids)
      if (e2) {
        console.error('Profile query error:', e2)
        setIncoming([])
        return
      }
      const byId = Object.fromEntries((profs || []).map((p) => [p.id, p]))
      setIncoming(
        (rows || []).map((r) => ({
          ...r,
          requester: byId[r.requester_id] || { full_name: 'Friend' },
        })),
      )
    } catch {
      setIncoming([])
    }
  }, [uid])

  const loadFriends = useCallback(async () => {
    if (!uid) return
    try {
      const { data: rows, error } = await supabase
        .from('friendships')
        .select('*')
        .eq('status', 'accepted')
        .or(`requester_id.eq.${uid},addressee_id.eq.${uid}`)
      if (error) throw error
      const otherIds = (rows || []).map((r) => otherUserId(r, uid))
      if (otherIds.length === 0) {
        setFriendsList([])
        return
      }
      const { data: profs, error: e2 } = await supabase
        .from('profiles')
        .select('id, full_name, username, display_name, reading_streak')
        .in('id', otherIds)
      if (e2) {
        console.error('Profile query error:', e2)
        setFriendsList([])
        return
      }
      const byId = Object.fromEntries((profs || []).map((p) => [p.id, p]))
      const merged = (rows || []).map((r) => {
        const oid = otherUserId(r, uid)
        return {
          friendshipId: r.id,
          profile: byId[oid] || { id: oid, full_name: 'Friend', reading_streak: 0 },
        }
      })
      merged.sort((a, b) => (Number(b.profile.reading_streak) || 0) - (Number(a.profile.reading_streak) || 0))
      setFriendsList(merged)
    } catch {
      setFriendsList([])
    }
  }, [uid])

  useEffect(() => {
    let alive = true
    ;(async () => {
      setLoading(true)
      try {
        await loadExcluded()
        if (tab === 'friends') await loadFriends()
        else if (tab === 'requests') await loadIncoming()
      } finally {
        if (alive) setLoading(false)
      }
    })()
    return () => {
      alive = false
    }
  }, [uid, tab, loadExcluded, loadFriends, loadIncoming])

  const runSearch = useCallback(async () => {
    const q = search.trim()
    if (!q || !uid) {
      setSearchResults([])
      return
    }
    setSearching(true)
    try {
      const safe = q.replace(/"/g, '').replace(/[%_]/g, '\\$&')
      const wild = `%${safe}%`
      const ex = await loadExcluded()
      let lookup = q.includes('@')
        ? { error: { code: 'skip' } }
        : await supabase.rpc('search_profiles_public', { p_query: q })
      if (lookup.error) {
        lookup = await supabase
          .from('profiles')
          .select('id, full_name, username, display_name')
          .or(`username.ilike."${wild}",display_name.ilike."${wild}"`)
          .limit(40)
      }
      const { data: profs, error } = lookup
      if (error) {
        console.error('Profile search error:', error)
        setSearchResults([])
        return
      }
      const filtered = (profs || []).filter((p) => !ex.has(p.id))
      setSearchResults(filtered)
    } catch {
      setSearchResults([])
    } finally {
      setSearching(false)
    }
  }, [search, uid, loadExcluded])

  const addFriend = async (targetId) => {
    if (!uid || targetId === uid) return
    try {
      const { error } = await supabase.from('friendships').insert({
        requester_id: uid,
        addressee_id: targetId,
        status: 'pending',
      })
      if (error) throw error
      await loadExcluded()
      setSearchResults((prev) => (prev || []).filter((p) => p.id !== targetId))
    } catch {
      /* silent */
    }
  }

  const acceptRequest = async (friendshipId) => {
    try {
      const { error } = await supabase.from('friendships').update({ status: 'accepted' }).eq('id', friendshipId)
      if (error) throw error
      await loadIncoming()
      await loadFriends()
      await loadExcluded()
    } catch {
      /* silent */
    }
  }

  const declineRequest = async (friendshipId) => {
    try {
      const { error } = await supabase.from('friendships').update({ status: 'declined' }).eq('id', friendshipId)
      if (error) throw error
      await loadIncoming()
      await loadExcluded()
    } catch {
      /* silent */
    }
  }

  const unfriend = async (id) => {
    if (!user?.id) return
    const ok = window.confirm('Remove this friend?')
    if (!ok) return
    try {
      const { error } = await supabase.from('friendships').delete().eq('id', id)
      if (error) throw error
      await loadFriends()
    } catch {
      /* silent */
    }
  }

  const handleReportProfile = async (profileId, profileName) => {
    if (!user?.id) return
    const reason = window.prompt(`Report ${profileName}'s profile picture. Please provide a reason:`)
    if (!reason || !reason.trim()) return

    try {
      const { error } = await supabase.from('profile_reports').insert({
        reporter_id: user.id,
        reported_profile_id: profileId,
        reason: reason.trim(),
        created_at: new Date().toISOString()
      })
      if (error) throw error
      alert('Report submitted. Thank you for helping keep our community safe.')
    } catch (error) {
      console.error('Report error:', error)
      alert('Failed to submit report. Please try again.')
    }
  }

  const displayName = (p) => p?.full_name?.trim() || p?.display_name?.trim() || p?.username?.trim() || 'Friend'

  return (
    <div className="content-scroll sanctuary-tool">
      <header className="sanctuary-tool-hero">
        <img src="/images/sanctuary-tools/community.webp" alt="" />
        <div className="sanctuary-tool-hero-copy">
          <p className="sanctuary-tool-kicker">{t('refresh.friendsKicker')}</p>
          <h1>{t('refresh.friendsTitle')}</h1>
          <p className="sanctuary-tool-lede">{t('refresh.friendsLede')}</p>
          <Link to="/community-prayer">{t('refresh.prayerWall')}</Link>
        </div>
      </header>
      <div className="sanctuary-tool-chips" role="tablist">
        {[
          ['friends', 'refresh.tabFriends'],
          ['requests', 'refresh.tabRequests'],
          ['find', 'refresh.tabFind'],
        ].map(([key, label]) => (
          <button key={key} type="button" role="tab" aria-selected={tab === key} aria-pressed={tab === key} onClick={() => setTab(key)}>
            {t(label)}
          </button>
        ))}
      </div>

      {loading && tab !== 'find' ? <p className="sanctuary-tool-status">{t('refresh.loading')}</p> : null}

      {tab === 'find' ? (
        <section className="sanctuary-tool-stack">
          <div className="sanctuary-tool-card">
            <label htmlFor="friend-search">{t('refresh.searchByName')}</label>
            <input id="friend-search" className="sanctuary-tool-input" value={search} onChange={(event) => setSearch(event.target.value)} onKeyDown={(event) => event.key === 'Enter' && runSearch()} placeholder={t('refresh.searchPlaceholder')} />
            <button type="button" data-primary="true" onClick={() => runSearch()}>{t('refresh.search')}</button>
            <p className="sanctuary-tool-note">{t('refresh.searchHint')}</p>
          </div>
          {searching ? <p className="sanctuary-tool-status">{t('refresh.searching')}</p> : null}
          {!searching && searchResults.length === 0 && search.trim() ? <p className="sanctuary-tool-status">{t('refresh.noMatches')}</p> : null}
          <ul className="sanctuary-tool-stack">
            {searchResults.map((person) => (
              <li key={person.id} className="sanctuary-tool-card">
                <p>{displayName(person)}</p>
                {person.username ? <p className="sanctuary-tool-note">{person.username}</p> : null}
                <button type="button" data-primary="true" onClick={() => addFriend(person.id)}>{t('refresh.addFriend')}</button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {tab === 'requests' && !loading ? (
        <section className="sanctuary-tool-stack">
          {incoming.length === 0 ? <article className="sanctuary-tool-card"><p>{t('refresh.noRequests')}</p></article> : incoming.map((request) => (
            <article key={request.id} className="sanctuary-tool-card">
              <p>{displayName(request.requester)}</p>
              <p className="sanctuary-tool-note">{t('refresh.wantsFriends')}</p>
              <div className="sanctuary-tool-actions">
                <button type="button" data-primary="true" onClick={() => acceptRequest(request.id)}>{t('refresh.accept')}</button>
                <button type="button" onClick={() => declineRequest(request.id)}>{t('refresh.decline')}</button>
              </div>
            </article>
          ))}
        </section>
      ) : null}

      {tab === 'friends' && !loading ? (
        <section className="sanctuary-tool-stack">
          {friendsList.length === 0 ? (
            <article className="sanctuary-tool-card">
              <p>{t('refresh.noFriends')}</p>
              <p className="sanctuary-tool-note">{t('refresh.findPrompt')}</p>
            </article>
          ) : friendsList.map(({ friendshipId, profile: person }) => (
            <article key={friendshipId} className="sanctuary-tool-card">
              <p>{displayName(person)}</p>
              <p className="sanctuary-tool-note">{t('home.dayStreak', { n: Math.max(0, Number(person.reading_streak) || 0) })}</p>
              <div className="sanctuary-tool-actions">
                <button type="button" onClick={() => handleReportProfile(person.id, displayName(person))}>{t('refresh.report')}</button>
                <button type="button" onClick={() => unfriend(friendshipId)}>{t('refresh.unfriend')}</button>
              </div>
            </article>
          ))}
        </section>
      ) : null}
    </div>
  )
}
