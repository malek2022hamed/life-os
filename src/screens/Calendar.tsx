// The calendar: Day, Week, Month and Year views, like a phone's calendar app. Shows time blocks
// and tasks that have a due date. Weeks start on Saturday (D10). Swipe sideways (or the arrows)
// to move by one day / week / month / year; the last view used is kept (pref `calView`).
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { T, type TaskRow } from '../db/repo'
import type { Block } from '../db/types'
import { addDays, addMonths, locale, monthGrid, monthOf, parseDay, weekOf } from '../lib/days'
import { localDay, useT, type Key } from '../lib/i18n'
import { useLive, useRepo } from '../state/data'
import { usePrefs, type CalView } from '../state/prefs'
import { IcPlus } from '../ui/icons'
import { Check, ConfirmButton, Sheet, toast } from '../ui/kit'
import { ItemSheet } from '../ui/ItemSheet'
import { go } from '../ui/router'
import { SessionList } from './Focus'
import { RemindSelect } from '../ui/Remind'

const HOUR_PX = 56
const WEEK_HOUR_PX = 48
const DURS = [15, 30, 45, 60, 90, 120]
const VIEWS: CalView[] = ['day', 'week', 'month', 'year']

const hhmm = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`

/** Side-by-side lanes for blocks that overlap in time. */
function lanes(blocks: Block[]) {
  const out = new Map<string, { lane: number; of: number }>()
  const sorted = [...blocks].sort((a, b) => a.start_min - b.start_min || b.dur_min - a.dur_min)
  let group: { b: Block; lane: number }[] = []
  let groupEnd = -1
  const flush = () => {
    const of = Math.max(1, ...group.map((g) => g.lane + 1))
    for (const g of group) out.set(g.b.id, { lane: g.lane, of })
    group = []
  }
  for (const b of sorted) {
    if (b.start_min >= groupEnd && group.length) flush()
    const used = new Set(group.filter((g) => g.b.start_min + g.b.dur_min > b.start_min).map((g) => g.lane))
    let lane = 0
    while (used.has(lane)) lane++
    group.push({ b, lane })
    groupEnd = Math.max(groupEnd, b.start_min + b.dur_min)
  }
  if (group.length) flush()
  return out
}

export function Calendar({ day: dayParam }: { day?: string }) {
  const t = useT()
  const repo = useRepo()
  const lang = usePrefs((p) => p.lang)
  const view = usePrefs((p) => p.calView)
  const setPrefs = usePrefs((p) => p.set)
  const today = localDay()
  const day = dayParam ?? today
  const loc = locale(lang)
  const [edit, setEdit] = useState<Partial<Block> | null>(null)
  const [task, setTask] = useState<string | null>(null)

  // the range the current view shows
  const [from, to] = useMemo((): [string, string] => {
    if (view === 'day') return [day, day]
    if (view === 'week') return [weekOf(day), addDays(weekOf(day), 6)]
    if (view === 'month') {
      const g = monthGrid(day)
      return [g[0], g[41]]
    }
    return [`${day.slice(0, 4)}-01-01`, `${day.slice(0, 4)}-12-31`]
  }, [view, day])

  const data = useLive(
    async (r) => {
      const fromMs = parseDay(day).getTime()
      const [blocks, due, sessions] = await Promise.all([
        r.blocksBetween(from, to),
        r.dueBetween(from, to),
        view === 'day' ? r.sessionsBetween(fromMs, fromMs + 86400000) : Promise.resolve([]),
      ])
      const byDay = new Map<string, { blocks: Block[]; tasks: TaskRow[] }>()
      const at = (d: string) => byDay.get(d) ?? (byDay.set(d, { blocks: [], tasks: [] }), byDay.get(d)!)
      for (const b of blocks) at(b.day).blocks.push(b)
      for (const x of due) at(x.due_date!).tasks.push(x)
      return { byDay, sessions }
    },
    [T.blocks, T.sessions, T.tasks],
    [from, to, view, day],
  )

  const step = (n: number) => {
    const next = view === 'day' ? addDays(day, n) : view === 'week' ? addDays(day, 7 * n) : view === 'month' ? addMonths(day, n) : addMonths(day, 12 * n)
    go({ name: 'calendar', day: next }, true)
  }
  const pickView = (v: CalView) => setPrefs({ calView: v })
  const openDay = (d: string, v: CalView = 'day') => {
    setPrefs({ calView: v })
    go({ name: 'calendar', day: d }, true)
  }

  // swipe sideways to move (the direction follows the reading direction)
  const touch = useRef<{ x: number; y: number } | null>(null)
  const swipe = {
    onTouchStart: (e: React.TouchEvent) => (touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }),
    onTouchEnd: (e: React.TouchEvent) => {
      const s = touch.current
      touch.current = null
      if (!s) return
      const dx = e.changedTouches[0].clientX - s.x
      const dy = e.changedTouches[0].clientY - s.y
      if (Math.abs(dx) < 70 || Math.abs(dx) < Math.abs(dy) * 1.5) return
      const rtl = document.documentElement.dir === 'rtl'
      step((dx < 0) !== rtl ? 1 : -1)
    },
  }

  const d0 = parseDay(day)
  const title =
    view === 'day'
      ? d0.toLocaleDateString(loc, { weekday: 'long', day: 'numeric', month: 'long' })
      : view === 'week'
        ? weekTitle(weekOf(day), loc)
        : view === 'month'
          ? d0.toLocaleDateString(loc, { month: 'long', year: 'numeric' })
          : String(d0.getFullYear())
  const eyebrow = view === 'day' ? String(d0.getFullYear()) : view === 'year' ? t('calendar') : view === 'week' ? d0.toLocaleDateString(loc, { year: 'numeric' }) : t('calendar')
  const isNow = view === 'day' ? day === today : view === 'week' ? weekOf(day) === weekOf(today) : view === 'month' ? monthOf(day) === monthOf(today) : day.slice(0, 4) === today.slice(0, 4)
  const nowMin = new Date().getHours() * 60 + new Date().getMinutes()
  const newBlock = (d: string, start?: number) => setEdit({ day: d, start_min: start ?? Math.min(23 * 60, (Math.floor(nowMin / 30) + 1) * 30), dur_min: 60 })

  return (
    <div className="page page-enter cal-page">
      <header className="cal-head">
        <div className="grow">
          <p className="eyebrow">{eyebrow}</p>
          <h1 className="h1 cal-title">{title}</h1>
        </div>
        <button className="btn pri sm" onClick={() => newBlock(view === 'month' || view === 'day' ? day : isNow ? today : day)}>
          <IcPlus /> {t('addBlock')}
        </button>
      </header>

      <div className="cal-bar">
        <div className="seg" role="tablist" aria-label={t('calView')}>
          {VIEWS.map((v) => (
            <button key={v} role="tab" aria-selected={view === v} onClick={() => pickView(v)}>
              {t(`cv_${v}` as Key)}
            </button>
          ))}
        </div>
        <div className="row" style={{ gap: 6 }}>
          <button className="icon-btn" aria-label={t('calPrev')} title={t('calPrev')} onClick={() => step(-1)}>
            <span className="flip">‹</span>
          </button>
          <button className="btn sm" disabled={isNow && day === today} onClick={() => go({ name: 'calendar' }, true)}>
            {t('todayBtn')}
          </button>
          <button className="icon-btn" aria-label={t('calNext')} title={t('calNext')} onClick={() => step(1)}>
            <span className="flip">›</span>
          </button>
        </div>
      </div>

      <div className="cal-body" {...swipe}>
        {view === 'day' && data && (
          <DayView day={day} today={today} loc={loc} lang={lang} byDay={data.byDay} nowMin={nowMin} onBlock={setEdit} onNew={newBlock} onTask={setTask} onPick={(d) => go({ name: 'calendar', day: d }, true)} />
        )}
        {view === 'week' && data && <WeekView start={weekOf(day)} today={today} loc={loc} byDay={data.byDay} nowMin={nowMin} onBlock={setEdit} onNew={newBlock} onTask={setTask} onDay={(d) => openDay(d)} />}
        {view === 'month' && data && (
          <MonthView day={day} today={today} loc={loc} byDay={data.byDay} onPick={(d) => go({ name: 'calendar', day: d }, true)} onOpen={(d) => openDay(d)} onBlock={setEdit} onTask={setTask} onNew={newBlock} />
        )}
        {view === 'year' && data && <YearView year={d0.getFullYear()} today={today} loc={loc} byDay={data.byDay} onMonth={(d) => openDay(d, 'month')} onDay={(d) => openDay(d)} />}
      </div>

      {view === 'day' && data && data.sessions.length > 0 && (
        <section className="card">
          <h2 className="h2" style={{ marginBottom: 6 }}>{t('sessionsThisDay')}</h2>
          <SessionList list={data.sessions} />
        </section>
      )}

      {edit && <BlockSheet initial={edit} onClose={() => setEdit(null)} repo={repo} />}
      {task && <ItemSheet kind="task" id={task} onClose={() => setTask(null)} />}
    </div>
  )
}

function weekTitle(start: string, loc: string) {
  const a = parseDay(start)
  const b = parseDay(addDays(start, 6))
  const sameMonth = a.getMonth() === b.getMonth()
  const fa = a.toLocaleDateString(loc, sameMonth ? { day: 'numeric' } : { day: 'numeric', month: 'short' })
  const fb = b.toLocaleDateString(loc, { day: 'numeric', month: sameMonth ? 'long' : 'short' })
  return `${fa} – ${fb}`
}

type ByDay = Map<string, { blocks: Block[]; tasks: TaskRow[] }>

/** Tasks due that day, as an "all-day" row. */
function DueChips({ tasks, onTask, compact }: { tasks: TaskRow[]; onTask: (id: string) => void; compact?: boolean }) {
  const repo = useRepo()
  if (!tasks.length) return null
  return (
    <div className={`due-chips ${compact ? 'compact' : ''}`}>
      {tasks.map((x) => (
        <span key={x.id} className={`due-chip ${x.done_at ? 'done' : ''}`}>
          {!compact && <Check checked={!!x.done_at} label={x.title} onChange={(v) => repo.setTaskDone(x.id, v)} />}
          <button type="button" onClick={() => onTask(x.id)} title={x.title}>
            {x.due_min != null && <b>{hhmm(x.due_min)} </b>}
            {x.title}
          </button>
        </span>
      ))}
    </div>
  )
}

function Timeline({ children, height, scrollTo, deps }: { children: ReactNode; height: number; scrollTo: number; deps: unknown[] }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    ref.current?.scrollTo({ top: scrollTo })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
  return (
    <div className="timeline" ref={ref}>
      <div className="tl-inner" style={{ height }}>
        {children}
      </div>
    </div>
  )
}

function DayView({ day, today, loc, lang, byDay, nowMin, onBlock, onNew, onTask, onPick }: {
  day: string; today: string; loc: string; lang: string; byDay: ByDay; nowMin: number
  onBlock: (b: Block) => void; onNew: (d: string, start?: number) => void; onTask: (id: string) => void; onPick: (d: string) => void
}) {
  const t = useT()
  const week = Array.from({ length: 7 }, (_, i) => addDays(weekOf(day), i))
  const here = byDay.get(day) ?? { blocks: [], tasks: [] }
  const lane = lanes(here.blocks)
  const busy = useLive((r) => r.blocksBetween(week[0], week[6]).then((b) => new Set(b.map((x) => x.day))), [T.blocks], [week[0]])
  return (
    <>
      <div className="week" role="tablist">
        {week.map((d) => (
          <button key={d} role="tab" aria-selected={d === day} className={`wd ${d === today ? 'is-today' : ''}`} onClick={() => onPick(d)}>
            <span className="small muted">{parseDay(d).toLocaleDateString(loc, { weekday: lang === 'ar' ? 'narrow' : 'short' })}</span>
            <b>{parseDay(d).getDate()}</b>
            <i className={busy?.has(d) ? 'dot' : ''} />
          </button>
        ))}
      </div>
      <div className="card timeline-wrap">
        <DueChips tasks={here.tasks} onTask={onTask} />
        {here.blocks.length === 0 && here.tasks.length === 0 && <p className="muted small" style={{ margin: '0 0 8px' }}>{t('emptyDay')}</p>}
        <Timeline height={24 * HOUR_PX} scrollTo={(day === today ? Math.max(0, new Date().getHours() - 1) : 7) * HOUR_PX} deps={[day, today]}>
          {Array.from({ length: 24 }, (_, h) => (
            <button key={h} className="tl-hour" style={{ top: h * HOUR_PX, height: HOUR_PX }} onClick={() => onNew(day, h * 60)} aria-label={`${t('addBlock')} ${hhmm(h * 60)}`}>
              <span>{hhmm(h * 60)}</span>
            </button>
          ))}
          {day === today && <div className="tl-now" style={{ top: (nowMin / 60) * HOUR_PX }} />}
          {here.blocks.map((b) => {
            const l = lane.get(b.id) ?? { lane: 0, of: 1 }
            return (
              <button
                key={b.id}
                className={`tl-block ${b.done_at ? 'done' : ''}`}
                style={{
                  top: (b.start_min / 60) * HOUR_PX,
                  height: Math.max(22, (b.dur_min / 60) * HOUR_PX - 2),
                  insetInlineStart: `calc(54px + (100% - 58px) * ${l.lane / l.of})`,
                  width: `calc((100% - 58px) / ${l.of} - 2px)`,
                }}
                onClick={() => onBlock(b)}
              >
                <b>{b.title}</b>
                <span>{hhmm(b.start_min)}–{hhmm(Math.min(1439, b.start_min + b.dur_min))}</span>
              </button>
            )
          })}
        </Timeline>
      </div>
    </>
  )
}

function WeekView({ start, today, loc, byDay, nowMin, onBlock, onNew, onTask, onDay }: {
  start: string; today: string; loc: string; byDay: ByDay; nowMin: number
  onBlock: (b: Block) => void; onNew: (d: string, start?: number) => void; onTask: (id: string) => void; onDay: (d: string) => void
}) {
  const t = useT()
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i))
  const anyDue = days.some((d) => byDay.get(d)?.tasks.length)
  return (
    <div className="card wk">
      <div className="wk-head">
        <span />
        {days.map((d) => (
          <button key={d} className={`wk-day ${d === today ? 'is-today' : ''}`} onClick={() => onDay(d)} aria-label={parseDay(d).toLocaleDateString(loc, { weekday: 'long', day: 'numeric', month: 'long' })}>
            <span className="small muted">{parseDay(d).toLocaleDateString(loc, { weekday: loc.startsWith('ar') && innerWidth < 700 ? 'narrow' : 'short' })}</span>
            <b>{parseDay(d).getDate()}</b>
          </button>
        ))}
      </div>
      {anyDue && (
        <div className="wk-allday">
          <span className="small muted">{t('allDay')}</span>
          {days.map((d) => (
            <div key={d}>
              <DueChips tasks={byDay.get(d)?.tasks ?? []} onTask={onTask} compact />
            </div>
          ))}
        </div>
      )}
      <Timeline height={24 * WEEK_HOUR_PX} scrollTo={7 * WEEK_HOUR_PX} deps={[start]}>
        <div className="wk-grid" style={{ height: 24 * WEEK_HOUR_PX }}>
          <div className="wk-hours">
            {Array.from({ length: 24 }, (_, h) => (
              <span key={h} style={{ top: h * WEEK_HOUR_PX }}>{hhmm(h * 60)}</span>
            ))}
          </div>
          {days.map((d) => {
            const blocks = byDay.get(d)?.blocks ?? []
            const lane = lanes(blocks)
            return (
              <div key={d} className={`wk-col ${d === today ? 'is-today' : ''}`}>
                {Array.from({ length: 24 }, (_, h) => (
                  <button key={h} className="wk-slot" style={{ top: h * WEEK_HOUR_PX, height: WEEK_HOUR_PX }} onClick={() => onNew(d, h * 60)} aria-label={`${t('addBlock')} ${d} ${hhmm(h * 60)}`} />
                ))}
                {d === today && <div className="tl-now" style={{ top: (nowMin / 60) * WEEK_HOUR_PX }} />}
                {blocks.map((b) => {
                  const l = lane.get(b.id) ?? { lane: 0, of: 1 }
                  return (
                    <button
                      key={b.id}
                      className={`wk-block ${b.done_at ? 'done' : ''}`}
                      style={{ top: (b.start_min / 60) * WEEK_HOUR_PX, height: Math.max(18, (b.dur_min / 60) * WEEK_HOUR_PX - 2), insetInlineStart: `${Math.min(l.lane, 3) * 22}%`, width: `${100 - Math.min(l.lane, 3) * 22}%`, zIndex: 1 + l.lane }}
                      onClick={() => onBlock(b)}
                      title={`${hhmm(b.start_min)} ${b.title}`}
                    >
                      <b>{b.title}</b>
                      <span>{hhmm(b.start_min)}</span>
                    </button>
                  )
                })}
              </div>
            )
          })}
        </div>
      </Timeline>
    </div>
  )
}

function weekdayNames(loc: string, style: 'short' | 'narrow') {
  // 2000-01-01 was a Saturday
  return Array.from({ length: 7 }, (_, i) => new Date(2000, 0, 1 + i).toLocaleDateString(loc, { weekday: style }))
}

function MonthView({ day, today, loc, byDay, onPick, onOpen, onBlock, onTask, onNew }: {
  day: string; today: string; loc: string; byDay: ByDay
  onPick: (d: string) => void; onOpen: (d: string) => void; onBlock: (b: Block) => void; onTask: (id: string) => void; onNew: (d: string) => void
}) {
  const t = useT()
  const grid = monthGrid(day)
  const month = day.slice(0, 7)
  // Arabic short names are whole words: on a phone they do not fit seven across
  const names = weekdayNames(loc, loc.startsWith('ar') && innerWidth < 700 ? 'narrow' : 'short')
  const sel = byDay.get(day) ?? { blocks: [], tasks: [] }
  // only as many rows as the month needs (5 or 6)
  const rows = grid[35].slice(0, 7) === month ? 6 : 5
  return (
    <>
      <div className="card mo">
        <div className="mo-names">
          {names.map((n, i) => (
            <span key={i} className="small muted">{n}</span>
          ))}
        </div>
        <div className="mo-grid" style={{ gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))` }}>
          {grid.slice(0, rows * 7).map((d) => {
            const e = byDay.get(d)
            const items = [...(e?.blocks ?? []).map((b) => ({ k: b.id, title: b.title, time: hhmm(b.start_min), done: !!b.done_at, kind: 'b' as const })), ...(e?.tasks ?? []).map((x) => ({ k: x.id, title: x.title, time: x.due_min != null ? hhmm(x.due_min) : '', done: !!x.done_at, kind: 't' as const }))]
            return (
              <button
                key={d}
                className={`mo-cell ${d.slice(0, 7) !== month ? 'out' : ''} ${d === today ? 'is-today' : ''}`}
                aria-pressed={d === day}
                onClick={() => (d === day ? onOpen(d) : onPick(d))}
                aria-label={`${parseDay(d).toLocaleDateString(loc, { weekday: 'long', day: 'numeric', month: 'long' })}${items.length ? ` · ${items.length}` : ''}`}
              >
                <b className="mo-num">{parseDay(d).getDate()}</b>
                <span className="mo-items">
                  {items.slice(0, 3).map((it) => (
                    <i key={it.k} className={`mo-ev ${it.kind} ${it.done ? 'done' : ''}`}>
                      {it.title}
                    </i>
                  ))}
                  {items.length > 3 && <i className="mo-more">+{items.length - 3}</i>}
                </span>
                <span className="mo-dots" aria-hidden="true">
                  {items.slice(0, 4).map((it) => (
                    <i key={it.k} className={it.kind} />
                  ))}
                </span>
              </button>
            )
          })}
        </div>
      </div>

      <section className="card stack agenda">
        <div className="row between">
          <h2 className="h2">{parseDay(day).toLocaleDateString(loc, { weekday: 'long', day: 'numeric', month: 'long' })}</h2>
          <div className="row" style={{ gap: 6 }}>
            <button className="btn sm" onClick={() => onOpen(day)}>{t('openDay')}</button>
            <button className="icon-btn" aria-label={t('addBlock')} title={t('addBlock')} onClick={() => onNew(day)}>
              <IcPlus />
            </button>
          </div>
        </div>
        <DueChips tasks={sel.tasks} onTask={onTask} />
        {sel.blocks.length === 0 && sel.tasks.length === 0 ? (
          <p className="muted small" style={{ margin: 0 }}>{t('emptyDay')}</p>
        ) : (
          <ul className="agenda-list">
            {sel.blocks.map((b) => (
              <li key={b.id}>
                <button className={`agenda-item ${b.done_at ? 'done' : ''}`} onClick={() => onBlock(b)}>
                  <span className="agenda-time">{hhmm(b.start_min)}<br /><span className="muted">{hhmm(Math.min(1439, b.start_min + b.dur_min))}</span></span>
                  <b className="grow">{b.title}</b>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  )
}

function YearView({ year, today, loc, byDay, onMonth, onDay }: { year: number; today: string; loc: string; byDay: ByDay; onMonth: (d: string) => void; onDay: (d: string) => void }) {
  const names = weekdayNames(loc, 'narrow')
  return (
    <ul className="yr">
      {Array.from({ length: 12 }, (_, m) => {
        const first = `${year}-${String(m + 1).padStart(2, '0')}-01`
        const grid = monthGrid(first)
        const ym = first.slice(0, 7)
        const isThis = today.slice(0, 7) === ym
        return (
          <li key={m} className={`card yr-month ${isThis ? 'is-now' : ''}`}>
            <button className="yr-name" onClick={() => onMonth(first)}>
              {parseDay(first).toLocaleDateString(loc, { month: 'long' })}
            </button>
            <div className="yr-grid">
              {names.map((n, i) => (
                <span key={'n' + i} className="yr-wd">{n}</span>
              ))}
              {grid.map((d, i) =>
                d.slice(0, 7) !== ym ? (
                  <span key={i} />
                ) : (
                  <button key={d} className={`yr-day ${d === today ? 'is-today' : ''} ${byDay.has(d) ? 'busy' : ''}`} onClick={() => onDay(d)} aria-label={parseDay(d).toLocaleDateString(loc, { day: 'numeric', month: 'long' })}>
                    {parseDay(d).getDate()}
                  </button>
                ),
              )}
            </div>
          </li>
        )
      })}
    </ul>
  )
}

function BlockSheet({ initial, onClose, repo }: { initial: Partial<Block>; onClose: () => void; repo: ReturnType<typeof useRepo> }) {
  const t = useT()
  const [title, setTitle] = useState(initial.title ?? '')
  const [taskId, setTaskId] = useState<string | null>(initial.task_id ?? null)
  const [day, setDay] = useState(initial.day ?? localDay())
  const [start, setStart] = useState(hhmm(initial.start_min ?? 9 * 60))
  const [dur, setDur] = useState(initial.dur_min ?? 60)
  const [remind, setRemind] = useState<number | null>(initial.remind ?? null)
  const tasks = useLive((r) => r.openTasks(50), [T.tasks])
  const isNew = !initial.id

  const save = async () => {
    const [h, m] = start.split(':').map(Number)
    const start_min = h * 60 + m
    if (!title.trim() || Number.isNaN(start_min)) return
    try {
      if (isNew) await repo.createBlock({ title, day, start_min, dur_min: dur, task_id: taskId, remind })
      else await repo.updateBlock(initial.id!, { title, day, start_min, dur_min: dur, remind })
      onClose()
    } catch (e) {
      toast(String((e as Error).message))
    }
  }

  return (
    <Sheet title={isNew ? t('addBlock') : t('edit')} onClose={onClose}>
      <form className="stack" onSubmit={(e) => (e.preventDefault(), save())}>
        <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t('blockTitle')} aria-label={t('blockTitle')} maxLength={500} />
        {isNew && tasks && tasks.length > 0 && (
          <select
            className="input"
            value={taskId ?? ''}
            aria-label={t('fromTask')}
            onChange={(e) => {
              const tk = tasks.find((x) => x.id === e.target.value)
              setTaskId(tk?.id ?? null)
              if (tk) setTitle(tk.title)
            }}
          >
            <option value="">{t('fromTask')}…</option>
            {tasks.map((x) => <option key={x.id} value={x.id}>{x.title}</option>)}
          </select>
        )}
        <div className="row">
          <label className="field grow"><span>{t('day')}</span><input className="input" type="date" value={day} onChange={(e) => e.target.value && setDay(e.target.value)} /></label>
          <label className="field grow"><span>{t('start')}</span><input className="input" type="time" value={start} onChange={(e) => e.target.value && setStart(e.target.value)} /></label>
        </div>
        <div className="field">
          <span>{t('duration')}</span>
          <div className="pills">
            {DURS.map((d) => <button type="button" key={d} className="pill" aria-pressed={dur === d} onClick={() => setDur(d)}>{d} {t('minutes')}</button>)}
          </div>
        </div>
        <RemindSelect value={remind} onChange={setRemind} />
        <button className="btn pri block" disabled={!title.trim()}>{t('save')}</button>
      </form>
      {!isNew && (
        <>
          <div className="row">
            <Check checked={!!initial.done_at} label={t('markDone')} onChange={async (v) => (await repo.updateBlock(initial.id!, { done: v }), onClose())} />
            <span>{initial.done_at ? t('markUndone') : t('markDone')}</span>
          </div>
          <ConfirmButton className="block" onConfirm={async () => (await repo.deleteBlock(initial.id!), onClose())}>{t('delete')}</ConfirmButton>
        </>
      )}
    </Sheet>
  )
}

