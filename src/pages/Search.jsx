import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Search as SearchIcon, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import '../styles/sanctuary-search.css'
import BibleReader from '../components/BibleReader'
import { saveToJournal } from '../utils/journal'
import SaveToast from '../components/SaveToast'
import FirstJournalEntryCelebration from '../components/FirstJournalEntryCelebration'
import ShareVerse from '../components/ShareVerse'
import { TOPIC_VERSES } from '../utils/topicVerses'
import BookOverviewCard from '../components/BookOverviewCard'
import { bibleBooks } from '../data/bibleBooks'
import { searchBrowseBooks } from '../data/searchBrowseBooks'
import { useAuth } from '../context/AuthContext'
import { userStorageKey } from '../utils/userStorage'
import { BIBLE_LANG_MAP } from '../utils/bibleTranslation'
import { apiFetch } from '../utils/apiFetch'
import { readApiJson } from '../utils/apiJson'

const quickSuggestionsRow1 = ['faith', 'love', 'peace', 'strength', 'hope']
const quickSuggestionsRow2 = ['fear', 'greed', 'healing', 'forgiveness', 'anger']
const topics = [
  'Faith', 'Hope', 'Love', 'Peace',
  'Strength', 'Forgiveness', 'Prayer', 'Courage',
  'Anxiety', 'Salvation', 'Grace', 'Wisdom',
  'Joy', 'Healing', 'Protection', 'Gratitude',
  'Humility', 'Trust'
]
const FULL_BIBLE_PAGE_SIZE = 20

const BOOK_NAMES = {
  1: 'Genesis',
  2: 'Exodus',
  3: 'Leviticus',
  4: 'Numbers',
  5: 'Deuteronomy',
  6: 'Joshua',
  7: 'Judges',
  8: 'Ruth',
  9: '1 Samuel',
  10: '2 Samuel',
  11: '1 Kings',
  12: '2 Kings',
  13: '1 Chronicles',
  14: '2 Chronicles',
  15: 'Ezra',
  16: 'Nehemiah',
  17: 'Esther',
  18: 'Job',
  19: 'Psalms',
  20: 'Proverbs',
  21: 'Ecclesiastes',
  22: 'Song of Solomon',
  23: 'Isaiah',
  24: 'Jeremiah',
  25: 'Lamentations',
  26: 'Ezekiel',
  27: 'Daniel',
  28: 'Hosea',
  29: 'Joel',
  30: 'Amos',
  31: 'Obadiah',
  32: 'Jonah',
  33: 'Micah',
  34: 'Nahum',
  35: 'Habakkuk',
  36: 'Zephaniah',
  37: 'Haggai',
  38: 'Zechariah',
  39: 'Malachi',
  40: 'Matthew',
  41: 'Mark',
  42: 'Luke',
  43: 'John',
  44: 'Acts',
  45: 'Romans',
  46: '1 Corinthians',
  47: '2 Corinthians',
  48: 'Galatians',
  49: 'Ephesians',
  50: 'Philippians',
  51: 'Colossians',
  52: '1 Thessalonians',
  53: '2 Thessalonians',
  54: '1 Timothy',
  55: '2 Timothy',
  56: 'Titus',
  57: 'Philemon',
  58: 'Hebrews',
  59: 'James',
  60: '1 Peter',
  61: '2 Peter',
  62: '1 John',
  63: '2 John',
  64: '3 John',
  65: 'Jude',
  66: 'Revelation',
}

function isVerseReferenceQuery(query) {
  return /^[1-3]?\s?[A-Za-z][A-Za-z\s]+?\s\d+:\d+(-\d+)?$/i.test(query.trim())
}

