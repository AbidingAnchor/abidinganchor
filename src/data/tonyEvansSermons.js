/**
 * Approved sermon catalog.
 *
 * Add a sermon only after The Urban Alternative has approved that video and
 * YouTube oEmbed names the channel "Tony Evans" (https://www.youtube.com/@drtonyevans)
 * with playableInEmbed true. Copy the title exactly from oEmbed. Do not invent
 * dates, durations, or descriptions.
 *
 * Titles and channel URL below were read from YouTube oEmbed on 17 Dec 2026.
 */

const CHANNEL_NAME = 'Tony Evans'
const CHANNEL_URL = 'https://www.youtube.com/@drtonyevans'
const MINISTRY = 'The Urban Alternative'

function sermon(entry) {
  const record = {
    id: entry.id,
    title: entry.title,
    topics: entry.topics,
    collection: entry.collection,
    featured: Boolean(entry.featured),
    speaker: 'Dr. Tony Evans',
    ministry: MINISTRY,
    channel: CHANNEL_NAME,
    channelUrl: CHANNEL_URL,
    provider: 'YouTube',
    thumbnailUrl: `https://i.ytimg.com/vi/${entry.id}/hqdefault.jpg`,
    watchUrl: `https://www.youtube.com/watch?v=${entry.id}`,
  }
  if (!/^[A-Za-z0-9_-]{11}$/.test(record.id)) {
    throw new Error(`Sermon catalog: invalid YouTube id ${record.id}`)
  }
  if (!record.title || !record.topics?.length || !record.collection) {
    throw new Error(`Sermon catalog: ${record.id} is missing a title, topic, or collection`)
  }
  return record
}

export const SERMON_CATALOG = [
  sermon({
    id: 'ou_8mINZUdw',
    title: 'Trusting God When Life Seems Unfair | Tony Evans Sermon',
    topics: ['Trust'],
    collection: 'When life is hard',
    featured: true,
  }),
  sermon({
    id: 'KvHG1ZMiw7s',
    title: 'God Can Use You to Change a Life | Tony Evans Sermon',
    topics: ['Calling'],
    collection: 'Faith and calling',
    featured: true,
  }),
  sermon({
    id: '7kfazUoBqdM',
    title: 'Don’t Look Back When God Is Calling You Forward | Tony Evans Sermon',
    topics: ['Discipleship'],
    collection: 'Faith and calling',
    featured: true,
  }),
  sermon({
    id: 'gbDX4CqVmfo',
    title: 'Where Do You Turn When Life Has Caved In? | Tony Evans Sermon',
    topics: ['Trust'],
    collection: 'When life is hard',
  }),
  sermon({
    id: 'urwuN8GNc4E',
    title: 'Why God Allows Your Crisis | Tony Evans Sermon',
    topics: ['Trust'],
    collection: 'When life is hard',
  }),
  sermon({
    id: '2dQZj99IGm4',
    title: 'Trusting God and Taking a Risky Step of Faith | Tony Evans Sermon',
    topics: ['Faith'],
    collection: 'Faith and calling',
  }),
  sermon({
    id: 'dtCR-C46ODA',
    title: "Praying and Waiting for God's Timing | Tony Evans Sermon",
    topics: ['Prayer'],
    collection: 'Prayer',
  }),
  sermon({
    id: 'uNVJnATZW_o',
    title: 'Fellowship With God Can Transform Your Life | Tony Evans Sermon',
    topics: ['Prayer'],
    collection: 'Prayer',
  }),
]

export const TONY_EVANS_SERMONS = SERMON_CATALOG

export function sermonTopics(sermons = SERMON_CATALOG) {
  return [...new Set(sermons.flatMap((item) => item.topics))]
}

export function sermonCollections(sermons = SERMON_CATALOG) {
  return [...new Set(sermons.map((item) => item.collection))]
}
