// Planet Lab: a page on its own (planet-lab.html) for judging the 3D planets before they go into the
// app. Plain TypeScript, no React, so it shares nothing with the app's bundle; three.js loads only
// here. A debug panel adjusts the light, the materials and the textures, and measures performance.
import './lab.css'
import { PRESET_IDS, PRESETS, QUALITY, pickQuality, type PresetId, type Quality } from '../planet3d/presets'
import { DEFAULT_SETTINGS, PlanetStage, WebGLUnavailable, type StageSettings, type StageStats } from '../planet3d/stage'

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
const initial: StageSettings = {
  ...DEFAULT_SETTINGS,
  quality: (params.get('q') as Quality) in QUALITY ? (params.get('q') as Quality) : autoQuality,
  preset: (PRESET_IDS as readonly string[]).includes(params.get('preset') ?? '') ? (params.get('preset') as PresetId) : 'earthlike',
  rotation: reducedMotion ? 0 : 1,
}
initial.seed = PRESETS[initial.preset].seed

const root = document.getElementById('lab')!
let stage: PlanetStage | null = null

type Ctl =
  | { kind: 'range'; key: keyof StageSettings; label: keyof typeof T; min: number; max: number; step: number }
  | { kind: 'select'; key: keyof StageSettings; label: keyof typeof T; options: [string | number, () => string][] }
  | { kind: 'toggle'; key: keyof StageSettings; label: keyof typeof T }

const SECTIONS: [keyof typeof T, Ctl[]][] = [
  ['planet', [
    { kind: 'select', key: 'preset', label: 'preset', options: PRESET_IDS.map((id) => [id, () => PRESETS[id].name[lang]]) },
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
  const langBtn = el('button', 'lab-chip', lang === 'ar' ? 'English' : 'العربية')
  langBtn.onclick = () => {
    lang = lang === 'ar' ? 'en' : 'ar'
    stage?.dispose()
    stage = null
    render()
  }
  head.append(langBtn)
  root.append(head)

  const chips = el('nav', 'lab-presets')
  for (const id of PRESET_IDS) {
    const b = el('button', 'lab-chip' + (current.preset === id ? ' on' : ''), PRESETS[id].name[lang])
    b.onclick = () => set({ preset: id, seed: PRESETS[id].seed })
    chips.append(b)
  }
  root.append(chips)

  const status = el('div', 'lab-status')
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
      } else if (c.kind === 'select') {
        const s = el('select')
        for (const [v, label] of c.options) {
          const o = el('option', '', label())
          o.value = String(v)
          o.selected = String(current[c.key]) === String(v)
          s.append(o)
        }
        s.onchange = () => {
          const v = isNaN(+s.value) ? s.value : +s.value
          set(c.key === 'preset' ? { preset: v as PresetId, seed: PRESETS[v as PresetId].seed } : { [c.key]: v })
        }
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
    current = { ...initial, preset: current.preset, seed: PRESETS[current.preset].seed, quality: current.quality }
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
    status.textContent = state === 'start' ? t('baking') : ''
    status.classList.toggle('on', state === 'start')
    if (ms !== undefined && lastStats) lastStats.bakeMs = ms
  }
  stage.onLost = () => viewport.append(el('div', 'lab-fallback', t('lost')))

  function set(next: Partial<StageSettings>) {
    const rebuild = next.preset !== undefined && next.preset !== current.preset
    current = { ...current, ...next }
    stage?.apply(next)
    if (rebuild || next.seed !== undefined) {
      // keep the panel and chips in step
      chips.querySelectorAll('button').forEach((b, i) => b.classList.toggle('on', PRESET_IDS[i] === current.preset))
      const seedInput = panel.querySelectorAll<HTMLInputElement>('input[type=range]')[0]
      seedInput.value = String(current.seed)
      seedInput.closest('label')!.querySelector('output')!.textContent = String(current.seed)
      const presetSel = panel.querySelector<HTMLSelectElement>('select')!
      presetSel.value = current.preset
    }
  }
}

render()
Object.assign(window, { planetLab: { get stage() { return stage }, benchmark: (ms?: number) => stage?.benchmark(ms) } })