const keywordVerses = {
  faith: [
    { ref: 'Hebrews 11:1', text: 'Now faith is the substance of things hoped for, the evidence of things not seen.' },
    { ref: 'Romans 10:17', text: 'So then faith cometh by hearing, and hearing by the word of God.' },
    { ref: 'James 2:17', text: 'Even so faith, if it hath not works, is dead, being alone.' },
    { ref: 'Mark 11:24', text: 'Therefore I say unto you, What things soever ye desire, when ye pray, believe that ye receive them, and ye shall have them.' },
    { ref: '2 Corinthians 5:7', text: '(For we walk by faith, not by sight:)' },
    { ref: 'Ephesians 2:8', text: 'For by grace are ye saved through faith; and that not of yourselves: it is the gift of God:' },
    { ref: 'Galatians 2:20', text: 'I am crucified with Christ: nevertheless I live; yet not I, but Christ liveth in me: and the life which I now live in the flesh I live by the faith of the Son of God, who loved me, and gave himself for me.' },
    { ref: 'Romans 1:17', text: 'For therein is the righteousness of God revealed from faith to faith: as it is written, The just shall live by faith.' },
    { ref: 'Luke 17:5', text: 'And the apostles said unto the Lord, Increase our faith.' },
    { ref: '1 Peter 1:8', text: 'Whom having not seen, ye love; in whom, though now ye see him not, yet believing, ye rejoice with joy unspeakable and full of glory:' },
  ],
  love: [
    { ref: 'John 3:16', text: 'For God so loved the world, that he gave his only begotten Son, that whosoever believeth in him should not perish, but have everlasting life.' },
    { ref: '1 Corinthians 13:4', text: 'Charity suffereth long, and is kind; charity envieth not; charity vaunteth not itself, is not puffed up,' },
    { ref: '1 Corinthians 13:7', text: 'Beareth all things, believeth all things, hopeth all things, endureth all things.' },
    { ref: '1 Corinthians 13:8', text: 'Charity never faileth: but whether there be prophecies, they shall fail; whether there be tongues, they shall cease; whether there be knowledge, it shall vanish away.' },
    { ref: '1 John 4:8', text: 'He that loveth not knoweth not God; for God is love.' },
    { ref: '1 John 4:19', text: 'We love him, because he first loved us.' },
    { ref: 'Romans 8:38', text: 'For I am persuaded, that neither death, nor life, nor angels, nor principalities, nor powers, nor things present, nor things to come,' },
    { ref: 'John 15:12', text: 'This is my commandment, That ye love one another, as I have loved you.' },
    { ref: 'Colossians 3:14', text: 'And above all these things put on charity, which is the bond of perfectness.' },
    { ref: 'Romans 12:10', text: 'Be kindly affectioned one to another with brotherly love; in honour preferring one another;' },
  ],
  peace: [
    { ref: 'Philippians 4:7', text: 'And the peace of God, which passeth all understanding, shall keep your hearts and minds through Christ Jesus.' },
    { ref: 'John 14:27', text: 'Peace I leave with you, my peace I give unto you: not as the world giveth, give I unto you. Let not your heart be troubled, neither let it be afraid.' },
    { ref: 'Isaiah 26:3', text: 'Thou wilt keep him in perfect peace, whose mind is stayed on thee: because he trusteth in thee.' },
    { ref: 'Colossians 3:15', text: 'And let the peace of God rule in your hearts, to the which also ye are called in one body; and be ye thankful.' },
    { ref: 'Romans 15:13', text: 'Now the God of hope fill you with all joy and peace in believing, that ye may abound in hope, through the power of the Holy Ghost.' },
    { ref: 'Psalm 29:11', text: 'The LORD will give strength unto his people; the LORD will bless his people with peace.' },
    { ref: '2 Thessalonians 3:16', text: 'Now the Lord of peace himself give you peace always by all means. The Lord be with you all.' },
    { ref: 'Romans 12:18', text: 'If it be possible, as much as lieth in you, live peaceably with all men.' },
    { ref: 'Matthew 5:9', text: 'Blessed are the peacemakers: for they shall be called the children of God.' },
    { ref: 'Psalm 4:8', text: 'I will both lay me down in peace, and sleep: for thou, LORD, only makest me dwell in safety.' },
  ],
  strength: [
    { ref: 'Philippians 4:13', text: 'I can do all things through Christ which strengtheneth me.' },
    { ref: 'Isaiah 40:31', text: 'But they that wait upon the LORD shall renew their strength; they shall mount up with wings as eagles; they shall run, and not be weary; and they shall walk, and not faint.' },
    { ref: 'Psalm 46:1', text: 'God is our refuge and strength, a very present help in trouble.' },
    { ref: 'Nehemiah 8:10', text: 'Then he said unto them, Go your way, eat the fat, and drink the sweet, and send portions unto them for whom nothing is prepared: for this day is holy unto our Lord: neither be ye sorry; for the joy of the LORD is your strength.' },
    { ref: 'Ephesians 6:10', text: 'Finally, my brethren, be strong in the Lord, and in the power of his might.' },
    { ref: 'Psalm 28:7', text: 'The LORD is my strength and my shield; my heart trusted in him, and I am helped: therefore my heart greatly rejoiceth; and with my song will I praise him.' },
    { ref: 'Isaiah 41:10', text: 'Fear thou not; for I am with thee: be not dismayed; for I am thy God: I will strengthen thee; yea, I will help thee; yea, I will uphold thee with the right hand of my righteousness.' },
    { ref: '2 Corinthians 12:9', text: 'And he said unto me, My grace is sufficient for thee: for my strength is made perfect in weakness. Most gladly therefore will I rather glory in my infirmities, that the power of Christ may rest upon me.' },
    { ref: 'Psalm 73:26', text: 'My flesh and my heart faileth: but God is the strength of my heart, and my portion for ever.' },
    { ref: 'Exodus 15:2', text: 'The LORD is my strength and song, and he is become my salvation: he is my God, and I will prepare him an habitation; my father’s God, and I will exalt him.' },
  ],
  hope: [
    { ref: 'Jeremiah 29:11', text: 'For I know the thoughts that I think toward you, saith the LORD, thoughts of peace, and not of evil, to give you an expected end.' },
    { ref: 'Romans 15:13', text: 'Now the God of hope fill you with all joy and peace in believing, that ye may abound in hope, through the power of the Holy Ghost.' },
    { ref: 'Hebrews 6:19', text: 'Which hope we have as an anchor of the soul, both sure and stedfast, and which entereth into that within the veil;' },
    { ref: 'Psalm 42:11', text: 'Why art thou cast down, O my soul? and why art thou disquieted within me? hope thou in God: for I shall yet praise him, who is the health of my countenance, and my God.' },
    { ref: 'Lamentations 3:24', text: 'The LORD is my portion, saith my soul; therefore will I hope in him.' },
    { ref: 'Romans 5:5', text: 'And hope maketh not ashamed; because the love of God is shed abroad in our hearts by the Holy Ghost which is given unto us.' },
    { ref: 'Psalm 62:5', text: 'My soul, wait thou only upon God; for my expectation is from him.' },
    { ref: '1 Peter 1:3', text: 'Blessed be the God and Father of our Lord Jesus Christ, which according to his abundant mercy hath begotten us again unto a lively hope by the resurrection of Jesus Christ from the dead,' },
    { ref: 'Isaiah 40:31', text: 'But they that wait upon the LORD shall renew their strength; they shall mount up with wings as eagles; they shall run, and not be weary; and they shall walk, and not faint.' },
    { ref: 'Psalm 39:7', text: 'And now, Lord, what wait I for? my hope is in thee.' },
  ],
  fear: [
    { ref: 'Isaiah 41:10', text: 'Fear thou not; for I am with thee: be not dismayed; for I am thy God: I will strengthen thee; yea, I will help thee; yea, I will uphold thee with the right hand of my righteousness.' },
    { ref: '2 Timothy 1:7', text: 'For God hath not given us the spirit of fear; but of power, and of love, and of a sound mind.' },
    { ref: 'Psalm 23:4', text: 'Yea, though I walk through the valley of the shadow of death, I will fear no evil: for thou art with me; thy rod and thy staff they comfort me.' },
    { ref: 'Psalm 27:1', text: 'The LORD is my light and my salvation; whom shall I fear? the LORD is the strength of my life; of whom shall I be afraid?' },
    { ref: 'Joshua 1:9', text: 'Have not I commanded thee? Be strong and of a good courage; be not afraid, neither be thou dismayed: for the LORD thy God is with thee whithersoever thou goest.' },
    { ref: 'Isaiah 43:1', text: 'But now thus saith the LORD that created thee, O Jacob, and he that formed thee, O Israel, Fear not: for I have redeemed thee, I have called thee by thy name; thou art mine.' },
    { ref: 'Psalm 34:4', text: 'I sought the LORD, and he heard me, and delivered me from all my fears.' },
    { ref: '1 John 4:18', text: 'There is no fear in love; but perfect love casteth out fear: because fear hath torment. He that feareth is not made perfect in love.' },
    { ref: 'Deuteronomy 31:6', text: 'Be strong and of a good courage, fear not, nor be afraid of them: for the LORD thy God, he it is that doth go with thee; he will not fail thee, nor forsake thee.' },
    { ref: 'Psalm 56:3', text: 'What time I am afraid, I will trust in thee.' },
  ],
  greed: [
    { ref: '1 Timothy 6:10', text: 'For the love of money is the root of all evil: which while some coveted after, they have erred from the faith, and pierced themselves through with many sorrows.' },
    { ref: 'Luke 12:15', text: 'And he said unto them, Take heed, and beware of covetousness: for a man’s life consisteth not in the abundance of the things which he possesseth.' },
    { ref: 'Proverbs 28:25', text: 'He that is of a proud heart stirreth up strife: but he that putteth his trust in the LORD shall be made fat.' },
    { ref: 'Hebrews 13:5', text: 'Let your conversation be without covetousness; and be content with such things as ye have: for he hath said, I will never leave thee, nor forsake thee.' },
    { ref: 'Ecclesiastes 5:10', text: 'He that loveth silver shall not be satisfied with silver; nor he that loveth abundance with increase: this is also vanity.' },
    { ref: 'Colossians 3:5', text: 'Mortify therefore your members which are upon the earth; fornication, uncleanness, inordinate affection, evil concupiscence, and covetousness, which is idolatry:' },
    { ref: 'Proverbs 15:27', text: 'He that is greedy of gain troubleth his own house; but he that hateth gifts shall live.' },
    { ref: 'Luke 16:13', text: 'No servant can serve two masters: for either he will hate the one, and love the other; or else he will hold to the one, and despise the other. Ye cannot serve God and mammon.' },
    { ref: 'Mark 8:36', text: 'For what shall it profit a man, if he shall gain the whole world, and lose his own soul?' },
    { ref: 'Proverbs 11:24', text: 'There is that scattereth, and yet increaseth; and there is that withholdeth more than is meet, but it tendeth to poverty.' },
  ],
  healing: [
    { ref: 'Jeremiah 17:14', text: 'Heal me, O LORD, and I shall be healed; save me, and I shall be saved: for thou art my praise.' },
    { ref: 'James 5:15', text: 'And the prayer of faith shall save the sick, and the Lord shall raise him up; and if he have committed sins, they shall be forgiven him.' },
    { ref: 'Isaiah 53:5', text: 'But he was wounded for our transgressions, he was bruised for our iniquities: the chastisement of our peace was upon him; and with his stripes we are healed.' },
    { ref: 'Psalm 103:2-3', text: 'Bless the LORD, O my soul, and forget not all his benefits: Who forgiveth all thine iniquities; who healeth all thy diseases;' },
    { ref: 'Exodus 15:26', text: 'And said, If thou wilt diligently hearken to the voice of the LORD thy God, and wilt do that which is right in his sight, and wilt give ear to his commandments, and keep all his statutes, I will put none of these diseases upon thee, which I have brought upon the Egyptians: for I am the LORD that healeth thee.' },
    { ref: 'Psalm 147:3', text: 'He healeth the broken in heart, and bindeth up their wounds.' },
    { ref: '3 John 1:2', text: 'Beloved, I wish above all things that thou mayest prosper and be in health, even as thy soul prospereth.' },
    { ref: 'Matthew 8:17', text: 'That it might be fulfilled which was spoken by Esaias the prophet, saying, Himself took our infirmities, and bare our sicknesses.' },
    { ref: 'Mark 5:34', text: 'And he said unto her, Daughter, thy faith hath made thee whole; go in peace, and be whole of thy plague.' },
    { ref: 'Psalm 30:2', text: 'O LORD my God, I cried unto thee, and thou hast healed me.' },
  ],
  forgiveness: [
    { ref: 'Colossians 3:13', text: 'Forbearing one another, and forgiving one another, if any man have a quarrel against any: even as Christ forgave you, so also do ye.' },
    { ref: 'Matthew 6:14', text: 'For if ye forgive men their trespasses, your heavenly Father will also forgive you:' },
    { ref: 'Ephesians 4:32', text: 'And be ye kind one to another, tenderhearted, forgiving one another, even as God for Christ’s sake hath forgiven you.' },
    { ref: '1 John 1:9', text: 'If we confess our sins, he is faithful and just to forgive us our sins, and to cleanse us from all unrighteousness.' },
    { ref: 'Psalm 103:12', text: 'As far as the east is from the west, so far hath he removed our transgressions from us.' },
    { ref: 'Micah 7:18', text: 'Who is a God like unto thee, that pardoneth iniquity, and passeth by the transgression of the remnant of his heritage? he retaineth not his anger for ever, because he delighteth in mercy.' },
    { ref: 'Luke 6:37', text: 'Judge not, and ye shall not be judged: condemn not, and ye shall not be condemned: forgive, and ye shall be forgiven:' },
    { ref: 'Mark 11:25', text: 'And when ye stand praying, forgive, if ye have ought against any: that your Father also which is in heaven may forgive you your trespasses.' },
    { ref: 'Isaiah 1:18', text: 'Come now, and let us reason together, saith the LORD: though your sins be as scarlet, they shall be as white as snow; though they be red like crimson, they shall be as wool.' },
    { ref: 'Psalm 86:5', text: 'For thou, Lord, art good, and ready to forgive; and plenteous in mercy unto all them that call upon thee.' },
  ],
  anger: [
    { ref: 'Ephesians 4:26', text: 'Be ye angry, and sin not: let not the sun go down upon your wrath:' },
    { ref: 'Proverbs 15:1', text: 'A soft answer turneth away wrath: but grievous words stir up anger.' },
    { ref: 'James 1:19', text: 'Wherefore, my beloved brethren, let every man be swift to hear, slow to speak, slow to wrath:' },
    { ref: 'Proverbs 16:32', text: 'He that is slow to anger is better than the mighty; and he that ruleth his spirit than he that taketh a city.' },
    { ref: 'Ecclesiastes 7:9', text: 'Be not hasty in thy spirit to be angry: for anger resteth in the bosom of fools.' },
    { ref: 'Psalm 37:8', text: 'Cease from anger, and forsake wrath: fret not thyself in any wise to do evil.' },
    { ref: 'Colossians 3:8', text: 'But now ye also put off all these; anger, wrath, malice, blasphemy, filthy communication out of your mouth.' },
    { ref: 'Proverbs 14:29', text: 'He that is slow to wrath is of great understanding: but he that is hasty of spirit exalteth folly.' },
    { ref: 'Romans 12:19', text: 'Dearly beloved, avenge not yourselves, but rather give place unto wrath: for it is written, Vengeance is mine; I will repay, saith the Lord.' },
    { ref: 'Proverbs 29:11', text: 'A fool uttereth all his mind: but a wise man keepeth it in till afterwards.' },
  ],
}

