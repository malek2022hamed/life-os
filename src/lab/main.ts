// Planet Lab: a page on its own (planet-lab.html) for judging the 3D planets before they go into the
// app. Plain TypeScript, no React, so it shares nothing with the app's bundle; three.js loads only
// here. A debug panel adjusts the light, the materials and the textures, and measures performance.
import './lab.css'
import { QUALITY, pickQuality, type PlanetPreset, type Quality } from '../planet3d/presets'
import { ALL_PLANETS, FAMILIES, getPlanet, hasPlanet, planetsOf } from '../planet3d/registry'
import { DEFAULT_SETTINGS, PlanetStage, WebGLUnavailable, type StageSettings, type StageStats } from '../planet3d/stage'
import { ThumbMaker } from '../planet3d/thumbs'

type Lang = 'ar' | 'en'
const saved = (() => {
  try {
    return (JSON.parse(localStorage.getItem('lifeos-prefs') || '{}').state || {}) as { lang?: Lang; motion?: string }
  } catch {
    return {}
  }
})()
let lang: Lang = (new URLSearchParams(location.search).get('lang') as Lang) || saved.lang || 'ar'
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches || saved.motion === 'reduced'

const T = {
  title: { ar: 'معمل الكواكب', en: 'Planet Lab' },
  sub: { ar: 'نموذج تجريبي منفصل عن التطبيق', en: 'Prototype, separate from the app' },
  panel: { ar: 'الإعدادات', en: 'Settings' },
  planet: { ar: 'الكوكب', en: 'Planet' },
  preset: { ar: 'النوع', en: 'Preset' },
  seed: { ar: 'البذرة (شكل مختلف)', en: 'Seed (another variation)' },
  random: { ar: 'عشوائي', en: 'Random' },
  texture: { ar: 'دقة الخامات', en: 'Texture size' },
  quality: { ar: 'الجودة', en: 'Quality' },
  light: { ar: 'الإضاءة', en: 'Light' },
  azimuth: { ar: 'اتجاه الشمس', en: 'Sun direction' },
  elevation: { ar: 'ارتفاع الشمس', en: 'Sun height' },
  intensity: { ar: 'قوة الشمس', en: 'Sun strength' },
  exposure: { ar: 'التعريض', en: 'Exposure' },
  nightFill: { ar: 'إضاءة الجانب المظلم', en: 'Night-side fill' },
  surface: { ar: 'السطح', en: 'Surface' },
  normalScale: { ar: 'التضاريس', en: 'Relief' },
  roughness: { ar: 'الخشونة', en: 'Roughness' },
  emissive: { ar: 'التوهج (حمم/أضواء)', en: 'Glow (lava/lights)' },
  air: { ar: 'الغلاف الجوي', en: 'Atmosphere' },
  atmosphere: { ar: 'هالة الحافة', en: 'Rim glow' },
  haze: { ar: 'الضباب فوق السطح', en: 'Surface haze' },
  clouds: { ar: 'السحب', en: 'Clouds' },
  cloudShadow: { ar: 'ظلال السحب', en: 'Cloud shadows' },
  motion: { ar: 'الحركة', en: 'Motion' },
  rotation: { ar: 'سرعة الدوران', en: 'Rotation speed' },
  stars: { ar: 'النجوم', en: 'Stars' },
  fpsCap: { ar: 'حد الإطارات', en: 'Frame cap' },
  auto: { ar: 'تلقائي', en: 'Auto' },
  resetView: { ar: 'رجّع الكاميرا', en: 'Reset view' },
  resetAll: { ar: 'الإعدادات الأصلية', en: 'Defaults' },
  bench: { ar: 'قيس الأداء (٤ ثواني)', en: 'Benchmark (4 s)' },
  benching: { ar: 'جاري القياس…', en: 'Measuring…' },
  baking: { ar: 'بيتعمل السطح…', en: 'Generating surface…' },
  perf: { ar: 'الأداء', en: 'Performance' },
  idle: { ar: 'واقف (مش بيرسم)', en: 'idle (not drawing)' },
  reduced: { ar: 'الحركة مقفولة: جهازك أو التطبيق طالب حركة أقل', en: 'Motion is off: your device or the app asks for reduced motion' },
  hint: { ar: 'اسحب للف · قرّب بإصبعين أو بالعجلة', en: 'Drag to orbit · pinch or scroll to zoom' },
  noGL: { ar: 'الجهاز ده مش بيدعم WebGL 2، فالكواكب الثلاثية الأبعاد مش هتشتغل هنا. التطبيق نفسه هيفضل شغال بالكواكب العادية.', en: 'This device has no WebGL 2, so the 3D planets cannot run here. The app itself keeps working with its regular planets.' },
  failed: { ar: 'الرسم الثلاثي الأبعاد ما اشتغلش على الجهاز ده. التطبيق نفسه مش متأثر.', en: '3D could not start on this device. The app itself is not affected.' },
  lost: { ar: 'كارت الشاشة وقف الرسم. اعمل تحديث للصفحة.', en: 'The GPU stopped drawing. Reload the page.' },
  gallery: { ar: 'كل الكواكب', en: 'All planets' },
  close: { ar: 'إغلاق', en: 'Close' },
  all: { ar: 'الكل', en: 'All' },
  prev: { ar: 'السابق', en: 'Previous' },
  next: { ar: 'التالي', en: 'Next' },
  count: { ar: 'كوكب', en: 'planets' },
  galleryNote: { ar: 'الصور الصغيرة بتتعمل على جهازك أول مرة بس، وبعدين بتتحفظ.', en: 'Portraits are made on your device the first time, then kept.' },
  high: { ar: 'عالية', en: 'High' },
  mobile: { ar: 'موبايل', en: 'Mobile' },
  low: { ar: 'خفيفة', en: 'Low' },
} satisfies Record<string, Record<Lang, string>>
const t = (k: keyof typeof T) => T[k][lang]

