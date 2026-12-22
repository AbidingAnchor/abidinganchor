import { useEffect, useId, useState, useMemo, useRef, useCallback } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { BookOpen, ChevronDown, ChevronLeft, ChevronRight, CloudDownload, Globe, Highlighter, Link2, Maximize2, MessageCircle, NotebookPen, Settings2, X } from 'lucide-react'
import { SUPPORTED_LANGS } from '../i18n'
import '../styles/sanctuary-reader.css'
import { TextSkeleton } from './SanctuaryPlaceholders'
import { dedupeVersesByNumber, prepareBibleReaderVerseText } from '../utils/kjvVerseText'
import { BOOK_CDN_TO_OSIS } from '../utils/bookOsisMap'
import { fetchApiBibleChapterVerses, resolveBibleIdForLanguage } from '../services/apiBible'
import { fetchGetBibleChapter, resolveGetBibleTranslationId } from '../services/getBibleApi'
import { POPULAR_BIBLES, getSavedBibleId, saveBibleId } from '../services/bibleApi'
import {
  loadChapter as loadOfflineChapter,
  saveChapter as saveOfflineChapter,
} from '../services/offlineStorage'
import BibleTranslationSelector from './BibleTranslationSelector'
import { useAuth } from '../context/AuthContext'
import { useThemeBackgroundType } from '../hooks/useThemeBackgroundType'
import { userStorageKey } from '../utils/userStorage'
import { supabase } from '../lib/supabase'
import { BIBLE_LANG_MAP, BOLLS_GETTEXT_FALLBACK, fetchBollsGetTextForTranslationId } from '../utils/bibleTranslation'
import tobitData from '../data/deuterocanonical/tobit.json'
import judithData from '../data/deuterocanonical/judith.json'
import wisdomData from '../data/deuterocanonical/wisdom.json'
import sirachData from '../data/deuterocanonical/sirach.json'
import baruchData from '../data/deuterocanonical/baruch.json'
import maccabees1Data from '../data/deuterocanonical/1maccabees.json'
import maccabees2Data from '../data/deuterocanonical/2maccabees.json'

/** Free JSON API — see https://bible-api.com/ and GET /data for supported translations (public domain). */
const BIBLE_API_COM = 'https://bible-api.com'

const BIBLE_FONT_MIN = 14
const BIBLE_FONT_MAX = 24
const BIBLE_FONT_DEFAULT = 18
const BIBLE_FONT_STEP = 2

const CANONS = { protestant: 'Protestant', catholic: 'Catholic', orthodox: 'Orthodox' }
const READING_APPEARANCES = ['auto', 'light', 'dark']
const LANGUAGE_NAMES = Object.fromEntries(SUPPORTED_LANGS.map((code) => [
  code, new Intl.DisplayNames([code], { type: 'language' }).of(code),
]))

function ReaderSheet({ title, theme, closeLabel, onClose, children }) {
  const ref = useRef(null)
  const titleId = useId()

  useEffect(() => {
    const dialog = ref.current
    const opener = document.activeElement
    dialog.showModal()
    return () => {
      dialog.close()
      opener?.focus({ preventScroll: true })
    }
  }, [])

  return createPortal(
    <dialog
      className="sanctuary-reader-sheet"
      aria-labelledby={titleId}
      data-reading-theme={theme}
      ref={ref}
      onCancel={(event) => { event.preventDefault(); onClose() }}
      onClick={(event) => { if (event.target === event.currentTarget) onClose() }}
    >
      <div className="sanctuary-reader-sheet-inner">
        <div className="sanctuary-reader-sheet-title">
          <h2 id={titleId}>{title}</h2>
          <button className="sanctuary-reader-icon" type="button" aria-label={closeLabel} onClick={onClose}>
            <X size={20} aria-hidden="true" />
          </button>
        </div>
        {children}
      </div>
    </dialog>,
    document.body,
  )
}

function clampBibleFontSize(n) {
  if (!Number.isFinite(n)) return BIBLE_FONT_DEFAULT
  return Math.min(BIBLE_FONT_MAX, Math.max(BIBLE_FONT_MIN, Math.round(n)))
}

function cleanVerseText(text) {
  if (!text) return ''
  return text
    // Remove patterns like "word: Heb." or "phrase: Heb." at end of sentence
    .replace(/\s*[\w\s]+:\s*(Heb|Gr|Or|Lit|Marg|i\.e|Aram|Lat)\./gi, '')
    // Remove standalone "Heb." "Gr." etc
    .replace(/\b(Heb|Gr|Or|Lit|Marg|Aram|Lat)\./gi, '')
    // Remove bracketed content
    .replace(/\[.*?\]/g, '')
    // Remove parenthetical translator notes
    .replace(/\(.*?(Heb|Gr|Or|Lit).*?\)/gi, '')
    // Clean up double spaces and trailing punctuation artifacts
    .replace(/\s{2,}/g, ' ')
    .replace(/\.\s*\./g, '.')
    .trim()
}

/** Default for bible-api.com when no API.Bible key or when using non-getBible English texts — WEB is reliable on bible-api.com. */
const DEFAULT_BIBLE_API_COM_TRANSLATION = 'web'

const HAS_API_BIBLE = import.meta.env.VITE_SCRIPTURE_API === '1'

/** bible-api.com `translation` ids — labels match the actual public-domain texts. */
const BIBLE_READER_TRANSLATIONS = [
  { id: 'kjv', labelKey: 'bible.kjv', subtitleKey: 'bible.subtitleKjv', denomination: 'Protestant' },
  { id: 'web', labelKey: 'bible.web', subtitleKey: 'bible.subtitleWeb', denomination: 'Protestant' },
  { id: 'asv', labelKey: 'bible.asv', subtitleKey: 'bible.subtitleAsv', denomination: 'Protestant' },
  { id: 'webbe', labelKey: 'bible.webbe', subtitleKey: 'bible.subtitleWebbe', denomination: 'Protestant' },
  { id: 'bbe', labelKey: 'bible.bbe', subtitleKey: 'bible.subtitleBbe', denomination: 'Protestant' },
  { id: 'darby', labelKey: 'bible.darby', subtitleKey: 'bible.subtitleDarby', denomination: 'Protestant' },
  { id: 'dra', label: 'Douay-Rheims 1899 (DRA)', subtitle: 'Catholic translation with Deuterocanonical books', isCatholic: true, denomination: 'Catholic' },
  { id: 'lxxe', label: 'Orthodox', subtitle: 'Brenton Septuagint with Deuterocanonical books', isOrthodox: true, denomination: 'Orthodox' },
]

function translationStorageKey(userId) {
  return userStorageKey(userId, 'bible-reader-translation')
}

function getStoredTranslationId(userId) {
  if (typeof window === 'undefined') return DEFAULT_BIBLE_API_COM_TRANSLATION
  const k = translationStorageKey(userId)
  let raw = localStorage.getItem(k)?.toLowerCase()
  if (raw == null && userId) {
    const legacy = localStorage.getItem('abidinganchor-bible-reader-translation')
    if (legacy) {
      raw = legacy.toLowerCase()
      try {
        localStorage.setItem(k, legacy)
      } catch {
        /* ignore */
      }
    }
  }
  // OEB ids were returning 404 from bible-api.com; migrate to WEB.
  if (raw === 'oeb-us' || raw === 'oeb') {
    try {
      localStorage.setItem(k, DEFAULT_BIBLE_API_COM_TRANSLATION)
    } catch {
      /* ignore */
    }
    return DEFAULT_BIBLE_API_COM_TRANSLATION
  }
  if (raw && BIBLE_READER_TRANSLATIONS.some((t) => t.id === raw)) return raw
  return DEFAULT_BIBLE_API_COM_TRANSLATION
}

// Protestant books - 66 books only (Genesis to Revelation), no Deuterocanonical books
const PROTESTANT_BOOKS = [
  {name:'Genesis',cdnName:'genesis',chapters:50,bookNumber:1},
  {name:'Exodus',cdnName:'exodus',chapters:40,bookNumber:2},
  {name:'Leviticus',cdnName:'leviticus',chapters:27,bookNumber:3},
  {name:'Numbers',cdnName:'numbers',chapters:36,bookNumber:4},
  {name:'Deuteronomy',cdnName:'deuteronomy',chapters:34,bookNumber:5},
  {name:'Joshua',cdnName:'joshua',chapters:24,bookNumber:6},
  {name:'Judges',cdnName:'judges',chapters:21,bookNumber:7},
  {name:'Ruth',cdnName:'ruth',chapters:4,bookNumber:8},
  {name:'1 Samuel',cdnName:'1samuel',chapters:31,bookNumber:9},
  {name:'2 Samuel',cdnName:'2samuel',chapters:24,bookNumber:10},
  {name:'1 Kings',cdnName:'1kings',chapters:22,bookNumber:11},
  {name:'2 Kings',cdnName:'2kings',chapters:25,bookNumber:12},
  {name:'1 Chronicles',cdnName:'1chronicles',chapters:29,bookNumber:13},
  {name:'2 Chronicles',cdnName:'2chronicles',chapters:36,bookNumber:14},
  {name:'Ezra',cdnName:'ezra',chapters:10,bookNumber:15},
  {name:'Nehemiah',cdnName:'nehemiah',chapters:13,bookNumber:16},
  {name:'Esther',cdnName:'esther',chapters:10,bookNumber:17},
  {name:'Job',cdnName:'job',chapters:42,bookNumber:18},
  {name:'Psalms',cdnName:'psalms',chapters:150,bookNumber:19},
  {name:'Proverbs',cdnName:'proverbs',chapters:31,bookNumber:20},
  {name:'Ecclesiastes',cdnName:'ecclesiastes',chapters:12,bookNumber:21},
  {name:'Song of Solomon',cdnName:'songofsolomon',chapters:8,bookNumber:22},
  {name:'Isaiah',cdnName:'isaiah',chapters:66,bookNumber:23},
  {name:'Jeremiah',cdnName:'jeremiah',chapters:52,bookNumber:24},
  {name:'Lamentations',cdnName:'lamentations',chapters:5,bookNumber:25},
  {name:'Ezekiel',cdnName:'ezekiel',chapters:48,bookNumber:26},
  {name:'Daniel',cdnName:'daniel',chapters:12,bookNumber:27},
  {name:'Hosea',cdnName:'hosea',chapters:14,bookNumber:28},
  {name:'Joel',cdnName:'joel',chapters:3,bookNumber:29},
  {name:'Amos',cdnName:'amos',chapters:9,bookNumber:30},
  {name:'Obadiah',cdnName:'obadiah',chapters:1,bookNumber:31},
  {name:'Jonah',cdnName:'jonah',chapters:4,bookNumber:32},
  {name:'Micah',cdnName:'micah',chapters:7,bookNumber:33},
  {name:'Nahum',cdnName:'nahum',chapters:3,bookNumber:34},
  {name:'Habakkuk',cdnName:'habakkuk',chapters:3,bookNumber:35},
  {name:'Zephaniah',cdnName:'zephaniah',chapters:3,bookNumber:36},
  {name:'Haggai',cdnName:'haggai',chapters:2,bookNumber:37},
  {name:'Zechariah',cdnName:'zechariah',chapters:14,bookNumber:38},
  {name:'Malachi',cdnName:'malachi',chapters:4,bookNumber:39},
  {name:'Matthew',cdnName:'matthew',chapters:28,bookNumber:40},
  {name:'Mark',cdnName:'mark',chapters:16,bookNumber:41},
  {name:'Luke',cdnName:'luke',chapters:24,bookNumber:42},
  {name:'John',cdnName:'john',chapters:21,bookNumber:43},
  {name:'Acts',cdnName:'acts',chapters:28,bookNumber:44},
  {name:'Romans',cdnName:'romans',chapters:16,bookNumber:45},
  {name:'1 Corinthians',cdnName:'1corinthians',chapters:16,bookNumber:46},
  {name:'2 Corinthians',cdnName:'2corinthians',chapters:13,bookNumber:47},
  {name:'Galatians',cdnName:'galatians',chapters:6,bookNumber:48},
  {name:'Ephesians',cdnName:'ephesians',chapters:6,bookNumber:49},
  {name:'Philippians',cdnName:'philippians',chapters:4,bookNumber:50},
  {name:'Colossians',cdnName:'colossians',chapters:4,bookNumber:51},
  {name:'1 Thessalonians',cdnName:'1thessalonians',chapters:5,bookNumber:52},
  {name:'2 Thessalonians',cdnName:'2thessalonians',chapters:3,bookNumber:53},
  {name:'1 Timothy',cdnName:'1timothy',chapters:6,bookNumber:54},
  {name:'2 Timothy',cdnName:'2timothy',chapters:4,bookNumber:55},
  {name:'Titus',cdnName:'titus',chapters:3,bookNumber:56},
  {name:'Philemon',cdnName:'philemon',chapters:1,bookNumber:57},
  {name:'Hebrews',cdnName:'hebrews',chapters:13,bookNumber:58},
  {name:'James',cdnName:'james',chapters:5,bookNumber:59},
  {name:'1 Peter',cdnName:'1peter',chapters:5,bookNumber:60},
  {name:'2 Peter',cdnName:'2peter',chapters:3,bookNumber:61},
  {name:'1 John',cdnName:'1john',chapters:5,bookNumber:62},
  {name:'2 John',cdnName:'2john',chapters:1,bookNumber:63},
  {name:'3 John',cdnName:'3john',chapters:1,bookNumber:64},
  {name:'Jude',cdnName:'jude',chapters:1,bookNumber:65},
  {name:'Revelation',cdnName:'revelation',chapters:22,bookNumber:66},
]

