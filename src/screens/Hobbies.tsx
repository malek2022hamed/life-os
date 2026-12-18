import { useState } from 'react'
import { ITEM_STATUSES, LOOK_GROUPS, T, type Hobby, type HobbyItem, type WorldStyle } from '../db/repo'
import { TEMPLATES, templateOf, tr, type Section, type Template } from '../lib/hobbies'
import { useT, type Key } from '../lib/i18n'
import { useLive, useRepo } from '../state/data'
import { usePrefs, type Lang } from '../state/prefs'
import { Details, WorldPicker } from '../ui/Details'
import { IcClock, IcEdit, IcPlay, IcPlus, Svg } from '../ui/icons'
import { AddRow, Bar, Check, ConfirmButton, Empty, Sheet } from '../ui/kit'
import { LinksCard } from '../ui/Links'
import { BackBtn, ModuleHeader } from '../ui/ModuleHeader'
import { Planet } from '../ui/Planet'
import { PlanetBadge } from '../ui/Planet3D'
import { go } from '../ui/router'
import { startFocus } from '../ui/session'
import { LogTimeSheet, TimeLog } from '../ui/TimeLog'
import { StoppedAtField } from './Learning'

const WEEK = [6, 0, 1, 2, 3, 4, 5]
const dayName = (d: number, lang: Lang) => new Date(2024, 0, 7 + d).toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-GB', { weekday: lang === 'ar' ? 'long' : 'short' })
const shortDay = (d: number, lang: Lang) => new Date(2024, 0, 7 + d).toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-GB', { weekday: 'narrow' })
const parseDays = (s: string) => (s ? s.split(',').map(Number) : [])

export function Hobbies() {
  const t = useT()
  const lang = usePrefs((p) => p.lang)
  const list = useLive((r) => r.listHobbies(), [T.hobbies, T.hobbyItems, T.sessions])
  const [adding, setAdding] = useState(false)
  if (!list) return null
  const today = new Date().getDay()
  const weekMin = list.reduce((a, h) => a + h.week_min, 0)
  return (
    <div className="page page-enter">
      <ModuleHeader space="hobbies" title={t('hobbies')} sub={t('hobbiesSub')} back={{ name: 'spaces' }}>
        <button className="btn pri sm" onClick={() => setAdding(true)}>
          <IcPlus /> {t('addHobby')}
        </button>
      </ModuleHeader>

      {list.length === 0 ? (
        <Empty title={t('noHobbies')} body={t('noHobbiesBody')}>
          <button className="btn pri" onClick={() => setAdding(true)}>
            <IcPlus /> {t('addHobby')}
          </button>
        </Empty>
      ) : (
        <>
          <div className="wstats">
            <div><b>{list.filter((h) => h.status === 'active').length}</b><span>{t('activeN')}</span></div>
            <div><b>{list.filter((h) => parseDays(h.days).includes(today)).length}</b><span>{t('todayN')}</span></div>
            <div><b>{weekMin}</b><span>{t('minThisWeek')}</span></div>
          </div>
          <div className="stack">
            {list.map((h, n) => (
              <HobbyCard key={h.id} h={h} n={n} lang={lang} />
            ))}
          </div>
        </>
      )}
      {adding && <NewHobbySheet onClose={() => setAdding(false)} />}
    </div>
  )
}

