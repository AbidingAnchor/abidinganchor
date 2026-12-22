import { useEffect, useRef, useState } from 'react'
import { Eye, LockKeyhole, Pencil } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../../context/AuthContext'
import { supabase } from '../../lib/supabase'
import { getAvatarUploadExtension } from '../../utils/avatarUrl'
import { getAvatarBorderStyle, SUPPORTER_BORDER_KEYFRAMES } from '../../utils/supporterBorder'
import { useNameStyle, SHIMMER_KEYFRAMES } from '../../hooks/useNameStyle'
import { Actions, Card, Notice, Pad, SettingsHeader, SettingsLink, SettingsScreen } from './SettingsChrome'

export default function PublicProfileSettingsPage() {
  const { t } = useTranslation()
  const { user, profile, refreshProfile } = useAuth()
  const nameStyle = useNameStyle(profile?.supporter_tier, profile?.name_color, { legacyCosmetics: profile?.legacy_cosmetics === true })
  const avatarBorderStyle = getAvatarBorderStyle(profile?.supporter_tier, profile?.profile_border, profile?.legacy_cosmetics === true)
  const fileInputRef = useRef(null)
  const [username, setUsername] = useState(profile?.username || '')
  const [localAvatarUrl, setLocalAvatarUrl] = useState(profile?.avatar_url || '')
  const [pendingFile, setPendingFile] = useState(null)
  const [previewUrl, setPreviewUrl] = useState(null)
  const [uploadStatus, setUploadStatus] = useState('idle')
  const [uploadError, setUploadError] = useState('')

  useEffect(() => {
    if (!user?.id) return undefined
    let alive = true
    supabase.from('profiles').select('avatar_url, username').eq('id', user.id).maybeSingle().then(({ data }) => {
      if (!alive || !data) return
      if (data.avatar_url) setLocalAvatarUrl(data.avatar_url)
      setUsername(data.username || '')
    })
    return () => {
      alive = false
    }
  }, [user?.id])

  useEffect(() => () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl)
  }, [previewUrl])

  const displayName = username || profile?.username || profile?.full_name || t('common.user')
  const avatarUrl = previewUrl || localAvatarUrl || profile?.avatar_url

  const validateAvatarFile = (file) => {
    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif']
    const ext = getAvatarUploadExtension(file)
    const extAllowed = ['jpg', 'png', 'webp', 'gif'].includes(ext)
    const mimeOk = file.type ? allowedTypes.includes(file.type) : false
    if (!mimeOk && !extAllowed) return t('settings.imageTypeError')
    if (file.size > 5 * 1024 * 1024) return t('settings.imageSizeError')
    return null
  }

  const clearPreview = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl)
    setPreviewUrl(null)
    setPendingFile(null)
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  const handleFileSelect = (event) => {
    const file = event.target.files?.[0]
    if (!file) return
    const err = validateAvatarFile(file)
    if (err) {
      setUploadError(err)
      event.target.value = ''
      return
    }
    setUploadError('')
    if (previewUrl) URL.revokeObjectURL(previewUrl)
    setPendingFile(file)
    setPreviewUrl(URL.createObjectURL(file))
  }

  const handleSaveAvatarPhoto = async () => {
    if (!pendingFile || !user?.id) return
    const blobUrl = previewUrl
    try {
      setUploadStatus('uploading')
      setUploadError('')
      const ext = getAvatarUploadExtension(pendingFile)
      const filePath = `${user.id}/avatar-${Date.now()}.${ext}`
      const contentTypeByExt = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif' }
      const { error: storageError } = await supabase.storage.from('avatars').upload(filePath, pendingFile, {
        upsert: true,
        contentType: pendingFile.type || contentTypeByExt[ext] || 'image/jpeg',
      })
      if (storageError) throw storageError
      const { data } = supabase.storage.from('avatars').getPublicUrl(filePath)
      const nextUrl = data.publicUrl
      const { error: updateError } = await supabase.from('profiles').update({ avatar_url: nextUrl }).eq('id', user.id)
      if (updateError) throw updateError
      await refreshProfile()
      setLocalAvatarUrl(nextUrl)
      if (blobUrl) URL.revokeObjectURL(blobUrl)
      setPreviewUrl(null)
      setPendingFile(null)
      if (fileInputRef.current) fileInputRef.current.value = ''
      setUploadStatus('success')
    } catch (error) {
      console.error('Upload error:', error)
      setUploadError(t('settings.uploadErrorGeneric'))
      setUploadStatus('idle')
    }
  }

  return (
    <SettingsScreen>
      <style>{`${SHIMMER_KEYFRAMES}${SUPPORTER_BORDER_KEYFRAMES}`}</style>
      <SettingsHeader title={t('settings.pages.profileTitle')} lede={t('settings.pages.profileLede')} />
      <Card>
        <Pad>
          <div className="sx-profile-row">
            <span className="sx-identity-avatar" style={avatarBorderStyle}>
              {avatarUrl ? <img src={avatarUrl} alt={t('common.profile')} /> : displayName.charAt(0).toUpperCase()}
            </span>
            <div>
              <strong style={nameStyle}>{displayName}</strong>
              <small>@{username || 'user'}</small>
            </div>
          </div>
          <input ref={fileInputRef} type="file" accept="image/*" onChange={handleFileSelect} hidden />
          <Actions>
            <button type="button" className="sx-btn sx-btn-ghost" onClick={() => fileInputRef.current?.click()}>{t('settings.pages.choosePhoto')}</button>
            {pendingFile ? (
              <>
                <button type="button" className="sx-btn sx-btn-primary" disabled={uploadStatus === 'uploading'} onClick={handleSaveAvatarPhoto}>
                  {uploadStatus === 'uploading' ? t('settings.pages.saving') : t('settings.savePhoto')}
                </button>
                <button type="button" className="sx-btn sx-btn-ghost" disabled={uploadStatus === 'uploading'} onClick={clearPreview}>{t('common.cancel')}</button>
              </>
            ) : null}
          </Actions>
          <p>{t('settings.guidelines')}</p>
          {uploadStatus === 'success' ? <Notice tone="status">{t('settings.pages.photoSaved')}</Notice> : null}
          <Notice tone="error">{uploadError}</Notice>
        </Pad>
      </Card>
      <Card>
        <SettingsLink icon={Pencil} to="/edit-profile" label={t('settings.editProfile')} hint={t('settings.pages.editProfileHint')} />
        {user?.id ? <SettingsLink icon={Eye} to={`/profile/${user.id}`} label={t('settings.pages.viewPublicProfile')} hint={t('settings.pages.viewPublicProfileHint')} /> : null}
        <SettingsLink icon={LockKeyhole} to="/settings/privacy" label={t('settings.pages.profileListing')} hint={t('settings.pages.profileListingHint')} />
      </Card>
    </SettingsScreen>
  )
}
