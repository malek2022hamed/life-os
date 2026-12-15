// Insights: a plain description of where your time went. No scores, no judgements.
import { useEffect, useState } from 'react'
import { T, weekStart } from '../db/repo'
import { fmtDate, localDay, useT, type Key } from '../lib/i18n'
import { useLive, useRepo } from '../state/data'
import { usePrefs } from '../state/prefs'
import { ModuleHeader } from '../ui/ModuleHeader'
import { Planet, type PlanetKind } from '../ui/Planet'
import { diveTo } from '../ui/dive'
import { atmOf } from '../ui/Planet'
import type { Route } from '../ui/router'

const BUILTIN = ['projects', 'learning', 'fitness', 'hobbies', 'library', 'focus'] as const
const DAY = 86400000

export function Insights() {
  const t = useT()
  const lang = usePrefs((p) => p.lang)
  const theme = usePrefs((p) => p.theme)
  const [days, setDays] = useState(7)
  const data = useLive(
    async (r) => {
      const now = Date.now()
      const [time, worlds] = await Promise.all([r.timeByBody(now - days * DAY, now + 1), r.listWorlds()])
      return { time, worlds }
    },
    [T.sessions, T.worlds],
    [days],
  )
  if (!data) return null
  const { time, worlds } = data
  const total = time.bodies.reduce((a, b) => a + b.min, 0)
  const max = Math.max(1, ...time.bodies.map((b) => b.min))
  const label = (k: string) => ((BUILTIN as readonly string[]).includes(k) ? t(k as Key) : (worlds.find((w) => w.id === k)?.title ?? '—'))
  const kind = (k: string): PlanetKind => ((BUILTIN as readonly string[]).includes(k) ? (k as PlanetKind) : (worlds.find((w) => w.id === k)?.style ?? 'ocean'))
  const route = (k: string): Route => ((BUILTIN as readonly string[]).includes(k) ? ({ name: k } as Route) : { name: 'world', id: k })
  const s = time.sessions
  const evening = s.filter((x) => x.hour >= 18).length
  const morning = s.filter((x) => x.hour < 12).length
  const longest = s.reduce<(typeof s)[number] | null>((a, x) => (!a || x.min > a.min ? x : a), null)
  const perDay = Array.from({ length: 7 }, (_, d) => s.filter((x) => x.day === d).length)
  const topDay = perDay.indexOf(Math.max(...perDay))
  const dayName = (d: number) => new Date(2024, 0, 7 + d).toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-GB', { weekday: 'long' })

  return (
    <div className="page page-enter">
      <ModuleHeader space="insights" title={t('insights')} sub={t('insightsSub')} back={{ name: 'spaces' }} />

      <div className="pills" role="group">
        {[7, 30, 90].map((d) => (
          <button key={d} className="pill" aria-pressed={days === d} onClick={() => setDays(d)}>{t('lastNDays', { n: d })}</button>
        ))}
      </div>

      <div className="wstats">
        <div><b>{total}</b><span>{t('minutes')}</span></div>
        <div><b>{s.length}</b><span>{t('sessionsN')}</span></div>
        <div><b>{time.bodies.length}</b><span>{t('worldsTouched')}</span></div>
      </div>

      <section className="card stack">
        <h2 className="h2" style={{ margin: 0 }}>{t('timeByWorld')}</h2>
        {time.bodies.length === 0 ? (
          <p className="muted small" style={{ margin: 0 }}>{t('noLogs')}</p>
        ) : (
          <ul className="hbars">
            {time.bodies.map((b, i) => (
              <li key={b.body} style={{ ['--i' as string]: i }}>
                <button className="hbar" onClick={(e) => diveTo(e.currentTarget.querySelector('canvas') ?? e.currentTarget, atmOf(theme, kind(b.body)), route(b.body))}>
                  <Planet kind={kind(b.body)} size={26} />
                  <span className="hbar-l">{label(b.body)}</span>
                  <span className="hbar-t"><i style={{ width: `${(b.min / max) * 100}%`, ['--bc' as string]: atmOf(theme, kind(b.body)) }} /></span>
                  <span className="muted small">{t('minN', { n: b.min })}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {s.length > 0 && (
        <section className="card stack">
          <h2 className="h2" style={{ margin: 0 }}>{t('patterns')}</h2>
          <ul className="exl">
            <li><span>{t('patEvening', { a: evening, n: s.length })}</span></li>
            <li><span>{t('patMorning', { a: morning, n: s.length })}</span></li>
            {longest && <li><span>{t('patLongest', { m: longest.min, l: longest.label || t('focus') })}</span></li>}
            <li><span>{t('patTopDay', { d: dayName(topDay), n: perDay[topDay] })}</span></li>
          </ul>
          <p className="muted small" style={{ margin: 0 }}>{t('insightsNote')}</p>
        </section>
      )}

      <WeeklyReview />
    </div>
  )
}

function WeeklyReview() {
  const t = useT()
  const repo = useRepo()
  const lang = usePrefs((p) => p.lang)
  const week = localDay(new Date(weekStart(Date.now())))
  const data = useLive(async (r) => ({ cur: await r.getReview(week), past: await r.recentReviews(6) }), [T.reviews], [week])
  const [f, setF] = useState({ went_well: '', stuck: '', next_main: '' })
  useEffect(() => {
    if (data?.cur) setF({ went_well: data.cur.went_well, stuck: data.cur.stuck, next_main: data.cur.next_main })
  }, [data?.cur])
  if (!data) return null
  const save = (k: keyof typeof f) => (data.cur?.[k] ?? '') !== f[k] && repo.saveReview(week, { [k]: f[k] })
  const Q = ([
    ['went_well', 'rvWell'],
    ['stuck', 'rvStuck'],
    ['next_main', 'rvNext'],
  ] as const)
  return (
    <section className="card stack">
      <div className="row between">
        <h2 className="h2" style={{ margin: 0 }}>{t('weeklyReview')}</h2>
        <span className="muted small">{t('weekOf', { d: fmtDate(week, lang) })}</span>
      </div>
      {Q.map(([k, label]) => (
        <label key={k} className="field">
          <span>{t(label)}</span>
          <textarea className="input" rows={2} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} onBlur={() => save(k)} />
        </label>
      ))}
      {data.past.filter((p) => p.week !== week).length > 0 && (
        <details className="past">
          <summary>{t('pastReviews')}</summary>
          <ul className="exl">
            {data.past
              .filter((p) => p.week !== week)
              .map((p) => (
                <li key={p.id} style={{ display: 'block' }}>
                  <b className="small">{t('weekOf', { d: fmtDate(p.week, lang) })}</b>
                  {p.went_well && <p className="small" style={{ margin: '4px 0 0' }}>✓ {p.went_well}</p>}
                  {p.stuck && <p className="small muted" style={{ margin: '2px 0 0' }}>⨯ {p.stuck}</p>}
                  {p.next_main && <p className="small" style={{ margin: '2px 0 0' }}>→ {p.next_main}</p>}
                </li>
              ))}
          </ul>
        </details>
      )}
    </section>
  )
}
