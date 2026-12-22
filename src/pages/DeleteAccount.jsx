import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { postServer } from '../utils/serverPost'
import { apiFetch } from '../utils/apiFetch'
import { readApiJson } from '../utils/apiJson'
import '../styles/sanctuary-account.css'

export default function DeleteAccount() {
  const { user, signOut } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [note, setNote] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [playAcknowledged, setPlayAcknowledged] = useState(false)

  const submitRequest = async () => {
    setError('')
    setBusy(true)
    const response = await apiFetch('/api/account-deletion-request', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, note }),
    })
    const body = await readApiJson(response).catch(() => ({}))
    setBusy(false)
    if (!response.ok) {
      setError(body.error || 'The request could not be saved.')
      return
    }
    setMessage(body.message)
  }

  const deleteNow = async () => {
    setError('')
    setBusy(true)
    if (!playAcknowledged) {
      setBusy(false)
      setError('Confirm that any Google Play subscription was canceled, or that this account has no Play subscription.')
      return
    }
    const response = await postServer('/api/account-delete', { confirm: 'DELETE', playAcknowledged: true })
    const body = await response.json().catch(() => ({}))
    setBusy(false)
    if (!response.ok) {
      setError(body.error || 'The account was not deleted.')
      return
    }
    await signOut()
    navigate('/auth', { replace: true })
  }

  return (
    <main className="content-scroll sanctuary-account delete-account-page">
      <h1>Delete your Abiding Anchor account</h1>
      <p>You can delete a signed-in account here. A monthly Stripe subscription is canceled before the account is removed. If that cancellation fails, the account stays so a recurring charge is not left behind silently.</p>
      <p>A Google Play subscription has to be canceled in <a href="https://play.google.com/store/account/subscriptions">Google Play subscriptions</a>. This website cannot cancel Play billing.</p>
      {user ? (
        <section className="account-panel">
          <h2>Signed in as {user.email}</h2>
          <p>This deletes the account immediately after the Stripe check. For a monthly membership, confirm the Play cancellation in Settings first, or use that checkbox there.</p>
          <label className="account-check">
            <input type="checkbox" checked={playAcknowledged} onChange={(event) => setPlayAcknowledged(event.target.checked)} />
            I have canceled any Google Play subscription for this account, or this account has no Play subscription.
          </label>
          <button type="button" className="account-danger" disabled={busy} onClick={deleteNow}>Delete this signed-in account</button>
          <p><Link to="/settings/privacy">Open Settings for the full confirmation</Link></p>
        </section>
      ) : (
        <section className="account-panel">
          <h2>Request deletion without a session</h2>
          <p>This stores the email you enter. It does not tell you whether an account exists, and it does not delete anything by itself. Sign in to cancel billing and delete immediately.</p>
          <label>Email<input type="email" value={email} onChange={(event) => setEmail(event.target.value)} /></label>
          <label>Note, optional<textarea value={note} maxLength={500} onChange={(event) => setNote(event.target.value)} /></label>
          <button type="button" disabled={busy} onClick={submitRequest}>Submit deletion request</button>
          <p><Link to="/auth">Sign in to delete now</Link></p>
        </section>
      )}
      {message ? <p role="status">{message}</p> : null}
      {error ? <p role="alert">{error}</p> : null}
    </main>
  )
}
