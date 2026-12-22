import { useEffect, useState } from 'react'
import {
  Bell,
  BookOpen,
  ChevronRight,
  CircleHelp,
  Gem,
  Languages,
  LockKeyhole,
  LogOut,
  MessageSquareText,
  Scale,
  Shield,
  SunMedium,
  UserRound,
  UserX,
} from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../../context/AuthContext'
import { supabase } from '../../lib/supabase'
import { useNameStyle, SHIMMER_KEYFRAMES } from '../../hooks/useNameStyle'
import { getAvatarBorderStyle, SUPPORTER_BORDER_KEYFRAMES } from '../../utils/supporterBorder'
import { GroupLabel, SettingsLink, SettingsScreen } from './SettingsChrome'

const GROUPS = [
  {
    labelKey: 'settings.hub.account',
    links: [
      { to: '/settings/account', labelKey: 'settings.hub.accountSecurity', hintKey: 'settings.hub.accountSecurityHint', Icon: Shield },
      { to: '/settings/membership', labelKey: 'settings.hub.membership', hintKey: 'settings.hub.membershipHint', Icon: Gem },
      { to: '/settings/privacy', labelKey: 'settings.hub.privacy', hintKey: 'settings.hub.privacyHint', Icon: LockKeyhole },
      { to: '/settings/profile', labelKey: 'settings.publicProfile', hintKey: 'settings.hub.profileHint', Icon: UserRound },
      { to: '/settings/blocked', labelKey: 'settings.hub.blocked', hintKey: 'settings.hub.blockedHint', Icon: UserX },
    ],
  },
  {
    labelKey: 'settings.hub.preferences',
    links: [
      { to: '/settings/appearance', labelKey: 'settings.hub.appearance', hintKey: 'settings.hub.appearanceHint', Icon: SunMedium },
      { to: '/settings/bible', labelKey: 'settings.hub.bible', hintKey: 'settings.hub.bibleHint', Icon: BookOpen },
      { to: '/settings/notifications', labelKey: 'settings.hub.notifications', hintKey: 'settings.hub.notificationsHint', Icon: Bell },
      { to: '/settings/language', labelKey: 'settings.uiLanguage', hintKey: 'settings.hub.languageHint', Icon: Languages },
    ],
  },
  {
    labelKey: 'settings.hub.support',
    span: true,
    links: [
      { to: '/settings/help', labelKey: 'settings.hub.help', hintKey: 'settings.hub.helpHint', Icon: CircleHelp },
      { to: '/settings/feedback', labelKey: 'settings.hub.feedback', hintKey: 'settings.hub.feedbackHint', Icon: MessageSquareText },
      { to: '/settings/about', labelKey: 'settings.hub.about', hintKey: 'settings.hub.aboutHint', Icon: Scale },
    ],
  },
]

export default function SettingsHub() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { user, profile, signOut } = useAuth()
  const nameStyle = useNameStyle(profile?.supporter_tier, profile?.name_color, { legacyCosmetics: profile?.legacy_cosmetics === true })
  const avatarBorderStyle = getAvatarBorderStyle(profile?.supporter_tier, profile?.profile_border, profile?.legacy_cosmetics === true)
  const [username, setUsername] = useState(profile?.username || '')
  const [avatarUrl, setAvatarUrl] = useState(profile?.avatar_url || '')

  useEffect(() => {
    if (!user?.id) return undefined
    let alive = true
    supabase.from('profiles').select('avatar_url, username').eq('id', user.id).maybeSingle().then(({ data }) => {
      if (!alive || !data) return
      if (data.avatar_url) setAvatarUrl(data.avatar_url)
      setUsername(data.username || '')
    })
    return () => {
      alive = false
    }
  }, [user?.id])

  const displayName = username || profile?.username || profile?.full_name || user?.user_metadata?.full_name || t('common.user')

  const handleSignOut = async () => {
    await signOut()
    navigate('/auth', { replace: true })
  }

  return (
    <SettingsScreen wide>
      <style>{`${SHIMMER_KEYFRAMES}${SUPPORTER_BORDER_KEYFRAMES}`}</style>
      <h1>{t('nav.settings')}</h1>
      <div className="sx-settings-groups">
        <button type="button" className="sx-identity sx-settings-span" onClick={() => navigate('/settings/profile')}>
          <span className="sx-identity-avatar" style={avatarBorderStyle}>
            {avatarUrl ? <img src={avatarUrl} alt="" /> : displayName.charAt(0).toUpperCase()}
          </span>
          <span className="sx-identity-copy">
            <strong style={nameStyle}>{displayName}</strong>
            <small>@{username || 'user'}</small>
            <span className="sx-streak">{Math.max(0, Number(profile?.reading_streak) || 0)} {t('settings.dayStreak')}</span>
          </span>
          <ChevronRight className="sx-identity-chevron" size={20} strokeWidth={1.5} aria-hidden="true" />
        </button>
        {GROUPS.map((group) => (
          <div key={group.labelKey} className={group.span ? 'sx-settings-span' : undefined}>
            <GroupLabel>{t(group.labelKey)}</GroupLabel>
            <section className="sx-settings-card">
              {group.links.map((link) => (
                <SettingsLink key={link.to} to={link.to} Icon={link.Icon} label={t(link.labelKey)} hint={t(link.hintKey)} />
              ))}
            </section>
          </div>
        ))}
      </div>
      <button type="button" className="sx-btn sx-btn-danger sx-btn-block sx-settings-signout" onClick={handleSignOut}>
        <LogOut size={18} strokeWidth={1.5} aria-hidden="true" />
        {t('settings.signOut')}
      </button>
    </SettingsScreen>
  )
}
