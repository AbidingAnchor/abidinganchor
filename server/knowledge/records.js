import { bookByOsis } from './books.js'

export function plainStudyText(xml) {
  return String(xml || '')
    .replace(/<note\b[^>]*>[\s\S]*?<\/note>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#(\d+);/g, (_, value) => String.fromCharCode(Number(value)))
    .replace(/\s+/g, ' ')
    .trim()
}

export function osisFromMarkup(xml, limit = 6) {
  const ids = []
  for (const match of String(xml || '').matchAll(/osisRef="Bible:([^"]+)"/g)) {
    const token = match[1].split(/[\s-]/)[0]
    const [book, chapter, verse] = token.split('.')
    if (!bookByOsis(book)) continue
    const chapterNumber = Number(chapter)
    const verseNumber = Number(verse)
    if (!chapterNumber || !verseNumber) continue
    ids.push(`${book}.${chapterNumber}.${verseNumber}`)
  }
  return [...new Set(ids)].slice(0, limit)
}

export function studyRecord({ id, title, body, xml, certainty, kind, minimum = 80 }) {
  const text = plainStudyText(body || xml).slice(0, 900)
  if (text.length < minimum) return null
  return {
    id,
    kind,
    certainty,
    title,
    osis: osisFromMarkup(xml || ''),
    body: text,
  }
}
