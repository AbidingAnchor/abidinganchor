/** Protestant canon in the same order as the public-domain JSON sources. */
export const BOOKS = [
  ['gn', 'Genesis', 'Gen', ['gen', 'ge']],
  ['ex', 'Exodus', 'Exod', ['exod', 'exo', 'ex']],
  ['lv', 'Leviticus', 'Lev', ['lev', 'lv']],
  ['nm', 'Numbers', 'Num', ['numbers', 'num', 'nm']],
  ['dt', 'Deuteronomy', 'Deut', ['deuteronomy', 'deut', 'dt']],
  ['js', 'Joshua', 'Josh', ['joshua', 'josh']],
  ['jz', 'Judges', 'Judg', ['judges', 'judg']],
  ['rt', 'Ruth', 'Ruth', ['ruth']],
  ['1sm', '1 Samuel', '1Sam', ['1 samuel', '1 sam', 'i samuel']],
  ['2sm', '2 Samuel', '2Sam', ['2 samuel', '2 sam', 'ii samuel']],
  ['1rs', '1 Kings', '1Kgs', ['1 kings', '1 kgs', 'i kings']],
  ['2rs', '2 Kings', '2Kgs', ['2 kings', '2 kgs', 'ii kings']],
  ['1cr', '1 Chronicles', '1Chr', ['1 chronicles', '1 chr', 'i chronicles']],
  ['2cr', '2 Chronicles', '2Chr', ['2 chronicles', '2 chr', 'ii chronicles']],
  ['ed', 'Ezra', 'Ezra', ['ezra']],
  ['ne', 'Nehemiah', 'Neh', ['nehemiah', 'neh']],
  ['et', 'Esther', 'Esth', ['esther', 'esth']],
  ['jó', 'Job', 'Job', ['job']],
  ['sl', 'Psalms', 'Ps', ['psalms', 'psalm', 'psa', 'ps']],
  ['pv', 'Proverbs', 'Prov', ['proverbs', 'prov']],
  ['ec', 'Ecclesiastes', 'Eccl', ['ecclesiastes', 'eccl']],
  ['ct', 'Song of Solomon', 'Song', ['song of solomon', 'song of songs', 'canticles']],
  ['is', 'Isaiah', 'Isa', ['isaiah', 'isa']],
  ['jr', 'Jeremiah', 'Jer', ['jeremiah', 'jer']],
  ['lm', 'Lamentations', 'Lam', ['lamentations', 'lam']],
  ['ez', 'Ezekiel', 'Ezek', ['ezekiel', 'ezek']],
  ['dn', 'Daniel', 'Dan', ['daniel', 'dan']],
  ['os', 'Hosea', 'Hos', ['hosea', 'hos']],
  ['jl', 'Joel', 'Joel', ['joel']],
  ['am', 'Amos', 'Amos', ['amos']],
  ['ob', 'Obadiah', 'Obad', ['obadiah', 'obad']],
  ['jn', 'Jonah', 'Jonah', ['jonah']],
  ['mq', 'Micah', 'Mic', ['micah', 'mic']],
  ['na', 'Nahum', 'Nah', ['nahum']],
  ['hc', 'Habakkuk', 'Hab', ['habakkuk', 'hab']],
  ['sf', 'Zephaniah', 'Zeph', ['zephaniah', 'zeph']],
  ['ag', 'Haggai', 'Hag', ['haggai', 'hag']],
  ['zc', 'Zechariah', 'Zech', ['zechariah', 'zech']],
  ['ml', 'Malachi', 'Mal', ['malachi', 'mal']],
  ['mt', 'Matthew', 'Matt', ['matthew', 'matt']],
  ['mc', 'Mark', 'Mark', ['mark']],
  ['lc', 'Luke', 'Luke', ['luke']],
  ['jo', 'John', 'John', ['john']],
  ['atos', 'Acts', 'Acts', ['acts']],
  ['rm', 'Romans', 'Rom', ['romans', 'rom']],
  ['1co', '1 Corinthians', '1Cor', ['1 corinthians', '1 cor']],
  ['2co', '2 Corinthians', '2Cor', ['2 corinthians', '2 cor']],
  ['gl', 'Galatians', 'Gal', ['galatians', 'gal']],
  ['ef', 'Ephesians', 'Eph', ['ephesians', 'eph']],
  ['fp', 'Philippians', 'Phil', ['philippians', 'phil']],
  ['cl', 'Colossians', 'Col', ['colossians', 'col']],
  ['1ts', '1 Thessalonians', '1Thess', ['1 thessalonians', '1 thess']],
  ['2ts', '2 Thessalonians', '2Thess', ['2 thessalonians', '2 thess']],
  ['1tm', '1 Timothy', '1Tim', ['1 timothy', '1 tim']],
  ['2tm', '2 Timothy', '2Tim', ['2 timothy', '2 tim']],
  ['tt', 'Titus', 'Titus', ['titus']],
  ['fm', 'Philemon', 'Phlm', ['philemon', 'phlm']],
  ['hb', 'Hebrews', 'Heb', ['hebrews', 'heb']],
  ['tg', 'James', 'Jas', ['james', 'jas']],
  ['1pe', '1 Peter', '1Pet', ['1 peter', '1 pet']],
  ['2pe', '2 Peter', '2Pet', ['2 peter', '2 pet']],
  ['1jo', '1 John', '1John', ['1 john']],
  ['2jo', '2 John', '2John', ['2 john']],
  ['3jo', '3 John', '3John', ['3 john']],
  ['jd', 'Jude', 'Jude', ['jude']],
  ['ap', 'Revelation', 'Rev', ['revelation', 'revelations', 'rev']],
].map(([abbrev, name, osis, aliases], index) => ({
  index,
  abbrev,
  name,
  osis,
  aliases: [...new Set([name.toLowerCase(), ...aliases])],
}))

const byAbbrev = new Map(BOOKS.map((book) => [book.abbrev, book]))
const byAlias = new Map()
for (const book of BOOKS) {
  for (const alias of book.aliases) byAlias.set(alias, book)
}

const byOsis = new Map(BOOKS.map((book) => [book.osis, book]))

export function bookByAbbrev(abbrev) {
  return byAbbrev.get(abbrev) || null
}

export function bookByOsis(osis) {
  return byOsis.get(osis) || null
}

export function bookByAlias(alias) {
  return byAlias.get(String(alias || '').toLowerCase().replace(/\./g, '').replace(/\s+/g, ' ').trim()) || null
}

/** Longest alias first so "1 john" wins over "john". */
export function referenceAliases() {
  return [...byAlias.keys()].sort((a, b) => b.length - a.length)
}
