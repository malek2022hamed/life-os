import { useEffect, useRef, useState } from 'react'
import { T } from '../db/repo'
import type { Block } from '../db/types'
import { localDay, useT } from '../lib/i18n'
import { useLive, useRepo } from '../state/data'
import { usePrefs } from '../state/prefs'
import { IcPlus } from '../ui/icons'
import { Check, ConfirmButton, Sheet, toast } from '../ui/kit'
import { go } from '../ui/router'
import { SessionList } from './Focus'

const HOUR_PX = 56
const DURS = [15, 30, 45, 60, 90, 120]

const parseDay = (d: string) => {
  const [y, m, dd] = d.split('-').map(Number)
  return new Date(y, m - 1, dd)
}
const addDays = (d: string, n: number) => {
  const x = parseDay(d)
  x.setDate(x.getDate() + n)
  return localDay(x)
}
const hhmm = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`

export function Calendar({ day: dayParam }: { day?: string }) {
  const t = useT()
  const repo = useRepo()
  const lang = usePrefs((p) => p.lang)
  const today = localDay()
  const day = dayParam ?? today
  const loc = lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB'
  // Week starts on Saturday (decision D10 default).
  const dow = (parseDay(day).getDay() + 1) % 7
  const weekStart = addDays(day, -dow)
  const week = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i))
  const [edit, setEdit] = useState<Partial<Block> | null>(null)
  const scroller = useRef<HTMLDivElement>(null)

  const data = useLive(
    async (r) => {
      const from = parseDay(day).getTime()
      const [blocks, weekBlocks, sessions] = await Promise.all([r.blocksOn(day), r.blocksBetween(week[0], week[6]), r.sessionsBetween(from, from + 86400000)])
      return { blocks, busy: new Set(weekBlocks.map((b) => b.day)), sessions }
    },
    [T.blocks, T.sessions],
    [day],
  )

  useEffect(() => {
    const now = new Date()
    const h = day === today ? Math.max(0, now.getHours() - 1) : 7
    scroller.current?.scrollTo({ top: h * HOUR_PX })
  }, [day, today])

  const nowMin = new Date().getHours() * 60 + new Date().getMinutes()

  return (
    <div className="page page-enter">
      <header className="row between">
        <div>
          <p className="eyebrow">{parseDay(day).toLocaleDateString(loc, { month: 'long', year: 'numeric' })}</p>
          <h1 className="h1">{t('calendar')}</h1>
        </div>
        <div className="row">
          {day !== today && <button className="btn sm" onClick={() => go({ name: 'calendar' }, true)}>{t('todayBtn')}</button>}
          <button className="btn pri sm" onClick={() => setEdit({ day, start_min: Math.min(23 * 60, (Math.floor(nowMin / 30) + 1) * 30), dur_min: 60 })}>
            <IcPlus /> {t('addBlock')}
          </button>
        </div>
      </header>

      <div className="week" role="tablist">
        <button className="icon-btn" aria-label="‹" onClick={() => go({ name: 'calendar', day: addDays(day, -7) }, true)}><span className="flip">‹</span></button>
        {week.map((d) => (
          <button key={d} role="tab" aria-selected={d === day} className={`wd ${d === today ? 'is-today' : ''}`} onClick={() => go({ name: 'calendar', day: d }, true)}>
            <span className="small muted">{parseDay(d).toLocaleDateString(loc, { weekday: lang === 'ar' ? 'narrow' : 'short' })}</span>
            <b>{parseDay(d).getDate()}</b>
            <i className={data?.busy.has(d) ? 'dot' : ''} />
          </button>
        ))}
        <button className="icon-btn" aria-label="›" onClick={() => go({ name: 'calendar', day: addDays(day, 7) }, true)}><span className="flip">›</span></button>
      </div>

      <div className="card timeline-wrap">
        {data && data.blocks.length === 0 && <p className="muted small" style={{ margin: '0 0 8px' }}>{t('emptyDay')}</p>}
        <div className="timeline" ref={scroller}>
          <div className="tl-inner" style={{ height: 24 * HOUR_PX }}>
            {Array.from({ length: 24 }, (_, h) => (
              <button key={h} className="tl-hour" style={{ top: h * HOUR_PX, height: HOUR_PX }} onClick={() => setEdit({ day, start_min: h * 60, dur_min: 60 })} aria-label={`${t('addBlock')} ${hhmm(h * 60)}`}>
                <span>{hhmm(h * 60)}</span>
              </button>
            ))}
            {day === today && <div className="tl-now" style={{ top: (nowMin / 60) * HOUR_PX }} />}
            {data?.blocks.map((b) => (
              <button
                key={b.id}
                className={`tl-block ${b.done_at ? 'done' : ''}`}
                style={{ top: (b.start_min / 60) * HOUR_PX, height: Math.max(22, (b.dur_min / 60) * HOUR_PX - 2) }}
                onClick={() => setEdit(b)}
              >
                <b>{b.title}</b>
                <span>{hhmm(b.start_min)}–{hhmm(Math.min(1439, b.start_min + b.dur_min))}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {data && data.sessions.length > 0 && (
        <section className="card">
          <h2 className="h2" style={{ marginBottom: 6 }}>{t('sessionsThisDay')}</h2>
          <SessionList list={data.sessions} />
        </section>
      )}

      {edit && <BlockSheet initial={edit} onClose={() => setEdit(null)} repo={repo} />}
    </div>
  )
}

function BlockSheet({ initial, onClose, repo }: { initial: Partial<Block>; onClose: () => void; repo: ReturnType<typeof useRepo> }) {
  const t = useT()
  const [title, setTitle] = useState(initial.title ?? '')
  const [taskId, setTaskId] = useState<string | null>(initial.task_id ?? null)
  const [day, setDay] = useState(initial.day ?? localDay())
  const [start, setStart] = useState(hhmm(initial.start_min ?? 9 * 60))
  const [dur, setDur] = useState(initial.dur_min ?? 60)
  const tasks = useLive((r) => r.openTasks(50), [T.tasks])
  const isNew = !initial.id

  const save = async () => {
    const [h, m] = start.split(':').map(Number)
    const start_min = h * 60 + m
    if (!title.trim() || Number.isNaN(start_min)) return
    try {
      if (isNew) await repo.createBlock({ title, day, start_min, dur_min: dur, task_id: taskId })
      else await repo.updateBlock(initial.id!, { title, day, start_min, dur_min: dur })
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
