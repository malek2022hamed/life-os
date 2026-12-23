// Android's back button and back gesture: close what is open on top (a sheet), else go back a page,
// and from Today leave the app the way other apps do (it keeps running in the background).
import { App } from '@capacitor/app'
import { Capacitor } from '@capacitor/core'

const layers: (() => void)[] = []

/** While something is open on top of the page, back closes it. Returns the function that ends this. */
export function onBack(close: () => void) {
  layers.push(close)
  return () => {
    const i = layers.lastIndexOf(close)
    if (i >= 0) layers.splice(i, 1)
  }
}

/** What back should do now; apart from the native code so it can be tested. */
export function handleBack(canGoBack: boolean, leave: () => void) {
  const top = layers[layers.length - 1]
  if (top) top()
  else if (canGoBack && !/^#?\/?(today)?$/.test(location.hash)) history.back()
  else leave()
}

export function listenForBack() {
  if (Capacitor.getPlatform() !== 'android') return
  void App.addListener('backButton', ({ canGoBack }) => handleBack(canGoBack, () => void App.minimizeApp()))
}
