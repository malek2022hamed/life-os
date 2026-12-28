import { createPortal } from 'react-dom'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useT } from '../lib/i18n'
import { onBack } from './backButton'
import { IcCheck } from './icons'

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const close = useRef(onClose)
  useEffect(() => {
    close.current = onClose
  })
  // Once, when it opens. With onClose as a dependency (a new function on each render) every refresh
  // of the page behind put the focus back on the first field, and the phone's keyboard flickered.
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null
    ref.current?.querySelector<HTMLElement>('input,textarea,button')?.focus()
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close.current()
    addEventListener('keydown', onKey)
    const offBack = onBack(() => close.current())
    return () => {
      removeEventListener('keydown', onKey)
      offBack()
      prev?.focus?.()
    }
  }, [])
  // Rendered on <body>: cards use backdrop-filter and pages animate transforms, and either
  // would trap a fixed-position sheet inside them.
  return createPortal(
    <>
      <div className="scrim" onClick={onClose} />
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title} ref={ref}>
        <h2 className="h2">{title}</h2>
        {children}
      </div>
    </>,
    document.body,
  )
}

/** A delete button that needs two taps: the first arms it, the second confirms. */
export function ConfirmButton({ onConfirm, children, className = '' }: { onConfirm: () => void; children: ReactNode; className?: string }) {
  const t = useT()
  const [armed, setArmed] = useState(false)
  useEffect(() => {
    if (!armed) return
    const id = setTimeout(() => setArmed(false), 3500)
    return () => clearTimeout(id)
  }, [armed])
  return (
    <button type="button" className={`btn danger ${armed ? 'armed' : ''} ${className}`} onClick={() => (armed ? onConfirm() : setArmed(true))}>
      {armed ? t('confirmDelete') : children}
    </button>
  )
}

export function Check({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button type="button" role="checkbox" aria-checked={checked} aria-label={label} className="check" onClick={() => onChange(!checked)}>
      <IcCheck />
    </button>
  )
}

/** One setting: a label and its options as pills; `children` sit next to them. */
export function Choice<V extends string>({ label, value, options, onPick, children }: { label: string; value: V; options: [V, string][]; onPick: (v: V) => void; children?: ReactNode }) {
  return (
    <div className="set-row">
      <b>{label}</b>
      <div className="pills" role="group" aria-label={label}>
        {options.map(([v, l]) => (
          <button key={v} className="pill" aria-pressed={value === v} onClick={() => onPick(v)}>
            {l}
          </button>
        ))}
        {children}
      </div>
    </div>
  )
}

/** A setting that is on or off; `children` show under it while it is on. */
export function Switch({ label, on, onChange, children }: { label: string; on: boolean; onChange: (on: boolean) => void; children?: ReactNode }) {
  return (
    <div className="switch-row">
      <label>
        <b>{label}</b>
        <input type="checkbox" role="switch" className="switch" checked={on} onChange={(e) => onChange(e.target.checked)} />
      </label>
      {on && children}
    </div>
  )
}

export function Bar({ value }: { value: number }) {
  return (
    <div className="bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(value * 100)}>
      <i style={{ width: `${Math.round(value * 100)}%` }} />
    </div>
  )
}

export function Empty({ title, body, children }: { title: string; body: string; children?: ReactNode }) {
  return (
    <div className="card empty">
      <div className="orb" aria-hidden="true" />
      <h2 className="h2">{title}</h2>
      <p className="muted">{body}</p>
      {children}
    </div>
  )
}

/** Single-line inline add: Enter submits, input clears and keeps focus for the next one. */
export function AddRow({ placeholder, onAdd }: { placeholder: string; onAdd: (v: string) => Promise<unknown> }) {
  const t = useT()
  const [v, setV] = useState('')
  return (
    <form
      className="addrow"
      onSubmit={async (e) => {
        e.preventDefault()
        if (!v.trim()) return
        await onAdd(v)
        setV('')
      }}
    >
      <input className="input" value={v} onChange={(e) => setV(e.target.value)} placeholder={placeholder} aria-label={placeholder} maxLength={500} />
      <button className="btn pri" disabled={!v.trim()}>
        {t('add')}
      </button>
    </form>
  )
}

let toastSet: ((s: string | null) => void) | null = null
export function toast(msg: string) {
  toastSet?.(msg)
}
export function ToastHost() {
  const [msg, setMsg] = useState<string | null>(null)
  useEffect(() => {
    toastSet = setMsg
    return () => void (toastSet = null)
  }, [])
  useEffect(() => {
    if (!msg) return
    const id = setTimeout(() => setMsg(null), 2600)
    return () => clearTimeout(id)
  }, [msg])
  return msg ? (
    <div className="toast" role="status">
      {msg}
    </div>
  ) : null
}