const params = new URLSearchParams(location.search)
const gl2 = document.createElement('canvas').getContext('webgl2')
const maxTexture = gl2 ? (gl2.getParameter(gl2.MAX_TEXTURE_SIZE) as number) : 0
gl2?.getExtension('WEBGL_lose_context')?.loseContext()
const nav = navigator as Navigator & { deviceMemory?: number }
const autoQuality = pickQuality({
  coarse: matchMedia('(pointer: coarse)').matches,
  minSide: Math.min(screen.width, screen.height),
  memory: nav.deviceMemory,
  cores: navigator.hardwareConcurrency,
  maxTexture,
})
const asked = params.get('planet') ?? params.get('preset') ?? ''
/** The settings a planet starts with: its own seed, and its own sun when it has one. */
const planetStart = (p: PlanetPreset): Partial<StageSettings> => ({
  preset: p.id,
  seed: p.seed,
  sunAzimuth: p.sun?.azimuth ?? DEFAULT_SETTINGS.sunAzimuth,
  sunElevation: p.sun?.elevation ?? DEFAULT_SETTINGS.sunElevation,
  sunIntensity: p.sun?.intensity ?? DEFAULT_SETTINGS.sunIntensity,
})
const initial: StageSettings = {
  ...DEFAULT_SETTINGS,
  quality: (params.get('q') as Quality) in QUALITY ? (params.get('q') as Quality) : autoQuality,
  rotation: reducedMotion ? 0 : 1,
  ...planetStart(getPlanet(hasPlanet(asked) ? asked : 'earthlike')),
}

const root = document.getElementById('lab')!
let stage: PlanetStage | null = null

type Ctl =
  | { kind: 'range'; key: keyof StageSettings; label: keyof typeof T; min: number; max: number; step: number }
  | { kind: 'select'; key: keyof StageSettings; label: keyof typeof T; options: [string | number, () => string][] }
  | { kind: 'toggle'; key: keyof StageSettings; label: keyof typeof T }

