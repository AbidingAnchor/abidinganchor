import '../styles/sanctuary-account.css'
import SanctuaryAtmosphere from './SanctuaryAtmosphere'

export default function LoadingScreen() {
  return (
    <div className="sanctuary-loading" role="status" aria-live="polite" aria-label="Loading Abiding Anchor">
      <SanctuaryAtmosphere />
      <div className="sanctuary-loading-copy">
        <img src="/Logo.png" alt="Abiding Anchor" />
        <p className="sanctuary-loading-verse">Hebrews 6:19</p>
        <span className="sanctuary-loading-mark" aria-hidden="true" />
      </div>
    </div>
  )
}
