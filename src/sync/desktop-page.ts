// desktop-sign-in.html: the page of our site where someone using the Windows app signs in to Google.
// See desktop.ts for why it exists.
import { loadGis, webSignIn } from './google'
import { handoffUrl, readAsk } from './handoff'
import { serverReady } from './server'

const TEXT = {
  ar: {
    title: 'اربط NOUS بحساب Google',
    body: 'اختار حسابك، وبعدها هترجع لبرنامج NOUS على الكمبيوتر ده.',
    button: 'كمّل بحساب Google',
    busy: 'مستنيين Google…',
    note: 'الإذن بيروح لبرنامج NOUS على جهازك بس، ومش بيتحفظ في الصفحة دي.',
    popup_failed_to_open: 'المتصفح منع نافذة Google. اسمح بالنوافذ المنبثقة للموقع ده وجرّب تاني.',
    popup_closed: 'نافذة Google اتقفلت قبل ما تخلص. جرّب تاني.',
    access_denied: 'الدخول اتلغى. جرّب تاني لما تحب.',
    'no-drive': 'علّم على مربع Google Drive في نافذة Google، من غيره مفيش مزامنة. جرّب تاني.',
    offline: 'مش قادرين نوصل لـ Google. اتأكد من النت وجرّب تاني.',
    failed: 'الدخول ماكملش. جرّب تاني.',
    lostTitle: 'ابدأ من البرنامج',
    lost: 'الصفحة دي بتتفتح من برنامج NOUS على الويندوز. افتح البرنامج، ومن الإعدادات اضغط "ادخل بحساب Google".',
  },
  en: {
    title: 'Connect NOUS to Google',
    body: 'Choose your account, then you go back to the NOUS program on this computer.',
    button: 'Continue with Google',
    busy: 'Waiting for Google…',
    note: 'The permission goes only to the NOUS program on your computer. This page does not keep it.',
    popup_failed_to_open: 'The browser blocked the Google window. Allow pop-ups for this site and try again.',
    popup_closed: 'The Google window was closed before it finished. Try again.',
    access_denied: 'Sign-in was cancelled. Try again whenever you like.',
    'no-drive': 'Tick the Google Drive box in Google’s window: sync needs it. Try again.',
    offline: 'Google cannot be reached. Check your connection and try again.',
    failed: 'Sign-in did not finish. Try again.',
    lostTitle: 'Start from the program',
    lost: 'This page is opened by the NOUS program on Windows. Open it, go to Settings and press "Sign in with Google".',
  },
}

const el = (id: string) => document.getElementById(id)!
const ask = readAsk(location.hash)
const lang = ask?.lang ?? (navigator.language.startsWith('ar') ? 'ar' : 'en')
const t = TEXT[lang]
document.documentElement.lang = lang
document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr'
document.title = `${t.title} · NOUS`
el('title').textContent = ask ? t.title : t.lostTitle
el('body').textContent = ask ? t.body : t.lost

if (ask) {
  const button = el('go') as HTMLButtonElement
  const msg = el('msg')
  el('note').textContent = t.note
  button.hidden = false
  button.textContent = t.button
  // ready before the tap, so Google's window opens right on it
  void loadGis().catch(() => {})
  void serverReady()
  button.onclick = async () => {
    button.disabled = true
    button.textContent = t.busy
    msg.textContent = ''
    try {
      // replace: the address with the sealed token does not stay behind the Back button
      location.replace(await handoffUrl(ask, await webSignIn(ask.hint, true)))
    } catch (e) {
      const why = (e as Error).message
      msg.textContent = why in t ? t[why as keyof typeof t] : t.failed
      button.disabled = false
      button.textContent = t.button
    }
  }
}