function HobbyCard({ h, n, lang }: { h: Hobby; n: number; lang: Lang }) {
  const t = useT()
  const repo = useRepo()
  const tpl = templateOf(h.template)
  const days = parseDays(h.days)
  const today = new Date().getDay()
  return (
    <article className={`card hobbycard s-${h.status}`} style={{ ['--i' as string]: n }}>
      <button className="hobby-open" onClick={() => go({ name: 'hobby', id: h.id })}>
        <PlanetBadge kind={h.style as WorldStyle} size={54} />
        <span className="grow" style={{ minWidth: 0 }}>
          <span className="row" style={{ gap: 6 }}>
            <span className="tpl-ic"><Svg d={tpl.icon} /></span>
            <b className="hobby-title">{h.title}</b>
          </span>
          <small className="muted">
            {tr(tpl.name, lang)} · {t(`st_${h.status}` as Key)}
            {h.stopped_at ? ` · ${h.stopped_at}` : ''}
          </small>
        </span>
      </button>
      {days.length > 0 && (
        <div className="weekdots" aria-label={t('days')}>
          {WEEK.map((d) => (
            <span key={d} className={`${days.includes(d) ? 'on' : ''} ${d === today ? 'today' : ''}`}>{shortDay(d, lang)}</span>
          ))}
        </div>
      )}
      {h.weekly_min > 0 ? (
        <div className="stack" style={{ gap: 4 }}>
          <Bar value={Math.min(1, h.week_min / h.weekly_min)} />
          <span className="muted small">{t('weekOfGoal', { m: h.week_min, g: h.weekly_min })}</span>
        </div>
      ) : (
        h.items > 0 && <span className="muted small">{t('itemsDone', { d: h.done_items, n: h.items })} · {t('minThisWeekN', { n: h.week_min })}</span>
      )}
      <div className="row wrap">
        <button className="btn sm pri" onClick={() => startFocus(repo, { kind: 'focus', label: h.title, hobby_id: h.id, planned_min: tpl.minutes })}>
          <IcPlay /> {t('startN', { n: tpl.minutes })}
        </button>
        <button className="btn sm" onClick={() => go({ name: 'hobby', id: h.id })}>{t('open')}</button>
      </div>
    </article>
  )
}

/** Step 1: pick a template (each has its own planet). Step 2: name, days and an optional weekly goal. */
function NewHobbySheet({ onClose }: { onClose: () => void }) {
  const t = useT()
  const repo = useRepo()
  const lang = usePrefs((p) => p.lang)
  const [tpl, setTpl] = useState<Template | null>(null)
  const [title, setTitle] = useState('')
  const [days, setDays] = useState<number[]>([])
  const [goal, setGoal] = useState(0)
  const [style, setStyle] = useState<WorldStyle>('ocean')

  if (!tpl)
    return (
      <Sheet title={t('pickTemplate')} onClose={onClose}>
        <p className="muted small" style={{ margin: 0 }}>{t('pickTemplateSub')}</p>
        <div className="tplgrid">
          {TEMPLATES.map((x) => (
            <button
              key={x.key}
              className="tpl"
              onClick={() => {
                setTpl(x)
                setTitle(x.key === 'custom' ? '' : tr(x.name, lang))
                setDays(x.days)
                setStyle(x.style)
              }}
            >
              <Planet kind={x.style} size={44} />
              <b>{tr(x.name, lang)}</b>
              <small className="muted">{tr(x.blurb, lang)}</small>
            </button>
          ))}
        </div>
      </Sheet>
    )

  return (
    <Sheet title={tr(tpl.name, lang)} onClose={onClose}>
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault()
          if (!title.trim()) return
          const id = await repo.createHobby({ title, template: tpl.key, style, days, weekly_min: goal })
          onClose()
          go({ name: 'hobby', id })
        }}
      >
        <label className="field">
          <span>{t('hobbyName')}</span>
          <input className="input" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} />
        </label>
        <div className="field">
          <span>{t('whichDays')}</span>
          <DayPills days={days} onChange={setDays} lang={lang} />
        </div>
        <div className="field">
          <span>{t('weeklyGoal')}</span>
          <div className="pills">
            {[0, 60, 90, 120, 180, 300].map((m) => (
              <button type="button" key={m} className="pill" aria-pressed={goal === m} onClick={() => setGoal(m)}>
                {m === 0 ? t('noGoal') : t('minN', { n: m })}
              </button>
            ))}
          </div>
        </div>
        <StylePicker value={style} onChange={setStyle} />
        <button className="btn pri block" disabled={!title.trim()}>{t('createHobby')}</button>
        <button type="button" className="btn ghost block" onClick={() => setTpl(null)}>{t('otherTemplate')}</button>
      </form>
    </Sheet>
  )
}

