/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import pkg from './package.json' with { type: 'json' }

// Static, offline-first build: no server of our own (see docs/phase-0/02-local-first-architecture.md).
// `vite build --mode native` builds the files packed into the Android app: no service worker
// (the app's files are already on the phone).
export default defineConfig(({ mode }) => ({
  base: './',
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  plugins: [
    react(),
    VitePWA({
      disable: mode === 'native',
      registerType: 'autoUpdate',
      injectRegister: 'auto',
      includeAssets: ['favicon.svg'],
      manifest: {
        name: 'NOUS',
        short_name: 'NOUS',
        description: 'NOUS, your personal life system: projects, learning, focus. Works offline; your data stays on your device.',
        lang: 'ar',
        dir: 'rtl',
        start_url: './',
        scope: './',
        display: 'standalone',
        background_color: '#0b0b1c',
        theme_color: '#0b0b1c',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,wasm,woff2}'],
        // Planet Lab and three.js stay out of the app's offline cache: only the lab page uses them.
        // The Windows app's sign-in page needs the network anyway, so it is always fetched fresh.
        globIgnores: ['planet-lab.html', 'assets/lab-*', 'desktop-sign-in.html', 'sw-notify.js'],
        // ...and the app's offline fallback must not answer for it
        navigateFallbackDenylist: [/planet-lab/, /desktop-sign-in/],
        // clicks on reminders (src/notify/web.ts)
        importScripts: ['sw-notify.js'],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        // The planets' ready-made textures (public/planets) are not in the install: each is kept
        // the first time a planet is shown. Their names change with the look, so a kept one never
        // goes stale.
        runtimeCaching: [
          {
            urlPattern: /\/planets\/[a-z0-9-]+\.webp$/,
            handler: 'CacheFirst',
            options: { cacheName: 'planet-maps-v1', expiration: { maxEntries: 200 } },
          },
        ],
      },
    }),
    {
      // Planet Lab and the Windows sign-in page do not install the app's service worker or manifest.
      name: 'planet-lab-no-pwa',
      enforce: 'post',
      transformIndexHtml: {
        order: 'post',
        handler: (html, ctx) =>
          /(planet-lab|desktop-sign-in)\.html$/.test(ctx.filename)
            ? html.replace(/<link rel="manifest"[^>]*>/, '').replace(/<script id="vite-plugin-pwa:register-sw"[^>]*><\/script>/, '')
            : html,
      },
    },
  ],
  // Planet Lab (planet-lab.html) is a separate page for trying the 3D planets; the phone apps leave it out.
  // desktop-sign-in.html is where the Windows app signs in to Google (src/sync/desktop.ts): on the site only.
  build: {
    rolldownOptions: {
      input: (mode === 'native' ? { main: 'index.html' } : { main: 'index.html', lab: 'planet-lab.html', desktopSignIn: 'desktop-sign-in.html' }) as Record<string, string>,
      // three.js and the 3D planet code in one chunk, loaded only when a 3D planet is shown
      // (the device check and the planet-for-each-space table are tiny and needed at start: a chunk of its own, so the app never preloads three.js)
      output: {
        codeSplitting: {
          groups: [
            { name: 'device', test: /src[\\/]planet3d[\\/](device|assign)\./, priority: 2 },
            // the planet catalogue is plain data: the app reads its colours without loading three.js
            { name: 'planet-data', test: /src[\\/]planet3d[\\/](presets\.|registry[\\/])/, priority: 2 },
            { name: 'planet3d', test: /node_modules[\\/]three[\\/]|src[\\/]planet3d[\\/](?!device|assign|presets\.|registry[\\/])/, priority: 1 },
          ],
        },
      },
    },
  },
  // SQLite WASM ships its own .wasm file and must not be pre-bundled.
  optimizeDeps: { exclude: ['@sqlite.org/sqlite-wasm'] },
  worker: { format: 'es' },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}'],
  },
}))
