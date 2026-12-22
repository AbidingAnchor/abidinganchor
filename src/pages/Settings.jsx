import { Navigate, useParams } from 'react-router-dom'
import SettingsHub from './settings/SettingsHub'
import AccountSecurityPage from './settings/AccountSecurityPage'
import MembershipPage from './settings/MembershipPage'
import PrivacyDataPage from './settings/PrivacyDataPage'
import AppearancePage from './settings/AppearancePage'
import BiblePreferencesPage from './settings/BiblePreferencesPage'
import NotificationsPage from './settings/NotificationsPage'
import LanguagePage from './settings/LanguagePage'
import PublicProfileSettingsPage from './settings/PublicProfileSettingsPage'
import BlockedMembersPage from './settings/BlockedMembersPage'
import HelpCenterPage from './settings/HelpCenterPage'
import FeedbackPage from './settings/FeedbackPage'
import AboutLegalPage from './settings/AboutLegalPage'

const PAGES = {
  account: AccountSecurityPage,
  membership: MembershipPage,
  privacy: PrivacyDataPage,
  appearance: AppearancePage,
  bible: BiblePreferencesPage,
  notifications: NotificationsPage,
  language: LanguagePage,
  profile: PublicProfileSettingsPage,
  blocked: BlockedMembersPage,
  help: HelpCenterPage,
  feedback: FeedbackPage,
  about: AboutLegalPage,
}

export default function Settings() {
  const splat = useParams()['*'] || ''
  const page = splat.split('/')[0]
  if (!page) return <SettingsHub />
  const Page = PAGES[page]
  if (!Page) return <Navigate to="/settings" replace />
  return <Page />
}
