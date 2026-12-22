const BOOKS = [
  'Song of Solomon',
  'Song of Songs',
  '1 Chronicles',
  '2 Chronicles',
  '1 Corinthians',
  '2 Corinthians',
  '1 Thessalonians',
  '2 Thessalonians',
  '1 Samuel',
  '2 Samuel',
  '1 Kings',
  '2 Kings',
  '1 Timothy',
  '2 Timothy',
  '1 Peter',
  '2 Peter',
  '1 John',
  '2 John',
  '3 John',
  'Genesis',
  'Exodus',
  'Leviticus',
  'Numbers',
  'Deuteronomy',
  'Joshua',
  'Judges',
  'Ruth',
  'Ezra',
  'Nehemiah',
  'Esther',
  'Job',
  'Psalms',
  'Psalm',
  'Proverbs',
  'Ecclesiastes',
  'Isaiah',
  'Jeremiah',
  'Lamentations',
  'Ezekiel',
  'Daniel',
  'Hosea',
  'Joel',
  'Amos',
  'Obadiah',
  'Jonah',
  'Micah',
  'Nahum',
  'Habakkuk',
  'Zephaniah',
  'Haggai',
  'Zechariah',
  'Malachi',
  'Matthew',
  'Mark',
  'Luke',
  'John',
  'Acts',
  'Romans',
  'Galatians',
  'Ephesians',
  'Philippians',
  'Colossians',
  'Titus',
  'Philemon',
  'Hebrews',
  'James',
  'Jude',
  'Revelation',
]

const referencePattern = new RegExp(
  `\\b(?:${BOOKS.map((book) => book.replace(/\s+/g, '\\s+')).join('|')})\\s+\\d{1,3}(?::\\d{1,3}(?:\\s*[-–]\\s*\\d{1,3})?)?`,
  'gi',
)

const quotationPattern = /[“"]([^”"\n]{8,700})[”"]/g

/** Split an AI study note into prose, quoted wording, and Scripture references. */
export function segmentCompanionText(raw) {
  const text = String(raw || '')
  const marks = []
  for (const match of text.matchAll(quotationPattern)) {
    marks.push({ start: match.index, end: match.index + match[0].length, type: 'quotation', text: match[1] })
  }
  for (const match of text.matchAll(referencePattern)) {
    const start = match.index
    const end = start + match[0].length
    if (marks.some((mark) => start >= mark.start && end <= mark.end)) continue
    marks.push({ start, end, type: 'reference', text: match[0].replace(/\s+/g, ' ') })
  }
  marks.sort((a, b) => a.start - b.start || b.end - a.end)

  const segments = []
  let cursor = 0
  for (const mark of marks) {
    if (mark.start < cursor) continue
    if (mark.start > cursor) segments.push({ type: 'text', text: text.slice(cursor, mark.start) })
    segments.push({ type: mark.type, text: mark.text })
    cursor = mark.end
  }
  if (cursor < text.length) segments.push({ type: 'text', text: text.slice(cursor) })
  return segments.filter((segment) => segment.text.length > 0)
}
