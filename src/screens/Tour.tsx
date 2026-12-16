// First-run walkthrough: a few short animated scenes that show what the app does, drawn with the
// app's own planets in the chosen theme. Swipe, arrow keys or the buttons move between scenes;
// Esc or "Skip" closes it. Shown once (prefs.tourSeen); Settings can play it again.
// The scenes are illustrations of real features, not working controls.
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useT, type Key } from '../lib/i18n'
import { usePrefs } from '../state/prefs'
import { Planet, type BuiltinKind } from '../ui/Planet'

const WORLDS: BuiltinKind[] = ['projects', 'learning', 'fitness', 'hobbies', 'library', 'insights']

function Hello() {
  return (
    <div className="ts-orbit" aria-hidden="true">
      <i className="ts-sun" />
      {(['projects', 'learning', 'hobbies'] as BuiltinKind[]).map((k, i) => (
        <div key={k} className="ts-ring" style={{ ['--i' as string]: i }}>
          <span className="ts-on-ring"><Planet kind={k} size={[34, 28, 40][i]} /></span>
        </div>
      ))}
    </div>
  )
}

function Worlds() {
  const t = useT()
  return (
    <div className="ts-worlds" aria-hidden="true">
      {WORLDS.map((k, i) => (
        <div key={k} className="ts-world" style={{ ['--i' as string]: i }}>
          <span className="ts-bob"><Planet kind={k} size={54} /></span>
          <span className="small">{t(k as Key)}</span>
        </div>
      ))}
    </div>
  )
}

function Dive() {
  return (
    <div className="ts-dive" aria-hidden="true">
      <span className="ts-dive-p"><Planet kind="hobbies" size={70} /></span>
      <div className="ts-dive-card card">
        <b className="ts-bar" style={{ width: '60%' }} />
        <b className="ts-bar thin" style={{ width: '85%' }} />
        <b className="ts-bar thin" style={{ width: '45%' }} />
      </div>
    </div>
  )
}

function TodayScene() {
  return (
    <div className="ts-today card" aria-hidden="true">
      {[78, 56, 68].map((w, i) => (
        <div key={i} className="ts-task" style={{ ['--i' as string]: i }}>
          <i className="ts-check" />
          <b className="ts-bar" style={{ width: `${w}%` }}><s /></b>
        </div>
      ))}
    </div>
  )
}

function FocusScene({ live }: { live: boolean }) {
  const [m, setM] = useState(25)
  useEffect(() => {
    if (!live) return
    const id = setInterval(() => setM((x) => (x <= 0 ? 25 : x - 1)), 320)
    return () => clearInterval(id)
  }, [live])
  return (
    <div className="ts-focus" aria-hidden="true">
      <svg viewBox="0 0 120 120">
        <circle cx="60" cy="60" r="52" className="ts-track" />
        <circle cx="60" cy="60" r="52" className="ts-fill" style={{ strokeDashoffset: 327 * (1 - m / 25) }} />
      </svg>
      <b>{String(m).padStart(2, '0')}:00</b>
    </div>
  )
}

function LinksScene() {
  return (
    <div className="ts-links" aria-hidden="true">
      <svg viewBox="0 0 300 190" preserveAspectRatio="none">
        <path d="M60 50 C120 20 180 30 240 60" />
        <path d="M240 60 C230 110 190 140 150 150" style={{ animationDelay: '0.6s' }} />
        <path d="M60 50 C70 100 100 140 150 150" style={{ animationDelay: '1.2s' }} />
      </svg>
      <span style={{ left: '20%', top: '26%' }}><Planet kind="projects" size={40} /></span>
      <span style={{ left: '80%', top: '32%' }}><Planet kind="library" size={36} /></span>
      <span style={{ left: '50%', top: '79%' }}><Planet kind="learning" size={38} /></span>
    </div>
  )
}

