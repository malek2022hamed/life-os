// The Planet Explorer: every Planet Lab planet, by family. Pick one to see it large and turn it
// freely; opened from a planet in focus ("Change planet"), it can become that space's planet.
// Loaded on demand with three.js. Portraits are made on this device and kept in its cache.
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { T, type PlanetStyle } from '../db/repo'
import { useT, type Key } from '../lib/i18n'
import { planetIdFor } from '../planet3d/assign'
import { deviceGraphics } from '../planet3d/device'
import type { Family, PlanetPreset } from '../planet3d/presets'
import { ALL_PLANETS, FAMILIES } from '../planet3d/registry'
import { drawStyleOf, type DrawStyle } from '../planet3d/style'
import { DEFAULT_SETTINGS, PlanetStage } from '../planet3d/stage'
import { PIXEL, pixelate } from '../planet3d/pixelate'
import { ThumbMaker } from '../planet3d/thumbs'
import { useLive, useRepo } from '../state/data'
import { usePrefs } from '../state/prefs'
import { BackBtn } from '../ui/ModuleHeader'
import { back } from '../ui/router'
import { use3DPlanets } from '../ui/use3d'

const SHOWN: Family[] = ['prismatic', 'elemental', 'living', 'architecture', 'dream', 'exotic', 'relics', 'anomalies', 'solar']
const BUILTIN = ['projects', 'learning', 'fitness', 'calendar', 'focus', 'settings', 'hobbies', 'library', 'insights', 'notes', 'tasks']

// one portrait maker for the whole app, made on first use
let maker: ThumbMaker | null = null
const portraits = new Map<string, string>()
let line: Promise<unknown> = Promise.resolve()
const nameOf = (p: PlanetPreset, style: DrawStyle) => `${p.id}#${style}`
function portrait(p: PlanetPreset, style: DrawStyle): Promise<string> {
  const hit = portraits.get(nameOf(p, style))
  if (hit) return Promise.resolve(hit)
  // one at a time: each one bakes textures on the GPU
  const next = line.then(async () => {
    maker ??= new ThumbMaker(224)
    const url = URL.createObjectURL(await maker.get(p, style))
    portraits.set(nameOf(p, style), url)
    return url
  })
  line = next.catch(() => undefined)
  return next
}

export default function Explorer({ forKind }: { forKind?: string }) {
  const t = useT()
  const ok = use3DPlanets()
  const lang = usePrefs((p) => p.lang)
  const planetOf = usePrefs((p) => p.planetOf)
  const theme = usePrefs((p) => p.theme)
  const set = usePrefs((p) => p.set)
  const repo = useRepo()
  // `for` is a space or flat look (its planet is a preference), or "world:<id>" (the world's own look)
  const worldId = forKind?.startsWith('world:') ? forKind.slice(6) : null
  const world = useLive(async (r) => (worldId ? r.getWorld(worldId) : null), [T.worlds], [worldId])
  const current = world ? planetIdFor(world.style, planetOf, theme) : forKind && !worldId ? planetIdFor(forKind, planetOf, theme) : undefined
  const tr = (x?: { en: string; ar: string }) => (x ? x[lang] : '')
  const startFamily = (current && ALL_PLANETS.find((p) => p.id === current)?.family) || 'prismatic'
  const [family, setFamily] = useState<Family>(SHOWN.includes(startFamily) ? startFamily : 'prismatic')
  const [open, setOpen] = useState<PlanetPreset | null>(null)
  const forName = world ? world.title : forKind && !worldId ? (forKind.startsWith('lab:') ? tr(ALL_PLANETS.find((p) => p.id === forKind.slice(4))?.name) : t((BUILTIN.includes(forKind) ? forKind : `w_${forKind}`) as Key)) : ''
  const list = ALL_PLANETS.filter((p) => p.family === family)
  const info = FAMILIES.find((f) => f.id === family)

  if (!ok)
    return (
      <div className="page page-enter">
        <BackBtn to={{ name: 'spaces' }} />
        <p className="muted">{t('needs3d')}</p>
      </div>
    )

  return (
    <div className="page page-enter explorer">
      <header className="row" style={{ gap: 10, alignItems: 'flex-start' }}>
        <BackBtn to={{ name: 'spaces' }} />
        <div>
          <h1 className="h1">{t('explorer')}</h1>
          <p className="muted" style={{ margin: 0 }}>{forKind ? t('choosingFor', { name: forName }) : t('explorerHint')}</p>
        </div>
      </header>

      <div className="chips explorer-families" role="tablist">
        {SHOWN.map((f) => (
          <button key={f} role="tab" aria-selected={f === family} className={`chip ${f === family ? 'on' : ''}`} onClick={() => setFamily(f)}>
            {tr(FAMILIES.find((x) => x.id === f)?.name)}
          </button>
        ))}
      </div>
      {info && <p className="muted small" style={{ margin: 0 }}>{tr(info.motto)}</p>}

      <ul className="explorer-grid">
        {list.map((p, i) => (
          <li key={p.id} style={{ ['--i' as string]: i }}>
            <button className={`card explorer-card ${p.id === current ? 'current' : ''}`} onClick={() => setOpen(p)}>
              <Portrait p={p} />
              <b>{tr(p.name)}</b>
              <span className="muted small">{tr(p.epithet ?? p.tagline)}</span>
            </button>
          </li>
        ))}
      </ul>

      {open && (
        <Viewer
          p={open}
          onClose={() => setOpen(null)}
          action={
            forKind
              ? open.id === current
                ? { label: t('inUseFor', { name: forName }), disabled: true }
                : {
                    label: t('useFor', { name: forName }),
                    run: async () => {
                      if (worldId) await repo.updateWorld(worldId, { style: `lab:${open.id}` })
                      else set({ planetOf: { ...planetOf, [forKind]: open.id } })
                      back({ name: 'spaces' })
                    },
                  }
              : undefined
          }
        />
      )}
    </div>
  )
}

