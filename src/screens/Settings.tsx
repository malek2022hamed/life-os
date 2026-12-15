import { useEffect, useRef, useState } from 'react'
import { T, T_PROJECTS, T_TASKS } from '../db/repo'
import { disconnect, syncConfigured, syncNow } from '../sync/drive'
import { useT } from '../lib/i18n'
import { useLive, useRepo } from '../state/data'
import { MOTIONS, SPACES, THEMES, usePrefs, type Lang, type Mode } from '../state/prefs'
import { themeTransition } from '../ui/vt'
import { IcDownload, IcUpload } from '../ui/icons'
import { toast } from '../ui/kit'

const THEME_NAMES = { cosmos: 'Cosmos', pixel: 'Pixel', neon: 'Neon Drive' }

export function Settings() {
  const t = useT()
  const repo = useRepo()
  const prefs = usePrefs()
  const counts = useLive((r) => r.counts(), [T_PROJECTS, T_TASKS, T.paths, T.routines, T.blocks, T.sessions])
  const [syncing, setSyncing] = useState(false)
  const doSync = async () => {
    setSyncing(true)
    try {
      const n = await syncNow(repo)
      prefs.set({ syncOn: true, lastSync: Date.now() })
      toast(t('syncOk', { n }))
    } catch (e) {
      const msg = String((e as Error).message)
      toast(msg === 'offline' ? t('syncOffline') : t('syncFail', { e: msg }))
    } finally {
      setSyncing(false)
    }
  }
  const [persisted, setPersisted] = useState<boolean | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    navigator.storage?.persisted?.().then(setPersisted).catch(() => setPersisted(null))
  }, [])

  const doExport = async () => {
    const data = await repo.exportAll()
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `life-os-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 5000)
    prefs.set({ lastExport: Date.now() })
    toast(t('exported'))
  }

  const doImport = async (file: File) => {
    if (!confirm(t('importWarn'))) return
    try {
      await repo.importAll(JSON.parse(await file.text()))
      toast(t('importOk'))
    } catch {
      toast(t('importFail'))
    }
  }

  return (
    <div className="page page-enter">
      <h1 className="h1">{t('settings')}</h1>

      <section className="card set-group">
        <h2 className="h2">{t('look')}</h2>
        <div className="set-row">
          <b>{t('theme')}</b>
          <div className="themes">
            {THEMES.map((th) => (
              <button key={th} className="theme-card" aria-pressed={prefs.theme === th} onClick={(e) => th !== prefs.theme && themeTransition(e, () => prefs.set({ theme: th }))}>
                <i className={`sw ${th}`} />
                <span>{THEME_NAMES[th]}</span>
              </button>
            ))}
          </div>
        </div>
        <Choice label={t('mode')} value={prefs.mode} options={(['dark', 'light'] as Mode[]).map((m) => [m, t(m)])} onPick={(mode) => prefs.set({ mode })} />
        <Choice label={t('motion')} value={prefs.motion} options={MOTIONS.map((m) => [m, t(`m_${m}`)])} onPick={(motion) => prefs.set({ motion })} />
        <Choice label={t('language')} value={prefs.lang} options={[['ar', 'العربية'], ['en', 'English']] as [Lang, string][]} onPick={(lang) => prefs.set({ lang })} />
      </section>

      <section className="card set-group">
        <h2 className="h2">{t('data')}</h2>
        <div className="set-row">
          <b>{t('storage')}</b>
          {repo.db.mode === 'persistent' ? (
            <>
              <p className="note">{t('storagePersistent')}</p>
              {persisted !== null && <p className={`note ${persisted ? '' : 'warn'}`}>{persisted ? t('persistGranted') : t('persistDenied')}</p>}
            </>
          ) : (
            <p className="note warn">{t('storageMemory')}</p>
          )}
          {counts && <p className="note">{t('countsAll', { p: counts.projects, t: counts.tasks, l: counts.paths, r: counts.routines, b: counts.blocks, s: counts.sessions })}</p>}
        </div>
        <div className="stack">
          <button className="btn block" onClick={doExport}>
            <IcDownload /> {t('exportBtn')}
          </button>
          <p className="note">
            {prefs.lastExport ? t('lastExport', { d: new Date(prefs.lastExport).toLocaleDateString(prefs.lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB') }) : t('neverExported')}
          </p>
          <button className="btn block" onClick={() => fileRef.current?.click()}>
            <IcUpload /> {t('importBtn')}
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (f) doImport(f)
            }}
          />
        </div>
      </section>

      <section className="card set-group">
        <h2 className="h2">{t('spaces')}</h2>
        <div className="set-row">
          <b>{t('hiddenSpaces')}</b>
          <div className="pills">
            {SPACES.map((k) => (
              <button key={k} className="pill" aria-pressed={prefs.spaces[k]} onClick={() => prefs.set({ spaces: { ...prefs.spaces, [k]: !prefs.spaces[k] } })}>
                {t(k)}
              </button>
            ))}
          </div>
        </div>
        <Choice label={t('planetsOn')} value={prefs.planets ? 'on' : 'off'} options={[['on', '✓'], ['off', '✕']]} onPick={(v) => prefs.set({ planets: v === 'on' })} />
        <Choice label={t('worldLookToggle')} value={prefs.worldLook ? 'on' : 'off'} options={[['on', '✓'], ['off', '✕']]} onPick={(v) => prefs.set({ worldLook: v === 'on' })} />
      </section>

      <section className="card set-group">
        <h2 className="h2">{t('sync')}</h2>
        {!syncConfigured ? (
          <p className="note">{t('syncSetupNeeded')}</p>
        ) : (
          <div className="stack">
            <p className="note">{t('syncExplain')}</p>
            <button className="btn pri block" disabled={syncing} onClick={doSync}>
              {syncing ? t('syncing') : prefs.syncOn ? t('syncNow') : t('syncConnect')}
            </button>
            {prefs.lastSync && <p className="note">{t('syncLast', { d: new Date(prefs.lastSync).toLocaleString(prefs.lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB') })}</p>}
            {prefs.syncOn && (
              <button className="btn block ghost" onClick={async () => (await disconnect(), prefs.set({ syncOn: false }))}>
                {t('syncDisconnect')}
              </button>
            )}
          </div>
        )}
      </section>

      <section className="card set-group">
        <h2 className="h2">{t('soon')}</h2>
        <p className="note">{t('soonItems')}</p>
      </section>

      <p className="note" style={{ textAlign: 'center' }}>{t('about', { v: __APP_VERSION__ })}</p>
    </div>
  )
}

function Choice<V extends string>({ label, value, options, onPick }: { label: string; value: V; options: [V, string][]; onPick: (v: V) => void }) {
  return (
    <div className="set-row">
      <b>{label}</b>
      <div className="pills" role="group" aria-label={label}>
        {options.map(([v, l]) => (
          <button key={v} className="pill" aria-pressed={value === v} onClick={() => onPick(v)}>
            {l}
          </button>
        ))}
      </div>
    </div>
  )
}
