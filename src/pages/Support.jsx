import { useEffect, useState } from 'react'
import SanctuaryBackButton from '../components/SanctuaryBackButton'
import '../styles/sanctuary-account.css'
import '../styles/sanctuary-settings.css'

export default function Support() {
  const [logoFailed, setLogoFailed] = useState(false)

  useEffect(() => {
    document.title = 'About Our Mission — Abiding Anchor'
  }, [])

  return (
    <div className="content-scroll content-scroll--nav-clear sanctuary-account sx-settings">
      <div className="sx-settings-column">
        <header className="sx-settings-top">
          <SanctuaryBackButton />
          <div>
            <p className="sx-settings-kicker">Abiding Anchor</p>
            <h1>About Our Mission</h1>
            <p className="sx-settings-lede">A quiet place to read Scripture, pray, and keep a journal.</p>
          </div>
        </header>

        <section className="sx-settings-card">
          <div className="sx-card-pad">
            {logoFailed ? null : (
              <img
                src="/Logo.png"
                alt="Abiding Anchor"
                width="88"
                height="88"
                style={{ display: 'block', width: 88, height: 88, objectFit: 'contain', marginBottom: 16 }}
                onError={() => setLogoFailed(true)}
              />
            )}
            <h2>Why this exists</h2>
            <p>
              Abiding Anchor is a ministry-first Bible app. Reading, prayer, the journal, and exporting your own records stay free. Optional membership adds study tools. It does not change anyone’s standing before God.
            </p>
            <p>
              The app is developed by a small team and is still growing. Completed work and what is planned next are kept on What’s New, not on this page.
            </p>
          </div>
        </section>

        <section className="sx-settings-card">
          <div className="sx-card-pad">
            <h2>What stays free</h2>
            <ul>
              <li>Bible reading</li>
              <li>Prayer and the journal</li>
              <li>Worship Mode</li>
              <li>Community, Fellowship, and the Testimony Wall</li>
              <li>A copy of your own records</li>
            </ul>
            <p>Membership, when someone chooses it, is managed in Settings.</p>
          </div>
        </section>
      </div>
    </div>
  )
}
