import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Capacitor } from '@capacitor/core'
import { Purchases } from '@revenuecat/purchases-capacitor'
import { useAuth } from '../context/AuthContext'
import SanctuaryBackButton from '../components/SanctuaryBackButton'
import { postServer } from '../utils/serverPost'
import { readApiJson } from '../utils/apiJson'
import { startServerCheckout } from '../utils/startCheckout'
import { companionDailyLimit } from '../utils/membership'
import '../styles/sanctuary-account.css'
import '../styles/sanctuary-settings.css'
import '../styles/sanctuary-membership.css'

export default function SupporterUpgrade() {
  const { t } = useTranslation()
  const { profile, user } = useAuth()
  const currentTier = profile?.supporter_tier || 'free'
  const currentLimit = companionDailyLimit(profile)
  const [restoreNote, setRestoreNote] = useState('')

  const study = [
    t('settings.pages.benefitStudio'),
    t('settings.pages.benefitAnalysis'),
    t('settings.pages.benefitWords'),
    t('settings.pages.benefitHistory'),
    t('settings.pages.benefitPlans'),
    t('settings.pages.benefitNotebooks'),
    t('settings.pages.benefitWorkbooks'),
  ]
  const free = [
    t('settings.pages.freeBible'),
    t('settings.pages.freePrayer'),
    t('settings.pages.freeWorship'),
    t('settings.pages.freeCommunity'),
    t('settings.pages.freeStudio'),
    t('settings.pages.freeNotes'),
    t('settings.pages.freeCompanion'),
  ]

  useEffect(() => {
    document.title = `${t('settings.pages.membershipTitle')} — Abiding Anchor`
  }, [t])

  useEffect(() => {
    if (!user?.id || !Capacitor.isNativePlatform()) return
    Purchases.logIn({ appUserID: user.id }).catch(() => {})
  }, [user?.id])

  const confirmStoreEntitlement = async () => {
    const response = await postServer('/api/sync-entitlement', { provider: 'revenuecat' })
    const body = await readApiJson(response).catch(() => null)
    return Boolean(response.ok && body?.ok === true)
  }

  const openStripe = async (tier) => {
    if (Capacitor.isNativePlatform()) {
      try {
        const productId = tier === 'monthly' ? 'supporter_monthly' : 'lifetime_4999'
        const packageId = tier === 'monthly' ? '$rc_monthly' : '$rc_lifetime'
        const offerings = await Purchases.getOfferings()
        if (!offerings.current) {
          setRestoreNote(t('settings.pages.storeUnavailable'))
          return
        }
        const packages = offerings.current.availablePackages || []
        const selected = packages.find((entry) => entry.identifier === packageId)
          || packages.find((entry) => String(entry.product?.identifier || '').split(':')[0] === productId)
        if (!selected) {
          setRestoreNote(t('settings.pages.storeMissing'))
          return
        }
        await Purchases.purchasePackage({ aPackage: selected })
        const confirmed = await confirmStoreEntitlement()
        setRestoreNote(confirmed
          ? t('settings.pages.purchaseConfirmed')
          : t('settings.pages.purchaseUnconfirmed'))
        return
      } catch (error) {
        console.error('RevenueCat purchase error:', error)
        setRestoreNote(t('settings.pages.purchaseFailed'))
        return
      }
    }
    try {
      await startServerCheckout(tier)
    } catch (error) {
      setRestoreNote(error instanceof Error ? error.message : t('settings.pages.checkoutUnavailable'))
    }
  }

  const restorePurchases = async () => {
    if (!Capacitor.isNativePlatform()) {
      setRestoreNote(t('settings.pages.restoreWeb'))
      return
    }
    try {
      if (!user?.id) {
        setRestoreNote(t('settings.pages.restoreSignIn'))
        return
      }
      await Purchases.logIn({ appUserID: user.id })
      await Purchases.restorePurchases()
      const confirmed = await confirmStoreEntitlement()
      setRestoreNote(confirmed
        ? t('settings.pages.restoreConfirmed')
        : t('settings.pages.restoreUnconfirmed'))
    } catch (error) {
      console.error('Restore purchases:', error)
      setRestoreNote(t('settings.pages.restoreFailed'))
    }
  }

  const paidFeatures = (limit) => [
    ...study,
    t('settings.pages.companionLimit', { count: limit }),
    t('settings.pages.subtleRecognition'),
  ]

  return (
    <div className="content-scroll content-scroll--nav-clear sanctuary-account sx-settings">
      <div className="sx-settings-column sx-settings-column-wide">
        <header className="sx-settings-top">
          <SanctuaryBackButton to="/settings/membership" />
          <div>
            <p className="sx-settings-kicker">{t('nav.settings')}</p>
            <h1>{t('settings.pages.membershipTitle')}</h1>
            <p className="sx-settings-lede">
              {t('settings.pages.upgradeLede')}
            </p>
          </div>
        </header>

        <section className="sx-membership-hero" aria-labelledby="study-studio-offer">
          <p className="sx-membership-kicker">{t('settings.pages.upgradeHeroKicker')}</p>
          <h2 id="study-studio-offer">{t('settings.pages.upgradeHeroTitle')}</h2>
          <p>{t('settings.pages.upgradeHeroBody')}</p>
          <p>{t('settings.pages.upgradeHeroFree')}</p>
        </section>

        <section className="sx-membership-free" aria-labelledby="tier-free" style={{ marginTop: 14 }}>
          <p className="sx-membership-kicker">{t('settings.pages.tierFree')}</p>
          <h2 id="tier-free">{currentTier === 'free' ? t('settings.pages.currentAccount') : t('settings.pages.alwaysIncluded')}</h2>
          <p>{t('settings.pages.noCharge')}</p>
          <ul>
            {free.map((feature) => <li key={feature}>{feature}</li>)}
          </ul>
        </section>

        <section className="sx-membership-compare" aria-labelledby="paid-compare" style={{ marginTop: 14 }}>
          <p className="sx-membership-kicker">{t('settings.pages.paidMembership')}</p>
          <h2 id="paid-compare">{t('settings.pages.sameStudio')}</h2>
          <p>{t('settings.pages.payWays')}</p>
          <div className="sx-membership-grid" style={{ marginTop: 14 }}>
            <article className="sx-membership-card" aria-labelledby="tier-monthly">
              <p className="sx-membership-kicker">{t('settings.pages.supporter')}</p>
              <h3 id="tier-monthly">{t('settings.pages.monthly')}</h3>
              <p className="sx-membership-price">{t('settings.pages.priceMonthly')}</p>
              <p className="sx-membership-cycle">{t('settings.pages.billedMonthly')}</p>
              <ul>
                {paidFeatures(currentTier === 'monthly' ? currentLimit : 20).map((feature) => <li key={feature}>{feature}</li>)}
              </ul>
              {currentTier === 'monthly' ? <p>{t('supporter.current')}</p> : (
                <div className="sx-actions">
                  <button type="button" className="sx-btn sx-btn-primary" onClick={() => openStripe('monthly')}>{t('settings.pages.chooseMonthly')}</button>
                </div>
              )}
            </article>
            <article className="sx-membership-card" aria-labelledby="tier-lifetime">
              <p className="sx-membership-kicker">{t('settings.pages.lifetime')}</p>
              <h3 id="tier-lifetime">{t('settings.pages.oneTime')}</h3>
              <p className="sx-membership-price">{t('settings.pages.priceLifetime')}</p>
              <p className="sx-membership-cycle">{t('settings.pages.onePayment')}</p>
              <ul>
                {paidFeatures(currentTier === 'lifetime' ? currentLimit : 20).map((feature) => <li key={feature}>{feature}</li>)}
                <li>{t('settings.pages.optionalListing')}</li>
              </ul>
              {currentTier === 'lifetime' ? <p>{t('supporter.current')}</p> : (
                <div className="sx-actions">
                  <button type="button" className="sx-btn sx-btn-primary" onClick={() => openStripe('lifetime')}>{t('settings.pages.chooseLifetime')}</button>
                </div>
              )}
            </article>
          </div>
        </section>

        {profile?.is_founding_member ? (
          <section className="sx-membership-note" aria-labelledby="tier-founder" style={{ marginTop: 14 }}>
            <h2 id="tier-founder">{t('settings.pages.founderTitle')}</h2>
            <p>{t('settings.pages.founderBody')}</p>
          </section>
        ) : null}

        {profile?.legacy_cosmetics ? (
          <section className="sx-membership-note" style={{ marginTop: 14 }}>
            <h2>{t('settings.pages.existingMembership')}</h2>
            <p>{t('settings.pages.existingMembershipBody')}</p>
          </section>
        ) : null}

        <section className="sx-settings-card" style={{ marginTop: 14 }}>
          <div className="sx-card-pad">
            <div className="sx-actions">
              <button type="button" className="sx-btn sx-btn-ghost" onClick={restorePurchases}>{t('settings.pages.restorePurchases')}</button>
              <Link className="sx-btn sx-btn-ghost" to="/settings/membership">{t('settings.pages.backToMembership')}</Link>
            </div>
            {restoreNote ? <p role="status">{restoreNote}</p> : null}
          </div>
        </section>
      </div>
    </div>
  )
}
