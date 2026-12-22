import '../styles/sanctuary-account.css'

export function TextSkeleton({ lines = 6, label = 'Loading scripture' }) {
  return (
    <div className="sx-skeleton sx-text-skeleton" role="status" aria-label={label}>
      {Array.from({ length: lines }, (_, index) => (
        <span key={index} style={{ width: index === lines - 1 ? '62%' : '100%' }} />
      ))}
    </div>
  )
}

export function CardSkeleton({ count = 3, label = 'Loading' }) {
  return (
    <div className="sx-skeleton-stack" role="status" aria-label={label}>
      {Array.from({ length: count }, (_, index) => (
        <article className="sx-skeleton sx-card-skeleton" key={index}>
          <span className="sx-skeleton-line" />
          <span className="sx-skeleton-line sx-skeleton-line-short" />
        </article>
      ))}
    </div>
  )
}

export function ProfileSkeleton({ label = 'Loading profile' }) {
  return (
    <div className="sx-skeleton sx-profile-skeleton" role="status" aria-label={label}>
      <span className="sx-skeleton-avatar" />
      <span className="sx-skeleton-copy">
        <span className="sx-skeleton-line" />
        <span className="sx-skeleton-line sx-skeleton-line-short" />
      </span>
    </div>
  )
}

export function InlineStatus({ label }) {
  return (
    <p className="sx-inline-status" role="status">
      <span className="sanctuary-loading-mark" aria-hidden="true" />
      {label}
    </p>
  )
}
