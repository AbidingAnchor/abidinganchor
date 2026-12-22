import { Link } from 'react-router-dom'
import { Trans, useTranslation } from 'react-i18next'
import { readLegalAccepted, rememberLegalAccepted } from '../utils/legalConsent'
import '../styles/sanctuary-account.css'

export default function LegalModal({ onAgreed }) {
  const { t } = useTranslation()
  if (readLegalAccepted()) return null

  const handleAgree = () => {
    rememberLegalAccepted()
    onAgreed?.()
  }

  return (
    <div className="sanctuary-consent" role="dialog" aria-modal="true" aria-labelledby="sanctuary-consent-title">
      <article className="sanctuary-consent-card">
        <img src="/Logo.png" alt="" />
        <p className="sanctuary-consent-kicker">{t('legal.anchoredInWord')}</p>
        <h2 id="sanctuary-consent-title">{t('legal.welcomeTitle')}</h2>
        <p>{t('legal.quietPlace')}</p>
        <p>
          <Trans
            i18nKey="legal.consentBody"
            components={{
              terms: <Link to="/terms" />,
              privacy: <Link to="/privacy" />,
            }}
          />
        </p>
        <button type="button" className="sanctuary-consent-agree" onClick={handleAgree}>
          {t('legal.agree')}
        </button>
      </article>
    </div>
  )
}