const SECTIONS: [keyof typeof T, Ctl[]][] = [
  ['planet', [
    { kind: 'select', key: 'preset', label: 'preset', options: [] },
    { kind: 'range', key: 'seed', label: 'seed', min: 1, max: 99, step: 1 },
    { kind: 'select', key: 'tex', label: 'texture', options: [[0, () => t('auto')], [512, () => '512'], [1024, () => '1024'], [2048, () => '2048']] },
    { kind: 'select', key: 'quality', label: 'quality', options: (['high', 'mobile', 'low'] as const).map((q) => [q, () => t(q)]) },
  ]],
  ['light', [
    { kind: 'range', key: 'sunAzimuth', label: 'azimuth', min: -180, max: 180, step: 1 },
    { kind: 'range', key: 'sunElevation', label: 'elevation', min: -60, max: 60, step: 1 },
    { kind: 'range', key: 'sunIntensity', label: 'intensity', min: 0, max: 8, step: 0.1 },
    { kind: 'range', key: 'exposure', label: 'exposure', min: 0.3, max: 2.5, step: 0.05 },
    { kind: 'range', key: 'nightFill', label: 'nightFill', min: 0, max: 0.4, step: 0.01 },
  ]],
  ['surface', [
    { kind: 'range', key: 'normalScale', label: 'normalScale', min: 0, max: 3, step: 0.05 },
    { kind: 'range', key: 'roughness', label: 'roughness', min: 0.2, max: 1.5, step: 0.05 },
    { kind: 'range', key: 'emissive', label: 'emissive', min: 0, max: 3, step: 0.05 },
  ]],
  ['air', [
    { kind: 'range', key: 'atmosphere', label: 'atmosphere', min: 0, max: 3, step: 0.05 },
    { kind: 'range', key: 'haze', label: 'haze', min: 0, max: 3, step: 0.05 },
    { kind: 'range', key: 'clouds', label: 'clouds', min: 0, max: 1.5, step: 0.05 },
    { kind: 'range', key: 'cloudShadow', label: 'cloudShadow', min: 0, max: 1, step: 0.05 },
  ]],
  ['motion', [
    { kind: 'range', key: 'rotation', label: 'rotation', min: 0, max: 12, step: 0.1 },
    { kind: 'toggle', key: 'stars', label: 'stars' },
    { kind: 'select', key: 'fpsCap', label: 'fpsCap', options: [[0, () => t('auto')], [30, () => '30'], [60, () => '60']] },
  ]],
]

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string) => {
  const e = document.createElement(tag)
  if (cls) e.className = cls
  if (text !== undefined) e.textContent = text
  return e
}

let current = { ...initial }
let lastStats: StageStats | null = null
let benchText = ''
/** Whether a planet's textures are being made right now (survives the panel being redrawn). */
let baking = false
let lastBakeMs = 0

function fmt(key: keyof StageSettings, v: number) {
  if (key === 'sunAzimuth' || key === 'sunElevation') return `${v}°`
  if (key === 'seed') return String(v)
  return v.toFixed(2).replace(/\.?0+$/, '') || '0'
}

