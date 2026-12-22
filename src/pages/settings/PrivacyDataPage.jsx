import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../../context/AuthContext'
import { postServer } from '../../utils/serverPost'
import { readApiJson } from '../../utils/apiJson'
import { supabase } from '../../lib/supabase'
import { userStorageKey } from '../../utils/userStorage'
import { Actions, Card, Field, Notice, Pad, SettingsHeader, SettingsScreen, SwitchRow } from './SettingsChrome'
import { useAccountDraft } from './useAccountDraft'

export default function PrivacyDataPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { user, profile, signOut } = useAuth()
  const draft = useAccountDraft(user?.id)
  const [deleteText, setDeleteText] = useState('')
  const [deletePassword, setDeletePassword] = useState('')
  const [playAcknowledged, setPlayAcknowledged] = useState(false)
  const [deleteBusy, setDeleteBusy] = useState(false)
  const [exportBusy, setExportBusy] = useState(false)
  const [dataStatus, setDataStatus] = useState('')
  const [dataError, setDataError] = useState('')
  const storedRecognition = user?.id
    ? localStorage.getItem(userStorageKey(user.id, 'public-recognition'))
    : null
  const [recognitionChoice, setRecognitionChoice] = useState(null)
  const recognition = recognitionChoice ?? storedRecognition !== '0'
  const [recognitionNote, setRecognitionNote] = useState('')

  const saveRecognition = async (value) => {
    setRecognitionChoice(value)
    setRecognitionNote('')
    if (user?.id) localStorage.setItem(userStorageKey(user.id, 'public-recognition'), value ? '1' : '0')
    const { error: recognitionError } = await supabase
      .from('user_preferences')
      .upsert({
        user_id: user.id,
        public_recognition: value,
        updated_at: new Date().toISOString(),
      }, { onConflict: 'user_id' })
    setRecognitionNote(recognitionError
      ? t('settings.pages.recognitionSaveFailed')
      : t('settings.pages.recognitionSaved'))
  }

  const savePrivacy = () => {
    setDataStatus('')
    setDataError('')
    return draft.save(draft.prefs)
  }

  const exportData = async () => {
    setDataError('')
    setDataStatus('')
    setExportBusy(true)
    const response = await postServer('/api/account-export', {})
    const body = await readApiJson(response).catch(() => null)
    if (!body) {
      setExportBusy(false)
      setDataError(t('settings.pages.exportFailed'))
      return
    }
    setExportBusy(false)
    if (!response.ok) {
      setDataError(body.error || t('settings.pages.exportFailed'))
      return
    }
    const file = new Blob([JSON.stringify(body, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(file)
    const link = document.createElement('a')
    link.href = url
    link.download = 'abiding-anchor-export.json'
    link.click()
    URL.revokeObjectURL(url)
    setDataStatus(t('settings.pages.exportDone'))
  }

  const deleteAccount = async () => {
    setDataError('')
    setDataStatus('')
    if (deleteText !== 'DELETE') {
      setDataError(t('settings.pages.typeDeleteConfirm'))
      return
    }
    if (!deletePassword) {
      setDataError(t('settings.pages.passwordRejected'))
      return
    }
    setDeleteBusy(true)
    const reauth = await supabase.auth.signInWithPassword({ email: user.email, password: deletePassword })
    if (reauth.error) {
      setDeleteBusy(false)
      setDataError(t('settings.pages.passwordRejected'))
      return
    }
    const response = await postServer('/api/account-delete', {
      confirm: 'DELETE',
      playAcknowledged,
    })
    const body = await readApiJson(response).catch(() => ({}))
    setDeleteBusy(false)
    if (!response.ok) {
      setDataError(body.error || t('settings.pages.deleteFailed'))
      return
    }
    setDeletePassword('')
    try {
      await signOut()
    } catch {
      /* session may already be invalid */
    }
    navigate('/auth', { replace: true })
  }

  return (
    <SettingsScreen>
      <SettingsHeader title={t('settings.pages.privacyTitle')} lede={t('settings.pages.privacyLede')} />
      <Card>
        <SwitchRow
          id="profile-listed"
          label={t('refresh.profileListed')}
          hint={t('refresh.profileListedHint')}
          checked={draft.prefs.profile_listed}
          disabled={!draft.loaded}
          onChange={(value) => draft.setPrefs({ ...draft.prefs, profile_listed: value })}
        />
        <SwitchRow
          id="public-recognition"
          label={t('refresh.recognition')}
          hint={t('refresh.recognitionHint')}
          checked={recognition}
          disabled={!user?.id}
          onChange={saveRecognition}
        />
        <Pad>
          <Notice tone="status">{recognitionNote}</Notice>
          <p>{t('settings.pages.postsStayNamed')}</p>
          <Actions>
            <button type="button" className="sx-btn sx-btn-primary" disabled={!draft.loaded || draft.busy} onClick={savePrivacy}>{t('settings.pages.savePrivacy')}</button>
          </Actions>
          <Notice tone="status">{draft.status}</Notice>
          <Notice tone="error">{draft.error}</Notice>
        </Pad>
      </Card>
      <Card>
        <Pad>
          <h2>{t('settings.pages.yourData')}</h2>
          <p>{t('settings.pages.exportFree')}</p>
          <Actions>
            <button type="button" className="sx-btn sx-btn-primary" disabled={exportBusy} onClick={exportData}>{t('settings.pages.downloadData')}</button>
          </Actions>
          <h3>{t('settings.pages.deleteThisAccount')}</h3>
          <p>{t('settings.pages.deleteExplain')}</p>
          {profile?.supporter_tier === 'monthly' ? (
            <label className="sx-check">
              <input type="checkbox" checked={playAcknowledged} onChange={(event) => setPlayAcknowledged(event.target.checked)} />
              <span>{t('settings.pages.playAck')}</span>
            </label>
          ) : null}
          <Field label={t('settings.pages.typeDelete')}>
            <input value={deleteText} onChange={(event) => setDeleteText(event.target.value)} autoComplete="off" />
          </Field>
          <Field label={t('settings.pages.currentPassword')}>
            <input type="password" autoComplete="current-password" value={deletePassword} onChange={(event) => setDeletePassword(event.target.value)} />
          </Field>
          <Actions>
            <button type="button" className="sx-btn sx-btn-danger" disabled={deleteBusy} onClick={deleteAccount}>
              {deleteBusy ? t('settings.deleteAccountDeleting') : t('settings.pages.deleteAccount')}
            </button>
          </Actions>
          <p><Link to="/delete-account">{t('settings.pages.publicDelete')}</Link></p>
          <Notice tone="status">{dataStatus}</Notice>
          <Notice tone="error">{dataError}</Notice>
        </Pad>
      </Card>
    </SettingsScreen>
  )
}
