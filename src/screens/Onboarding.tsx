import { useEffect, useState } from 'react'
import { useT } from '../lib/i18n'
import { isNative } from '../lib/native'
import { useRepo } from '../state/data'
import { firstName, THEMES, THEME_NAMES, usePrefs, type Lang } from '../state/prefs'
import { runSync } from '../state/sync'
import { DESKTOP } from '../sync/desktop'
import { signIn, syncConfigured } from '../sync/drive'
import { serverReady } from '../sync/server'
import { toast } from '../ui/kit'
import { GoogleG } from './Settings'
import { Logo } from '../brand/Logo'


/** First run. The database is empty; the user chooses whether to add one labelled example. */
export function Onboarding() {
  const t = useT()
  const repo = useRepo()
  const prefs = usePrefs()
  const [example, setExample] = useState(false)
  const [busy, setBusy] = useState(false)
  useEffect(() => void (syncConfigured && !isNative && !DESKTOP && serverReady()), []) // known before the tap, so Google's window opens at once

  return (
    <main className="full page-enter">
      <div className="pills" role="group" aria-label="Language">
        {([['ar', 'العربية'], ['en', 'English']] as [Lang, string][]).map(([l, n]) => (
          <button key={l} className="pill" aria-pressed={prefs.lang === l} onClick={() => prefs.set({ lang: l })}>
            {n}
          </button>
        ))}
      </div>
      <div className="brand-hero">
        <Logo size={88} />
        <h1 className="h1">{t('welcomeTitle')}</h1>
      </div>
      <p className="muted" style={{ margin: 0 }}>{t('welcomeBody')}</p>

      <label className="set-row name-field">
        <b>{t('yourName')}</b>
        <input className="input" value={prefs.name} maxLength={40} autoComplete="given-name" placeholder={t('namePh')} onChange={(e) => prefs.set({ name: e.target.value })} />
      </label>

      <div className="set-row">
        <b>{t('pickLook')}</b>
        <div className="themes">
          {THEMES.map((th) => (
            <button key={th} className="theme-card" aria-pressed={prefs.theme === th} onClick={() => prefs.set({ theme: th })}>
              <i className={`sw ${th}`} />
              <span>{THEME_NAMES[th]}</span>
            </button>
          ))}
        </div>
        <div className="pills">
          {(['dark', 'light'] as const).map((m) => (
            <button key={m} className="pill" aria-pressed={prefs.mode === m} onClick={() => prefs.set({ mode: m })}>
              {t(m)}
            </button>
          ))}
        </div>
      </div>

      <div className="set-row">
        <b>{t('howStart')}</b>
        <button className="choice" aria-pressed={!example} onClick={() => setExample(false)}>
          <b>{t('startEmpty')}</b>
          <span className="muted small">{t('startEmptySub')}</span>
        </button>
        <button className="choice" aria-pressed={example} onClick={() => setExample(true)}>
          <b>{t('startExample')}</b>
          <span className="muted small">{t('startExampleSub')}</span>
        </button>
      </div>

      <button
        className="btn pri block"
        disabled={busy}
        onClick={async () => {
          setBusy(true)
          if (example) await repo.addExample(prefs.lang)
          prefs.set({ onboarded: true, name: prefs.name.trim() })
          location.hash = example ? '#/projects' : '#/today'
        }}
      >
        {t('begin')}
      </button>

      {syncConfigured && (
        <div className="set-row" style={{ textAlign: 'center' }}>
          <span className="muted small">{t('haveBackup')}</span>
          <button
            className="btn block gbtn"
            disabled={busy}
            onClick={async () => {
              setBusy(true)
              try {
                const account = await signIn()
                prefs.set({ account, name: prefs.name || firstName(account.name) })
                await runSync(repo, true)
                prefs.set({ onboarded: true })
                location.hash = '#/today'
              } catch (e) {
                const msg = String((e as Error).message)
                if (!/cancel|popup_closed/i.test(msg)) toast(msg === 'offline' ? t('syncOffline') : msg === 'no-drive' ? t('needDrive') : t('syncFail', { e: msg }))
                setBusy(false)
              }
            }}
          >
            <GoogleG /> {t('restoreGoogle')}
          </button>
        </div>
      )}
    </main>
  )
}