function mapBibleApiToResults(data) {
  if (Array.isArray(data?.verses) && data.verses.length > 0) {
    return (data.verses || []).map((verse) => ({
      id: `${verse.book_name}-${verse.chapter}-${verse.verse}`,
      reference: `${verse.book_name} ${verse.chapter}:${verse.verse}`,
      text: verse.text?.trim() ?? '',
    }))
  }

  if (data?.reference && data?.text) {
    return [{ id: data.reference, reference: data.reference, text: data.text.trim() }]
  }

  return []
}

async function fetchLocalScripture(query) {
  const response = await apiFetch(`/api/scripture-search?q=${encodeURIComponent(query.trim())}`)
  if (!response.ok) throw new Error('local')
  const data = await readApiJson(response)
  if (!Array.isArray(data.results) || data.results.length === 0) throw new Error('empty')
  return data.results.map((verse) => ({
    id: verse.id || verse.osis || verse.reference,
    reference: verse.reference,
    text: verse.text,
    osis: verse.osis,
  }))
}

async function fetchKeywordSearch(query, uiLang = 'en', t) {
  const encoded = encodeURIComponent(query.trim())
  const translation = BIBLE_LANG_MAP[uiLang] || 'WEB'
  const url = `https://bolls.life/v2/find/${translation}?search=${encoded}&match_case=false&match_whole=false&limit=20&page=1`
  const res = await fetch(url)
  if (!res.ok) throw new Error(t('search.unableToSearch'))
  const data = await res.json()

  // API returns { exact_matches, total, results: [...] }
  const verses = data.results || data
  if (!Array.isArray(verses) || verses.length === 0) {
    throw new Error(t('search.noVersesFoundSearch'))
  }

  return verses.slice(0, 20).map((v) => ({
    reference: `${t(`bible.books.${bibleBooks[Math.max(0, Number(v.book) - 1)]?.apiName}`, { defaultValue: BOOK_NAMES[v.book] || String(v.book) })} ${v.chapter}:${v.verse}`,
    text: (v.text || '').replace(/[ⓐ-ⓩ]/gu, '').replace(/<[^>]*>/g, '').replace(/\s{2,}/g, ' ').trim(),
  }))
}