function render() {
  document.documentElement.lang = lang
  document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr'
  root.replaceChildren()
  const viewport = el('div', 'lab-viewport')
  root.append(viewport)

  const head = el('header', 'lab-head')
  head.append(el('h1', '', t('title')), el('p', '', t('sub')))
  const galleryBtn = el('button', 'lab-chip', `${t('gallery')} · ${ALL_PLANETS.length}`)
  galleryBtn.onclick = () => openGallery()
  const langBtn = el('button', 'lab-chip', lang === 'ar' ? 'English' : 'العربية')
  langBtn.onclick = () => {
    lang = lang === 'ar' ? 'en' : 'ar'
    stage?.dispose()
    stage = null
    render()
  }
  head.append(galleryBtn, langBtn)
  root.append(head)

  // the planet's card, with the previous and next planets either side
  const bar = el('nav', 'lab-bar')
  const here = getPlanet(current.preset)
  const fam = FAMILIES.find((f) => f.id === here.family)!
  const idx = ALL_PLANETS.indexOf(here)
  const step = (d: number) => choose(ALL_PLANETS[(idx + d + ALL_PLANETS.length) % ALL_PLANETS.length].id)
  const prev = el('button', 'lab-arrow', lang === 'ar' ? '›' : '‹')
  prev.setAttribute('aria-label', t('prev'))
  prev.onclick = () => step(-1)
  const next = el('button', 'lab-arrow', lang === 'ar' ? '‹' : '›')
  next.setAttribute('aria-label', t('next'))
  next.onclick = () => step(1)
  const card = el('button', 'lab-card')
  card.onclick = () => openGallery()
  card.append(
    el('strong', '', here.name[lang]),
    el('span', 'lab-card-sub', (here.epithet ?? here.tagline)?.[lang] ?? ''),
    el('span', 'lab-card-fam', `${fam.name[lang]} · ${idx + 1}/${ALL_PLANETS.length}`),
  )
  bar.append(prev, card, next)
  root.append(bar)

  const status = el('div', 'lab-status' + (baking ? ' on' : ''), baking ? t('baking') : '')
  root.append(status, el('p', 'lab-hint', t('hint')))

  const toggle = el('button', 'lab-panel-toggle', t('panel'))
  const panel = el('aside', 'lab-panel')
  toggle.onclick = () => panel.classList.toggle('open')
  root.append(toggle, panel)

  if (reducedMotion) panel.append(el('p', 'lab-note', t('reduced')))
  for (const [title, ctls] of SECTIONS) {
    const sec = el('section')
    sec.append(el('h2', '', t(title)))
    for (const c of ctls) {
      const row = el('label', 'lab-row')
      const name = el('span', 'lab-label', t(c.label))
      row.append(name)
      if (c.kind === 'range') {
        const out = el('output', '', fmt(c.key, current[c.key] as number))
        const input = el('input')
        Object.assign(input, { type: 'range', min: String(c.min), max: String(c.max), step: String(c.step), value: String(current[c.key]) })
        input.oninput = () => {
          out.textContent = fmt(c.key, +input.value)
          if (c.key !== 'seed') set({ [c.key]: +input.value })
        }
        input.onchange = () => c.key === 'seed' && set({ seed: +input.value })
        name.append(out)
        row.append(input)
        if (c.key === 'seed') {
          const rnd = el('button', 'lab-mini', t('random'))
          rnd.type = 'button'
          rnd.onclick = (e) => {
            e.preventDefault()
            set({ seed: 1 + Math.floor(Math.random() * 99) })
          }
          name.append(rnd)
        }
      } else if (c.kind === 'select' && c.key === 'preset') {
        // every planet, grouped by family
        const s = el('select')
        for (const f of FAMILIES) {
          const g = el('optgroup')
          g.label = f.name[lang]
          for (const p of planetsOf(f.id)) {
            const o = el('option', '', p.name[lang])
            o.value = p.id
            o.selected = p.id === current.preset
            g.append(o)
          }
          s.append(g)
        }
        s.onchange = () => choose(s.value)
        row.append(s)
      } else if (c.kind === 'select') {
        const s = el('select')
        for (const [v, label] of c.options) {
          const o = el('option', '', label())
          o.value = String(v)
          o.selected = String(current[c.key]) === String(v)
          s.append(o)
        }
        s.onchange = () => set({ [c.key]: isNaN(+s.value) ? s.value : +s.value })
        row.append(s)
      } else {
        const cb = el('input')
        cb.type = 'checkbox'
        cb.checked = !!current[c.key]
        cb.onchange = () => set({ [c.key]: cb.checked })
        row.classList.add('lab-row-toggle')
        row.append(cb)
      }
      sec.append(row)
    }
    panel.append(sec)
  }

  const actions = el('section', 'lab-actions')
  const resetView = el('button', 'lab-btn', t('resetView'))
  resetView.onclick = () => stage?.resetView()
  const resetAll = el('button', 'lab-btn', t('resetAll'))
  resetAll.onclick = () => {
    current = { ...initial, ...planetStart(getPlanet(current.preset)), quality: current.quality }
    stage?.apply(current)
    render()
  }
  const bench = el('button', 'lab-btn primary', t('bench'))
  bench.onclick = async () => {
    if (!stage) return
    bench.disabled = true
    bench.textContent = t('benching')
    const r = await stage.benchmark()
    benchText = `${r.frames} frames · avg ${r.avg} ms · p95 ${r.p95} ms · ≈${r.fps} fps`
    bench.disabled = false
    bench.textContent = t('bench')
    showStats()
  }
  actions.append(resetView, resetAll, bench)
  panel.append(actions)

  const perf = el('section', 'lab-perf')
  perf.append(el('h2', '', t('perf')))
  const pre = el('pre')
  perf.append(pre)
  panel.append(perf)

  function showStats() {
    const s = lastStats
    if (!s) return
    pre.textContent = [
      `FPS            ${s.drawing ? s.fps : t('idle')}`,
      `CPU/frame      ${s.cpuMs} ms`,
      `Bake           ${s.bakeMs} ms`,
      `Draw calls     ${s.drawCalls}`,
      `Triangles      ${s.triangles.toLocaleString('en')}`,
      `LOD level      ${s.lod}`,
      `Textures       ${s.texSize} · ${s.textureMB} MB GPU`,
      `Pixel ratio    ${s.dpr}`,
      benchText && `Bench          ${benchText}`,
    ].filter(Boolean).join('\n')
  }

  try {
    stage ??= new PlanetStage(viewport, current, { reducedMotion })
    if (stage.canvas.parentElement !== viewport) viewport.append(stage.canvas)
  } catch (e) {
    console.warn('Planet Lab: 3D could not start', e)
    viewport.append(el('div', 'lab-fallback', t(e instanceof WebGLUnavailable ? 'noGL' : 'failed')))
    return
  }
  // on wide screens the panel sits beside the planet: centre the planet in the space left over
  const wide = matchMedia('(min-width: 721px)')
  const fit = () => stage?.setInset(wide.matches ? (lang === 'ar' ? -1 : 1) * (panel.offsetWidth + 14) : 0)
  wide.onchange = fit
  fit()
  stage.onStats = (s) => ((lastStats = s), showStats())
  stage.onBake = (state, ms) => {
    baking = state === 'start'
    if (ms !== undefined) lastBakeMs = ms
    status.textContent = state === 'start' ? t('baking') : ''
    status.classList.toggle('on', state === 'start')
    if (ms !== undefined && lastStats) lastStats.bakeMs = ms
  }
  stage.onLost = () => viewport.append(el('div', 'lab-fallback', t('lost')))

  function set(next: Partial<StageSettings>) {
    current = { ...current, ...next }
    stage?.apply(next)
    if (next.seed !== undefined) {
      const seedInput = panel.querySelectorAll<HTMLInputElement>('input[type=range]')[0]
      seedInput.value = String(current.seed)
      seedInput.closest('label')!.querySelector('output')!.textContent = String(current.seed)
    }
  }
}