/** Choosing a lab planet for a world or hobby (in its sheet): families, then small portraits. */
export function LabPicker({ value, onChange }: { value: PlanetStyle; onChange: (s: PlanetStyle) => void }) {
  const t = useT()
  const lang = usePrefs((p) => p.lang)
  const planetOf = usePrefs((p) => p.planetOf)
  const theme = usePrefs((p) => p.theme)
  const chosen = planetIdFor(value, planetOf, theme)
  const [family, setFamily] = useState<Family>(() => {
    const f = ALL_PLANETS.find((p) => p.id === chosen)?.family
    return f && SHOWN.includes(f) ? f : 'prismatic'
  })
  const tr = (x?: { en: string; ar: string }) => (x ? x[lang] : '')
  return (
    <div className="field">
      <span>{t('worldLook')}</span>
      <div className="chips explorer-families" role="tablist">
        {SHOWN.map((f) => (
          <button type="button" key={f} role="tab" aria-selected={f === family} className={`chip ${f === family ? 'on' : ''}`} onClick={() => setFamily(f)}>
            {tr(FAMILIES.find((x) => x.id === f)?.name)}
          </button>
        ))}
      </div>
      <div className="looks lab-looks" role="radiogroup" aria-label={t('worldLook')}>
        {ALL_PLANETS.filter((p) => p.family === family).map((p) => (
          <button type="button" key={p.id} role="radio" aria-checked={p.id === chosen} className="look" onClick={() => onChange(`lab:${p.id}`)}>
            <Portrait p={p} />
            <span className="small">{tr(p.name)}</span>
          </button>
        ))}
      </div>
    </div>
  )
}

function Portrait({ p }: { p: PlanetPreset }) {
  const style = usePrefs((s) => drawStyleOf(s.theme))
  const [url, setUrl] = useState(() => portraits.get(nameOf(p, style)) ?? '')
  const ref = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    if (url) return
    let live = true
    // only for cards that come on screen
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return
      io.disconnect()
      portrait(p, style)
        .then((u) => live && setUrl(u))
        .catch((err) => console.warn('planet portrait failed', p.id, err))
    })
    io.observe(ref.current!)
    return () => {
      live = false
      io.disconnect()
    }
  }, [p, url, style])
  const pixel = usePrefs((s) => s.theme === 'pixel')
  return <span ref={ref} className="explorer-thumb">{url ? pixel ? <PixelPortrait url={url} /> : <img src={url} alt="" /> : <i className="explorer-thumb-wait" />}</span>
}

/** A portrait as pixel art (the Pixel theme): drawn small with few colours, shown with square pixels. */
function PixelPortrait({ url }: { url: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const img = new Image()
    img.onload = () => {
      const c = ref.current
      if (!c) return
      const ctx = c.getContext('2d', { willReadFrequently: true })!
      ctx.clearRect(0, 0, c.width, c.height)
      ctx.drawImage(img, 0, 0, c.width, c.height)
      pixelate(ctx, c.width, c.height)
    }
    img.src = url
  }, [url])
  return <canvas ref={ref} className="pixelated" width={36} height={36} />
}

function Viewer({ p, onClose, action }: { p: PlanetPreset; onClose: () => void; action?: { label: string; run?: () => void; disabled?: boolean } }) {
  const t = useT()
  const lang = usePrefs((s) => s.lang)
  const motion = usePrefs((s) => s.motion)
  const pixel = usePrefs((s) => s.theme === 'pixel')
  const style = usePrefs((s) => drawStyleOf(s.theme))
  const host = useRef<HTMLDivElement>(null)
  const stage = useRef<PlanetStage | null>(null)
  const [failed, setFailed] = useState(false)
  const tr = (x?: { en: string; ar: string }) => (x ? x[lang] : '')

  useEffect(() => {
    try {
      const q = deviceGraphics().quality
      const s = new PlanetStage(host.current!, { ...DEFAULT_SETTINGS, quality: q, preset: p.id, seed: p.seed, rotation: motion === 'reduced' ? 0 : 0.6, fpsCap: q === 'high' ? 0 : 30 }, { reducedMotion: motion === 'reduced', pixel: pixel ? PIXEL.viewer : 0, style })
      stage.current = s
      s.onLost = () => setFailed(true)
      return () => {
        s.dispose()
        stage.current = null
      }
    } catch (e) {
      console.warn('planet viewer unavailable', e)
      queueMicrotask(() => setFailed(true))
    }
    // the stage is made once; a new planet is applied below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(() => {
    stage.current?.apply({ preset: p.id, seed: p.seed })
    stage.current?.resetView()
  }, [p])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [onClose])

  // over the whole app (the page's own entry animation would otherwise contain it)
  return createPortal(
    <div className="explorer-view" role="dialog" aria-label={tr(p.name)}>
      <div className="explorer-stage" ref={host}>{failed && <p className="muted">{t('needs3d')}</p>}</div>
      <div className="card explorer-info">
        <div className="row between" style={{ alignItems: 'flex-start', gap: 10 }}>
          <div style={{ minWidth: 0 }}>
            <b className="sys-panel-title">{tr(p.name)}</b>
            {p.epithet && <div className="muted">{tr(p.epithet)}</div>}
            {p.tagline && <div className="small">{tr(p.tagline)}</div>}
          </div>
          <button className="btn sm" onClick={onClose}>
            {t('back')}
          </button>
        </div>
        {action && (
          <button className="btn pri" disabled={action.disabled} onClick={action.run}>
            {action.label}
          </button>
        )}
      </div>
    </div>,
    document.body,
  )
}
