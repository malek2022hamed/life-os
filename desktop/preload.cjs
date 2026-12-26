// The only thing the app's page can ask of the program: sign in to Google in the browser (google.cjs).
const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('nousDesktop', {
  googleSignIn: ({ hint, lang }) => ipcRenderer.invoke('google-sign-in', { hint, lang }),
  cancelGoogleSignIn: () => ipcRenderer.send('google-sign-in-cancel'),
})
