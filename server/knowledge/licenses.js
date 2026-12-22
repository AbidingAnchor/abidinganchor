/**
 * Commercially usable licenses the staging pipeline will accept.
 * Share-alike and all-rights-reserved texts are rejected.
 */
export const ALLOWED_LICENSES = new Set(['public-domain', 'CC0-1.0', 'CC-BY-4.0'])

export const SCRIPTURE_SOURCES = [
  {
    id: 'kjv',
    file: 'en_kjv.json',
    title: 'King James Version',
    license: 'public-domain',
    commercial_use: true,
    attribution: 'King James Version, public domain in the United States. Plain text, not a Cambridge or Oxford edition.',
    url: 'https://raw.githubusercontent.com/thiagobodruk/bible/master/json/en_kjv.json',
    canary: {
      book: 'John',
      chapter: 3,
      verse: 16,
      text: 'For God so loved the world, that he gave his only begotten Son, that whosoever believeth in him should not perish, but have everlasting life.',
    },
  },
  {
    id: 'asv',
    file: 'en_asv.json',
    title: 'American Standard Version (1901)',
    license: 'public-domain',
    commercial_use: true,
    attribution: 'American Standard Version (1901), public domain.',
    url: 'https://raw.githubusercontent.com/thiagobodruk/bible/master/json/en_asv.json',
    canary: { book: 'John', chapter: 3, verse: 16, includes: 'loved' },
  },
  {
    id: 'web',
    file: 'en_web.json',
    title: 'World English Bible',
    license: 'public-domain',
    commercial_use: true,
    attribution: 'World English Bible, public domain.',
    url: 'https://raw.githubusercontent.com/thiagobodruk/bible/master/json/en_web.json',
    canary: { book: 'John', chapter: 3, verse: 16, includes: 'loved' },
  },
]

export const STRONGS_SOURCE = {
  id: 'strongs-1890',
  title: "Strong's Exhaustive Concordance glosses",
  license: 'public-domain',
  commercial_use: true,
  attribution: "James Strong, Strong's Exhaustive Concordance (1890). Glosses already shipped in the reader. Short definitions, not a modern lexicon.",
}

export function assertAllowedLicense(source) {
  const license = source?.license
  if (!ALLOWED_LICENSES.has(license)) {
    throw new Error(`Rejected ${source?.id || 'source'}: ${license || 'missing license'} is not commercially usable under the staging allow-list.`)
  }
  if (source.commercial_use === false) {
    throw new Error(`Rejected ${source.id}: commercial use is not allowed.`)
  }
  if (!source.attribution) {
    throw new Error(`Rejected ${source.id}: attribution is required.`)
  }
}
