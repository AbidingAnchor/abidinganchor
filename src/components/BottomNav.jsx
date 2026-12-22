import { useState } from 'react'
import { NavLink, useNavigate, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  BookOpen, Crown, Ellipsis, HandHeart, House, Library, MessageCircle, Music2, NotebookPen,
  Palette, Route, ScrollText, Search, Settings, UsersRound,
} from 'lucide-react'
import MoreDrawer from './MoreDrawer'
import { useWorshipPlaybackState } from '../lib/worshipGlobalAudio'

const mainTabs = [
  { labelKey: 'nav.home', path: '/', Icon: House },
  { labelKey: 'nav.read', path: '/read', Icon: BookOpen },
  { labelKey: 'nav.prayer', path: '/prayer', Icon: HandHeart },
  { labelKey: 'nav.fellowship', path: '/fellowship', Icon: UsersRound },
  { labelKey: 'nav.journal', path: '/journal', Icon: NotebookPen },
]

const moreOptions = [
  { labelKey: 'nav.bibleCompanion', path: '/ai-companion', Icon: MessageCircle },
  { labelKey: 'nav.sermons', path: '/sermons', Icon: Library },
  { labelKey: 'nav.search', path: '/search', Icon: Search },
  { labelKey: 'nav.journey', path: '/faith-journey', Icon: Route },
  { labelKey: 'nav.community', path: '/community', Icon: ScrollText },
  { labelKey: 'nav.create', path: '/share-card', Icon: Palette },
  { label: 'Anchored Together', path: '/anchored-together', Icon: Crown },
  { labelKey: 'nav.settings', path: '/settings', Icon: Settings },
]

export default function BottomNav() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const location = useLocation()
  const [moreOpen, setMoreOpen] = useState(false)
  const worshipPlayback = useWorshipPlaybackState()
  const showWorshipPlaying = worshipPlayback.isPlaying && location.pathname !== '/worship'
  const isHome = location.pathname === '/'
  const sanctuaryChrome = isHome || ['/prayer', '/journal', '/fellowship', '/community', '/fellowship-proposal', '/faith-journey', '/read', '/memorize', '/devotional', '/community-prayer', '/friends', '/delete-account', '/sermons', '/ai-companion', '/study-studio', '/search', '/testimony-wall', '/bible-videos', '/worship', '/reading-plans', '/fasting', '/scripture-art', '/share-card', '/hall-of-faith', '/anchored-together', '/settings', '/notifications-settings', '/edit-profile', '/support', '/supporter-upgrade', '/about', '/legal', '/privacy', '/privacy-policy', '/terms', '/terms-of-service'].includes(location.pathname) || location.pathname.startsWith('/profile/') || location.pathname.startsWith('/settings')

  return (
    <>
      <div className="sanctuary-nav-shell" data-sanctuary-home={sanctuaryChrome || undefined}>
        {showWorshipPlaying ? (
          <button
            type="button"
            className="worship-nav-playing-indicator sanctuary-worship-indicator"
            onClick={() => navigate('/worship')}
            aria-label={t('nav.worship')}
            title={t('nav.worship')}
          >
            <span className="worship-eq-bars" aria-hidden="true">
              <span />
              <span />
              <span />
            </span>
            <Music2 size={16} aria-hidden="true" />
          </button>
        ) : null}
        <nav className="sanctuary-nav" aria-label={t('header.brand')}>
          {mainTabs.map((tab) => {
            const { path, labelKey, Icon } = tab
            return (
              <NavLink className="sanctuary-nav-item" key={path} to={path} end>
                <span className="sanctuary-nav-icon"><Icon size={21} aria-hidden="true" /></span>
                <span>{t(labelKey)}</span>
              </NavLink>
            )
          })}
          <button
            type="button"
            className="sanctuary-nav-item"
            onClick={() => setMoreOpen(true)}
            aria-haspopup="dialog"
            aria-expanded={moreOpen}
            aria-controls={moreOpen ? 'sanctuary-more-drawer' : undefined}
          >
            <span className="sanctuary-nav-icon"><Ellipsis size={21} aria-hidden="true" /></span>
            <span>{t('nav.more')}</span>
          </button>
        </nav>
      </div>

      <MoreDrawer
        isOpen={moreOpen}
        onClose={() => setMoreOpen(false)}
        onOptionPress={(path) => {
          setMoreOpen(false)
          navigate(path)
        }}
        options={moreOptions}
        isSanctuaryHome={sanctuaryChrome}
      />
    </>
  )
}
