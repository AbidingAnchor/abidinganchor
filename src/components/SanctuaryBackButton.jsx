import { ChevronLeft } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'

export default function SanctuaryBackButton({ to, label, className = '', onClick }) {
  const navigate = useNavigate()
  const { t } = useTranslation()
  return (
    <button
      type="button"
      className={`sanctuary-back${className ? ` ${className}` : ''}`}
      onClick={onClick || (() => (to ? navigate(to) : navigate(-1)))}
      aria-label={label || t('common.back')}
    >
      <ChevronLeft size={22} strokeWidth={1.5} aria-hidden="true" />
    </button>
  )
}
