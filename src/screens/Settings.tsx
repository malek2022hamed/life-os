import { Logo } from '../brand/Logo'
import { LOGOS } from '../brand/logos'
import { useEffect, useRef, useState } from 'react'
import { T, T_PROJECTS, T_TASKS } from '../db/repo'
import { disconnect, signIn, syncConfigured } from '../sync/drive'
import { canChangeAppIcon } from '../lib/appIcon'
import { isNative, saveTextFile } from '../lib/native'
import { runSync, useSync } from '../state/sync'
import { install, isIOS, useInstall } from '../ui/install'
import { useT } from '../lib/i18n'
import { useLive, useRepo } from '../state/data'
import { firstName, isBlack, MOTIONS, SPACES, THEMES, THEME_NAMES, usePrefs, type DockKey, type Lang, type Mode } from '../state/prefs'
import { themeTransition } from '../ui/vt'
import { IcDownload, IcSettings, IcSpaces, IcToday, IcUpload } from '../ui/icons'
import { DOCK, DOCK_KEYS } from '../ui/dock'
import { toast } from '../ui/kit'


// iPhone/iPad in Safari (not yet opened from the Home Screen): show how to install it as an app.
const iosBrowser =
  !isNative &&
  typeof navigator !== 'undefined' &&
  /iPhone|iPad|iPod/.test(navigator.userAgent) &&
  !(navigator as Navigator & { standalone?: boolean }).standalone

