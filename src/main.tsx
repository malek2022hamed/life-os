import '@fontsource/readex-pro/arabic-400.css'
import '@fontsource/readex-pro/arabic-600.css'
import '@fontsource/readex-pro/latin-400.css'
import '@fontsource/readex-pro/latin-600.css'
import '@fontsource/space-grotesk/latin-700.css'
import '@fontsource/pixelify-sans/latin-700.css'
import '@fontsource/reem-kufi/arabic-700.css'
import '@fontsource/audiowide/latin-400.css'
import '@fontsource/lalezar/arabic-400.css'
import '@fontsource/cinzel/latin-700.css'
import '@fontsource/cinzel/latin-900.css'
import '@fontsource/pirata-one/latin-400.css'
import '@fontsource/aref-ruqaa/arabic-700.css'
import './styles/tokens.css'
import './styles/app.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { applyPrefsToDocument, usePrefs } from './state/prefs'
import { listenForBack } from './ui/backButton'
import { applyFx } from './ui/fx'
import { holdWhileScrolling } from './ui/hold'
import { listenForInstall } from './ui/install'
import { loadLabData } from './ui/labData'
import { want3D } from './ui/use3d'

listenForInstall()

const applyLook = (p: ReturnType<typeof usePrefs.getState>) => {
  applyPrefsToDocument(p)
  applyFx(p.effects)
}
applyLook(usePrefs.getState())
usePrefs.subscribe(applyLook)
holdWhileScrolling()
listenForBack()

// Ask the browser not to evict our data under storage pressure (architecture §2).
navigator.storage?.persist?.().catch(() => {})

// With 3D planets, a world's colours come from its planet: load that small catalogue before the
// first paint (from the offline cache, a few milliseconds), so no page shows the old colours first.
const prefs = usePrefs.getState()
const ready = want3D(prefs.planets3d) ? Promise.race([loadLabData(), new Promise((r) => setTimeout(r, 1500))]) : Promise.resolve()
// The 3D planets' code is the biggest part of the app. With 3D on, fetch it once the first screen
// is drawn (when the phone is idle), not when the first planet asks for it; never before the first
// paint, so it doesn't slow the start.
const load3D = () => void import('./ui/System3D').catch(() => {})
const whenIdle = (f: () => void) => ('requestIdleCallback' in window ? requestIdleCallback(f, { timeout: 2000 }) : setTimeout(f, 300))
void ready.then(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
  if (want3D(prefs.planets3d)) whenIdle(load3D)
})
