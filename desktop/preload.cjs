// The only things the app's page can ask of the program: sign in to Google in the browser (google.cjs),
// show reminders (reminders.cjs), and stay running in the background.
const { contextBridge, ipcRenderer } = require('electron')

const lang = () => document.documentElement.lang
contextBridge.exposeInMainWorld('nousDesktop', {
  googleSignIn: ({ hint, lang }) => ipcRenderer.invoke('google-sign-in', { hint, lang }),
  cancelGoogleSignIn: () => ipcRenderer.send('google-sign-in-cancel'),
  googleToken: () => ipcRenderer.invoke('google-token'),
  googleForget: () => ipcRenderer.invoke('google-forget'),
  remind: (list) => ipcRenderer.send('remind', list, lang()),
  onReminder: (fn) => void ipcRenderer.on('reminder', (_, r) => fn(r)),
  background: (on) => ipcRenderer.invoke('background', on, lang()),
})
