import { useEffect, useState, useMemo } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { UserRound } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../context/AuthContext'
import { supabase } from '../lib/supabase'
import { getGuestBrowse } from '../utils/guestBrowse'
import { useGuestSignupModal } from '../context/GuestSignupModalContext'
import { getAvatarBorderStyle, SUPPORTER_BORDER_KEYFRAMES } from '../utils/supporterBorder'

const HEADER_PATH_TO_KEY = {
  '/': 'brand',
  '/read': 'read',
  '/reading-plan': 'readingPlans',
  '/search': 'search',
  '/faith-journey': 'journey',
  '/prayer': 'prayer',
  '/community-prayer': 'community',
  '/community': 'community',
  '/testimony-wall': 'testimonyWall',
  '/journal': 'journal',
  '/fellowship': 'fellowship',
  '/sermons': 'sermons',
  '/share-card': 'shareCard',
  '/memorize': 'memorize',
  '/devotional': 'devotional',
  '/scripture-art': 'scriptureArt',
  '/bible-videos': 'bibleVideos',
  '/reading-plans': 'readingPlans',
  '/fasting': 'fasting',
  '/worship': 'worship',
  '/hall-of-faith': 'hall',
  '/anchored-together': 'hall',
  '/fellowship-proposal': 'fellowship',
  '/ai-companion': 'aiCompanion',
  '/study-studio': 'studyStudio',
  '/friends': 'friends',
  '/support': 'support',
  '/settings': 'settings',
  '/edit-profile': 'settings',
  '/privacy': 'privacyPolicy',
  '/privacy-policy': 'privacyPolicy',
  '/terms': 'termsOfService',
  '/terms-of-service': 'termsOfService',
  '/legal': 'legalPage',
}

export default function Header() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const location = useLocation()
  const { user, profile, refreshProfile } = useAuth()
  const { openGuestSignupModal } = useGuestSignupModal()
  const [localAvatarUrl, setLocalAvatarUrl] = useState(null)

  const headerPath = location.pathname.startsWith('/settings') ? '/settings' : location.pathname
  const headerKey = HEADER_PATH_TO_KEY[headerPath] ?? 'brand'
  const quietTitle = ['read', 'prayer', 'journal', 'fellowship', 'journey', 'sermons', 'aiCompanion', 'studyStudio', 'search', 'testimonyWall', 'bibleVideos', 'worship', 'readingPlans', 'fasting', 'scriptureArt', 'shareCard', 'hall', 'settings'].includes(headerKey)
  const quietKey = headerKey === 'aiCompanion' ? 'companion' : headerKey === 'studyStudio' ? 'studyStudio' : headerKey === 'testimonyWall' ? 'community' : headerKey === 'bibleVideos' ? 'videos' : headerKey === 'readingPlans' ? 'plans' : headerKey === 'scriptureArt' ? 'art' : headerKey === 'shareCard' ? 'share' : headerKey === 'worship' ? 'worship' : headerKey === 'fasting' ? 'fasting' : headerKey === 'hall' ? 'hall' : headerKey
  const currentTitle = t(quietTitle ? `nav.${quietKey}` : `header.${headerKey}`)

  useEffect(() => {
    if (!user?.id) return
    const loadAvatar = async () => {
      const { data } = await supabase
        .from('profiles')
        .select('avatar_url')
        .eq('id', user.id)
        .maybeSingle()
      if (data?.avatar_url) {
        setLocalAvatarUrl(data.avatar_url)
        refreshProfile(data)
      }
    }
    loadAvatar()
  }, [user?.id, refreshProfile])

  const profileFirst =
    profile?.full_name?.trim()?.split(/\s+/)?.[0] ||
    user?.user_metadata?.full_name?.trim()?.split(/\s+/)?.[0] ||
    ''
  const displayName = profileFirst || ''
  const rawAvatarUrl = useMemo(
    () =>
      localAvatarUrl ??
      profile?.avatar_url ??
      user?.user_metadata?.avatar_url ??
      user?.user_metadata?.picture,
    [localAvatarUrl, profile?.avatar_url, user?.user_metadata?.avatar_url, user?.user_metadata?.picture]
  )
  const avatarBorderStyle = getAvatarBorderStyle(profile?.supporter_tier, profile?.profile_border, profile?.legacy_cosmetics === true)

  const isHome = location.pathname === '/'
  const sanctuaryChrome = isHome || ['/prayer', '/journal', '/fellowship', '/fellowship-proposal', '/faith-journey', '/read', '/memorize', '/devotional', '/community-prayer', '/friends', '/delete-account', '/sermons', '/ai-companion', '/study-studio', '/search', '/testimony-wall', '/bible-videos', '/worship', '/reading-plans', '/fasting', '/scripture-art', '/share-card', '/hall-of-faith', '/anchored-together', '/settings', '/notifications-settings', '/edit-profile', '/support', '/supporter-upgrade', '/about', '/legal', '/privacy', '/privacy-policy', '/terms', '/terms-of-service'].includes(location.pathname) || location.pathname.startsWith('/profile/') || location.pathname.startsWith('/settings')
  const profileAction = t(user ? 'header.settings' : 'auth.signIn')

  return (
    <header className="sanctuary-header" data-sanctuary-home={sanctuaryChrome || undefined}>
      <style>{SUPPORTER_BORDER_KEYFRAMES}</style>
      <div className="sanctuary-header-inner">
        <div className="sanctuary-header-brand">
          <span className="sanctuary-brand-icon"><img src={`${import.meta.env.BASE_URL}Logo.png`} alt="" /></span>
          {isHome ? <span>{currentTitle}</span> : <h1>{currentTitle}</h1>}
        </div>
        <button
          type="button"
          className="sanctuary-profile"
          onClick={() => {
            if (user) navigate('/settings')
            else if (getGuestBrowse()) openGuestSignupModal()
            else navigate('/auth')
          }}
          aria-label={profileAction}
          title={profileAction}
          key={rawAvatarUrl || 'no-avatar'}
          style={avatarBorderStyle}
        >
          {displayName ? (
            <span aria-hidden="true">{displayName.charAt(0).toUpperCase()}</span>
          ) : (
            <UserRound size={20} aria-hidden="true" />
          )}
          {rawAvatarUrl ? (
            <img
              src={rawAvatarUrl}
              alt=""
              onError={(event) => {
                event.currentTarget.hidden = true
              }}
            />
          ) : null}
        </button>
      </div>
    </header>
  )
}
