import type { CapacitorConfig } from '@capacitor/cli'

// The Android app: the built web app (dist/) packed inside a native shell.
const config: CapacitorConfig = {
  appId: 'io.github.malek2022hamed.lifeos',
  appName: 'Life OS',
  webDir: 'dist',
  backgroundColor: '#05060d',
  plugins: {
    // Edge to edge: the app already pads itself with env(safe-area-inset-*).
    SystemBars: { insetsHandling: 'native', initialViewportFitValueHint: 'cover', style: 'DARK' },
  },
}

export default config
