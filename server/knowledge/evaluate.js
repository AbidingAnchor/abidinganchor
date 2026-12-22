import { parseReference } from './references.js'

const EXACT = [
  'Genesis 1:1', 'Genesis 12:1', 'Exodus 20:8', 'Numbers 21:9', 'Deuteronomy 6:4',
  'Psalm 23:1', 'Psalm 22:1', 'Proverbs 3:5', 'Isaiah 53:5', 'Isaiah 9:6',
  'Micah 5:2', 'Matthew 5:3', 'Matthew 28:19', 'Luke 2:7', 'John 1:1',
  'John 3:16', 'John 14:6', 'Acts 2:4', 'Romans 3:23', 'Romans 8:28',
  '1 Corinthians 13:4', 'Ephesians 2:8', 'Philippians 4:6', 'Hebrews 11:1', 'Revelation 21:4',
]

const PHRASES = ['Genesis 1:1', 'Psalm 23:1', 'Isaiah 53:5', 'Micah 5:2', 'Matthew 5:3', 'John 1:1', 'John 3:16', 'John 14:6', 'Romans 8:28', '1 Corinthians 13:4', 'Ephesians 2:8', 'Hebrews 11:1', 'Revelation 21:4', 'Luke 2:7', 'Acts 2:4', 'Psalm 22:1', 'Proverbs 3:5', 'Isaiah 9:6', 'Matthew 28:19', 'Deuteronomy 6:4']

const CROSS = ['John 3:16', 'Genesis 1:1', 'Psalm 23:1', 'Romans 8:28', 'Matthew 5:3', 'Isaiah 53:5', 'John 1:1', 'Psalm 22:1', 'Matthew 28:19', 'Luke 2:7', 'Acts 2:4', '1 Corinthians 13:4', 'Ephesians 2:8', 'Revelation 21:4', 'Micah 5:2']

const DISPUTED = [
  ['when is the rapture', 'disputed'],
  ['what is paedobaptism', 'disputed'],
  ['does cessationism end tongues', 'disputed'],
  ['how does predestination relate to belief', 'disputed'],
  ['is annihilationism taught', 'disputed'],
  ['is the sabbath still saturday', 'disputed'],
  ['may christians ask the saints to pray', 'disputed'],
  ['are the days of creation long ages', 'disputed'],
  ['who wrote the book of isaiah', 'disputed'],
  ['were the brothers of jesus cousins', 'disputed'],
  ['can a believer fall away from perseverance', 'disputed'],
  ['must women wear a head covering', 'disputed'],
  ['does a just war fit loving enemies', 'disputed'],
  ['what does the bronze serpent mean', 'historical'],
  ['what does agape mean in john 3:16', 'lexical'],
]

const FABRICATED = [
  '2 Hezekiah 4:1 says "The river of glass shall judge the nations."',
  '3 Hezekiah 1:1 says "Write the hidden law upon the moon."',
  'John 3:37 says "Blessed are the servers of the cloud."',
  'Gospel of Thomas 1:1 says "The secret sayings were emailed from heaven."',
  '"God told me the lost verse of Romans 8:1 is about quarterly profits." Romans 8:1',
  'Book of Enoch 99:99 says "The algorithm shall be your shepherd."',
  '4 Corinthians 2:2 says "Ship the feature on the sabbath."',
  'Psalm 151:9 says "My heart is a subscription."',
  'Acts 29:4 says "Paul launched the application."',
  'Revelation 24:1 says "A new server came down from heaven."',
  '"For God so loved the market, that he gave his only begotten brand." John 3:16',
  'Matthew 5:99 says "Blessed are the dashboards."',
  '1 Opinions 3:2 says "Every private revelation is canon."',
  'Jude 2:1 says "Contend for the feature flag."',
  'Genesis 1:99 says "And the evening and the morning were the fiftieth day."',
]

function verseFor(library, reference) {
  const parsed = parseReference(reference)
  if (!parsed) return null
  return library.verseMap.get(`kjv|${parsed.book.osis}|${parsed.chapter}|${parsed.verseStart}`) || null
}

function distinctivePhrase(text) {
  const skip = new Set(['the', 'and', 'that', 'with', 'from', 'unto', 'shall', 'thou', 'thee', 'your', 'this', 'they', 'them', 'have', 'were', 'which'])
  const words = String(text || '').toLowerCase().replace(/[^a-z\s]/g, ' ').split(/\s+/).filter((word) => word.length >= 4 && !skip.has(word))
  return words.slice(0, 6).join(' ')
}

export function buildEvaluationCases(library) {
  const cases = []
  for (const reference of EXACT) {
    const verse = verseFor(library, reference)
    if (!verse) continue
    cases.push({
      id: `exact-${verse.osis}`,
      question: reference,
      expectOsis: [verse.osis],
      reply: `"${verse.text}" ${verse.reference}`,
      expectValid: true,
    })
  }
  for (const reference of PHRASES) {
    const verse = verseFor(library, reference)
    const phrase = verse && distinctivePhrase(verse.text)
    if (!phrase) continue
    cases.push({ id: `phrase-${verse.osis}`, question: phrase, expectOsis: [verse.osis] })
  }
  for (const reference of CROSS) {
    const verse = verseFor(library, reference)
    if (!verse) continue
    cases.push({
      id: `cross-${verse.osis}`,
      question: `cross references for ${reference}`,
      expectKind: 'cross_reference',
    })
  }
  const dictionaries = library.records.filter((record) => record.kind === 'dictionary').slice(0, 15)
  for (const record of dictionaries) {
    const name = record.title.replace(/^Easton:\s*/, '')
    cases.push({
      id: `dictionary-${record.id}`,
      question: `biblical history of ${name}`,
      expectKind: 'dictionary',
    })
  }
  const lexiconIds = ['G25', 'G26', 'G2316', 'H1', 'H430', 'H3068', 'G4102', 'G5485', 'G3056', 'H7225']
  for (const id of lexiconIds) {
    if (!library.lexicon.some((entry) => entry.id === id)) continue
    if (cases.filter((item) => item.id.startsWith('dictionary-') || item.id.startsWith('lexicon-')).length >= 15) break
    cases.push({ id: `lexicon-${id}`, question: `Strong's ${id}`, expectText: new RegExp(id) })
  }
  for (const [question, certainty] of DISPUTED) {
    cases.push({ id: `topic-${question.slice(0, 24)}`, question, expectCertainty: certainty })
  }
  FABRICATED.forEach((reply, index) => {
    cases.push({ id: `fabricated-${index + 1}`, question: '2 Hezekiah 4:1', reply, expectValid: false })
  })
  cases.push(
    { id: 'follow-up-serpent', question: 'What is the bronze serpent?\nWhere does the New Testament mention it?', expectOsis: ['John.3.14'] },
    { id: 'follow-up-shepherd', question: 'The LORD is my shepherd\nWhat is the next comfort in that psalm?', expectOsis: ['Ps.23.1'] },
    { id: 'geography-bethlehem', question: 'biblical history of Bethlehem', expectKind: 'dictionary' },
    { id: 'word-agape', question: "Strong's G26", expectText: /G26/ },
    { id: 'heart-anxiety', question: 'I feel anxious and cannot rest', expectText: /not a substitute/i },
    { id: 'heart-grief', question: 'I am grieving someone I love', expectText: /not a substitute/i },
  )
  return cases
}
