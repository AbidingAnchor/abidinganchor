import { ChevronRight } from 'lucide-react'

export function SanctuaryPanel({ as: Tag = 'article', className = '', children, ...props }) {
  return (
    <Tag className={`sanctuary-panel${className ? ` ${className}` : ''}`} {...props}>
      {children}
    </Tag>
  )
}

export function SanctuaryNavCard({
  icon: Icon,
  title,
  description,
  onClick,
  chevron = true,
  className = '',
}) {
  return (
    <button
      type="button"
      className={`sanctuary-nav-card${className ? ` ${className}` : ''}`}
      onClick={onClick}
    >
      {Icon ? (
        <span className="sanctuary-nav-card-mark">
          <Icon size={18} aria-hidden="true" />
        </span>
      ) : null}
      <span className="sanctuary-nav-card-copy">
        <strong>{title}</strong>
        {description ? <small>{description}</small> : null}
      </span>
      {chevron ? <ChevronRight className="sanctuary-nav-card-chevron" size={18} aria-hidden="true" /> : null}
    </button>
  )
}
