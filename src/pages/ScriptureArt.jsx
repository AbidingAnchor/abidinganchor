import { useEffect, useMemo, useRef, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { userStorageKey } from '../utils/userStorage'
import '../styles/sanctuary-tools.css'

const popularVerses = [
  { ref: 'John 3:16', text: 'For God so loved the world, that he gave his only begotten Son, that whosoever believeth in him should not perish, but have everlasting life.' },
  { ref: 'Philippians 4:13', text: 'I can do all things through Christ which strengtheneth me.' },
  { ref: 'Romans 8:28', text: 'And we know that all things work together for good to them that love God, to them who are the called according to his purpose.' },
  { ref: 'Psalm 23:1', text: 'The LORD is my shepherd; I shall not want.' },
  { ref: 'Proverbs 3:5-6', text: 'Trust in the LORD with all thine heart; and lean not unto thine own understanding. In all thy ways acknowledge him, and he shall direct thy paths.' },
  { ref: 'Isaiah 41:10', text: 'Fear thou not; for I am with thee: be not dismayed; for I am thy God: I will strengthen thee; yea, I will help thee; yea, I will uphold thee with the right hand of my righteousness.' },
  { ref: 'Jeremiah 29:11', text: 'For I know the thoughts that I think toward you, saith the LORD, thoughts of peace, and not of evil, to give you an expected end.' },
  { ref: 'Psalm 46:1', text: 'God is our refuge and strength, a very present help in trouble.' },
  { ref: 'Matthew 11:28', text: 'Come unto me, all ye that labour and are heavy laden, and I will give you rest.' },
  { ref: '2 Timothy 1:7', text: 'For God hath not given us the spirit of fear; but of power, and of love, and of a sound mind.' },
  { ref: 'Hebrews 11:1', text: 'Now faith is the substance of things hoped for, the evidence of things not seen.' },
  { ref: 'Psalm 121:1-2', text: 'I will lift up mine eyes unto the hills, from whence cometh my help. My help cometh from the LORD, which made heaven and earth.' },
  { ref: 'Romans 12:2', text: 'And be not conformed to this world: but be ye transformed by the renewing of your mind, that ye may prove what is that good, and acceptable, and perfect, will of God.' },
  { ref: 'Galatians 5:22-23', text: 'But the fruit of the Spirit is love, joy, peace, longsuffering, gentleness, goodness, faith, Meekness, temperance: against such there is no law.' },
  { ref: 'Ephesians 2:8-9', text: 'For by grace are ye saved through faith; and that not of yourselves: it is the gift of God: Not of works, lest any man should boast.' },
  { ref: 'John 14:27', text: 'Peace I leave with you, my peace I give unto you: not as the world giveth, give I unto you. Let not your heart be troubled, neither let it be afraid.' },
  { ref: 'Psalm 34:8', text: 'O taste and see that the LORD is good: blessed is the man that trusteth in him.' },
  { ref: 'Psalm 119:105', text: 'Thy word is a lamp unto my feet, and a light unto my path.' },
  { ref: 'Joshua 1:9', text: 'Have not I commanded thee? Be strong and of a good courage; be not afraid, neither be thou dismayed: for the LORD thy God is with thee whithersoever thou goest.' },
  { ref: 'Isaiah 40:31', text: 'But they that wait upon the LORD shall renew their strength; they shall mount up with wings as eagles; they shall run, and not be weary; and they shall walk, and not faint.' },
  { ref: '1 Corinthians 13:13', text: 'And now abideth faith, hope, charity, these three; but the greatest of these is charity.' },
  { ref: 'Romans 15:13', text: 'Now the God of hope fill you with all joy and peace in believing, that ye may abound in hope, through the power of the Holy Ghost.' },
  { ref: 'Matthew 6:33', text: 'But seek ye first the kingdom of God, and his righteousness; and all these things shall be added unto you.' },
  { ref: 'James 1:5', text: 'If any of you lack wisdom, let him ask of God, that giveth to all men liberally, and upbraideth not; and it shall be given him.' },
  { ref: 'Psalm 37:4', text: 'Delight thyself also in the LORD; and he shall give thee the desires of thine heart.' },
  { ref: 'Micah 6:8', text: 'He hath shewed thee, O man, what is good; and what doth the LORD require of thee, but to do justly, and to love mercy, and to walk humbly with thy God?' },
  { ref: 'Lamentations 3:22-23', text: 'It is of the LORD’s mercies that we are not consumed, because his compassions fail not. They are new every morning: great is thy faithfulness.' },
  { ref: 'Deuteronomy 31:6', text: 'Be strong and of a good courage, fear not, nor be afraid of them: for the LORD thy God, he it is that doth go with thee; he will not fail thee, nor forsake thee.' },
  { ref: 'John 8:12', text: 'Then spake Jesus again unto them, saying, I am the light of the world: he that followeth me shall not walk in darkness, but shall have the light of life.' },
  { ref: '1 Peter 5:7', text: 'Casting all your care upon him; for he careth for you.' },
]

const themes = {
  'Night Sky': ['#0d1f4e', '#24113a'],
  'Golden Dawn': ['#5b3c00', '#a56600'],
  'Ocean Deep': ['#0a3a45', '#0d1f4e'],
  Forest: ['#0d2e1d', '#1f6f45'],
  Sunset: ['#8a3d05', '#3c1d57'],
  'Pure Dark': ['#0a0a0d', '#0a0a0d'],
}

const textColors = ['#FFFFFF', '#D4A843', '#f6efd9']

function readGallery(storageKey) {
  try {
    return JSON.parse(localStorage.getItem(storageKey) || '[]')
  } catch {
    return []
  }
}

export default function ScriptureArt() {
  const { user } = useAuth()
  const galleryKey = useMemo(() => userStorageKey(user?.id, 'art-gallery'), [user?.id])
  const canvasRef = useRef(null)
  const [verse, setVerse] = useState('Peace I leave with you; my peace I give you.')
  const [reference, setReference] = useState('John 14:27')
  const [theme, setTheme] = useState('Night Sky')
  const [fontStyle, setFontStyle] = useState('Serif')
  const [textColor, setTextColor] = useState('#FFFFFF')
  const [showCross, setShowCross] = useState(true)
  const [showPicker, setShowPicker] = useState(false)
  const [gallery, setGallery] = useState([])

  useEffect(() => {
    setGallery(readGallery(galleryKey))
  }, [galleryKey])

  const fontFamily = useMemo(() => {
    if (fontStyle === 'Sans-serif') return 'Inter, system-ui, sans-serif'
    if (fontStyle === 'Elegant Script') return '"Lora", serif'
    return '"Lora", serif'
  }, [fontStyle])

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas.getContext('2d')
    const [start, end] = themes[theme]
    const gradient = ctx.createLinearGradient(0, 0, canvas.width, canvas.height)
    gradient.addColorStop(0, start)
    gradient.addColorStop(1, end)
    ctx.fillStyle = gradient
    ctx.fillRect(0, 0, canvas.width, canvas.height)

    if (showCross) {
      ctx.globalAlpha = 0.1
      ctx.fillStyle = '#D4A843'
      ctx.fillRect(canvas.width / 2 - 14, 180, 28, 220)
      ctx.fillRect(canvas.width / 2 - 85, 250, 170, 26)
      ctx.globalAlpha = 1
    }

    ctx.strokeStyle = 'rgba(212,168,67,0.35)'
    ctx.lineWidth = 4
    ctx.strokeRect(40, 40, canvas.width - 80, canvas.height - 80)

    const words = verse.trim().split(/\s+/)
    const lines = []
    let line = ''
    ctx.font = `56px ${fontFamily}`
    for (const w of words) {
      const test = line ? `${line} ${w}` : w
      if (ctx.measureText(test).width > canvas.width - 180) {
        lines.push(line)
        line = w
      } else {
        line = test
      }
    }
    if (line) lines.push(line)

    ctx.fillStyle = textColor
    ctx.textAlign = 'center'
    ctx.font = `56px ${fontFamily}`
    const top = 360
    lines.forEach((ln, i) => ctx.fillText(ln, canvas.width / 2, top + i * 74))

    ctx.font = `700 42px ${fontFamily}`
    ctx.fillStyle = '#D4A843'
    ctx.fillText(reference || 'Scripture', canvas.width / 2, top + lines.length * 74 + 54)
  }, [fontFamily, reference, showCross, textColor, theme, verse])

  const download = () => {
    const link = document.createElement('a')
    link.href = canvasRef.current.toDataURL('image/png')
    link.download = 'abidinganchor-verse.png'
    link.click()
  }

  const copyImage = async () => {
    const blob = await new Promise((resolve) => canvasRef.current.toBlob(resolve, 'image/png'))
    if (!blob || !navigator.clipboard?.write) return
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
  }

  const saveGallery = () => {
    const item = {
      id: Date.now(),
      image: canvasRef.current.toDataURL('image/png'),
      reference: reference || 'Scripture',
    }
    const next = [item, ...gallery].slice(0, 12)
    setGallery(next)
    localStorage.setItem(galleryKey, JSON.stringify(next))
  }

  return (
    <div className="content-scroll sanctuary-tool">
      <header>
        <p className="sanctuary-tool-kicker">Create</p>
        <h1>Scripture Art</h1>
        <p className="sanctuary-tool-lede">Set a verse in a frame you can keep or share.</p>
      </header>

      <section className="mt-4 sanctuary-tool-card rounded-2xl p-4 text-white">
        <textarea value={verse} onChange={(e) => setVerse(e.target.value)} rows={4} className="w-full sanctuary-tool-input rounded-xl p-3 text-sm text-white" />
        <input value={reference} onChange={(e) => setReference(e.target.value)} className="mt-2 w-full sanctuary-tool-input rounded-xl p-3 text-sm text-white" placeholder="John 3:16" />
        <button type="button" onClick={() => setShowPicker(true)} className="mt-2 rounded-lg border border-[#D4A843] px-3 py-2 text-sm text-[#D4A843]">Pick a verse</button>
      </section>

      <section className="mt-4 sanctuary-tool-card rounded-2xl p-4 text-white">
        <p className="text-xs uppercase tracking-[0.12em] text-white/75">Background Theme</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {Object.keys(themes).map((k) => (
            <button key={k} type="button" onClick={() => setTheme(k)} className="rounded-full border px-3 py-1 text-xs" style={{ borderColor: theme === k ? '#D4A843' : 'rgba(255,255,255,0.3)', color: theme === k ? '#D4A843' : '#fff' }}>
              {k}
            </button>
          ))}
        </div>

        <p className="mt-4 text-xs uppercase tracking-[0.12em] text-white/75">Font Style</p>
        <div className="mt-2 flex gap-2">
          {['Serif', 'Sans-serif', 'Elegant Script'].map((f) => (
            <button key={f} type="button" onClick={() => setFontStyle(f)} className="rounded-lg border px-3 py-1 text-xs" style={{ borderColor: fontStyle === f ? '#D4A843' : 'rgba(255,255,255,0.3)', color: fontStyle === f ? '#D4A843' : '#fff' }}>
              {f}
            </button>
          ))}
        </div>

        <p className="mt-4 text-xs uppercase tracking-[0.12em] text-white/75">Text Color</p>
        <div className="mt-2 flex gap-2">
          {textColors.map((c) => (
            <button key={c} type="button" onClick={() => setTextColor(c)} className="h-7 w-7 rounded-full border" style={{ background: c, borderColor: textColor === c ? '#D4A843' : 'rgba(255,255,255,0.3)' }} />
          ))}
        </div>
        <label className="mt-4 flex items-center gap-2 text-sm text-white/90">
          <input type="checkbox" checked={showCross} onChange={(e) => setShowCross(e.target.checked)} />
          Decorative cross watermark
        </label>
      </section>

      <section className="mt-4 sanctuary-tool-card rounded-2xl p-4 text-white">
        <canvas ref={canvasRef} width={1080} height={1080} style={{ width: '100%', borderRadius: '12px' }} />
        <div className="mt-3 flex gap-2">
          <button type="button" onClick={download} className="rounded-xl px-3 py-2 text-sm font-semibold text-[#1a1a1a]" style={{ background: '#D4A843' }}>Download Image</button>
          <button type="button" onClick={copyImage} className="rounded-xl border border-white/30 px-3 py-2 text-sm text-white">Copy to Clipboard</button>
          <button type="button" onClick={saveGallery} className="rounded-xl border border-[#D4A843]/60 px-3 py-2 text-sm text-[#D4A843]">Save to Gallery</button>
        </div>
      </section>

      <section className="mt-4 sanctuary-tool-card rounded-2xl p-4 text-white">
        <p className="text-sm font-semibold text-[#D4A843]">Saved Gallery</p>
        <div className="mt-3 grid grid-cols-3 gap-2">
          {gallery.map((item) => (
            <img key={item.id} src={item.image} alt={item.reference} className="h-24 w-full rounded-md object-cover" />
          ))}
        </div>
      </section>

      {showPicker ? (
        <div className="sanctuary-tool-scrim sanctuary-video-dialog" role="dialog" aria-modal="true" aria-label="Pick a verse">
          <div className="sanctuary-tool-card mx-auto mt-20 max-h-[70vh] max-w-[680px] overflow-auto rounded-2xl p-4 text-white">
            <div className="mb-2 flex items-center justify-between">
              <p className="font-semibold text-[#D4A843]">Pick a Verse</p>
              <button type="button" onClick={() => setShowPicker(false)}>✕</button>
            </div>
            <div className="space-y-2">
              {popularVerses.map((v) => (
                <button
                  key={v.ref}
                  type="button"
                  onClick={() => {
                    setVerse(v.text)
                    setReference(v.ref)
                    setShowPicker(false)
                  }}
                  className="sanctuary-tool-card w-full rounded-xl p-3 text-left"
                >
                  <p className="text-xs text-[#D4A843]">{v.ref}</p>
                  <p className="text-sm text-white/90">{v.text}</p>
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
