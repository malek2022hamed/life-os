// Calendar days as YYYY-MM-DD strings, in local time. Weeks start on Saturday (D10).
import { localDay } from './i18n'

export const parseDay = (d: string) => {
  const [y, m, dd] = d.split('-').map(Number)
  return new Date(y, m - 1, dd)
}
export const addDays = (d: string, n: number) => {
  const x = parseDay(d)
  x.setDate(x.getDate() + n)
  return localDay(x)
}
/** 0 = Saturday … 6 = Friday. */
export const dayIndex = (d: string) => (parseDay(d).getDay() + 1) % 7
export const weekOf = (d: string) => addDays(d, -dayIndex(d))
export const monthOf = (d: string) => d.slice(0, 8) + '01'
export const addMonths = (d: string, n: number) => {
  const x = parseDay(d)
  const day = x.getDate()
  x.setDate(1)
  x.setMonth(x.getMonth() + n)
  const last = new Date(x.getFullYear(), x.getMonth() + 1, 0).getDate()
  x.setDate(Math.min(day, last))
  return localDay(x)
}
export const daysInMonth = (d: string) => {
  const x = parseDay(d)
  return new Date(x.getFullYear(), x.getMonth() + 1, 0).getDate()
}
/** The 6×7 grid of a month view (Saturday first), as days. */
export function monthGrid(d: string): string[] {
  const start = weekOf(monthOf(d))
  return Array.from({ length: 42 }, (_, i) => addDays(start, i))
}
export const locale = (lang: string) => (lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB')