/** Shows another planet: its own seed and sun, the URL updated so it can be shared or reloaded. */
function choose(id: string) {
  const p = getPlanet(id)
  const next = planetStart(p)
  current = { ...current, ...next }
  const u = new URL(location.href)
  u.searchParams.delete('preset')
  u.searchParams.set('planet', p.id)
  history.replaceState(null, '', u)
  const panelOpen = document.querySelector('.lab-panel.open') !== null
  const scroll = document.querySelector('.lab-panel')?.scrollTop ?? 0
  render()
  const panel = document.querySelector('.lab-panel')
  if (panel) {
    panel.classList.toggle('open', panelOpen)
    panel.scrollTop = scroll
  }
  // after the redraw, so the new panel shows the progress
  stage?.apply(next)
}

// ---------------------------------------------------------------------------------------------
// Gallery: every planet by family. Portraits are made one at a time, only for cards on screen.

let thumbs: ThumbMaker | null | undefined
const thumbUrls = new Map<string, string>()
let queue: PlanetPreset[] = []
let working = false

/** A painted stand-in from the planet's palette until its portrait is ready. */
function swatch(p: PlanetPreset) {
  const stops = p.kind === 'gas' ? p.bands : p.land
  const c = (k: number) => stops[Math.min(stops.length - 1, Math.round(k * (stops.length - 1)))][1]
  const sea = p.kind === 'terrain' && p.sea > 0.4 ? p.shallow : undefined
  return `radial-gradient(circle at 34% 30%, ${c(1)} 0%, ${sea ?? c(0.6)} 32%, ${c(0.2)} 58%, #000 72%, transparent 73%)`
}

