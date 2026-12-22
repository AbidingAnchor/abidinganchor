import { useEffect, useRef } from 'react'
import { ArrowRight, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'

export default function MoreDrawer({ isOpen, onClose, onOptionPress, options, isSanctuaryHome }) {
  const { t } = useTranslation()
  const dialogRef = useRef(null)
  const closeRef = useRef(null)

  useEffect(() => {
    if (!isOpen) return
    const opener = document.activeElement
    const root = document.getElementById('root')
    const overflow = root.style.overflowY
    root.style.overflowY = 'hidden'
    closeRef.current?.focus()
    return () => {
      root.style.overflowY = overflow
      opener?.focus({ preventScroll: true })
    }
  }, [isOpen])

  if (!isOpen) return null

  function handleKeyDown(event) {
    if (event.key === 'Escape') {
      event.preventDefault()
      onClose()
    } else if (event.key === 'Tab') {
      const buttons = dialogRef.current.querySelectorAll('button')
      const first = buttons[0]
      const last = buttons[buttons.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }
  }

  return (
    <div className="sanctuary-drawer-backdrop" onClick={onClose}>
      <div
        id="sanctuary-more-drawer"
        className="sanctuary-drawer"
        data-sanctuary-home={isSanctuaryHome || undefined}
        role="dialog"
        aria-modal="true"
        aria-labelledby="sanctuary-more-title"
        ref={dialogRef}
        onClick={(event) => event.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        <div className="sanctuary-drawer-header">
          <h2 id="sanctuary-more-title">{t('nav.more')}</h2>
          <button type="button" ref={closeRef} onClick={onClose} aria-label={t('common.close')}>
            <X size={21} aria-hidden="true" />
          </button>
        </div>
        <div className="sanctuary-drawer-options">
          {options.map((option) => {
            const { path, labelKey, label, Icon } = option
            return (
              <button key={path} type="button" onClick={() => onOptionPress(path)}>
                <Icon size={20} aria-hidden="true" />
                <span>{labelKey ? t(labelKey) : label}</span>
                <ArrowRight size={17} aria-hidden="true" />
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}