function Search({ onOpenWorship }) {
  const [params] = useSearchParams()
  const { user } = useAuth()
  const { t, i18n } = useTranslation()
  const uiLang = (i18n.resolvedLanguage || i18n.language || 'en').toLowerCase().split(/[-_]/)[0]
  const [searchMode, setSearchMode] = useState('keyword')
  const [searchTerm, setSearchTerm] = useState(() => params.get('q') || '')
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine))
  const [selectedTopic, setSelectedTopic] = useState('')
  const [testament, setTestament] = useState('new')
  const [results, setResults] = useState([])
  const [isLoading, setIsLoading] = useState(false)
  const [keywordHint, setKeywordHint] = useState('')
  const [selectedBook, setSelectedBook] = useState(null)
  const [selectedChapter, setSelectedChapter] = useState(1)
  const [showFullBibleResults, setShowFullBibleResults] = useState(false)
  const [fullBibleResults, setFullBibleResults] = useState([])
  const [isFullBibleLoading, setIsFullBibleLoading] = useState(false)
  const [fullBibleError, setFullBibleError] = useState('')
  const [fullBiblePage, setFullBiblePage] = useState(1)
  const [toastTrigger, setToastTrigger] = useState(0)
  const [showFirstJournalCelebration, setShowFirstJournalCelebration] = useState(false)
  const [shareVerse, setShareVerse] = useState(null)
  const [overviewBook, setOverviewBook] = useState(null)

  useEffect(() => {
    const goOnline = () => setOnline(true)
    const goOffline = () => setOnline(false)
    window.addEventListener('online', goOnline)
    window.addEventListener('offline', goOffline)
    return () => {
      window.removeEventListener('online', goOnline)
      window.removeEventListener('offline', goOffline)
    }
  }, [])

  const visibleBooks = testament === 'new' ? searchBrowseBooks.new : searchBrowseBooks.old
  const trimmedSearch = searchTerm.trim()
  const isVerseReference = isVerseReferenceQuery(trimmedSearch)
  const keyword = trimmedSearch.toLowerCase()
  const curatedResults = keywordVerses[keyword] ?? []

  useEffect(() => {
    if (searchMode === 'topic') return
    if (!trimmedSearch) {
      setResults([])
      setKeywordHint('')
      setShowFullBibleResults(false)
      setFullBibleResults([])
      setFullBibleError('')
      setFullBiblePage(1)
      setIsLoading(false)
      return
    }

    if (!isVerseReference) {
      setResults([])
      setIsLoading(false)
      setKeywordHint(curatedResults.length > 0 ? '' : t('search.noCuratedTopic'))
      setShowFullBibleResults(false)
      setFullBibleResults([])
      setFullBibleError('')
      setFullBiblePage(1)
      return
    }

    setIsLoading(true)
    setKeywordHint('')
    const controller = new AbortController()
    const timeoutId = setTimeout(async () => {
      try {
        const local = await fetchLocalScripture(trimmedSearch).catch(() => null)
        if (local) {
          setResults(local)
          setKeywordHint('')
          return
        }
        const response = await fetch(`https://bible-api.com/${encodeURIComponent(trimmedSearch)}?translation=web`, { signal: controller.signal })
        const data = await response.json()
        if (!response.ok || data.error) {
          setResults([])
          setKeywordHint(t('search.noVersesFound'))
          return
        }
        setResults(mapBibleApiToResults(data))
      } catch {
        if (!controller.signal.aborted) {
          setResults([])
          setKeywordHint(typeof navigator !== 'undefined' && !navigator.onLine ? t('search.offline') : t('search.unableToSearch'))
        }
      } finally {
        if (!controller.signal.aborted) setIsLoading(false)
      }
    }, 450)

    return () => {
      controller.abort()
      clearTimeout(timeoutId)
    }
  }, [trimmedSearch, isVerseReference, curatedResults.length, searchMode, t])

  const handleSaveToJournal = async (result) => {
    const saved = await saveToJournal({
      verse: result.text,
      reference: result.reference,
      tags: ['Search Result'],
    })
    if (saved?.isFirstJournalEntry) setShowFirstJournalCelebration(true)
    setToastTrigger((t) => t + 1)
  }

  const handleSearchFullBible = async () => {
    if (!trimmedSearch || isVerseReference) return
    setShowFullBibleResults(true)
    setIsFullBibleLoading(true)
    setFullBibleError('')
    setFullBiblePage(1)
    try {
      const local = await fetchLocalScripture(trimmedSearch).catch(() => null)
      const parsedResults = local || await fetchKeywordSearch(trimmedSearch, uiLang, t)
      setFullBibleResults(parsedResults)
    } catch (error) {
      setFullBibleResults([])
      setFullBibleError(
        typeof navigator !== 'undefined' && !navigator.onLine
          ? t('search.offline')
          : (error instanceof Error ? error.message : t('search.unableToSearch')),
      )
    } finally {
      setIsFullBibleLoading(false)
    }
  }

  const totalFullBiblePages = Math.max(1, Math.ceil(fullBibleResults.length / FULL_BIBLE_PAGE_SIZE))
  const startIndex = (fullBiblePage - 1) * FULL_BIBLE_PAGE_SIZE
  const pagedFullBibleResults = fullBibleResults.slice(startIndex, startIndex + FULL_BIBLE_PAGE_SIZE)

  const handleBookTap = (book) => {
    const seen = JSON.parse(localStorage.getItem(userStorageKey(user?.id, 'book-overviews-seen')) || '[]')
    const info = bibleBooks.find((b) => b.name === book.name)
    if (seen.includes(book.name) || !info) {
      setSelectedBook(book)
      setSelectedChapter(1)
      return
    }
    setOverviewBook({ ...book, info })
  }

  const markOverviewSeen = (bookName) => {
    const sk = userStorageKey(user?.id, 'book-overviews-seen')
    const seen = JSON.parse(localStorage.getItem(sk) || '[]')
    if (!seen.includes(bookName)) {
      localStorage.setItem(sk, JSON.stringify([...seen, bookName]))
    }
  }

  const highlightKeyword = (text, kw) => {
    if (!kw || kw.length < 2) return text
    const regex = new RegExp(`(${kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi')
    const parts = text.split(regex)
    return parts.map((part, i) =>
      regex.test(part)
        ? <mark key={i}>{part}</mark>
        : part
    )
  }

  const verseActions = (reference, text) => (
    <>
      <button type="button" onClick={() => handleSaveToJournal({ reference, text })}>{t('search.saveToJournal')}</button>
      <button type="button" onClick={() => setShareVerse({ text, reference })}>{t('search.shareAsImage')}</button>
    </>
  )

  return (
    <>
      {selectedBook ? (
        <BibleReader
          open
          onClose={() => {
            setSelectedBook(null)
            setSelectedChapter(1)
          }}
          bookDisplayName={selectedBook.name}
          apiBookName={selectedBook.apiName}
          chapterNumber={selectedChapter}
          onChapterChange={setSelectedChapter}
          totalChapters={selectedBook.chapters}
          journalTags={['Search Result']}
          showChapterPicker
          onOpenWorship={onOpenWorship}
        />
      ) : (
        <div className="content-scroll sanctuary-search">
          <div className="sanctuary-search-wrap">
            <header>
              <p className="sanctuary-search-kicker">{t('search.byKeyword')}</p>
              <h1>{t('search.title')}</h1>
              <p className="sanctuary-search-lede">{t('search.subtitle')}</p>
            </header>

            {!online ? <p className="sanctuary-search-status" role="status">{t('search.offline')}</p> : null}

            <div className="sanctuary-search-modes" role="tablist" aria-label={t('search.title')}>
              <button type="button" role="tab" aria-selected={searchMode === 'keyword'} aria-pressed={searchMode === 'keyword'} onClick={() => setSearchMode('keyword')}>
                {t('search.byKeyword')}
              </button>
              <button type="button" role="tab" aria-selected={searchMode === 'topic'} aria-pressed={searchMode === 'topic'} onClick={() => setSearchMode('topic')}>
                {t('search.byTopic')}
              </button>
            </div>

            {searchMode === 'keyword' ? (
              <label className="sanctuary-search-field" htmlFor="scripture-search">
                <SearchIcon size={18} aria-hidden="true" />
                <input
                  id="scripture-search"
                  type="search"
                  value={searchTerm}
                  onChange={(event) => setSearchTerm(event.target.value)}
                  placeholder={t('search.placeholder')}
                />
                {searchTerm ? (
                  <button type="button" className="sanctuary-search-clear" onClick={() => setSearchTerm('')} aria-label={t('common.clear', { defaultValue: 'Clear' })}>
                    <X size={16} aria-hidden="true" />
                  </button>
                ) : null}
              </label>
            ) : null}

            <div className="sanctuary-search-panel">
              {searchMode === 'keyword' ? (
                <div className="sanctuary-search-chips">
                  {[...quickSuggestionsRow1, ...quickSuggestionsRow2].map((suggestion) => (
                    <button
                      key={suggestion}
                      type="button"
                      aria-pressed={searchTerm.toLowerCase() === suggestion}
                      onClick={() => setSearchTerm(suggestion)}
                    >
                      {t(`search.topics.${suggestion}`)}
                    </button>
                  ))}
                </div>
              ) : (
                <div className="sanctuary-search-topics">
                  {topics.map((topic) => (
                    <button
                      key={topic}
                      type="button"
                      className="sanctuary-search-topic"
                      aria-pressed={selectedTopic === topic}
                      onClick={() => setSelectedTopic(topic)}
                    >
                      {topic}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {searchMode === 'topic' ? (
              <section className="sanctuary-search-wrap" aria-live="polite">
                <p className="sanctuary-search-label">{t('search.results')}</p>
                {selectedTopic ? (
                  <>
                    <p className="sanctuary-search-label">{t('search.curatedVerses', { keyword: selectedTopic })}</p>
                    {(TOPIC_VERSES[selectedTopic.toLowerCase()] || []).map((result) => (
                      <article key={result.ref} className="sanctuary-search-card">
                        <p className="sanctuary-search-ref">{result.ref}</p>
                        <p className="sanctuary-search-verse">{result.text}</p>
                        <div className="sanctuary-search-actions">{verseActions(result.ref, result.text)}</div>
                      </article>
                    ))}
                  </>
                ) : (
                  <div className="sanctuary-search-status">
                    <p>{t('search.pickTopic')}</p>
                  </div>
                )}
              </section>
            ) : trimmedSearch ? (
              <section className="sanctuary-search-wrap" aria-live="polite">
                <p className="sanctuary-search-label">{t('search.resultsFor', { query: trimmedSearch })}</p>
                {isLoading ? <p className="sanctuary-search-status" role="status">{t('search.searching')}</p> : null}
                {!isLoading && keywordHint ? <p className="sanctuary-search-status" role="status">{keywordHint}</p> : null}

                {isVerseReference && results.map((result) => (
                  <article key={result.id} className="sanctuary-search-card">
                    <p className="sanctuary-search-ref">{result.reference}</p>
                    <p className="sanctuary-search-verse">{highlightKeyword(result.text, trimmedSearch)}</p>
                    <div className="sanctuary-search-actions">{verseActions(result.reference, result.text)}</div>
                  </article>
                ))}

                {!isVerseReference ? (
                  <>
                    {curatedResults.length > 0 ? (
                      <>
                        <p className="sanctuary-search-label">{t('search.curatedVerses', { keyword })}</p>
                        {curatedResults.map((result) => (
                          <article key={result.ref} className="sanctuary-search-card">
                            <p className="sanctuary-search-ref">{result.ref}</p>
                            <p className="sanctuary-search-verse">{highlightKeyword(result.text, keyword)}</p>
                            <div className="sanctuary-search-actions">{verseActions(result.ref, result.text)}</div>
                          </article>
                        ))}
                      </>
                    ) : null}
                    <button type="button" className="sanctuary-search-primary" onClick={handleSearchFullBible}>
                      {t('search.searchFullBible')}
                    </button>
                  </>
                ) : null}

                {!isVerseReference && showFullBibleResults ? (
                  <>
                    <p className="sanctuary-search-label">{t('search.moreFromFullBible')}</p>
                    {isFullBibleLoading ? (
                      <p className="sanctuary-search-status" role="status">{t('search.searchingFullBible')}</p>
                    ) : fullBibleResults.length > 0 ? (
                      pagedFullBibleResults.map((result, index) => (
                        <article key={`${result.reference}-${index}`} className="sanctuary-search-card">
                          <p className="sanctuary-search-ref">{result.reference}</p>
                          <p className="sanctuary-search-verse">{highlightKeyword(result.text, keyword)}</p>
                          <div className="sanctuary-search-actions">{verseActions(result.reference, result.text)}</div>
                        </article>
                      ))
                    ) : (
                      <div className="sanctuary-search-status">
                        <p className="sanctuary-search-ref">{t('search.emptyHeading')}</p>
                        <p>{fullBibleError || t('search.noVersesFoundSearch')}</p>
                      </div>
                    )}
                    {fullBibleResults.length > FULL_BIBLE_PAGE_SIZE ? (
                      <div className="sanctuary-search-page">
                        <button type="button" onClick={() => setFullBiblePage((prev) => Math.max(1, prev - 1))} disabled={fullBiblePage === 1}>{t('common.back')}</button>
                        <p>{fullBiblePage}/{totalFullBiblePages}</p>
                        <button type="button" onClick={() => setFullBiblePage((prev) => Math.min(totalFullBiblePages, prev + 1))} disabled={fullBiblePage === totalFullBiblePages}>{t('common.next')}</button>
                      </div>
                    ) : null}
                  </>
                ) : null}

                {isVerseReference && results.length === 0 && !keywordHint && !isLoading ? (
                  <div className="sanctuary-search-status">
                    <p className="sanctuary-search-ref">{t('search.emptyHeading')}</p>
                    <p>{t('search.noVersesFoundSearch')}</p>
                  </div>
                ) : null}
              </section>
            ) : (
              <>
                <section className="sanctuary-search-ai">
                  <p className="sanctuary-search-kicker">{t('search.askAI')}</p>
                  <p>{t('search.aiSubtitle')}</p>
                  <Link to="/ai-companion">{t('search.openAI')}</Link>
                </section>
                <section>
                  <p className="sanctuary-search-label">{t('search.browseByBook')}</p>
                  <div className="sanctuary-search-modes">
                    <button type="button" aria-pressed={testament === 'old'} onClick={() => setTestament('old')}>{t('search.oldTestament')}</button>
                    <button type="button" aria-pressed={testament === 'new'} onClick={() => setTestament('new')}>{t('search.newTestament')}</button>
                  </div>
                  <div className="sanctuary-search-books">
                    {visibleBooks.map((book) => (
                      <article key={book.name} className="sanctuary-search-book">
                        <button type="button" onClick={() => handleBookTap(book)}>
                          <strong>{t(`bible.books.${book.apiName}`)}</strong>
                          <span>{book.chapters} {t('search.chapters')}</span>
                        </button>
                      </article>
                    ))}
                  </div>
                </section>
              </>
            )}
          </div>
        </div>
      )}
      <SaveToast trigger={toastTrigger} />
      <FirstJournalEntryCelebration
        open={showFirstJournalCelebration}
        onClose={() => setShowFirstJournalCelebration(false)}
      />
      {shareVerse ? <ShareVerse text={shareVerse.text} reference={shareVerse.reference} onClose={() => setShareVerse(null)} /> : null}
      <BookOverviewCard
        book={overviewBook?.info}
        onClose={() => setOverviewBook(null)}
        onStart={() => {
          if (!overviewBook) return
          markOverviewSeen(overviewBook.name)
          setSelectedBook({ name: overviewBook.name, apiName: overviewBook.apiName, chapters: overviewBook.chapters })
          setSelectedChapter(1)
          setOverviewBook(null)
        }}
      />
    </>
  )
}

export default Search