export function Settings() {
  const t = useT()
  const repo = useRepo()
  const prefs = usePrefs()
  const counts = useLive((r) => r.counts(), [T_PROJECTS, T_TASKS, T.paths, T.routines, T.blocks, T.sessions])
  const syncStatus = useSync((s) => s.status)
  const syncing = syncStatus === 'syncing'
  const inst = useInstall()
  const fail = (e: unknown) => {
    const msg = String((e as Error).message)
    if (/cancel/i.test(msg)) return // the user closed Google's sheet
    if (/no credentials/i.test(msg)) return toast(t('noGoogleAccount')) // phone app: no Google account on the phone
    toast(msg === 'offline' ? t('syncOffline') : t('syncFail', { e: msg }))
  }
  const doSignIn = async () => {
    try {
      const account = await signIn(prefs.account?.email)
      prefs.set({ account, name: prefs.name || firstName(account.name) })
      const n = await runSync(repo, true)
      toast(t('syncOk', { n }))
    } catch (e) {
      fail(e)
    }
  }
  const doSync = () => runSync(repo, true).then((n) => toast(t('syncOk', { n })), fail)
  const [persisted, setPersisted] = useState<boolean | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    navigator.storage?.persisted?.().then(setPersisted).catch(() => setPersisted(null))
  }, [])

  const doExport = async () => {
    const data = await repo.exportAll()
    try {
      await saveTextFile(`nous-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(data, null, 2), 'NOUS')
    } catch {
      return // the share sheet was closed without saving
    }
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

      {iosBrowser && (
        <section className="card set-group">
          <h2 className="h2">{t('iosInstall')}</h2>
          <p className="note">{t('iosInstallHow')}</p>
        </section>
      )}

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
        <div className="set-row">
          <b>{t('logo')}</b>
          <div className="logos" role="radiogroup" aria-label={t('logo')}>
            {LOGOS.map((id, i) => (
              <button key={id} className="logo-pick" role="radio" aria-checked={prefs.logo === id} aria-label={`${t('logo')} ${i + 1}`} onClick={() => prefs.set({ logo: id })}>
                <Logo id={id} size={64} />
              </button>
            ))}
          </div>
          <p className="note">{t(canChangeAppIcon ? 'logoNoteAndroid' : 'logoNote')}</p>
        </div>
        {prefs.theme === 'cosmos' ? (
          <>
            <Choice
              label={t('mode')}
              value={isBlack(prefs) ? 'black' : prefs.mode}
              options={(['dark', 'black', 'light'] as const).map((m) => [m, t(m)])}
              onPick={(m) => prefs.set(m === 'black' ? { mode: 'dark', amoled: true } : { mode: m, amoled: false })}
            />
            {isBlack(prefs) && <p className="note">{t('blackNote')}</p>}
          </>
        ) : (
          <Choice label={t('mode')} value={prefs.mode} options={(['dark', 'light'] as Mode[]).map((m) => [m, t(m)])} onPick={(mode) => prefs.set({ mode })} />
        )}
        <Choice label={t('motion')} value={prefs.motion} options={MOTIONS.map((m) => [m, t(`m_${m}`)])} onPick={(motion) => prefs.set({ motion })} />
        <Choice label={t('effects')} value={prefs.effects} options={(['auto', 'smooth', 'full'] as const).map((e) => [e, t(`fx_${e}`)])} onPick={(effects) => prefs.set({ effects })} />
        <p className="note">{t('effectsNote')}</p>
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
        <h2 className="h2">{t('dockTitle')}</h2>
        <p className="muted small" style={{ margin: 0 }}>{t('dockHint')}</p>
        <div className="dock-pick">
          {([0, 1] as const).map((i) => (
            <label key={i} className="field">
              <span>{t(i === 0 ? 'dockSlot1' : 'dockSlot2')}</span>
              <select
                className="input"
                value={prefs.dock[i]}
                onChange={(e) => {
                  const next = [...prefs.dock] as [DockKey, DockKey]
                  next[i] = e.target.value as DockKey
                  if (next[i] !== 'none' && next[i] === next[1 - i]) next[1 - i] = prefs.dock[i]
                  prefs.set({ dock: next })
                }}
              >
                {DOCK_KEYS.map((k) => (
                  <option key={k} value={k}>{t(DOCK[k].label)}</option>
                ))}
                <option value="none">{t('dockNone')}</option>
              </select>
            </label>
          ))}
        </div>
        <div className="dock-preview" aria-hidden="true">
          <span><IcToday />{t('today')}</span>
          {prefs.dock[0] !== 'none' && <span className="mine">{DOCK[prefs.dock[0]].icon}{t(DOCK[prefs.dock[0]].label)}</span>}
          <span><IcSpaces />{t('spaces')}</span>
          {prefs.dock[1] !== 'none' && <span className="mine">{DOCK[prefs.dock[1]].icon}{t(DOCK[prefs.dock[1]].label)}</span>}
          <span><IcSettings />{t('settings')}</span>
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
        <Choice
          label={t('planets3d')}
          value={prefs.planets3d}
          options={[['auto', t('planets3dAuto')], ['on', '✓'], ['off', '✕']]}
          onPick={(v) => prefs.set({ planets3d: v as 'auto' | 'on' | 'off' })}
        />
        <Choice label={t('worldLookToggle')} value={prefs.worldLook ? 'on' : 'off'} options={[['on', '✓'], ['off', '✕']]} onPick={(v) => prefs.set({ worldLook: v === 'on' })} />
      </section>

      <section className="card set-group">
        <h2 className="h2">{t('account')}</h2>
        {!syncConfigured ? (
          <p className="note">{t('syncSetupNeeded')}</p>
        ) : !prefs.syncOn || !prefs.account ? (
          <div className="stack">
            <p className="note">{t('syncExplain')}</p>
            <button className="btn block gbtn" disabled={syncing} onClick={doSignIn}>
              <GoogleG /> {syncing ? t('syncing') : t('signInGoogle')}
            </button>
          </div>
        ) : (
          <div className="stack">
            <div className="acct">
              {prefs.account.picture ? <img src={prefs.account.picture} alt="" referrerPolicy="no-referrer" /> : <span className="acct-ph">{(prefs.account.name || prefs.account.email).slice(0, 1)}</span>}
              <div className="grow">
                <b>{prefs.account.name || prefs.account.email}</b>
                <span className="muted small" style={{ display: 'block' }} dir="ltr">{prefs.account.email}</span>
              </div>
              <span className={`sync-dot s-${syncStatus}`} aria-label={t(`ss_${syncStatus}`)} title={t(`ss_${syncStatus}`)} />
            </div>
            <p className="note">
              {t(`ss_${syncStatus}`)}
              {prefs.lastSync ? ` · ${t('syncLast', { d: new Date(prefs.lastSync).toLocaleString(prefs.lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB') })}` : ''}
            </p>
            <Choice label={t('autoSync')} value={prefs.autoSync ? 'on' : 'off'} options={[['on', '✓'], ['off', '✕']]} onPick={(v) => prefs.set({ autoSync: v === 'on' })} />
            <button className="btn pri block" disabled={syncing} onClick={doSync}>
              {syncing ? t('syncing') : t('syncNow')}
            </button>
            <button className="btn block ghost" onClick={async () => (await disconnect(), prefs.set({ syncOn: false, account: null }))}>
              {t('signOut')}
            </button>
            <p className="note">{t('signOutNote')}</p>
          </div>
        )}
      </section>

      <section className="card set-group">
        <h2 className="h2">{t('appTitle')}</h2>
        <label className="set-row name-field">
          <b>{t('yourName')}</b>
          <input className="input" value={prefs.name} maxLength={40} autoComplete="given-name" placeholder={t('namePh')} onChange={(e) => prefs.set({ name: e.target.value })} />
        </label>
        <button className="btn block" onClick={() => prefs.set({ tourSeen: false })}>{t('tourReplay')}</button>
        {isNative ? null : inst.installed ? (
          <p className="note">{t('appInstalled')}</p>
        ) : inst.prompt ? (
          <>
            <p className="note">{t('appInstallBody')}</p>
            <button className="btn pri block" onClick={() => install()}>{t('appInstall')}</button>
          </>
        ) : (
          <p className="note">{isIOS() ? t('appInstallIOS') : t('appInstallManual')}</p>
        )}
      </section>

      <section className="card set-group">
        <h2 className="h2">{t('soon')}</h2>
        <p className="note">{t('soonItems')}</p>
      </section>

      <p className="note" style={{ textAlign: 'center' }}>
        {t('about', { v: __APP_VERSION__ })} · <a href="./privacy.html" target="_blank" rel="noopener" style={{ color: 'inherit' }}>{t('privacy')}</a>
      </p>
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

/** Google's "G" mark, as on Google's own sign-in buttons. */
export function GoogleG() {
  return (
    <svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  )
}