// Catholic books - 73 books (Protestant 66 + 7 Deuterocanonical)
const CATHOLIC_BOOKS = [
  {name:'Genesis',cdnName:'genesis',chapters:50,bookNumber:1},
  {name:'Exodus',cdnName:'exodus',chapters:40,bookNumber:2},
  {name:'Leviticus',cdnName:'leviticus',chapters:27,bookNumber:3},
  {name:'Numbers',cdnName:'numbers',chapters:36,bookNumber:4},
  {name:'Deuteronomy',cdnName:'deuteronomy',chapters:34,bookNumber:5},
  {name:'Joshua',cdnName:'joshua',chapters:24,bookNumber:6},
  {name:'Judges',cdnName:'judges',chapters:21,bookNumber:7},
  {name:'Ruth',cdnName:'ruth',chapters:4,bookNumber:8},
  {name:'1 Samuel',cdnName:'1samuel',chapters:31,bookNumber:9},
  {name:'2 Samuel',cdnName:'2samuel',chapters:24,bookNumber:10},
  {name:'1 Kings',cdnName:'1kings',chapters:22,bookNumber:11},
  {name:'2 Kings',cdnName:'2kings',chapters:25,bookNumber:12},
  {name:'1 Chronicles',cdnName:'1chronicles',chapters:29,bookNumber:13},
  {name:'2 Chronicles',cdnName:'2chronicles',chapters:36,bookNumber:14},
  {name:'Ezra',cdnName:'ezra',chapters:10,bookNumber:15},
  {name:'Nehemiah',cdnName:'nehemiah',chapters:13,bookNumber:16},
  {name:'Tobit',cdnName:'tobit',chapters:14,bookNumber:68,deuterocanonical:true},
  {name:'Judith',cdnName:'judith',chapters:16,bookNumber:69,deuterocanonical:true},
  {name:'Wisdom',cdnName:'wisdom',chapters:19,bookNumber:72,deuterocanonical:true},
  {name:'Sirach',cdnName:'sirach',chapters:51,bookNumber:73,deuterocanonical:true},
  {name:'Baruch',cdnName:'baruch',chapters:6,bookNumber:74,deuterocanonical:true},
  {name:'1 Maccabees',cdnName:'1maccabees',chapters:16,bookNumber:70,deuterocanonical:true},
  {name:'2 Maccabees',cdnName:'2maccabees',chapters:15,bookNumber:71,deuterocanonical:true},
  {name:'Esther',cdnName:'esther',chapters:10,bookNumber:17},
  {name:'Job',cdnName:'job',chapters:42,bookNumber:18},
  {name:'Psalms',cdnName:'psalms',chapters:150,bookNumber:19},
  {name:'Proverbs',cdnName:'proverbs',chapters:31,bookNumber:20},
  {name:'Ecclesiastes',cdnName:'ecclesiastes',chapters:12,bookNumber:21},
  {name:'Song of Solomon',cdnName:'songofsolomon',chapters:8,bookNumber:22},
  {name:'Isaiah',cdnName:'isaiah',chapters:66,bookNumber:23},
  {name:'Jeremiah',cdnName:'jeremiah',chapters:52,bookNumber:24},
  {name:'Lamentations',cdnName:'lamentations',chapters:5,bookNumber:25},
  {name:'Ezekiel',cdnName:'ezekiel',chapters:48,bookNumber:26},
  {name:'Daniel',cdnName:'daniel',chapters:12,bookNumber:27},
  {name:'Hosea',cdnName:'hosea',chapters:14,bookNumber:28},
  {name:'Joel',cdnName:'joel',chapters:3,bookNumber:29},
  {name:'Amos',cdnName:'amos',chapters:9,bookNumber:30},
  {name:'Obadiah',cdnName:'obadiah',chapters:1,bookNumber:31},
  {name:'Jonah',cdnName:'jonah',chapters:4,bookNumber:32},
  {name:'Micah',cdnName:'micah',chapters:7,bookNumber:33},
  {name:'Nahum',cdnName:'nahum',chapters:3,bookNumber:34},
  {name:'Habakkuk',cdnName:'habakkuk',chapters:3,bookNumber:35},
  {name:'Zephaniah',cdnName:'zephaniah',chapters:3,bookNumber:36},
  {name:'Haggai',cdnName:'haggai',chapters:2,bookNumber:37},
  {name:'Zechariah',cdnName:'zechariah',chapters:14,bookNumber:38},
  {name:'Malachi',cdnName:'malachi',chapters:4,bookNumber:39},
  {name:'Matthew',cdnName:'matthew',chapters:28,bookNumber:40},
  {name:'Mark',cdnName:'mark',chapters:16,bookNumber:41},
  {name:'Luke',cdnName:'luke',chapters:24,bookNumber:42},
  {name:'John',cdnName:'john',chapters:21,bookNumber:43},
  {name:'Acts',cdnName:'acts',chapters:28,bookNumber:44},
  {name:'Romans',cdnName:'romans',chapters:16,bookNumber:45},
  {name:'1 Corinthians',cdnName:'1corinthians',chapters:16,bookNumber:46},
  {name:'2 Corinthians',cdnName:'2corinthians',chapters:13,bookNumber:47},
  {name:'Galatians',cdnName:'galatians',chapters:6,bookNumber:48},
  {name:'Ephesians',cdnName:'ephesians',chapters:6,bookNumber:49},
  {name:'Philippians',cdnName:'philippians',chapters:4,bookNumber:50},
  {name:'Colossians',cdnName:'colossians',chapters:4,bookNumber:51},
  {name:'1 Thessalonians',cdnName:'1thessalonians',chapters:5,bookNumber:52},
  {name:'2 Thessalonians',cdnName:'2thessalonians',chapters:3,bookNumber:53},
  {name:'1 Timothy',cdnName:'1timothy',chapters:6,bookNumber:54},
  {name:'2 Timothy',cdnName:'2timothy',chapters:4,bookNumber:55},
  {name:'Titus',cdnName:'titus',chapters:3,bookNumber:56},
  {name:'Philemon',cdnName:'philemon',chapters:1,bookNumber:57},
  {name:'Hebrews',cdnName:'hebrews',chapters:13,bookNumber:58},
  {name:'James',cdnName:'james',chapters:5,bookNumber:59},
  {name:'1 Peter',cdnName:'1peter',chapters:5,bookNumber:60},
  {name:'2 Peter',cdnName:'2peter',chapters:3,bookNumber:61},
  {name:'1 John',cdnName:'1john',chapters:5,bookNumber:62},
  {name:'2 John',cdnName:'2john',chapters:1,bookNumber:63},
  {name:'3 John',cdnName:'3john',chapters:1,bookNumber:64},
  {name:'Jude',cdnName:'jude',chapters:1,bookNumber:65},
  {name:'Revelation',cdnName:'revelation',chapters:22,bookNumber:66},
]

