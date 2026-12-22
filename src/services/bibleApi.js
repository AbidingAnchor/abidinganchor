import { getActiveStorageUserId, userStorageKey } from '../utils/userStorage'

import { apiUrl, ensureApiBase } from '../utils/apiUrl'
import { apiFetch } from '../utils/apiFetch'
import { readApiJson } from '../utils/apiJson'

const API_BASE = '/api/bible?path=';

async function bibleApiUrl(path) {
  await ensureApiBase()
  return apiUrl(`${API_BASE}${path}`)
}

export const DEFAULT_BIBLE_ID = 'de4e12af7f28f599-02'; // KJV

export const POPULAR_BIBLES = [
  { id: 'de4e12af7f28f599-02', name: 'King James Version', abbr: 'KJV', language: 'English' },
  { id: '592420522e16049f-01', name: 'English Standard Version', abbr: 'ESV', language: 'English' },
  { id: '7142879509583d59-04', name: 'New International Version', abbr: 'NIV', language: 'English' },
  { id: 'b32b9d1b64b4ef29-04', name: 'New Living Translation', abbr: 'NLT', language: 'English' },
  { id: '592420522e16049f-02', name: 'New King James Version', abbr: 'NKJV', language: 'English' },
  { id: 'b856f6b9ee656f81-01', name: 'Reina Valera 1960', abbr: 'RVR1960', language: 'Español' },
  { id: '55212e3cf5d04d49-01', name: 'Nueva Versión Internacional', abbr: 'NVI', language: 'Español' },
  { id: '4d8e89ab47e00e51-01', name: 'Almeida Revista e Corrigida', abbr: 'ARC', language: 'Português' },
  {
    id: '1e8ab327edbce67f-01',
    name: 'Hindi Bible (IRV)',
    abbr: 'IRV',
    language: 'हिंदी',
  },
];

export async function getBooks(bibleId) {
  const res = await apiFetch(await bibleApiUrl(`bibles/${bibleId}/books`));
  const data = await readApiJson(res);
  return data.data || [];
}

export async function getChapters(bibleId, bookId) {
  const res = await apiFetch(await bibleApiUrl(`bibles/${bibleId}/books/${bookId}/chapters`));
  const data = await readApiJson(res);
  return data.data || [];
}

export async function getChapter(bibleId, chapterId) {
  const res = await apiFetch(
    await bibleApiUrl(`bibles/${bibleId}/chapters/${chapterId}?content-type=json&include-notes=false&include-titles=true&include-chapter-numbers=false&include-verse-numbers=true&include-verse-spans=false`)
  );
  const data = await readApiJson(res);
  return data.data || null;
}

export function getSavedBibleId() {
  return localStorage.getItem(userStorageKey(getActiveStorageUserId(), 'api-bible-version')) || DEFAULT_BIBLE_ID
}

export function saveBibleId(bibleId) {
  localStorage.setItem(userStorageKey(getActiveStorageUserId(), 'api-bible-version'), bibleId)
}
