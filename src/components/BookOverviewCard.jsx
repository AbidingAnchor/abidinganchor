import { useEffect } from 'react'
import { createPortal } from 'react-dom'

function factKind(value) {
  const text = String(value || '')
  if (/approx|trad|unknown|various|patriarchal|\d+\s*-\s*\d+/i.test(text)) return 'estimated'
  return 'recorded'
}

export default function BookOverviewCard({ book, onClose, onStart }) {
  useEffect(() => {
    if (!book) return undefined
    const onKey = (event) => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [book, onClose])

  if (!book) return null
  const authorship = factKind(book.author)
  const dating = factKind(book.dateWritten)

  return createPortal(
    <div className="sanctuary-overview" onClick={onClose}>
      <article
        className="sanctuary-overview-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="book-overview-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="sanctuary-overview-top">
          <h2 id="book-overview-title">{book.name}</h2>
          <button type="button" className="sanctuary-overview-close" onClick={onClose} aria-label="Close">Close</button>
        </div>
        <div className="sanctuary-overview-facts">
          <span>{authorship === 'estimated' ? 'Traditional attribution' : 'Author'}: {book.author}</span>
          <span>{dating === 'estimated' ? 'Estimated date' : 'Date'}: {book.dateWritten}</span>
          <span>Chapters: {book.chapters}</span>
          <span>{book.testament} Testament</span>
        </div>
        <p className="sanctuary-overview-note">Names and dates marked traditional or estimated are scholarly judgments, not the text of Scripture.</p>
        <p className="sanctuary-overview-verse">{book.theme}</p>
        <p className="sanctuary-overview-verse">"{book.famousVerse}"</p>
        <p>{book.funFact}</p>
        <p>{book.context}</p>
        <button type="button" className="sanctuary-overview-start" onClick={onStart}>Start Reading</button>
      </article>
    </div>,
    document.body,
  )
}