// Orthodox books - 76 books (Catholic 73 + 3 additional Orthodox additions)
const ORTHODOX_BOOKS = [
  {name:'Genesis',cdnName:'genesis',chapters:50,bookNumber:1},
  {name:'Exodus',cdnName:'exodus',chapters:40,bookNumber:2},
  {name:'Leviticus',cdnName:'leviticus',chapters:27,bookNumber:3},
  {name:'Numbers',cdnName:'numbers',chapters:36,bookNumber:4},
  {name:'Deuteronomy',cdnName:'deuteronomy',chapters:34,bookNumber:5},
  {name:'Joshua',cdnName:'joshua',chapters:24,bookNumber:6},
  {name:'Judges',cdnName:'judges',chapters:21,bookNumber:7},
  {name:'Ruth',cdnName:'ruth',chapters:4,bookNumber:8},
  {name:'1 Samuel',cdnName:'1samuel',chapters:31,bookNumber:9},
  {name:'2 Samuel',cdnName:'2samuel',chapters:24,bookNumber:10},
  {name:'1 Kings',cdnName:'1kings',chapters:22,bookNumber:11},
  {name:'2 Kings',cdnName:'2kings',chapters:25,bookNumber:12},
  {name:'1 Chronicles',cdnName:'1chronicles',chapters:29,bookNumber:13},
  {name:'2 Chronicles',cdnName:'2chronicles',chapters:36,bookNumber:14},
  {name:'Ezra',cdnName:'ezra',chapters:10,bookNumber:15},
  {name:'Nehemiah',cdnName:'nehemiah',chapters:13,bookNumber:16},
  {name:'Tobit',cdnName:'tobit',chapters:14,bookNumber:68,deuterocanonical:true},
  {name:'Judith',cdnName:'judith',chapters:16,bookNumber:69,deuterocanonical:true},
  {name:'Wisdom',cdnName:'wisdom',chapters:19,bookNumber:70,deuterocanonical:true},
  {name:'Sirach',cdnName:'sirach',chapters:51,bookNumber:71,deuterocanonical:true},
  {name:'Baruch',cdnName:'baruch',chapters:6,bookNumber:73,deuterocanonical:true},
  {name:'1 Maccabees',cdnName:'1maccabees',chapters:16,bookNumber:74,deuterocanonical:true},
  {name:'2 Maccabees',cdnName:'2maccabees',chapters:15,bookNumber:75,deuterocanonical:true},
  {name:'1 Esdras',cdnName:'1esdras',chapters:9,bookNumber:67,deuterocanonical:true},
  {name:'3 Maccabees',cdnName:'3maccabees',chapters:7,bookNumber:76,deuterocanonical:true},
  {name:'Esther',cdnName:'esther',chapters:10,bookNumber:17},
  {name:'Job',cdnName:'job',chapters:42,bookNumber:18},
  {name:'Psalms',cdnName:'psalms',chapters:150,bookNumber:19},
  {name:'Proverbs',cdnName:'proverbs',chapters:31,bookNumber:20},
  {name:'Ecclesiastes',cdnName:'ecclesiastes',chapters:12,bookNumber:21},
  {name:'Song of Solomon',cdnName:'songofsolomon',chapters:8,bookNumber:22},
  {name:'Isaiah',cdnName:'isaiah',chapters:66,bookNumber:23},
  {name:'Jeremiah',cdnName:'jeremiah',chapters:52,bookNumber:24},
  {name:'Lamentations',cdnName:'lamentations',chapters:5,bookNumber:25},
  {name:'Ezekiel',cdnName:'ezekiel',chapters:48,bookNumber:26},
  {name:'Daniel',cdnName:'daniel',chapters:12,bookNumber:27},
  {name:'Hosea',cdnName:'hosea',chapters:14,bookNumber:28},
  {name:'Joel',cdnName:'joel',chapters:3,bookNumber:29},
  {name:'Amos',cdnName:'amos',chapters:9,bookNumber:30},
  {name:'Obadiah',cdnName:'obadiah',chapters:1,bookNumber:31},
  {name:'Jonah',cdnName:'jonah',chapters:4,bookNumber:32},
  {name:'Micah',cdnName:'micah',chapters:7,bookNumber:33},
  {name:'Nahum',cdnName:'nahum',chapters:3,bookNumber:34},
  {name:'Habakkuk',cdnName:'habakkuk',chapters:3,bookNumber:35},
  {name:'Zephaniah',cdnName:'zephaniah',chapters:3,bookNumber:36},
  {name:'Haggai',cdnName:'haggai',chapters:2,bookNumber:37},
  {name:'Zechariah',cdnName:'zechariah',chapters:14,bookNumber:38},
  {name:'Malachi',cdnName:'malachi',chapters:4,bookNumber:39},
  {name:'Matthew',cdnName:'matthew',chapters:28,bookNumber:40},
  {name:'Mark',cdnName:'mark',chapters:16,bookNumber:41},
  {name:'Luke',cdnName:'luke',chapters:24,bookNumber:42},
  {name:'John',cdnName:'john',chapters:21,bookNumber:43},
  {name:'Acts',cdnName:'acts',chapters:28,bookNumber:44},
  {name:'Romans',cdnName:'romans',chapters:16,bookNumber:45},
  {name:'1 Corinthians',cdnName:'1corinthians',chapters:16,bookNumber:46},
  {name:'2 Corinthians',cdnName:'2corinthians',chapters:13,bookNumber:47},
  {name:'Galatians',cdnName:'galatians',chapters:6,bookNumber:48},
  {name:'Ephesians',cdnName:'ephesians',chapters:6,bookNumber:49},
  {name:'Philippians',cdnName:'philippians',chapters:4,bookNumber:50},
  {name:'Colossians',cdnName:'colossians',chapters:4,bookNumber:51},
  {name:'1 Thessalonians',cdnName:'1thessalonians',chapters:5,bookNumber:52},
  {name:'2 Thessalonians',cdnName:'2thessalonians',chapters:3,bookNumber:53},
  {name:'1 Timothy',cdnName:'1timothy',chapters:6,bookNumber:54},
  {name:'2 Timothy',cdnName:'2timothy',chapters:4,bookNumber:55},
  {name:'Titus',cdnName:'titus',chapters:3,bookNumber:56},
  {name:'Philemon',cdnName:'philemon',chapters:1,bookNumber:57},
  {name:'Hebrews',cdnName:'hebrews',chapters:13,bookNumber:58},
  {name:'James',cdnName:'james',chapters:5,bookNumber:59},
  {name:'1 Peter',cdnName:'1peter',chapters:5,bookNumber:60},
  {name:'2 Peter',cdnName:'2peter',chapters:3,bookNumber:61},
  {name:'1 John',cdnName:'1john',chapters:5,bookNumber:62},
  {name:'2 John',cdnName:'2john',chapters:1,bookNumber:63},
  {name:'3 John',cdnName:'3john',chapters:1,bookNumber:64},
  {name:'Jude',cdnName:'jude',chapters:1,bookNumber:65},
  {name:'Revelation',cdnName:'revelation',chapters:22,bookNumber:66},
]

// Mapping of Deuterocanonical books to their bolls.life book numbers (for Orthodox LXXE)
const ORTHODOX_DEUTEROCANONICAL_BOOK_MAP = {
  'tobit': 68,
  'judith': 69,
  'wisdom': 70,
  'sirach': 71,
  'baruch': 73,
  '1maccabees': 74,
  '2maccabees': 75,
  '1esdras': 67,
  '3maccabees': 76,
}

// Mapping of Deuterocanonical books to their bolls.life book numbers (for Catholic DRA)
const CATHOLIC_DEUTEROCANONICAL_BOOK_MAP = {
  'tobit': 68,
  'judith': 69,
  'wisdom': 72,
  'sirach': 73,
  'baruch': 74,
  '1maccabees': 70,
  '2maccabees': 71,
}

// Mapping of Deuterocanonical CDN names to their local JSON data
const DEUTEROCANONICAL_JSON_MAP = {
  'tobit': tobitData,
  'judith': judithData,
  'wisdom': wisdomData,
  'sirach': sirachData,
  'baruch': baruchData,
  '1maccabees': maccabees1Data,
  '2maccabees': maccabees2Data,
}

let crossReferencesDatasetPromise = null
function loadCrossReferencesDataset() {
  if (!crossReferencesDatasetPromise) {
    crossReferencesDatasetPromise = fetch('/data/crossReferences.json')
      .then((r) => r.json())
      .catch(() => ({}))
  }
  return crossReferencesDatasetPromise
}

let strongsHebrewDatasetPromise = null
let strongsGreekDatasetPromise = null
const strongsWordLookupCache = {
  hebrew: new Map(),
  greek: new Map(),
}

function loadStrongsHebrewDataset() {
  if (!strongsHebrewDatasetPromise) {
    strongsHebrewDatasetPromise = import('../data/strongsHebrew.json')
      .then((m) => m.default || {})
      .catch(() => ({}))
  }
  return strongsHebrewDatasetPromise
}

function loadStrongsGreekDataset() {
  if (!strongsGreekDatasetPromise) {
    strongsGreekDatasetPromise = import('../data/strongsGreek.json')
      .then((m) => m.default || {})
      .catch(() => ({}))
  }
  return strongsGreekDatasetPromise
}

