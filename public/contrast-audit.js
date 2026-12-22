window.__contrastAudit = async function contrastAudit(theme) {
  const rel = (c) => {
    const f = c / 255
    return f <= 0.03928 ? f / 12.92 : ((f + 0.055) / 1.055) ** 2.4
  }
  const lum = (rgb) => 0.2126 * rel(rgb[0]) + 0.7152 * rel(rgb[1]) + 0.0722 * rel(rgb[2])
  const ratio = (a, b) => {
    const L1 = lum(a)
    const L2 = lum(b)
    return (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05)
  }
  const parse = (value) => {
    const m = String(value || '').match(/[\d.]+/g)
    if (!m || m.length < 3) return null
    return [Number(m[0]), Number(m[1]), Number(m[2]), m[3] === undefined ? 1 : Number(m[3])]
  }
  const over = (top, bottom) => {
    const a = top[3]
    return [
      top[0] * a + bottom[0] * (1 - a),
      top[1] * a + bottom[1] * (1 - a),
      top[2] * a + bottom[2] * (1 - a),
      1,
    ]
  }
  const sampleImage = (img, x, y) => {
    const rect = img.getBoundingClientRect()
    if (rect.width < 2 || rect.height < 2 || !img.naturalWidth) return null
    const style = getComputedStyle(img)
    const pos = style.objectPosition.split(/\s+/)
    const px = (pos[0] || '50%').endsWith('%') ? parseFloat(pos[0]) / 100 : 0.5
    const py = (pos[1] || '50%').endsWith('%') ? parseFloat(pos[1]) / 100 : 0.5
    const scale = Math.max(rect.width / img.naturalWidth, rect.height / img.naturalHeight)
    const renderedW = img.naturalWidth * scale
    const renderedH = img.naturalHeight * scale
    const sx = ((x - rect.left) + (renderedW - rect.width) * px) / scale
    const sy = ((y - rect.top) + (renderedH - rect.height) * py) / scale
    const canvas = document.createElement('canvas')
    canvas.width = 1
    canvas.height = 1
    const context = canvas.getContext('2d', { willReadFrequently: true })
    try {
      context.drawImage(img, sx, sy, 1, 1, 0, 0, 1, 1)
      const data = context.getImageData(0, 0, 1, 1).data
      return [data[0], data[1], data[2], 1]
    } catch {
      return null
    }
  }
  const scrim = (hero, x, y, base) => {
    const rect = hero.getBoundingClientRect()
    const nx = (x - rect.left) / rect.width
    const ny = (y - rect.top) / rect.height
    const vertical = ny < 0.38 ? 0.5 + (0.62 - 0.5) * (ny / 0.38) : 0.62 + (0.88 - 0.62) * ((ny - 0.38) / 0.62)
    const horizontal = nx < 0.48 ? 0.74 - (0.74 - 0.4) * (nx / 0.48) : nx < 0.78 ? 0.4 * (1 - (nx - 0.48) / 0.3) : 0
    return over([18, 12, 16, vertical], over([18, 12, 16, horizontal], base))
  }
  const heroOf = (el) => el.closest('[class*="hero"]')
  const behind = (el, x, y) => {
    const hero = heroOf(el)
    const image = hero?.querySelector('img')
    if (image) {
      const pixel = sampleImage(image, x, y)
      if (pixel) return scrim(hero, x, y, pixel)
    }
    let node = el.parentElement
    let color = [246, 239, 227, 1]
    const layers = []
    while (node && node !== document.documentElement) {
      const parsed = parse(getComputedStyle(node).backgroundColor)
      if (parsed && parsed[3] > 0.04) layers.push(parsed)
      node = node.parentElement
    }
    layers.reverse().forEach((layer) => { color = over(layer, color) })
    return color
  }
  const needed = (el) => {
    const style = getComputedStyle(el)
    const size = parseFloat(style.fontSize)
    const weight = parseInt(style.fontWeight, 10) || 400
    return size >= 24 || (size >= 18.67 && weight >= 700) ? 3 : 4.5
  }
  const issues = []
  const consider = (el, kind) => {
    const style = getComputedStyle(el)
    if (style.visibility === 'hidden' || style.display === 'none' || Number(style.opacity) === 0) return
    const rect = el.getBoundingClientRect()
    if (rect.width < 8 || rect.height < 8 || rect.bottom < 0 || rect.top > innerHeight) return
    const text = (el.innerText || el.value || el.getAttribute('placeholder') || '').trim()
    if (!text && kind !== 'placeholder') return
    const fg = parse(kind === 'placeholder' ? getComputedStyle(el, '::placeholder').color : style.color)
    if (!fg) return
    const x = Math.min(rect.right - 2, Math.max(rect.left + 2, rect.left + Math.min(24, rect.width / 2)))
    const y = Math.min(rect.bottom - 2, Math.max(rect.top + 2, rect.top + Math.min(10, rect.height / 2)))
    const own = parse(style.backgroundColor)
    const bg = own && own[3] > 0.75 && !heroOf(el) ? own : behind(el, x, y)
    const score = ratio(fg, bg)
    const minimum = kind === 'disabled' ? 3 : needed(el)
    if (score + 0.05 < minimum) {
      issues.push({
        kind,
        text: text.slice(0, 48),
        score: Number(score.toFixed(2)),
        minimum,
        fg: style.color,
        hero: Boolean(heroOf(el)),
      })
    }
  }
  document.querySelectorAll('#root h1, #root h2, #root h3, #root p, #root a, #root button, #root label, #root summary, #root li, #root small, #root span, #root strong, #root em').forEach((el) => {
    if (el.closest('script, style, .sanctuary-loading')) return
    if (el.children.length && el.tagName !== 'BUTTON' && el.tagName !== 'A' && el.tagName !== 'SUMMARY' && el.tagName !== 'LABEL') return
    consider(el, el.matches(':disabled') ? 'disabled' : 'text')
  })
  document.querySelectorAll('#root input, #root textarea').forEach((el) => {
    if (el.getAttribute('placeholder')) consider(el, 'placeholder')
    if (el.matches(':disabled')) consider(el, 'disabled')
  })
  document.querySelectorAll('#root select, #root option').forEach((el) => consider(el, el.matches(':disabled') ? 'disabled' : 'dropdown'))
  return issues.slice(0, 12)
}
