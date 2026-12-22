import { useEffect } from 'react'
import SanctuaryBackButton from '../components/SanctuaryBackButton'
import { RELEASE_NOTES } from '../lib/accountPreferences'
import { SUPPORT_ROADMAP_ITEMS } from '../data/supportPageConstants'
import '../styles/sanctuary-account.css'
import '../styles/sanctuary-settings.css'

export default function About() {
  useEffect(() => {
    document.title = "What's New — Abiding Anchor"
  }, [])

  return (
    <div className="content-scroll content-scroll--nav-clear sanctuary-account sx-settings">
      <div className="sx-settings-column">
        <header className="sx-settings-top">
          <SanctuaryBackButton />
          <div>
            <p className="sx-settings-kicker">Abiding Anchor</p>
            <h1>What&apos;s New</h1>
            <p className="sx-settings-lede">Recent work in the app, and what is still being built.</p>
          </div>
        </header>
        <section className="sx-settings-card">
          <div className="sx-card-pad">
            <h2>In this version</h2>
            <ul>
              {RELEASE_NOTES.map((note) => <li key={note}>{note}</li>)}
            </ul>
          </div>
        </section>
        <section className="sx-settings-card">
          <div className="sx-card-pad">
            <h2>Development</h2>
            <ul>
              {SUPPORT_ROADMAP_ITEMS.map((item) => (
                <li key={item.text}>{item.text} — {item.status}</li>
              ))}
            </ul>
          </div>
        </section>
      </div>
    </div>
  )
}