export default function BibleReader({ open, onModeChange }) {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const { user } = useAuth()
  const skyPeriod = useThemeBackgroundType()
  const appearanceKey = userStorageKey(user?.id, 'bible-reading-appearance')
  const [appearance, setAppearance] = useState('auto')
  useEffect(() => {
    try {
      const saved = localStorage.getItem(appearanceKey)
      setAppearance(READING_APPEARANCES.includes(saved) ? saved : 'auto')
    } catch {
      setAppearance('auto')
    }
  }, [appearanceKey])
  const readingTheme = appearance === 'auto' ? (skyPeriod === 'day' ? 'light' : 'dark') : appearance

  useEffect(() => {
    if (!open) return undefined
    const root = document.documentElement
    if (root.classList.contains('sky-quiet')) return undefined
    root.classList.add('sky-quiet')
    return () => root.classList.remove('sky-quiet')
  }, [open])

  /** Normalize locale (e.g. ar-SA) to 2-letter language code. */
  const uiLang = (i18n.resolvedLanguage || i18n.language || 'en').toLowerCase().slice(0, 2)

  const [bookIndex, setBookIndex] = useState(0)
  const [chapter, setChapter] = useState(1)
  const [verses, setVerses] = useState([])
  const [loading, setLoading] = useState(true)
  const [retryCount, setRetryCount] = useState(0)
  const [highlightsByVerse, setHighlightsByVerse] = useState({})
  const [notesByVerse, setNotesByVerse] = useState({})
  const [activeVerse, setActiveVerse] = useState(null)
  const [showVerseMenu, setShowVerseMenu] = useState(false)
  const [showNoteModal, setShowNoteModal] = useState(false)
  const [noteDraft, setNoteDraft] = useState('')
  const [showNoteViewer, setShowNoteViewer] = useState(false)
  const [showCrossRefsModal, setShowCrossRefsModal] = useState(false)
  const [crossRefsLoading, setCrossRefsLoading] = useState(false)
  const [crossRefs, setCrossRefs] = useState([])
  const [showStrongsModal, setShowStrongsModal] = useState(false)
  const [strongsWords, setStrongsWords] = useState([])
  const [selectedStrongsEntry, setSelectedStrongsEntry] = useState(null)
  const [jumpHighlightTarget, setJumpHighlightTarget] = useState(null)
  const [showBookPicker, setShowBookPicker] = useState(false)
  const [showChapterPicker, setShowChapterPicker] = useState(false)
  const [showTranslationPicker, setShowTranslationPicker] = useState(false)
  const [showLanguagePicker, setShowLanguagePicker] = useState(false)
  const [activeTranslationId, setActiveTranslationId] = useState(() => getStoredTranslationId(user?.id))
  const [fontSize, setFontSize] = useState(BIBLE_FONT_DEFAULT)
  const [showReadingControls, setShowReadingControls] = useState(false)
  const [isCurrentChapterOffline, setIsCurrentChapterOffline] = useState(false)
  const [loadedVersionCode, setLoadedVersionCode] = useState('')
  const [showHindiBiblePicker, setShowHindiBiblePicker] = useState(false)
  const [cachedHindiCatalogId, setCachedHindiCatalogId] = useState(null)
  const [hindiSavedBibleId, setHindiSavedBibleId] = useState(null)
  const [immersiveMode, setImmersiveMode] = useState(false)
  const verseContainerRef = useRef(null)
  const prefetchedChaptersRef = useRef(new Set())

  const showEnglishBibleVersions = uiLang === 'en'
  const bibleCategory = !showEnglishBibleVersions ? 'protestant'
    : activeTranslationId === 'lxxe' ? 'orthodox'
    : (activeTranslationId === 'dra' || activeTranslationId === 'cpdv') ? 'catholic' : 'protestant'
  const currentBooks = bibleCategory === 'catholic' ? CATHOLIC_BOOKS
    : bibleCategory === 'orthodox' ? ORTHODOX_BOOKS : PROTESTANT_BOOKS

  const selectedBook = useMemo(() => {
    const book = currentBooks[bookIndex];
    if (book) {
      // bookNumber is already set correctly in each denomination's book list
      return book;
    }
    return null;
  }, [bookIndex, currentBooks]);

  const getBibleSlug = resolveGetBibleTranslationId(uiLang, activeTranslationId)
  const showHindiApiBiblePicker = uiLang === 'hi' && HAS_API_BIBLE
  const bollsTranslationId = BIBLE_LANG_MAP[uiLang] || null
  const loadChapter = useCallback(async (currentBook, currentChapter, signal) => {
    const { bookNumber, cdnName, deuterocanonical } = currentBook
    setLoading(true)
    setIsCurrentChapterOffline(false)
    setLoadedVersionCode('')
    setVerses([])

    const translation = activeTranslationId.toLowerCase()
    const hindiId = showHindiApiBiblePicker ? hindiSavedBibleId : null
    const cacheKey = `reader-${uiLang}-${hindiId || (showEnglishBibleVersions ? translation : (bollsTranslationId || getBibleSlug || uiLang))}`
    // Offline Manager uses the provider's uppercase translation IDs. Existing WEB saves
    // also use a lowercase key. Never look up an English download for another language or canon.
    const downloadKey = hindiId ? null : showEnglishBibleVersions
      ? (['web', 'kjv', 'asv', 'webbe', 'bbe', 'darby'].includes(translation) ? translation.toUpperCase() : null)
      : bollsTranslationId
    const legacyKey = showEnglishBibleVersions && downloadKey ? translation : null

    const publish = (rows, offline = false, version = '') => {
      if (signal.aborted) return
      setVerses(rows)
      setIsCurrentChapterOffline(offline)
      setLoadedVersionCode(version)
      setLoading(false)
    }

    const normalize = (source) => {
      const rows = dedupeVersesByNumber(source).filter((row) => row.verse > 0 && row.text)
      // Unavailable editions can return the same long provider notice at every verse number.
      const firstText = String(rows[0]?.text || '')
      if (rows.length < 2 || (firstText.length > 500 && rows.every((row) => row.text === firstText))) return []
      return rows.map((row) => ({
        verse: row.verse,
        text: prepareBibleReaderVerseText(String(row.text).replace(/[ⓐ-ⓩ]/g, '').replace(/<[^>]*>/g, '')),
      })).filter((row) => row.text)
    }

    const requestRows = async (url) => {
      const response = await fetch(url, { signal })
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      const data = await response.json()
      return Array.isArray(data) ? data : data.verses
    }

    const fromApiBible = async (id) => {
      const osis = BOOK_CDN_TO_OSIS[cdnName]
      return id && osis ? fetchApiBibleChapterVerses(id, osis, currentChapter) : []
    }

    const providers = []
    if (showEnglishBibleVersions) {
      if (translation === 'lxxe') {
        const orthodoxBook = deuterocanonical ? ORTHODOX_DEUTEROCANONICAL_BOOK_MAP[cdnName] : bookNumber
        if (orthodoxBook) providers.push(() => requestRows(`https://bolls.life/get-text/LXXE/${orthodoxBook}/${currentChapter}/`))
      } else {
        if (translation === 'dra' || translation === 'cpdv') {
          const localRows = DEUTEROCANONICAL_JSON_MAP[cdnName]?.chapters?.[currentChapter]
          if (deuterocanonical && localRows?.length) {
            publish(normalize(localRows), true)
            return
          }
          const catholicBook = CATHOLIC_DEUTEROCANONICAL_BOOK_MAP[cdnName]
          if (deuterocanonical && catholicBook && translation === 'dra') {
            providers.push(() => requestRows(`https://bolls.life/get-text/DRA/${catholicBook}/${currentChapter}/`))
          }
        } else {
          providers.push(() => fetchBollsGetTextForTranslationId(translation, bookNumber, currentChapter))
        }
        if (getBibleSlug) providers.push(async () => (await fetchGetBibleChapter(getBibleSlug, bookNumber, currentChapter)).verses)
        providers.push(() => requestRows(`https://bible-api.com/${cdnName}+${currentChapter}?translation=${translation}`))
        if (HAS_API_BIBLE) {
          const apiId = POPULAR_BIBLES.find((entry) => entry.abbr?.toLowerCase() === translation)?.id
          if (apiId) providers.push(() => fromApiBible(apiId))
        }
      }
    } else {
      const localizedProviders = []
      if (hindiId) localizedProviders.push(['IRV', () => fromApiBible(hindiId)])
      if (bollsTranslationId) localizedProviders.push([bollsTranslationId, () => requestRows(`https://bolls.life/get-text/${bollsTranslationId}/${bookNumber}/${currentChapter}/`)])
      if (getBibleSlug) localizedProviders.push([getBibleSlug, async () => (await fetchGetBibleChapter(getBibleSlug, bookNumber, currentChapter)).verses])
      const fallbackId = BOLLS_GETTEXT_FALLBACK[uiLang]
      if (fallbackId) localizedProviders.push([fallbackId, () => requestRows(`https://bolls.life/get-text/${fallbackId}/${bookNumber}/${currentChapter}/`)])
      if (showHindiApiBiblePicker && !hindiId) {
        localizedProviders.push(['IRV', async () => fromApiBible(await resolveBibleIdForLanguage(uiLang))])
      }
      providers.push(...localizedProviders.map(([version, fetchRows]) => async () => ({ version, rows: await fetchRows() })))
    }

    for (const key of new Set([cacheKey, downloadKey, legacyKey].filter(Boolean))) {
      const cached = await loadOfflineChapter(key, bookNumber, currentChapter)
      if (signal.aborted) return
      const rows = normalize(cached)
      // These canons contain no one-verse chapters. Some providers return a notice as verse 1.
      if (rows.length >= 2) {
        const version = key === cacheKey ? cached[0]?.readerVersion : key
        publish(rows, true, version)
        return
      }
    }

    for (const fetchRows of providers) {
      if (signal.aborted) return
      try {
        const result = await fetchRows()
        const rows = normalize(Array.isArray(result) ? result : result?.rows)
        if (signal.aborted) return
        if (rows.length < 2) continue
        const version = result?.version || translation
        publish(rows, false, version)
        const cachedRows = [{ ...rows[0], readerVersion: version }, ...rows.slice(1)]
        void saveOfflineChapter(cacheKey, bookNumber, currentChapter, cachedRows)
          .then(() => { if (!signal.aborted) setIsCurrentChapterOffline(true) })
          .catch(() => {})
        return
      } catch (error) {
        if (!signal.aborted && import.meta.env.DEV) console.debug('Bible chapter source unavailable:', error)
      }
    }

    publish([])
  }, [
    activeTranslationId, bollsTranslationId, getBibleSlug, hindiSavedBibleId, showEnglishBibleVersions,
    showHindiApiBiblePicker, uiLang,
  ])

  useEffect(() => {
    setActiveTranslationId(getStoredTranslationId(user?.id))
    try {
      const raw = localStorage.getItem(userStorageKey(user?.id, 'bible-font-size'))
      if (raw != null) setFontSize(clampBibleFontSize(parseInt(raw, 10)))
    } catch {
      /* ignore */
    }
  }, [user?.id])

  useEffect(() => {
    if (uiLang === 'hi') {
      try {
        const savedId = getSavedBibleId()
        setHindiSavedBibleId(savedId)
        // Auto-switch to Hindi Bible if still using default English KJV
        const HINDI_BIBLE_ID = '1e8ab327edbce67f-01'
        const DEFAULT_ENGLISH_ID = 'de4e12af7f28f599-02'
        const ENGLISH_IDS = new Set([
          DEFAULT_ENGLISH_ID,
          '592420522e16049f-01', // ESV
          '7142879509583d59-04', // NIV
          'b32b9d1b64b4ef29-04', // NLT
          '592420522e16049f-02', // NKJV
        ])
        // Only auto-switch if current Bible is an English version
        if (ENGLISH_IDS.has(savedId)) {
          console.log('[BibleReader] Auto-switching to Hindi Bible:', HINDI_BIBLE_ID)
          saveBibleId(HINDI_BIBLE_ID)
          setHindiSavedBibleId(HINDI_BIBLE_ID)
        }
      } catch {
        setHindiSavedBibleId(null)
      }
    } else {
      setHindiSavedBibleId(null)
      setCachedHindiCatalogId(null)
      // Restore to English when switching back from Hindi
      try {
        const savedId = getSavedBibleId()
        const HINDI_BIBLE_ID = '1e8ab327edbce67f-01'
        if (savedId === HINDI_BIBLE_ID) {
          console.log('[BibleReader] Restoring to English Bible:', 'de4e12af7f28f599-02')
          saveBibleId('de4e12af7f28f599-02')
        }
      } catch {
        /* ignore */
      }
    }
  }, [uiLang, user?.id])

  useEffect(() => {
    try {
      localStorage.setItem(userStorageKey(user?.id, 'bible-font-size'), String(fontSize))
    } catch {
      /* ignore */
    }
  }, [fontSize, user?.id])

  const maxChapter = selectedBook?.chapters || 1
  const hindiBiblePickerList = useMemo(() => {
    if (!showHindiApiBiblePicker) return []
    const fromPopular = POPULAR_BIBLES.filter((b) => b.language === 'हिंदी' && b.id)
    const fromCatalog = cachedHindiCatalogId
      ? [
          {
            id: cachedHindiCatalogId,
            name: 'Hindi Bible',
            abbr: 'HINIRV',
            language: 'हिंदी',
          },
        ]
      : []
    const byId = new Map()
    for (const b of [...fromCatalog, ...fromPopular]) {
      if (b.id) byId.set(b.id, b)
    }
    return Array.from(byId.values())
  }, [showHindiApiBiblePicker, cachedHindiCatalogId])
  const hindiPillAbbr =
    hindiBiblePickerList.find((b) => b.id === (hindiSavedBibleId || cachedHindiCatalogId))?.name || 'Hindi Bible (IRV)'
  const bookKey = selectedBook?.cdnName || ''

  useEffect(() => {
    if (!open || uiLang !== 'hi' || !HAS_API_BIBLE) return
    let cancelled = false
    ;(async () => {
      const id = await resolveBibleIdForLanguage('hi')
      if (!cancelled && id) setCachedHindiCatalogId(id)
    })()
    return () => {
      cancelled = true
    }
  }, [open, uiLang])

  const OLD_TESTAMENT_LAST_INDEX = useMemo(() => {
    // Find the index of Matthew (first NT book) in currentBooks
    const matthewIndex = currentBooks.findIndex(book => book.cdnName === 'matthew')
    return matthewIndex !== -1 ? matthewIndex - 1 : currentBooks.length - 1
  }, [currentBooks])

  const translationOptions = useMemo(
    () =>
      BIBLE_READER_TRANSLATIONS.map((tr) => ({
        id: tr.id,
        label: tr.label || t(tr.labelKey),
        subtitle: tr.subtitle || t(tr.subtitleKey),
        isCatholic: tr.isCatholic || false,
        isOrthodox: tr.isOrthodox || false,
        denomination: tr.denomination || 'Protestant',
      })),
    [t],
  )
  
  const filteredTranslationOptions = useMemo(() => {
    if (bibleCategory === 'protestant') {
      return translationOptions.filter(opt => opt.denomination === 'Protestant')
    } else if (bibleCategory === 'catholic') {
      return translationOptions.filter(opt => opt.denomination === 'Catholic')
    } else if (bibleCategory === 'orthodox') {
      return translationOptions.filter(opt => opt.denomination === 'Orthodox')
    }
    return translationOptions
  }, [translationOptions, bibleCategory])
  
  const selectedTranslation = translationOptions.find((x) => x.id === activeTranslationId) ?? translationOptions[0]

  const bookDisplayName = (book) =>
    book ? t(`bible.books.${book.cdnName}`, { defaultValue: book.name }) : ''

  useEffect(() => {
    if (!showEnglishBibleVersions) setShowTranslationPicker(false)
  }, [showEnglishBibleVersions])


  useEffect(() => {
    if (!open) return

    const savedBookIndex = localStorage.getItem(userStorageKey(user?.id, 'bible-book-index'))
    const savedChapter = localStorage.getItem(userStorageKey(user?.id, 'bible-chapter'))

    if (savedBookIndex !== null) {
      setBookIndex(parseInt(savedBookIndex, 10))
    }
    if (savedChapter !== null) {
      setChapter(parseInt(savedChapter, 10))
    }
  }, [open, user?.id])



  useEffect(() => {
    if (!open || !selectedBook) return
    const request = new AbortController()
    void loadChapter(selectedBook, chapter, request.signal)
    return () => request.abort()
  }, [open, selectedBook, chapter, loadChapter, retryCount])

  // Pre-fetch next chapter in background when current chapter loads
  useEffect(() => {
    if (!open || !selectedBook || loading || !chapter || !showEnglishBibleVersions || bibleCategory !== 'protestant' || !navigator.onLine) return

    const prefetchKey = `${activeTranslationId}-${selectedBook.bookNumber}-${chapter}`
    if (prefetchedChaptersRef.current.has(prefetchKey)) return

    prefetchedChaptersRef.current.add(prefetchKey)

    const prefetchNextChapter = async () => {
      const maxChapter = selectedBook.chapters
      let nextBook = selectedBook
      let nextChapter = chapter + 1

      if (nextChapter > maxChapter && bookIndex < currentBooks.length - 1) {
        nextBook = currentBooks[bookIndex + 1]
        nextChapter = 1
      }

      if (nextBook && nextChapter <= nextBook.chapters) {
        const nextPrefetchKey = `${activeTranslationId}-${nextBook.bookNumber}-${nextChapter}`
        if (!prefetchedChaptersRef.current.has(nextPrefetchKey)) {
          try {
            const url = `https://bible-api.com/${nextBook.cdnName}+${nextChapter}?translation=${activeTranslationId}`
            await fetch(url).then(r => r.json())
            prefetchedChaptersRef.current.add(nextPrefetchKey)
          } catch {
            // Silent fail for pre-fetch
          }
        }
      }
    }

    prefetchNextChapter()
  }, [open, selectedBook, chapter, loading, activeTranslationId, bookIndex, currentBooks, bibleCategory, showEnglishBibleVersions])

  useEffect(() => {
    if (verseContainerRef.current) {
      verseContainerRef.current.scrollTo({ top: 0, behavior: 'instant' })
    }
  }, [bookKey, chapter])

  useEffect(() => {
    if (!open) return
    setActiveVerse(null)
    setShowVerseMenu(false)
    setShowNoteModal(false)
    setShowNoteViewer(false)
    setShowCrossRefsModal(false)
    setShowStrongsModal(false)
    setStrongsWords([])
    setSelectedStrongsEntry(null)
    setCrossRefs([])
    setCrossRefsLoading(false)
    setNoteDraft('')
  }, [open, bookKey, chapter, activeTranslationId])

  useEffect(() => {
    if (!jumpHighlightTarget) return undefined
    const timeoutId = setTimeout(() => setJumpHighlightTarget(null), 4500)
    return () => clearTimeout(timeoutId)
  }, [jumpHighlightTarget])

  useEffect(() => {
    if (!open || !user?.id || !bookKey || !chapter) {
      setHighlightsByVerse({})
      setNotesByVerse({})
      return
    }

    let cancelled = false
    ;(async () => {
      try {
        const [hiRes, noteRes] = await Promise.all([
          supabase
            .from('verse_highlights')
            .select('verse,color')
            .eq('user_id', user.id)
            .eq('book', bookKey)
            .eq('chapter', chapter),
          supabase
            .from('verse_notes')
            .select('verse,note_text')
            .eq('user_id', user.id)
            .eq('book', bookKey)
            .eq('chapter', chapter),
        ])

        if (cancelled) return

        const nextHighlights = {}
        for (const row of hiRes?.data || []) {
          nextHighlights[String(row.verse)] = row.color || 'gold'
        }
        const nextNotes = {}
        for (const row of noteRes?.data || []) {
          nextNotes[String(row.verse)] = row.note_text || ''
        }

        setHighlightsByVerse(nextHighlights)
        setNotesByVerse(nextNotes)
      } catch (err) {
        if (import.meta.env.DEV) console.error('Load verse highlights/notes:', err)
        if (!cancelled) {
          setHighlightsByVerse({})
          setNotesByVerse({})
        }
      }
    })()

    return () => {
      cancelled = true
    }
  }, [open, user?.id, bookKey, chapter])

  useEffect(() => {
    if (!showVerseMenu && !showNoteModal && !showNoteViewer && !showCrossRefsModal && !showStrongsModal) return undefined
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        setShowVerseMenu(false)
        setActiveVerse(null)
        setShowNoteModal(false)
        setShowNoteViewer(false)
        setShowCrossRefsModal(false)
        setShowStrongsModal(false)
        setSelectedStrongsEntry(null)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [showVerseMenu, showNoteModal, showNoteViewer, showCrossRefsModal, showStrongsModal])

  const openVerseMenu = (verseNum) => {
    if (!verseNum) return
    setActiveVerse(Number(verseNum))
    setShowVerseMenu(true)
  }

  const saveHighlight = async (verseNum) => {
    if (!user?.id || !bookKey || !chapter || !verseNum) return
    const verse = Number(verseNum)
    const color = 'gold'
    setHighlightsByVerse((prev) => ({ ...(prev || {}), [String(verse)]: color }))
    setShowVerseMenu(false)
    try {
      const { error } = await supabase
        .from('verse_highlights')
        .upsert(
          { user_id: user.id, book: bookKey, chapter, verse, color },
          { onConflict: 'user_id,book,chapter,verse' },
        )
      if (error) throw error
    } catch (err) {
      if (import.meta.env.DEV) console.error('Save highlight:', err)
    }
  }

  const openAddNote = (verseNum) => {
    const verse = Number(verseNum)
    setShowVerseMenu(false)
    setShowNoteViewer(false)
    setActiveVerse(verse)
    setNoteDraft(notesByVerse[String(verse)] || '')
    setShowNoteModal(true)
  }

  const saveNote = async () => {
    if (!user?.id || !bookKey || !chapter || !activeVerse) return
    const verse = Number(activeVerse)
    const note_text = String(noteDraft || '').trim()
    setNotesByVerse((prev) => ({ ...(prev || {}), [String(verse)]: note_text }))
    setShowNoteModal(false)
    try {
      const { error } = await supabase
        .from('verse_notes')
        .upsert(
          { user_id: user.id, book: bookKey, chapter, verse, note_text },
          { onConflict: 'user_id,book,chapter,verse' },
        )
      if (error) throw error
    } catch (err) {
      if (import.meta.env.DEV) console.error('Save note:', err)
    }
  }

  const openNoteViewer = (verseNum) => {
    const verse = Number(verseNum)
    setActiveVerse(verse)
    setShowNoteModal(false)
    setShowVerseMenu(false)
    setShowNoteViewer(true)
  }

  const resolveBookFromCdn = (cdnName) => currentBooks.find((b) => b.cdnName === cdnName)

  const fetchReferenceVerseText = async (ref) => {
    try {
      const chapterUrl = `${BIBLE_API_COM}/${encodeURIComponent(ref.book)}+${ref.chapter}?translation=${encodeURIComponent(activeTranslationId)}`
      const res = await fetch(chapterUrl)
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const data = await res.json()
      const chapterVerses = dedupeVersesByNumber(data.verses || [])
      const hit = chapterVerses.find((v) => Number(v.verse) === Number(ref.verseStart))
      if (!hit) return ''
      return prepareBibleReaderVerseText(hit.text)
    } catch {
      return ''
    }
  }

  const openCrossReferences = async (verseNum) => {
    const verse = Number(verseNum)
    if (!bookKey || !chapter || !verse) return
    setActiveVerse(verse)
    setShowVerseMenu(false)
    setShowNoteModal(false)
    setShowNoteViewer(false)
    setShowCrossRefsModal(true)
    setCrossRefsLoading(true)

    const key = `${bookKey}.${chapter}.${verse}`
    const dataset = await loadCrossReferencesDataset()
    const refs = dataset[key] || []
    try {
      const rows = await Promise.all(
        refs.map(async (ref) => {
          const book = resolveBookFromCdn(ref.book)
          const text = await fetchReferenceVerseText(ref)
          return {
            ...ref,
            referenceLabel:
              Number(ref.chapter) === Number(ref.chapterEnd) && Number(ref.verseStart) === Number(ref.verseEnd)
                ? `${book?.name || ref.book} ${ref.chapter}:${ref.verseStart}`
                : `${book?.name || ref.book} ${ref.chapter}:${ref.verseStart}-${ref.chapterEnd}:${ref.verseEnd}`,
            text: text || 'Verse text unavailable for this translation.',
            bookIndex: book ? currentBooks.findIndex((b) => b.cdnName === ref.book) : -1,
          }
        }),
      )
      setCrossRefs(rows)
    } finally {
      setCrossRefsLoading(false)
    }
  }

  const jumpToCrossReference = (ref) => {
    if (!ref || ref.bookIndex < 0) return
    setShowCrossRefsModal(false)
    setShowNoteViewer(false)
    setShowNoteModal(false)
    setShowBookPicker(false)
    setShowChapterPicker(false)
    setBookIndex(ref.bookIndex)
    setChapter(ref.chapter)
    setJumpHighlightTarget({
      book: ref.book,
      chapter: ref.chapter,
      verse: Number(ref.verseStart),
    })
  }

  const openStrongsConcordance = async (verseNum) => {
    const verse = Number(verseNum)
    const verseObj = verses.find((v) => Number(v.verse) === verse)
    if (!verseObj) return
    const words = String(verseObj.text || '')
      .replace(/[^\p{L}\p{N}\s'-]/gu, ' ')
      .split(/\s+/)
      .map((w) => w.trim())
      .filter(Boolean)
      .filter((w, idx, arr) => arr.findIndex((x) => x.toLowerCase() === w.toLowerCase()) === idx)
    setActiveVerse(verse)
    setShowVerseMenu(false)
    setShowNoteModal(false)
    setShowNoteViewer(false)
    setShowCrossRefsModal(false)
    setSelectedStrongsEntry(null)
    setStrongsWords(words)
    setShowStrongsModal(true)
  }

  const isOldTestamentBook = bookIndex < 39

  const findStrongsEntryForWord = (dictionary, rawWord) => {
    const needle = String(rawWord || '').toLowerCase()
    if (!needle) return null
    for (const [strongsNumber, entry] of Object.entries(dictionary || {})) {
      const kjvDef = String(entry?.kjv_def || '').toLowerCase()
      if (!kjvDef) continue
      const tokens = kjvDef
        .replace(/[^a-z0-9\s'-]/g, ' ')
        .split(/\s+/)
        .filter(Boolean)
      if (tokens.includes(needle)) {
        return { strongsNumber, entry }
      }
    }
    return null
  }

  const openStrongsWordDetail = async (rawWord) => {
    const wordKey = String(rawWord || '').toLowerCase()
    const cacheBucket = isOldTestamentBook ? strongsWordLookupCache.hebrew : strongsWordLookupCache.greek
    if (cacheBucket.has(wordKey)) {
      setSelectedStrongsEntry(cacheBucket.get(wordKey))
      return
    }
    const dictionary = isOldTestamentBook
      ? await loadStrongsHebrewDataset()
      : await loadStrongsGreekDataset()
    const hit = findStrongsEntryForWord(dictionary, rawWord)
    if (hit) {
      const mapped = {
        word: rawWord,
        strongsNumber: hit.strongsNumber,
        originalWord: hit.entry.lemma || rawWord,
        transliteration: hit.entry.translit || hit.entry.xlit || '',
        definition: hit.entry.strongs_def || hit.entry.kjv_def || 'No definition available.',
      }
      cacheBucket.set(wordKey, mapped)
      setSelectedStrongsEntry(mapped)
      return
    }
    const fallback = {
      word: rawWord,
      strongsNumber: 'N/A',
      originalWord: rawWord,
      transliteration: String(rawWord || '').toLowerCase(),
      definition: `Strong's entry not found in the ${isOldTestamentBook ? 'Hebrew' : 'Greek'} dictionary for this word yet.`,
    }
    cacheBucket.set(wordKey, fallback)
    setSelectedStrongsEntry(fallback)
  }

  useEffect(() => {
    if (selectedBook) {
      try {
        localStorage.setItem(userStorageKey(user?.id, 'bible-book-index'), bookIndex.toString())
        localStorage.setItem(userStorageKey(user?.id, 'bible-chapter'), chapter.toString())
      } catch {
        /* ignore */
      }
    }
  }, [bookIndex, chapter, selectedBook, user?.id])

  useEffect(() => {
    try {
      localStorage.setItem(translationStorageKey(user?.id), activeTranslationId)
    } catch {
      /* ignore */
    }
  }, [activeTranslationId, user?.id])

  const handleBookSelect = (index) => {
    setBookIndex(index)
    setChapter(1)
    setShowBookPicker(false)
    setShowChapterPicker(true)
  }

  const handleChapterSelect = (num) => {
    setChapter(num)
    setShowChapterPicker(false)
  }

  const goToPreviousChapter = () => {
    if (chapter > 1) {
      setChapter(chapter - 1)
    }
  }

  const goToNextChapter = () => {
    if (chapter < maxChapter) {
      setChapter(chapter + 1)
    }
  }

  if (!open) return null

  const bookName = bookDisplayName(selectedBook)
  const chapterLabel = t('bible.chapter', { n: chapter })
  const previousLabel = t('bible.readerPrevious')
  const nextLabel = t('bible.readerNext')
  const versionLabel = showHindiApiBiblePicker ? hindiPillAbbr : selectedTranslation.label
  const versionCode = showHindiApiBiblePicker
    ? 'IRV'
    : showEnglishBibleVersions
      ? activeTranslationId.toUpperCase()
      : (loadedVersionCode || getBibleSlug || bollsTranslationId || uiLang).toUpperCase()

  const changeFontSize = (step) => setFontSize((size) => clampBibleFontSize(size + step))
  const toggleImmersive = () => {
    setImmersiveMode((active) => !active)
  }

  return (
    <main className="sanctuary-reader" data-reading-theme={readingTheme} data-immersive={immersiveMode || undefined} aria-busy={loading || undefined}>
      {!immersiveMode && (
        <div className="sanctuary-reader-toolbar">
          <div className="sanctuary-reader-toolbar-inner">
            <div className="sanctuary-reader-location">
              <button
                type="button"
                className="sanctuary-reader-select"
                aria-label={t('bible.selectBook') + ': ' + bookName}
                title={bookName}
                aria-haspopup="dialog"
                onClick={() => setShowBookPicker(true)}
              >
                <BookOpen size={16} aria-hidden="true" />
                <span>{bookName}</span>
                <ChevronDown size={13} aria-hidden="true" />
              </button>
              <button
                type="button"
                className="sanctuary-reader-select"
                aria-label={chapterLabel}
                aria-haspopup="dialog"
                onClick={() => setShowChapterPicker(true)}
              >
                {chapter}
                <ChevronDown size={13} aria-hidden="true" />
              </button>
            </div>
            <div className="sanctuary-reader-edition">
              <button
                type="button"
                className="sanctuary-reader-select"
                aria-label={t('settings.uiLanguage') + ': ' + LANGUAGE_NAMES[uiLang]}
                aria-haspopup="dialog"
                onClick={() => setShowLanguagePicker(true)}
              >
                <Globe size={15} aria-hidden="true" />
                {uiLang.toUpperCase()}
              </button>
              {showEnglishBibleVersions || showHindiApiBiblePicker ? (
                <button
                  type="button"
                  className="sanctuary-reader-select sanctuary-reader-version"
                  aria-label={t('bible.translation') + ': ' + versionLabel}
                  aria-haspopup="dialog"
                  onClick={() => {
                    if (showHindiApiBiblePicker) setShowHindiBiblePicker(true)
                    else setShowTranslationPicker(true)
                  }}
                >
                  {versionCode}
                  <ChevronDown size={13} aria-hidden="true" />
                </button>
              ) : (
                <span className="sanctuary-reader-version" title={t('bible.translation')}>{versionCode}</span>
              )}
              {onModeChange && (
                <button type="button" className="sanctuary-reader-select" onClick={() => onModeChange('read')}>
                  {t('bible.read')}
                </button>
              )}
              <button
                className="sanctuary-reader-icon"
                type="button"
                aria-label={t('bible.readerSettings')}
                aria-haspopup="dialog"
                onClick={() => setShowReadingControls(true)}
              >
                <Settings2 size={19} aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="sanctuary-reader-scroll" ref={verseContainerRef} onClick={toggleImmersive}>
        <article className="sanctuary-reader-paper" aria-labelledby="sanctuary-reader-chapter" aria-busy={loading || undefined}>
          <div className="sanctuary-reader-masthead">
            {!immersiveMode && (
              <button
                className="sanctuary-reader-icon"
                type="button"
                aria-label={previousLabel}
                disabled={bookIndex === 0 && chapter === 1}
                onClick={(event) => {
                  event.stopPropagation()
                  if (chapter > 1) goToPreviousChapter()
                  else {
                    setBookIndex(bookIndex - 1)
                    setChapter(currentBooks[bookIndex - 1]?.chapters || 1)
                  }
                }}
              >
                <ChevronLeft size={21} aria-hidden="true" />
              </button>
            )}
            <div className="sanctuary-reader-heading">
              <p className="sanctuary-reader-kicker">{chapterLabel}</p>
              <h2 id="sanctuary-reader-chapter">{bookName}</h2>
              <div className="sanctuary-reader-ornament" aria-hidden="true"><span /></div>
              {isCurrentChapterOffline && (
                <p className="sanctuary-reader-offline">
                  <CloudDownload size={13} aria-hidden="true" />
                  {t('bible.readerOffline')}
                </p>
              )}
            </div>
            {!immersiveMode && (
              <button
                className="sanctuary-reader-icon"
                type="button"
                aria-label={nextLabel}
                disabled={bookIndex === currentBooks.length - 1 && chapter === maxChapter}
                onClick={(event) => {
                  event.stopPropagation()
                  if (chapter < maxChapter) goToNextChapter()
                  else {
                    setBookIndex(bookIndex + 1)
                    setChapter(1)
                  }
                }}
              >
                <ChevronRight size={21} aria-hidden="true" />
              </button>
            )}
          </div>
          {loading && !verses.length ? (
            <div className="sanctuary-reader-status">
              <TextSkeleton label={t('bible.loading')} />
            </div>
          ) : !verses.length ? (
            <div className="sanctuary-reader-status">
              <p role="status">{t('bible.readerUnavailable')}</p>
              <button className="sanctuary-reader-select" type="button" onClick={(event) => {
                event.stopPropagation()
                setRetryCount((count) => count + 1)
              }}>
                {t('bible.readerRetry')}
              </button>
            </div>
          ) : (
            <div className="sanctuary-reader-verses" style={{ fontSize: `${fontSize}px` }}>
              {verses.map((v) => {
                const verseKey = String(v.verse)
                const isJumpHighlight = jumpHighlightTarget?.book === bookKey &&
                  Number(jumpHighlightTarget.chapter) === chapter &&
                  Number(jumpHighlightTarget.verse) === Number(v.verse)
                return (
                  <div
                    key={verseKey}
                    id={`sanctuary-reader-verse-${verseKey}`}
                    className="sanctuary-reader-verse"
                    data-highlighted={(highlightsByVerse[verseKey] || isJumpHighlight) ? true : undefined}
                  >
                    <button
                      className="sanctuary-reader-verse-main"
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation()
                        if (window.getSelection()?.type === 'Range') return
                        openVerseMenu(v.verse)
                      }}
                      aria-haspopup="dialog"
                    >
                      <span className="sanctuary-reader-verse-number">{v.verse}</span>
                      <span className="sanctuary-reader-verse-text">{cleanVerseText(v.text)}</span>
                    </button>
                    {notesByVerse[verseKey] && (
                      <button
                        className="sanctuary-reader-icon sanctuary-reader-verse-note"
                        type="button"
                        onClick={(event) => {
                          event.stopPropagation()
                          openNoteViewer(v.verse)
                        }}
                        aria-label={t('bible.readerViewNote', { n: v.verse })}
                      >
                        <NotebookPen size={16} aria-hidden="true" />
                      </button>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </article>
      </div>

      {showVerseMenu && (
        <ReaderSheet
          title={t('bible.readerVerse', { n: activeVerse })}
          theme={readingTheme}
          closeLabel={t('common.close')}
          onClose={() => { setShowVerseMenu(false); setActiveVerse(null) }}
        >
          <div className="sanctuary-reader-actions">
            <button type="button" onClick={() => saveHighlight(activeVerse)}>
              <Highlighter size={17} aria-hidden="true" />{t('bible.readerHighlight')}
            </button>
            <button type="button" onClick={() => openAddNote(activeVerse)}>
              <NotebookPen size={17} aria-hidden="true" />{t('bible.readerNote')}
            </button>
            <button type="button" onClick={() => openCrossReferences(activeVerse)}>
              <Link2 size={17} aria-hidden="true" />{t('bible.readerCrossReferences')}
            </button>
            <button type="button" onClick={() => openStrongsConcordance(activeVerse)}>
              <BookOpen size={17} aria-hidden="true" />{t('bible.readerStrongs')}
            </button>
            <button type="button" onClick={() => {
              const verse = verses.find((item) => String(item.verse) === String(activeVerse))
              const share = new URLSearchParams({
                section: 'scripture',
                ref: `${bookName} ${chapter}:${activeVerse}`.slice(0, 80),
                text: cleanVerseText(verse?.text || '').slice(0, 500),
              })
              setShowVerseMenu(false)
              navigate(`/community?${share.toString()}`)
            }}>
              <MessageCircle size={17} aria-hidden="true" />{t('bible.readerShareCommunity')}
            </button>
          </div>
        </ReaderSheet>
      )}

      {/* Add Note modal */}
      {showNoteModal && typeof document !== 'undefined'
        ? createPortal(
            <div
              className="glass-scrim"
              style={{ position: 'fixed', inset: 0, zIndex: 10040, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
              onClick={() => setShowNoteModal(false)}
            >
              <div
                className="glass-panel sanctuary-reader-study" data-reading-theme={readingTheme}
                style={{
                  width: 'min(520px, calc(100vw - 24px))',
                  borderRadius: '18px',
                  padding: '16px',
                  border: '1px solid rgba(255,255,255,0.10)',
                  background: 'rgba(10, 20, 50, 0.6)',
                  backdropFilter: 'blur(20px)',
                  WebkitBackdropFilter: 'blur(12px)',
                  boxShadow: '0 20px 60px rgba(0,0,0,0.45)',
                  color: 'var(--card-text, var(--text-primary))',
                }}
                onClick={(e) => e.stopPropagation()}
                role="dialog"
                aria-modal="true"
                aria-label="Add note"
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                  <p style={{ margin: 0, fontWeight: 900, letterSpacing: '0.02em', color: 'var(--text-primary)' }}>
                    📝 Note — {selectedBook ? bookDisplayName(selectedBook) : ''} {chapter}:{activeVerse}
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowNoteModal(false)}
                    style={{ background: 'transparent', border: 'none', color: 'var(--text-primary)', cursor: 'pointer', fontSize: '14px' }}
                  >
                    ✕
                  </button>
                </div>
                <textarea
                  value={noteDraft}
                  onChange={(e) => setNoteDraft(e.target.value)}
                  placeholder="Type your note…"
                  style={{
                    width: '100%',
                    minHeight: '120px',
                    resize: 'vertical',
                    borderRadius: '12px',
                    border: '1px solid var(--input-border, rgba(255,255,255,0.14))',
                    background: 'var(--input-bg, rgba(255,255,255,0.06))',
                    color: 'var(--text-primary)',
                    padding: '12px',
                    fontSize: '14px',
                    lineHeight: 1.4,
                    boxSizing: 'border-box',
                    outline: 'none',
                  }}
                />
                <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end', marginTop: '12px' }}>
                  <button
                    type="button"
                    onClick={() => setShowNoteModal(false)}
                    style={{
                      background: 'transparent',
                      border: '1px solid var(--input-border, rgba(255,255,255,0.14))',
                      color: 'var(--text-primary)',
                      borderRadius: '14px',
                      padding: '10px 14px',
                      cursor: 'pointer',
                      fontWeight: 800,
                    }}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={saveNote}
                    style={{
                      background: '#D4AF37',
                      border: 'none',
                      color: '#0b1026',
                      borderRadius: '14px',
                      padding: '10px 14px',
                      cursor: 'pointer',
                      fontWeight: 900,
                    }}
                  >
                    Save
                  </button>
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}

      {/* Cross References modal */}
      {showCrossRefsModal && typeof document !== 'undefined'
        ? createPortal(
            <div
              className="glass-scrim"
              style={{ position: 'fixed', inset: 0, zIndex: 10045, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
              onClick={() => setShowCrossRefsModal(false)}
            >
              <div
                className="glass-panel sanctuary-reader-study" data-reading-theme={readingTheme}
                style={{
                  width: 'min(560px, calc(100vw - 24px))',
                  maxHeight: 'min(78vh, 720px)',
                  overflowY: 'auto',
                  borderRadius: '18px',
                  padding: '16px',
                  border: '1px solid rgba(255,255,255,0.10)',
                  background: 'rgba(10, 20, 50, 0.6)',
                  backdropFilter: 'blur(20px)',
                  WebkitBackdropFilter: 'blur(12px)',
                  boxShadow: '0 20px 60px rgba(0,0,0,0.45)',
                  color: 'var(--card-text, var(--text-primary))',
                }}
                onClick={(e) => e.stopPropagation()}
                role="dialog"
                aria-modal="true"
                aria-label="Cross references"
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                  <p style={{ margin: 0, fontWeight: 900, letterSpacing: '0.02em', color: 'var(--text-primary)' }}>
                    🔗 Cross References — {selectedBook ? bookDisplayName(selectedBook) : ''} {chapter}:{activeVerse}
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowCrossRefsModal(false)}
                    style={{ background: 'transparent', border: 'none', color: 'var(--text-primary)', cursor: 'pointer', fontSize: '14px' }}
                  >
                    ✕
                  </button>
                </div>

                {crossRefsLoading ? (
                  <p style={{ margin: 0, color: 'var(--text-secondary)' }}>Loading cross references…</p>
                ) : crossRefs.length === 0 ? (
                  <p style={{ margin: 0, color: 'var(--text-secondary)' }}>
                    No cross references are available for this verse in the local dataset yet.
                  </p>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    {crossRefs.map((ref) => (
                      <button
                        key={`${ref.book}-${ref.chapter}-${ref.verseStart}-${ref.chapterEnd}-${ref.verseEnd}`}
                        type="button"
                        onClick={() => jumpToCrossReference(ref)}
                        style={{
                          background: 'var(--input-bg, rgba(255,255,255,0.06))',
                          border: '1px solid var(--input-border, rgba(255,255,255,0.14))',
                          borderRadius: '12px',
                          padding: '10px 12px',
                          textAlign: 'left',
                          cursor: ref.bookIndex >= 0 ? 'pointer' : 'not-allowed',
                          opacity: ref.bookIndex >= 0 ? 1 : 0.65,
                        }}
                      >
                        <p style={{ margin: 0, color: '#D4AF37', fontWeight: 800, fontSize: '13px' }}>{ref.referenceLabel}</p>
                        <p style={{ margin: '6px 0 0', color: 'var(--text-primary)', fontSize: '13px', lineHeight: 1.45 }}>
                          {ref.text}
                        </p>
                      </button>
                    ))}
                  </div>
                )}

                <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '12px' }}>
                  <button
                    type="button"
                    onClick={() => setShowCrossRefsModal(false)}
                    style={{
                      background: '#D4AF37',
                      border: 'none',
                      color: '#1a1a1a',
                      borderRadius: '14px',
                      padding: '10px 14px',
                      cursor: 'pointer',
                      fontWeight: 900,
                    }}
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}

      {/* Strong's Concordance modal */}
      {showStrongsModal && typeof document !== 'undefined'
        ? createPortal(
            <div
              className="glass-scrim"
              style={{ position: 'fixed', inset: 0, zIndex: 10047, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
              onClick={() => {
                setShowStrongsModal(false)
                setSelectedStrongsEntry(null)
              }}
            >
              <div
                className="glass-panel sanctuary-reader-study" data-reading-theme={readingTheme}
                style={{
                  width: 'min(560px, calc(100vw - 24px))',
                  maxHeight: 'min(80vh, 760px)',
                  overflowY: 'auto',
                  borderRadius: '18px',
                  padding: '16px',
                  border: '1px solid rgba(255,255,255,0.10)',
                  background: 'rgba(10, 20, 50, 0.6)',
                  backdropFilter: 'blur(20px)',
                  WebkitBackdropFilter: 'blur(12px)',
                  boxShadow: '0 20px 60px rgba(0,0,0,0.45)',
                  color: 'var(--card-text, var(--text-primary))',
                }}
                onClick={(e) => e.stopPropagation()}
                role="dialog"
                aria-modal="true"
                aria-label="Strong's Concordance"
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                  <p style={{ margin: 0, fontWeight: 900, letterSpacing: '0.02em', color: 'var(--text-primary)' }}>
                    📚 Strong&apos;s Concordance - {selectedBook ? bookDisplayName(selectedBook) : ''} {chapter}:{activeVerse}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setShowStrongsModal(false)
                      setSelectedStrongsEntry(null)
                    }}
                    style={{ background: 'transparent', border: 'none', color: 'var(--text-primary)', cursor: 'pointer', fontSize: '14px' }}
                  >
                    ✕
                  </button>
                </div>

                {selectedStrongsEntry ? (
                  <div>
                    <button
                      type="button"
                      onClick={() => setSelectedStrongsEntry(null)}
                      style={{
                        background: 'transparent',
                        border: '1px solid var(--input-border, rgba(255,255,255,0.14))',
                        color: 'var(--text-primary)',
                        borderRadius: '12px',
                        padding: '8px 12px',
                        cursor: 'pointer',
                        fontWeight: 700,
                        marginBottom: '12px',
                      }}
                    >
                      ← Back
                    </button>
                    <div
                      style={{
                        borderRadius: '12px',
                        border: '1px solid var(--input-border, rgba(255,255,255,0.14))',
                        background: 'var(--input-bg, rgba(255,255,255,0.06))',
                        padding: '12px',
                      }}
                    >
                      <p style={{ margin: 0, color: '#D4AF37', fontWeight: 900, fontSize: '16px' }}>
                        {selectedStrongsEntry.strongsNumber}
                      </p>
                      <p style={{ margin: '8px 0 0', color: 'var(--text-primary)', fontSize: '14px' }}>
                        <strong>Word:</strong> {selectedStrongsEntry.originalWord}
                      </p>
                      <p style={{ margin: '6px 0 0', color: 'var(--text-primary)', fontSize: '14px' }}>
                        <strong>Transliteration:</strong> {selectedStrongsEntry.transliteration}
                      </p>
                      <p style={{ margin: '6px 0 0', color: 'var(--text-primary)', fontSize: '14px', lineHeight: 1.5 }}>
                        <strong>Definition:</strong> {selectedStrongsEntry.definition}
                      </p>
                    </div>
                  </div>
                ) : (
                  <div>
                    <p style={{ margin: '0 0 10px', color: 'var(--text-secondary)', fontSize: '13px' }}>
                      Tap a word to view its Strong&apos;s entry.
                    </p>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                      {strongsWords.map((word, idx) => (
                        <button
                          key={`${word}-${idx}`}
                          type="button"
                          onClick={() => openStrongsWordDetail(word)}
                          style={{
                            borderRadius: '999px',
                            border: '1px solid rgba(212,175,55,0.42)',
                            background: 'rgba(212,175,55,0.14)',
                            color: 'var(--text-primary)',
                            padding: '6px 12px',
                            fontSize: '13px',
                            fontWeight: 700,
                            cursor: 'pointer',
                          }}
                        >
                          {word}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '12px' }}>
                  <button
                    type="button"
                    onClick={() => {
                      setShowStrongsModal(false)
                      setSelectedStrongsEntry(null)
                    }}
                    style={{
                      background: '#D4AF37',
                      border: 'none',
                      color: '#1a1a1a',
                      borderRadius: '14px',
                      padding: '10px 14px',
                      cursor: 'pointer',
                      fontWeight: 900,
                    }}
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}

      {/* Note viewer */}
      {showNoteViewer && activeVerse && typeof document !== 'undefined'
        ? createPortal(
            <div
              className="glass-scrim"
              style={{ position: 'fixed', inset: 0, zIndex: 10050, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
              onClick={() => setShowNoteViewer(false)}
            >
              <div
                className="glass-panel sanctuary-reader-study" data-reading-theme={readingTheme}
                style={{
                  width: 'min(520px, calc(100vw - 24px))',
                  borderRadius: '18px',
                  padding: '16px',
                  border: '1px solid rgba(255,255,255,0.10)',
                  background: 'rgba(10, 20, 50, 0.6)',
                  backdropFilter: 'blur(20px)',
                  WebkitBackdropFilter: 'blur(12px)',
                  boxShadow: '0 20px 60px rgba(0,0,0,0.45)',
                  color: 'var(--card-text, var(--text-primary))',
                }}
                onClick={(e) => e.stopPropagation()}
                role="dialog"
                aria-modal="true"
                aria-label="View note"
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                  <p style={{ margin: 0, fontWeight: 900, letterSpacing: '0.02em', color: 'var(--text-primary)' }}>
                    📝 Note — {selectedBook ? bookDisplayName(selectedBook) : ''} {chapter}:{activeVerse}
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowNoteViewer(false)}
                    style={{ background: 'transparent', border: 'none', color: 'var(--text-primary)', cursor: 'pointer', fontSize: '14px' }}
                  >
                    ✕
                  </button>
                </div>
                <div
                  style={{
                    whiteSpace: 'pre-wrap',
                    lineHeight: 1.5,
                    fontSize: '14px',
                    padding: '12px',
                    borderRadius: '12px',
                    border: '1px solid var(--input-border, rgba(255,255,255,0.14))',
                    background: 'var(--input-bg, rgba(255,255,255,0.06))',
                    color: 'var(--text-primary)',
                  }}
                >
                  {notesByVerse[String(activeVerse)] || ''}
                </div>
                <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end', marginTop: '12px' }}>
                  <button
                    type="button"
                    onClick={() => {
                      setShowNoteViewer(false)
                      openAddNote(activeVerse)
                    }}
                    style={{
                      background: '#D4AF37',
                      border: 'none',
                      color: '#1a1a1a',
                      borderRadius: '14px',
                      padding: '10px 14px',
                      cursor: 'pointer',
                      fontWeight: 900,
                    }}
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowNoteViewer(false)}
                    style={{
                      background: '#D4AF37',
                      border: 'none',
                      color: '#0b1026',
                      borderRadius: '14px',
                      padding: '10px 14px',
                      cursor: 'pointer',
                      fontWeight: 900,
                    }}
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}

      {immersiveMode ? (
        <button className="sanctuary-reader-return sanctuary-reader-select" type="button" onClick={toggleImmersive}>
          <X size={16} aria-hidden="true" />{t('bible.readerExitFocus')}
        </button>
      ) : (
        <div className="sanctuary-reader-dock">
          <div className="sanctuary-reader-dock-inner">
            <button className="sanctuary-reader-select" type="button" aria-label={previousLabel} onClick={goToPreviousChapter} disabled={chapter === 1 || loading}>
              <ChevronLeft size={18} aria-hidden="true" />{t('bible.readerPrevShort')}
            </button>
            <div className="sanctuary-reader-font" role="group" aria-label={t('settings.fontSize')}>
              <button className="sanctuary-reader-select" type="button" aria-label={t('bible.readerSmaller')} onClick={() => changeFontSize(-BIBLE_FONT_STEP)} disabled={fontSize <= BIBLE_FONT_MIN}>
                A−
              </button>
              <button className="sanctuary-reader-select" type="button" aria-label={t('bible.readerLarger')} onClick={() => changeFontSize(BIBLE_FONT_STEP)} disabled={fontSize >= BIBLE_FONT_MAX}>
                A+
              </button>
            </div>
            <button className="sanctuary-reader-select" type="button" aria-label={nextLabel} onClick={goToNextChapter} disabled={chapter === maxChapter || loading}>
              {t('bible.readerNextShort')}<ChevronRight size={18} aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {showBookPicker && (
        <ReaderSheet title={t('bible.selectBook')} theme={readingTheme} closeLabel={t('common.close')} onClose={() => setShowBookPicker(false)}>
          {[
            [t('search.oldTestament'), currentBooks.slice(0, OLD_TESTAMENT_LAST_INDEX + 1), 0],
            [t('search.newTestament'), currentBooks.slice(OLD_TESTAMENT_LAST_INDEX + 1), OLD_TESTAMENT_LAST_INDEX + 1],
          ].map(([label, books, start]) => (
            <section className="sanctuary-reader-picker-section" key={label}>
              <h3>{label}</h3>
              <div className="sanctuary-reader-book-grid">
                {books.map((book, index) => (
                  <button key={book.name} type="button" aria-current={start + index === bookIndex || undefined} onClick={() => handleBookSelect(start + index)}>
                    {bookDisplayName(book)}
                  </button>
                ))}
              </div>
            </section>
          ))}
        </ReaderSheet>
      )}

      {showChapterPicker && (
        <ReaderSheet title={bookName + ' · ' + t('bible.chapterPlain')} theme={readingTheme} closeLabel={t('common.close')} onClose={() => setShowChapterPicker(false)}>
          <div className="sanctuary-reader-chapter-grid">
            {Array.from({ length: maxChapter }, (_, index) => index + 1).map((number) => (
              <button key={number} type="button" aria-current={number === chapter || undefined} onClick={() => handleChapterSelect(number)}>{number}</button>
            ))}
          </div>
        </ReaderSheet>
      )}

      {showTranslationPicker && showEnglishBibleVersions && (
        <ReaderSheet title={t('bible.translation')} theme={readingTheme} closeLabel={t('common.close')} onClose={() => setShowTranslationPicker(false)}>
          <div className="sanctuary-reader-picker-section">
            <h3>{t('bible.readerCanon')}</h3>
            <div className="sanctuary-reader-segments">
              {Object.entries(CANONS).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={bibleCategory === id}
                  onClick={() => {
                    const options = translationOptions.filter((option) => option.denomination === label)
                    if (!options.some((option) => option.id === activeTranslationId) && options.length) {
                      setBookIndex(0)
                      setChapter(1)
                      setActiveTranslationId(options[0].id)
                    }
                  }}
                >
                  {t('bible.readerCanon_' + id, { defaultValue: label })}
                </button>
              ))}
            </div>
          </div>
          <p className="sanctuary-reader-help">{t('bible.publicDomainNote')}</p>
          <div className="sanctuary-reader-choice-list">
            {filteredTranslationOptions.map((option) => (
              <button
                key={option.id}
                type="button"
                aria-pressed={option.id === activeTranslationId}
                onClick={() => { setActiveTranslationId(option.id); setShowTranslationPicker(false) }}
              >
                <strong>{option.label}</strong>
                <small>{option.subtitle}</small>
              </button>
            ))}
          </div>
        </ReaderSheet>
      )}

      {showLanguagePicker && (
        <ReaderSheet title={t('settings.uiLanguage')} theme={readingTheme} closeLabel={t('common.close')} onClose={() => setShowLanguagePicker(false)}>
          <p className="sanctuary-reader-help">{t('settings.uiLanguageNote')}</p>
          <div className="sanctuary-reader-book-grid">
            {SUPPORTED_LANGS.map((code) => (
              <button
                key={code}
                lang={code}
                type="button"
                aria-pressed={code === uiLang}
                onClick={() => {
                  setShowLanguagePicker(false)
                  const willChangeCanon = code !== uiLang && (bibleCategory !== 'protestant' ||
                    (code === 'en' && ['dra', 'cpdv', 'lxxe'].includes(activeTranslationId)))
                  if (willChangeCanon) {
                    setBookIndex(0)
                    setChapter(1)
                  }
                  void i18n.changeLanguage(code)
                }}
              >
                {LANGUAGE_NAMES[code]}
              </button>
            ))}
          </div>
        </ReaderSheet>
      )}

      {showReadingControls && (
        <ReaderSheet title={t('bible.readerSettings')} theme={readingTheme} closeLabel={t('common.close')} onClose={() => setShowReadingControls(false)}>
          <section className="sanctuary-reader-picker-section">
            <h3>{t('settings.themePreference')}</h3>
            <div className="sanctuary-reader-segments">
              {READING_APPEARANCES.map((mode) => (
                <button
                  key={mode}
                  type="button"
                  aria-pressed={mode === appearance}
                  onClick={() => {
                    setAppearance(mode)
                    try { localStorage.setItem(appearanceKey, mode) } catch { /* Keep the current session preference. */ }
                  }}
                >
                  {t('bible.readerAppearance_' + mode)}
                </button>
              ))}
            </div>
          </section>
          <section className="sanctuary-reader-picker-section">
            <h3>{t('settings.fontSize')}</h3>
            <div className="sanctuary-reader-size">
              <button type="button" aria-label={t('bible.readerSmaller')} disabled={fontSize <= BIBLE_FONT_MIN} onClick={() => changeFontSize(-BIBLE_FONT_STEP)}>−</button>
              <output aria-live="polite">{fontSize} px</output>
              <button type="button" aria-label={t('bible.readerLarger')} disabled={fontSize >= BIBLE_FONT_MAX} onClick={() => changeFontSize(BIBLE_FONT_STEP)}>+</button>
            </div>
            <div className="sanctuary-reader-segments">
              {[[BIBLE_FONT_MIN, 'Small'], [BIBLE_FONT_DEFAULT, 'Default'], [BIBLE_FONT_MAX, 'Large']].map(([size, label]) => (
                <button key={size} type="button" aria-pressed={size === fontSize} onClick={() => setFontSize(size)}>
                  {t('bible.readerSize' + label)}
                </button>
              ))}
            </div>
          </section>
          <button className="sanctuary-reader-select" type="button" onClick={() => { setShowReadingControls(false); setImmersiveMode(true) }}>
            <Maximize2 size={17} aria-hidden="true" />{t('bible.readerFocus')}
          </button>
        </ReaderSheet>
      )}

      {showHindiApiBiblePicker ? (
        <BibleTranslationSelector
          isOpen={showHindiBiblePicker}
          onClose={() => setShowHindiBiblePicker(false)}
          currentBibleId={hindiSavedBibleId || cachedHindiCatalogId || ''}
          bibles={hindiBiblePickerList}
          onSelect={(id) => {
            setHindiSavedBibleId(id)
          }}
        />
      ) : null}
    </main>
  )
}
