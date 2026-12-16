import type { CapacitorConfig } from '@capacitor/cli'

// The Android app: the built web app (dist/) packed inside a native shell.
const config: CapacitorConfig = {
  appId: 'io.github.malek2022hamed.lifeos',
  appName: 'Life OS',
  webDir: 'dist',
  backgroundColor: '#05060d',
  ios: {
    // The app paints its own background under the status bar and home indicator.
    contentInset: 'never',
    backgroundColor: '#05060d',
  },
  plugins: {
    // Native Google sign-in for Drive sync (Google blocks its web sign-in inside app web views).
    SocialLogin: { providers: { google: true, facebook: false, apple: false, twitter: false }, logLevel: 1 },
    // Edge to edge: the app already pads itself with env(safe-area-inset-*).
    SystemBars: { insetsHandling: 'native', initialViewportFitValueHint: 'cover', style: 'DARK' },
  },
}

export default config
