import { Link } from 'react-router-dom'
import { BookOpen, HandHeart, ScrollText, UsersRound } from 'lucide-react'
import SanctuaryBackButton from '../components/SanctuaryBackButton'
import '../styles/sanctuary-account.css'
import '../styles/sanctuary-settings.css'

const SPACES = [
  {
    to: '/community-prayer',
    Icon: HandHeart,
    title: 'Prayer',
    body: 'Requests stay limited to people you choose. They are not a public feed, and they are not ranked.',
  },
  {
    to: '/testimony-wall',
    Icon: ScrollText,
    title: 'Testimonies',
    body: 'Stories of what God has done, with the reporting tools already on that page.',
  },
  {
    to: '/fellowship',
    Icon: UsersRound,
    title: 'Small groups',
    body: 'The fellowships you already join. No open directory of private groups.',
  },
  {
    to: '/read',
    Icon: BookOpen,
    title: 'Scripture',
    body: 'Reading stays the center. Discussion would attach to a passage, not to a popularity score.',
  },
]

export default function FellowshipProposal() {
  return (
    <div className="content-scroll content-scroll--nav-clear sanctuary-account sx-settings">
      <div className="sx-settings-column sx-settings-column-wide">
        <header className="sx-settings-top">
          <SanctuaryBackButton to="/community" />
          <div>
            <p className="sx-settings-kicker">Proposal</p>
            <h1>Fellowship</h1>
            <p className="sx-settings-lede">
              The community room is now at Community. This page keeps the original boundaries: private prayers stay private, groups stay invite-only, and there is no private inbox.
            </p>
          </div>
        </header>

        <section className="sx-settings-card">
          <div className="sx-card-pad">
            <h2>What this would be</h2>
            <p>
              Fellowship would gather the prayer requests, testimonies, Bible conversations, and small groups that already exist. Encouragement would be a reply on that item. It would not be a second social network.
            </p>
          </div>
        </section>

        <div className="fellowship-proposal-grid">
          {SPACES.map((space) => (
            <Link key={space.to} to={space.to} className="sx-settings-card fellowship-proposal-space">
              <space.Icon size={20} aria-hidden="true" />
              <strong>{space.title}</strong>
              <span>{space.body}</span>
            </Link>
          ))}
        </div>

        <section className="sx-settings-card">
          <div className="sx-card-pad">
            <h2>Protection before new features</h2>
            <ul>
              <li>Report, block, and profile hiding stay in place.</li>
              <li>Personal prayer requests default to private.</li>
              <li>No unrestricted private messages.</li>
              <li>No follower counts, streaks-as-status, or other rankings.</li>
              <li>No notifications designed to pull someone back for engagement.</li>
            </ul>
            <p>Approving this preview is what would allow the later backend work. The current Community and Fellowship screens are unchanged.</p>
          </div>
        </section>
      </div>
    </div>
  )
}
