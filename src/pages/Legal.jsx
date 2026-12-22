import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import '../styles/sanctuary-account.css'
import SanctuaryBackButton from '../components/SanctuaryBackButton'
import { Link } from 'react-router-dom'

export default function Legal() {
  const { t } = useTranslation()
  useEffect(() => {
    document.title = 'Legal — AbidingAnchor'
  }, [])

  return (
    <div style={{ position: 'relative', minHeight: '100vh', overflow: 'hidden' }}>
      <div
        className="content-scroll sanctuary-account"
        style={{ padding: '0 16px', paddingTop: 'calc(env(safe-area-inset-top) + 80px)', paddingBottom: '120px', maxWidth: '680px', margin: '0 auto', width: '100%' }}
      >
        <div style={{
          display: 'flex',
          alignItems: 'center',
          marginBottom: '20px',
        }}>
          <SanctuaryBackButton />
        </div>
        <section className="space-y-4">
          <header className="space-y-1 text-center">
            <h1>{t('footer.legal')}</h1>
            <p>AbidingAnchor Ministry</p>
          </header>

          <div className="sanctuary-legal-links">
            <Link to="/privacy">{t('footer.privacy')}</Link>
            <Link to="/terms">{t('footer.terms')}</Link>
          </div>

          <article className="sanctuary-legal-note">
            Questions? Contact us at{' '}
            <a href="mailto:abidingstudiosdev@gmail.com">abidingstudiosdev@gmail.com</a>
          </article>

          <article className="sanctuary-legal-note">
            <p>
              2026 Compliance Notice: AbidingAnchor follows a Privacy by Design model and may receive anonymized age-category signals from Apple and Google Play solely for age-appropriate experience compliance. We do not store personal data on our servers.
            </p>
          </article>
        </section>
      </div>
    </div>
  )
}
