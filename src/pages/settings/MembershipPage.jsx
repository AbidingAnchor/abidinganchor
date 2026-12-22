import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Capacitor } from '@capacitor/core'
import { useAuth } from '../../context/AuthContext'
import { postServer } from '../../utils/serverPost'
import { readApiJson } from '../../utils/apiJson'
import { Actions, Card, Notice, Pad, SettingsHeader, SettingsScreen } from './SettingsChrome'

function membershipCopy(profile, t) {
  const tier = profile?.supporter_tier || 'free'
  const founder = profile?.is_founding_member ? ` ${t('settings.pages.founderOnAccount')}` : ''
  if (tier === 'lifetime') {
    return `${t('settings.pages.lifetimeActive')}${founder}`
  }
  if (tier === 'monthly') {
    return `${t('settings.pages.monthlyActive')}${founder}`
  }
  return `${t('settings.pages.freeAccount')}${founder}`
}

export default function MembershipPage() {
  const { t } = useTranslation()
  const { profile, user } = useAuth()
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState('')

  const cancelSubscription = async () => {
    setError('')
    setStatus('')
    setBusy('billing')
    const response = await postServer('/api/manage-subscription', { action: 'cancel' })
    const body = await readApiJson(response).catch(() => null)
    setBusy('')
    if (!response.ok || !body) {
      setError(body?.error || t('settings.pages.subscriptionUnchanged'))
      return
    }
    setStatus(body.message)
  }

  const restorePurchases = async () => {
    setError('')
    setStatus('')
    if (!Capacitor.isNativePlatform()) {
      setStatus(t('settings.pages.restoreWeb'))
      return
    }
    setBusy('restore')
    try {
      const { Purchases } = await import('@revenuecat/purchases-capacitor')
      if (!user?.id) {
        setError(t('settings.pages.restoreSignIn'))
        return
      }
      await Purchases.logIn({ appUserID: user.id })
      await Purchases.restorePurchases()
      const response = await postServer('/api/sync-entitlement', { provider: 'revenuecat' })
      const body = await readApiJson(response).catch(() => null)
      if (!response.ok || body?.ok !== true) {
        setError(body?.error || t('settings.pages.restoreUnconfirmed'))
        return
      }
      setStatus(t('settings.pages.restoreConfirmed'))
    } catch (restoreError) {
      setError(restoreError instanceof Error ? restoreError.message : t('settings.pages.restoreFailed'))
    } finally {
      setBusy('')
    }
  }

  return (
    <SettingsScreen>
      <SettingsHeader title={t('settings.pages.membershipTitle')} lede={membershipCopy(profile, t)} />
      <Card>
        <Pad>
          <h2>{t('settings.pages.membershipManage')}</h2>
          <p>{t('settings.pages.membershipStay')}</p>
          <Actions>
            <Link className="sx-btn sx-btn-primary" to="/supporter-upgrade">{t('settings.pages.viewMembership')}</Link>
            <button type="button" className="sx-btn sx-btn-ghost" disabled={busy === 'restore'} onClick={restorePurchases}>{t('settings.pages.restorePurchases')}</button>
            {profile?.supporter_tier === 'monthly' ? (
              <button type="button" className="sx-btn sx-btn-ghost" disabled={busy === 'billing'} onClick={cancelSubscription}>{t('settings.pages.cancelStripe')}</button>
            ) : null}
          </Actions>
          {profile?.supporter_tier === 'monthly' ? (
            <p>{t('settings.pages.playCancelNote')} <a href="https://play.google.com/store/account/subscriptions">{t('settings.pages.playSubscriptions')}</a></p>
          ) : null}
          <Notice tone="status">{status}</Notice>
          <Notice tone="error">{error}</Notice>
        </Pad>
      </Card>
    </SettingsScreen>
  )
}