export function StylePicker({ value, onChange }: { value: WorldStyle; onChange: (s: WorldStyle) => void }) {
  const t = useT()
  const theme = usePrefs((p) => p.theme)
  // The current theme's own looks come first.
  const groups = (Object.entries(LOOK_GROUPS) as [keyof typeof LOOK_GROUPS, readonly WorldStyle[]][]).sort(([a], [b]) => +(b === theme) - +(a === theme))
  return (
    <div className="field">
      <span>{t('worldLook')}</span>
      <div role="radiogroup" aria-label={t('worldLook')} className="look-groups">
        {groups.map(([g, list]) => (
          <div key={g} role="group" aria-label={t(`lg_${g}` as Key)}>
            <small className="muted look-head">{t(`lg_${g}` as Key)}</small>
            <div className="looks">
              {list.map((s) => (
                <button type="button" key={s} role="radio" aria-checked={value === s} className="look" onClick={() => onChange(s)}>
                  <Planet kind={s} size={34} />
                  <span className="small">{t(`w_${s}` as Key)}</span>
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

function DayPills({ days, onChange, lang }: { days: number[]; onChange: (d: number[]) => void; lang: Lang }) {
  return (
    <div className="pills">
      {WEEK.map((d) => (
        <button type="button" key={d} className="pill" aria-pressed={days.includes(d)} onClick={() => onChange(days.includes(d) ? days.filter((x) => x !== d) : [...days, d])}>
          {dayName(d, lang)}
        </button>
      ))}
    </div>
  )
}

export function HobbyPage({ id }: { id: string }) {
  const t = useT()
  const repo = useRepo()
  const lang = usePrefs((p) => p.lang)
  const data = useLive(
    async (r) => {
      const [h, items] = await Promise.all([r.getHobby(id), r.listHobbyItems(id)])
      return { h, items }
    },
    [T.hobbies, T.hobbyItems, T.sessions],
    [id],
  )
  const [editing, setEditing] = useState(false)
  const [logging, setLogging] = useState(false)
  if (!data) return null
  const { h, items } = data
  if (!h)
    return (
      <div className="page page-enter">
        <BackBtn to={{ name: 'hobbies' }} />
        <p className="muted">{t('notFound')}</p>
      </div>
    )
  const tpl = templateOf(h.template)
  const known = new Set(tpl.sections.map((s) => s.key))
  // Items from a section the template no longer has still show, under "Other".
  const extra = [...new Set(items.map((i) => i.section).filter((s) => !known.has(s)))]
  const days = parseDays(h.days)

  return (
    <div className="page page-enter">
      <ModuleHeader space={h.style as WorldStyle} title={h.title} sub={h.description} eyebrow={`${t('hobbies')} · ${tr(tpl.name, lang)}`} back={{ name: 'hobbies' }}>
        <button className="btn sm" onClick={() => setEditing(true)}>
          <IcEdit /> {t('edit')}
        </button>
      </ModuleHeader>

      <section className="card stack">
        <div className="row wrap">
          <button className="btn pri" onClick={() => startFocus(repo, { kind: 'focus', label: h.title, hobby_id: h.id, planned_min: tpl.minutes })}>
            <IcPlay /> {t('startN', { n: tpl.minutes })}
          </button>
          <button className="btn" onClick={() => setLogging(true)}>
            <IcClock /> {t('logTime')}
          </button>
        </div>
        <div className="pills" role="group" aria-label={t('status')}>
          {ITEM_STATUSES.map((s) => (
            <button key={s} className="pill" aria-pressed={h.status === s} onClick={() => repo.updateHobby(h.id, { status: s })}>
              {t(`st_${s}` as Key)}
            </button>
          ))}
        </div>
        <div className="wstats">
          <div><b>{h.week_min}</b><span>{t('minThisWeek')}</span></div>
          <div><b>{h.done_items}/{h.items}</b><span>{t('itemsDoneShort')}</span></div>
          <div><b>{h.weekly_min || '—'}</b><span>{t('weeklyGoalShort')}</span></div>
        </div>
        {h.weekly_min > 0 && <Bar value={Math.min(1, h.week_min / h.weekly_min)} />}
        <StoppedAtField value={h.stopped_at} onSave={(v) => repo.updateHobby(h.id, { stopped_at: v })} />
        <div className="field">
          <span>{t('whichDays')}</span>
          <DayPills days={days} onChange={(d) => repo.updateHobby(h.id, { days: d })} lang={lang} />
        </div>
        <WorldPicker table="hobbies" id={h.id} worldId={h.world_id} />
      </section>

      {tpl.sessionIdeas.length > 0 && (
        <section className="card stack ideas">
          <h2 className="h2" style={{ margin: 0 }}>{t('sessionIdeas')}</h2>
          <ul className="tips">
            {tpl.sessionIdeas.map((x, i) => (
              <li key={i}>{tr(x, lang)}</li>
            ))}
          </ul>
        </section>
      )}

      {tpl.sections.map((s) => (
        <HobbySection key={s.key} hobbyId={h.id} section={s} items={items.filter((i) => i.section === s.key)} lang={lang} />
      ))}
      {extra.map((k) => (
        <HobbySection key={k} hobbyId={h.id} section={{ key: k, title: { ar: 'تانية', en: 'Other' }, done: { ar: 'خلصت', en: 'Done' }, suggest: [] }} items={items.filter((i) => i.section === k)} lang={lang} />
      ))}

      <TimeLog field="hobby_id" id={h.id} />
      <Details owner="hobby" id={h.id} />
      <LinksCard type="hobby" id={h.id} />

      {editing && <EditHobby h={h} onClose={() => setEditing(false)} />}
      {logging && <LogTimeSheet label={h.title} ids={{ hobby_id: h.id }} onClose={() => setLogging(false)} />}
    </div>
  )
}

function HobbySection({ hobbyId, section, items, lang }: { hobbyId: string; section: Section; items: HobbyItem[]; lang: Lang }) {
  const t = useT()
  const repo = useRepo()
  const have = new Set(items.map((i) => i.title.trim()))
  const suggest = section.suggest.map((x) => tr(x, lang)).filter((x) => !have.has(x))
  const done = items.filter((i) => i.done_at).length
  return (
    <section className="card stack">
      <div className="row between">
        <h2 className="h2" style={{ margin: 0 }}>{tr(section.title, lang)}</h2>
        {items.length > 0 && <span className="muted small">{done}/{items.length}</span>}
      </div>
      {items.length > 0 && (
        <ul className="tasks">
          {items.map((i) => (
            <li key={i.id} className={`task ${i.done_at ? 'done' : ''}`}>
              <Check checked={!!i.done_at} label={`${tr(section.done, lang)}: ${i.title}`} onChange={(v) => repo.setHobbyItemDone(i.id, v)} />
              <span className="title">{i.title}</span>
              {i.done_at ? <span className="tag-done small">{tr(section.done, lang)}</span> : null}
              <ConfirmButton className="sm ghost" onConfirm={() => repo.deleteHobbyItem(i.id)}>×</ConfirmButton>
            </li>
          ))}
        </ul>
      )}
      <AddRow placeholder={t('addTo', { s: tr(section.title, lang) })} onAdd={(v) => repo.addHobbyItem(hobbyId, section.key, v)} />
      {suggest.length > 0 && (
        <div className="stack" style={{ gap: 6 }}>
          <span className="muted small">{t('suggestions')}</span>
          <div className="pills">
            {suggest.map((x) => (
              <button key={x} className="pill suggest" onClick={() => repo.addHobbyItem(hobbyId, section.key, x)}>
                <IcPlus /> {x}
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  )
}

function EditHobby({ h, onClose }: { h: Hobby; onClose: () => void }) {
  const t = useT()
  const repo = useRepo()
  const [title, setTitle] = useState(h.title)
  const [desc, setDesc] = useState(h.description)
  const [style, setStyle] = useState<WorldStyle>(h.style as WorldStyle)
  const [goal, setGoal] = useState(h.weekly_min)
  return (
    <Sheet title={t('edit')} onClose={onClose}>
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault()
          if (!title.trim()) return
          await repo.updateHobby(h.id, { title, description: desc, style, weekly_min: goal })
          onClose()
        }}
      >
        <label className="field">
          <span>{t('hobbyName')}</span>
          <input className="input" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} />
        </label>
        <label className="field">
          <span>{t('description')}</span>
          <textarea className="input" rows={2} value={desc} onChange={(e) => setDesc(e.target.value)} />
        </label>
        <label className="field">
          <span>{t('weeklyGoal')}</span>
          <input className="input" type="number" min={0} max={10000} value={goal} onChange={(e) => setGoal(Math.max(0, Number(e.target.value) || 0))} />
        </label>
        <StylePicker value={style} onChange={setStyle} />
        <button className="btn pri block" disabled={!title.trim()}>{t('save')}</button>
      </form>
      <ConfirmButton
        className="block"
        onConfirm={async () => {
          await repo.deleteHobby(h.id)
          onClose()
          go({ name: 'hobbies' })
        }}
      >
        {t('deleteHobby')}
      </ConfirmButton>
    </Sheet>
  )
}
