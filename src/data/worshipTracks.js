import manifest from '../../licensing/worship-manifest.json'

/**
 * Playable worship catalog. The licensing record for every row is
 * licensing/worship-manifest.json. The retired hymn and Kevin MacLeod
 * list is licensing/retired-worship-catalog-2026-12-18.json and is not
 * imported here. These files ship with the app. No license fee.
 */

export const MUSIC_LICENSE_VERIFIED = manifest.verified

export const WORSHIP_CATEGORIES = [
  { id: 'all', label: 'All' },
]

export const WORSHIP_TRACKS = manifest.tracks.map((track) => ({
  name: track.title,
  artist: track.artist,
  album: track.album,
  category: track.category,
  composer: track.artist,
  sourceUrl: track.sourceUrl,
  license: track.license,
  licenseUrl: track.licenseUrl,
  attribution: track.attribution,
  verified: track.verified,
  streamVerified: true,
  file: track.file,
}))

export const INITIAL_WORSHIP_FILE = WORSHIP_TRACKS[0].file