async function pump() {
  if (working) return
  working = true
  try {
    if (thumbs === undefined) {
      try {
        thumbs = new ThumbMaker(224)
      } catch (e) {
        console.warn('Planet Lab: no portraits', e)
        thumbs = null
      }
    }
    while (thumbs && queue.length) {
      const p = queue.shift()!
      if (thumbUrls.has(p.id)) continue
      const blob = await thumbs.get(p)
      const url = URL.createObjectURL(blob)
      thumbUrls.set(p.id, url)
      document.querySelectorAll<HTMLElement>(`[data-thumb="${p.id}"]`).forEach((n) => {
        n.style.backgroundImage = `url(${url})`
        n.classList.add('ready')
      })
    }
  } finally {
    working = false
  }
}

function openGallery() {
  stage?.setPaused(true)
  const wrap = el('div', 'lab-gallery')
  wrap.setAttribute('role', 'dialog')
  const top = el('header', 'lab-gallery-head')
  const close = el('button', 'lab-chip', t('close'))
  const shut = () => {
    io.disconnect()
    queue = []
    wrap.remove()
    stage?.setPaused(false)
    document.removeEventListener('keydown', onKey)
  }
  const onKey = (e: KeyboardEvent) => e.key === 'Escape' && shut()
  document.addEventListener('keydown', onKey)
  close.onclick = shut
  top.append(el('h2', '', `${t('gallery')} · ${ALL_PLANETS.length} ${t('count')}`), close)
  const tabs = el('nav', 'lab-gallery-tabs')
  const body = el('div', 'lab-gallery-body')
  const io = new IntersectionObserver(
    (es) => {
      const seen = es.filter((e) => e.isIntersecting).map((e) => getPlanet((e.target as HTMLElement).dataset.thumb!))
      if (!seen.length) return
      queue = [...seen.filter((p) => !thumbUrls.has(p.id)), ...queue.filter((q) => !seen.includes(q))]
      void pump()
    },
    { root: body, rootMargin: '120px' },
  )
  const sections = FAMILIES.map((f) => {
    const sec = el('section', 'lab-gallery-family')
    sec.id = `fam-${f.id}`
    sec.append(el('h3', '', f.name[lang]), el('p', '', f.motto[lang]))
    const grid = el('div', 'lab-gallery-grid')
    for (const p of planetsOf(f.id)) {
      const b = el('button', 'lab-tile' + (p.id === current.preset ? ' on' : ''))
      const img = el('span', 'lab-tile-img')
      img.dataset.thumb = p.id
      const u = thumbUrls.get(p.id)
      img.style.backgroundImage = u ? `url(${u})` : swatch(p)
      if (u) img.classList.add('ready')
      io.observe(img)
      b.append(img, el('strong', '', p.name[lang]), el('span', '', (p.epithet ?? p.tagline)?.[lang] ?? ''))
      b.onclick = () => {
        shut()
        choose(p.id)
      }
      grid.append(b)
    }
    sec.append(grid)
    return sec
  })
  for (const f of FAMILIES) {
    const b = el('button', 'lab-chip', f.name[lang].replace(/^[^.]+\.\s*/, ''))
    b.onclick = () => body.querySelector(`#fam-${f.id}`)?.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' })
    tabs.append(b)
  }
  body.append(...sections, el('p', 'lab-gallery-note', t('galleryNote')))
  wrap.append(top, tabs, body)
  document.body.append(wrap)
  body.querySelector('.lab-tile.on')?.scrollIntoView({ block: 'center' })
  close.focus()
}

render()
Object.assign(window, { planetLab: { get stage() { return stage }, benchmark: (ms?: number) => stage?.benchmark(ms), choose, planets: () => ALL_PLANETS.map((p) => p.id), get baking() { return baking }, get bakeMs() { return lastBakeMs } } })
