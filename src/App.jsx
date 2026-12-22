import { BrowserRouter, Navigate, Routes, Route, useLocation, useNavigate } from 'react-router-dom'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import ReactGA from 'react-ga4'
import { Capacitor } from '@capacitor/core'
import { Purchases, LOG_LEVEL } from '@revenuecat/purchases-capacitor'
import Home from './pages/Home'
import ReadingPlan from './pages/ReadingPlan'
import Search from './pages/Search'
import Journal from './pages/Journal'
import Prayer from './pages/Prayer'
import ShareCard from './pages/ShareCard'
import Memorize from './pages/Memorize'
import AICompanion from './pages/AICompanion'
import FaithJourney from './pages/FaithJourney'
import Devotional from './pages/Devotional'
import ScriptureArt from './pages/ScriptureArt'
import ReadingPlans from './pages/ReadingPlans'
import FastingTracker from './pages/FastingTracker'
import Support from './pages/Support'
import CommunityPrayer from './pages/CommunityPrayer'
import TestimonyWall from './pages/TestimonyWall'
import Friends from './pages/Friends'
import Fellowship from './pages/Fellowship'
import CommunityHub from './pages/CommunityHub'
import JoinFellowship from './pages/JoinFellowship'
import PublicProfile from './pages/PublicProfile'
import PrivacyPolicy from './pages/PrivacyPolicy'
import TermsOfService from './pages/TermsOfService'
import Legal from './pages/Legal'
import Settings from './pages/Settings'
import DeleteAccount from './pages/DeleteAccount'
import { loadAccountPreferences } from './lib/accountPreferences'
import EditProfile from './pages/EditProfile'
import WorshipMode from './pages/WorshipMode'
import BibleVideos from './pages/BibleVideos'
import About from './pages/About'
import SupporterUpgrade from './pages/SupporterUpgrade'
import StudyStudio from './pages/StudyStudio'
import HallOfFaith from './pages/HallOfFaith'
import FellowshipProposal from './pages/FellowshipProposal'
import SermonLibrary from './components/SermonLibrary'
import BottomNav from './components/BottomNav'
import Header from './components/Header'
import LegalModal from './components/LegalModal'
import WorshipPlayer from './components/WorshipPlayer'
import Footer from './components/Footer'
import Onboarding from './components/Onboarding'
import Auth from './pages/Auth'
import AuthCallback from './pages/AuthCallback'
import ResetPassword from './pages/ResetPassword'
import { useAuth } from './context/AuthContext'
import LoadingScreen from './components/LoadingScreen'
import BackgroundManager from './components/BackgroundManager'
import SanctuaryAtmosphere from './components/SanctuaryAtmosphere'
import { useWorshipPlaybackState } from './lib/worshipGlobalAudio'
import { applyDailyStreakOnAppOpen } from './lib/dailyAppStreak'
import { syncWeeklyActiveDays } from './hooks/useStreakTracker'
import { getGuestBrowse } from './utils/guestBrowse'
import { readLegalAccepted } from './utils/legalConsent'
import { GuestSignupModalProvider } from './context/GuestSignupModalContext'
import GuestAccountRequiredGate from './components/GuestAccountRequiredGate'
import { installNativeBackButton } from './utils/nativeBack'
import { ensureApiBase } from './utils/apiUrl'

const ONBOARDING_COMPLETED_KEY = 'onboarding_completed'
const GA_MEASUREMENT_ID = 'G-1VXQ7114R7'
const APP_STAGGER_DELAY_MS = 300

function readOnboardingCompletedLocal() {
  try {
    return localStorage.getItem(ONBOARDING_COMPLETED_KEY) === 'true'
  } catch {
    return false
  }
}

