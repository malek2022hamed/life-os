import '@fontsource/readex-pro/arabic-400.css'
import '@fontsource/readex-pro/arabic-600.css'
import '@fontsource/readex-pro/latin-400.css'
import '@fontsource/readex-pro/latin-600.css'
import '@fontsource/space-grotesk/latin-700.css'
import '@fontsource/pixelify-sans/latin-700.css'
import '@fontsource/reem-kufi/arabic-700.css'
import '@fontsource/audiowide/latin-400.css'
import '@fontsource/lalezar/arabic-400.css'
import '@fontsource/cormorant-garamond/latin-600.css'
import '@fontsource/cormorant-garamond/latin-700-italic.css'
import '@fontsource/amiri/arabic-400.css'
import '@fontsource/amiri/arabic-700.css'
import './styles/tokens.css'
import './styles/app.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { applyPrefsToDocument, usePrefs } from './state/prefs'
import { listenForInstall } from './ui/install'

listenForInstall()

applyPrefsToDocument(usePrefs.getState())
usePrefs.subscribe((p) => applyPrefsToDocument(p))

// Ask the browser not to evict our data under storage pressure (architecture §2).
navigator.storage?.persist?.().catch(() => {})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