function YoursScene() {
  return (
    <div className="ts-yours" aria-hidden="true">
      <svg viewBox="0 0 48 48" className="ts-ico">
        <rect x="13" y="4" width="22" height="40" rx="4" />
        <path d="M20 24v-3a4 4 0 0 1 8 0v3M18 24h12v8H18z" />
      </svg>
      <div className="ts-wire"><i /><i /><i /></div>
      <svg viewBox="0 0 48 48" className="ts-ico">
        <path d="M14 36h22a8 8 0 0 0 1-16 11 11 0 0 0-21-2 9 9 0 0 0-2 18z" />
      </svg>
    </div>
  )
}

type Slide = { title: Key; body: Key; scene: (live: boolean) => ReactNode }
const SLIDES: Slide[] = [
  { title: 'tourHello', body: 'tourHelloB', scene: () => <Hello /> },
  { title: 'tourWorlds', body: 'tourWorldsB', scene: () => <Worlds /> },
  { title: 'tourDive', body: 'tourDiveB', scene: () => <Dive /> },
  { title: 'tourToday', body: 'tourTodayB', scene: () => <TodayScene /> },
  { title: 'tourFocus', body: 'tourFocusB', scene: (live) => <FocusScene live={live} /> },
  { title: 'tourLinks', body: 'tourLinksB', scene: () => <LinksScene /> },
  { title: 'tourYours', body: 'tourYoursB', scene: () => <YoursScene /> },
]

export function Tour() {
  const t = useT()
  const { name, lang, motion, set } = usePrefs()
  const [i, setI] = useState(0)
  const [dir, setDir] = useState(1)
  const nextRef = useRef<HTMLButtonElement>(null)
  const startX = useRef<number | null>(null)
  const last = i === SLIDES.length - 1
  const done = () => set({ tourSeen: true })
  const goTo = (n: number) => {
    if (n < 0 || n >= SLIDES.length) return
    setDir(n > i ? 1 : -1)
    setI(n)
  }

  useEffect(() => {
    nextRef.current?.focus()
  }, [])
  useEffect(() => {
    const rtl = lang === 'ar'
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') done()
      if (e.key === 'ArrowRight') goTo(i + (rtl ? -1 : 1))
      if (e.key === 'ArrowLeft') goTo(i + (rtl ? 1 : -1))
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  })

  const s = SLIDES[i]
  const title = s.title === 'tourHello' && name ? t('tourHelloName', { n: name }) : t(s.title)
  return (
    <div
      className="tour"
      role="dialog"
      aria-modal="true"
      aria-label={t('tourLabel')}
      onPointerDown={(e) => (startX.current = e.clientX)}
      onPointerUp={(e) => {
        if (startX.current == null) return
        const dx = e.clientX - startX.current
        startX.current = null
        if (Math.abs(dx) < 50) return
        const forward = lang === 'ar' ? dx > 0 : dx < 0
        goTo(i + (forward ? 1 : -1))
      }}
    >
      <button className="btn ghost sm tour-skip" onClick={done}>{t('tourSkip')}</button>
      <div className="tour-slide" key={i} style={{ ['--d' as string]: dir }}>
        <div className="tour-scene">{s.scene(motion !== 'reduced')}</div>
        <div className="tour-text" aria-live="polite">
          <h2 className="h1">{title}</h2>
          <p className="muted">{t(s.body)}</p>
        </div>
      </div>
      <div className="tour-nav">
        <button className="btn" onClick={() => goTo(i - 1)} disabled={i === 0} style={{ visibility: i === 0 ? 'hidden' : undefined }}>
          {t('back')}
        </button>
        <div className="tour-dots" role="tablist" aria-label={t('tourLabel')}>
          {SLIDES.map((_, n) => (
            <button key={n} role="tab" aria-selected={n === i} aria-label={`${n + 1} / ${SLIDES.length}`} onClick={() => goTo(n)} />
          ))}
        </div>
        <button ref={nextRef} className="btn pri" onClick={() => (last ? done() : goTo(i + 1))}>
          {last ? t('tourStart') : t('tourNext')}
        </button>
      </div>
    </div>
  )
}