function isOnboardingComplete(profile) {
  return profile?.onboarding_complete === true || profile?.onboarding_completed === true
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function ProtectedRoute({ children, guestOk = false }) {
  const { user, loading, suspendedInfo } = useAuth()
  if (loading) return <LoadingScreen />
  if (suspendedInfo) return null
  if (user) return children
  if (getGuestBrowse()) {
    if (guestOk) return children
    return <GuestAccountRequiredGate />
  }
  return <Navigate to="/auth" replace />
}

function CatchAllRedirect() {
  const { user } = useAuth()
  if (user) return <Navigate to="/" replace />
  if (getGuestBrowse()) return <GuestAccountRequiredGate />
  return <Navigate to="/auth" replace />
}

function profileNeedsOnboarding(profile) {
  return Boolean(profile) && profile.onboarding_completed === false && profile.onboarding_complete === false
}

function ProfileHold() {
  const { refreshProfile } = useAuth()
  return (
    <div className="content-scroll sanctuary-account sx-profile-hold" role="status">
      <h1>Account</h1>
      <p>You are signed in, but this profile could not be loaded. Your reading progress and onboarding stay as they are.</p>
      <button type="button" className="sx-btn sx-btn-primary" onClick={() => refreshProfile()}>Try again</button>
    </div>
  )
}

function OnboardingRoute() {
  const { user, loading, profile, suspendedInfo, profileUnavailable } = useAuth()
  const navigate = useNavigate()
  const handleOnboardingComplete = useCallback(() => navigate('/faith-journey', { replace: true }), [navigate])

  useEffect(() => {
    if (!profileNeedsOnboarding(profile)) return
    try { localStorage.removeItem(ONBOARDING_COMPLETED_KEY) } catch { /* ignore */ }
  }, [profile])

  if (suspendedInfo) return null
  if (!user) {
    if (loading) return <LoadingScreen />
    if (getGuestBrowse()) return <GuestAccountRequiredGate />
    return <Navigate to="/auth" replace />
  }
  if (loading && !profile) return null
  if (profileUnavailable && !profile) return <ProfileHold />
  if (isOnboardingComplete(profile)) return <Navigate to="/" replace />
  if (profileNeedsOnboarding(profile)) return <Onboarding onComplete={handleOnboardingComplete} />
  if (readOnboardingCompletedLocal()) return <Navigate to="/" replace />
  return <Onboarding onComplete={handleOnboardingComplete} />
}

/** Signed-in users only reach Home when onboarding is complete (DB is source of truth). */
function HomeOnboardingGate({ children }) {
  const { user, profile, loading, profileUnavailable } = useAuth()

  useEffect(() => {
    if (!profileNeedsOnboarding(profile)) return
    try { localStorage.removeItem(ONBOARDING_COMPLETED_KEY) } catch { /* ignore */ }
  }, [profile])

  if (!user?.id) return children
  if (loading && !profile) return null
  if (profileUnavailable && !profile) return <ProfileHold />
  if (isOnboardingComplete(profile)) return children
  if (profileNeedsOnboarding(profile)) return <Navigate to="/onboarding" replace />
  if (readOnboardingCompletedLocal()) return children
  if (!profile) return <Navigate to="/onboarding" replace />
  return children
}

function SuspendedScreen({ bannedAt }) {
  const bannedDateText = bannedAt ? new Date(bannedAt).toLocaleString() : 'Unknown'

  return (
    <div
      style={{
        minHeight: '100vh',
        background: 'linear-gradient(180deg, #081229 0%, #0b1738 55%, #091021 100%)',
        color: '#F5E6B8',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '24px',
      }}
    >
      <div
        style={{
          width: 'min(92vw, 700px)',
          borderRadius: '20px',
          border: '1px solid rgba(201,168,76,0.45)',
          background: 'rgba(9, 17, 39, 0.94)',
          boxShadow: '0 12px 36px rgba(0,0,0,0.45)',
          padding: '28px 24px',
          textAlign: 'center',
        }}
      >
        <p style={{ fontSize: '30px', marginBottom: '10px' }} aria-hidden>🚫</p>
        <h1 style={{ color: '#C9A84C', fontSize: '28px', fontWeight: 800, margin: '0 0 14px 0' }}>
          Your Account Has Been Suspended
        </h1>
        <p style={{ color: 'rgba(255,255,255,0.85)', lineHeight: 1.65, marginBottom: '8px' }}>
          Your access to AbidingAnchor has been revoked. This action was taken to protect the integrity of our community.
        </p>
        <p style={{ color: '#C9A84C', fontWeight: 700, marginBottom: '10px' }}>
          Banned on: {bannedDateText}.
        </p>
        <p style={{ color: 'rgba(255,255,255,0.8)', lineHeight: 1.65, margin: 0 }}>
          If you believe this was a mistake or would like to appeal, please reach out to our staff team via Discord.
        </p>
      </div>
    </div>
  )
}

function AppShell() {
  const { user, profile, refreshProfile, suspendedInfo, loading } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [worshipVisible, setWorshipVisible] = useState(false)
  const [worshipAutoPlayToken, setWorshipAutoPlayToken] = useState(0)
  const [hasAcceptedLegal, setHasAcceptedLegal] = useState(() => readLegalAccepted())
  const gaInitializedRef = useRef(false)
  const lastTrackedPathRef = useRef('')
  const worshipPlayback = useWorshipPlaybackState()
  const worshipStatus = useMemo(
    () => ({
      isPlaying: worshipPlayback.isPlaying,
      currentTrack: worshipPlayback.trackName,
      isVisible: worshipVisible,
    }),
    [worshipPlayback.isPlaying, worshipPlayback.trackName, worshipVisible],
  )
  const onboardingBlocking = location.pathname === '/onboarding'
  const isSanctuaryHome = location.pathname === '/' && !loading && (user || getGuestBrowse())
  const authSurface = location.pathname === '/auth'
    || location.pathname === '/auth/callback'
    || location.pathname === '/reset-password'
  const sanctuarySkySurface = authSurface || location.pathname === '/onboarding'

  useEffect(() => {
    void ensureApiBase()
  }, [])

  useEffect(() => {
    installNativeBackButton({
      getPath: () => location.pathname,
      goBack: () => navigate(-1),
      goHome: () => navigate('/', { replace: true }),
    })
  }, [location.pathname, navigate])

  useEffect(() => {
    if (!user?.id) return
    loadAccountPreferences(user.id)
  }, [user?.id])

  useEffect(() => {
    const quiet = location.pathname === '/read' || location.pathname === '/prayer' || location.pathname === '/community-prayer'
    const authSurface = location.pathname === '/auth'
      || location.pathname === '/auth/callback'
      || location.pathname === '/reset-password'
    const sanctuarySkySurface = authSurface || location.pathname === '/onboarding'
    document.documentElement.classList.toggle('sky-quiet', quiet)
    document.documentElement.classList.toggle('sanctuary-internal', !sanctuarySkySurface)
    document.documentElement.classList.toggle('sanctuary-auth-route', sanctuarySkySurface)
    return () => {
      document.documentElement.classList.remove('sky-quiet')
      document.documentElement.classList.remove('sanctuary-internal')
      document.documentElement.classList.remove('sanctuary-auth-route')
    }
  }, [location.pathname])

  const showNav =
    !loading &&
    location.pathname !== '/auth' &&
    location.pathname !== '/auth/callback' &&
    location.pathname !== '/reset-password' &&
    location.pathname !== '/onboarding'
  const showFooter =
    !loading &&
    (location.pathname === '/auth' || location.pathname === '/reset-password')
  const showHeader =
    !loading &&
    location.pathname !== '/auth' &&
    location.pathname !== '/auth/callback' &&
    location.pathname !== '/reset-password' &&
    location.pathname !== '/onboarding'

  const openWorship = (startPlaying = false) => {
    setWorshipVisible(true)
    if (startPlaying) setWorshipAutoPlayToken((t) => t + 1)
  }

  useEffect(() => {
    async function configurePurchases() {
      try {
        await Purchases.setLogLevel({ level: LOG_LEVEL.DEBUG })
        const platform = Capacitor.getPlatform()
        if (platform === 'android') {
          await Purchases.configure({ apiKey: 'goog_JppZNBAVAHDdaOfsYIrFyZJJPTM' })
        }
      } catch (e) {
        console.log('RevenueCat init skipped (web):', e)
      }
    }
    configurePurchases()
  }, [])

  useEffect(() => {
    if (!user?.id || Capacitor.getPlatform() !== 'android') return
    Purchases.logIn({ appUserID: user.id }).catch(() => {})
  }, [user?.id])

  useEffect(() => {
    if (!user?.id) return
    let cancelled = false
    let timeoutId
    const run = async () => {
      // First ensure profile state settles, then run non-critical streak sync in stages.
      await refreshProfile()
      if (cancelled) return
      await wait(APP_STAGGER_DELAY_MS)
      if (cancelled) return
      await syncWeeklyActiveDays(user.id)
      await applyDailyStreakOnAppOpen(user.id)
      if (cancelled) return
      await wait(APP_STAGGER_DELAY_MS)
    }
    run()
    const onVis = () => {
      if (document.visibilityState === 'visible') run()
    }
    document.addEventListener('visibilitychange', onVis)
    const scheduleMidnight = () => {
      const now = new Date()
      const nextMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 1, 0)
      const ms = Math.max(1000, nextMidnight - now)
      timeoutId = setTimeout(() => {
        run()
        scheduleMidnight()
      }, ms)
    }
    scheduleMidnight()
    return () => {
      cancelled = true
      document.removeEventListener('visibilitychange', onVis)
      if (timeoutId) clearTimeout(timeoutId)
    }
  }, [user?.id, refreshProfile])

  useEffect(() => {
    const syncLegalAccepted = () => {
      setHasAcceptedLegal(readLegalAccepted())
    }
    window.addEventListener('storage', syncLegalAccepted)
    return () => window.removeEventListener('storage', syncLegalAccepted)
  }, [])

  useEffect(() => {
    if (!gaInitializedRef.current) {
      ReactGA.initialize(GA_MEASUREMENT_ID)
      gaInitializedRef.current = true
    }
    const page = `${location.pathname}${location.search}${location.hash}`
    if (lastTrackedPathRef.current === page) return
    lastTrackedPathRef.current = page
    ReactGA.send({ hitType: 'pageview', page })
  }, [location.pathname, location.search, location.hash])

  if (suspendedInfo) {
    return <SuspendedScreen bannedAt={suspendedInfo.bannedAt} />
  }

  return (
    <div className="relative min-h-full" style={{ color: 'var(--text-primary)', minHeight: '100%' }}>
      <BackgroundManager />
      {sanctuarySkySurface ? <SanctuaryAtmosphere /> : null}
      <div className={authSurface ? 'sanctuary-auth-shell' : 'sanctuary-app-content'} style={{ position: 'relative', zIndex: 10 }}>
        <div className={authSurface ? undefined : 'sanctuary-frame'}>
          <div
            className={authSurface ? undefined : 'sanctuary-stage'}
            style={{
              position: 'relative',
              zIndex: 10,
              isolation: 'isolate',
              flex: 1,
              display: 'flex',
              flexDirection: 'column',
              paddingTop: showHeader ? '56px' : '0px',
              paddingBottom: '0px',
              pointerEvents: onboardingBlocking ? 'none' : 'auto',
            }}
          >
            <Routes>
              <Route path="/auth" element={<Auth />} />
              <Route path="/auth/callback" element={<AuthCallback />} />
              <Route path="/reset-password" element={<ResetPassword />} />
              <Route
                path="/"
                element={
                  <ProtectedRoute guestOk>
                    <HomeOnboardingGate>
                      <Home onOpenWorship={(startPlaying) => openWorship(startPlaying)} worshipStatus={worshipStatus} />
                    </HomeOnboardingGate>
                  </ProtectedRoute>
                }
              />
              <Route path="/read" element={<ProtectedRoute guestOk><ReadingPlan onOpenWorship={(startPlaying) => openWorship(startPlaying)} /></ProtectedRoute>} />
              <Route path="/reading-plan" element={<Navigate to="/read" replace />} />
              <Route path="/search" element={<ProtectedRoute guestOk><Search onOpenWorship={(startPlaying) => openWorship(startPlaying)} /></ProtectedRoute>} />
              <Route path="/prayer" element={<ProtectedRoute guestOk><Prayer /></ProtectedRoute>} />
              <Route path="/my-prayers" element={<Navigate to="/prayer" replace />} />
              <Route path="/fellowship" element={<ProtectedRoute guestOk><Fellowship /></ProtectedRoute>} />
              <Route path="/community" element={<ProtectedRoute guestOk><CommunityHub /></ProtectedRoute>} />
              <Route path="/join/:invite_code" element={<JoinFellowship />} />
              <Route path="/share-card" element={<ProtectedRoute><ShareCard /></ProtectedRoute>} />
              <Route path="/journal" element={<ProtectedRoute guestOk><Journal /></ProtectedRoute>} />
              <Route path="/memorize" element={<ProtectedRoute><Memorize /></ProtectedRoute>} />
              <Route path="/devotional" element={<ProtectedRoute><Devotional /></ProtectedRoute>} />
              <Route path="/scripture-art" element={<ProtectedRoute><ScriptureArt /></ProtectedRoute>} />
              <Route path="/reading-plans" element={<ProtectedRoute><ReadingPlans /></ProtectedRoute>} />
              <Route path="/fasting" element={<ProtectedRoute><FastingTracker /></ProtectedRoute>} />
              <Route path="/ai-companion" element={<ProtectedRoute><AICompanion /></ProtectedRoute>} />
              <Route path="/study-studio" element={<ProtectedRoute><StudyStudio /></ProtectedRoute>} />
              <Route path="/faith-journey" element={<ProtectedRoute><FaithJourney /></ProtectedRoute>} />
              <Route path="/community-prayer" element={<ProtectedRoute><CommunityPrayer /></ProtectedRoute>} />
              <Route path="/testimony-wall" element={<ProtectedRoute><TestimonyWall /></ProtectedRoute>} />
              <Route path="/profile/:userId" element={<ProtectedRoute><PublicProfile /></ProtectedRoute>} />
              <Route path="/friends" element={<ProtectedRoute><Friends /></ProtectedRoute>} />
              <Route path="/support" element={<Support />} />
              <Route path="/settings/*" element={<ProtectedRoute><Settings /></ProtectedRoute>} />
              <Route path="/settings" element={<ProtectedRoute><Settings /></ProtectedRoute>} />
              <Route path="/delete-account" element={<DeleteAccount />} />
              <Route path="/notifications-settings" element={<Navigate to="/settings/notifications" replace />} />
              <Route path="/edit-profile" element={<ProtectedRoute><EditProfile /></ProtectedRoute>} />
              <Route path="/worship" element={<ProtectedRoute><WorshipMode /></ProtectedRoute>} />
              <Route path="/bible-videos" element={<ProtectedRoute><BibleVideos /></ProtectedRoute>} />
              <Route path="/onboarding" element={<OnboardingRoute />} />
              <Route path="/privacy" element={<PrivacyPolicy />} />
              <Route path="/privacy-policy" element={<PrivacyPolicy />} />
              <Route path="/terms" element={<TermsOfService />} />
              <Route path="/terms-of-service" element={<TermsOfService />} />
              <Route path="/legal" element={<Legal />} />
              <Route path="/about" element={<About />} />
              <Route path="/supporter-upgrade" element={<ProtectedRoute><SupporterUpgrade /></ProtectedRoute>} />
              <Route path="/hall-of-faith" element={<ProtectedRoute><HallOfFaith /></ProtectedRoute>} />
              <Route path="/anchored-together" element={<ProtectedRoute><HallOfFaith /></ProtectedRoute>} />
              <Route path="/fellowship-proposal" element={<ProtectedRoute guestOk><FellowshipProposal /></ProtectedRoute>} />
              <Route path="/sermons" element={<ProtectedRoute guestOk><SermonLibrary /></ProtectedRoute>} />
              <Route path="*" element={<CatchAllRedirect />} />
            </Routes>
            {showFooter ? <Footer /> : null}
          </div>
        </div>
      </div>
      {showFooter && !hasAcceptedLegal ? (
        <LegalModal
          onAgreed={() => {
            setHasAcceptedLegal(true)
            const needsOnboarding = Boolean(user)
              && !isOnboardingComplete(profile)
              && !readOnboardingCompletedLocal()
            if (location.pathname === '/auth' && needsOnboarding) {
              navigate('/onboarding', { replace: true })
            }
          }}
        />
      ) : null}
      <WorshipPlayer
        visible={worshipVisible}
        onClose={() => setWorshipVisible(false)}
        autoPlayToken={worshipAutoPlayToken}
      />
      {showHeader ? <Header /> : null}
      {showNav ? <BottomNav /> : null}
    </div>
  )
}

function ScrollToTop() {
  const { pathname } = useLocation()
  useEffect(() => {
    window.scrollTo(0, 0)
    const contentEl = document.querySelector('.content-scroll')
    if (contentEl) contentEl.scrollTop = 0
  }, [pathname])
  return null
}

export default function App() {
  return (
    <BrowserRouter>
      <ScrollToTop />
      <GuestSignupModalProvider>
        <AppShell />
      </GuestSignupModalProvider>
    </BrowserRouter>
  )
}
