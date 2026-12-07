export type DateRange = { start: string; end: string }

const isoDate = /^\d{4}-\d{2}-\d{2}$/
const dateParts = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit',
})

export function todayDate(now = new Date()) {
  return dateParts.format(now)
}

export function addDays(date: string, days: number) {
  const value = new Date(`${date}T00:00:00Z`)
  value.setUTCDate(value.getUTCDate() + days)
  return value.toISOString().slice(0, 10)
}

export function formatDate(date: string) {
  return date.split('-').reverse().join('/')
}

export function parseDate(text: string): string | null {
  const parts = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text.trim())
  if (!parts || parts[3] === '0000') return null
  const date = `${parts[3]}-${parts[2]}-${parts[1]}`
  const value = new Date(`${date}T00:00:00Z`)
  if (!Number.isFinite(value.getTime()) || value.toISOString().slice(0, 10) !== date) return null
  return date
}

export const shortDate = (date: string) => formatDate(date).slice(0, 5)
export const monthOf = (date: string) => date.slice(0, 7)
export const dayOf = (date: string) => date.slice(8)

export function shiftMonth(month: string, step: number) {
  const [year, number] = month.split('-').map(Number)
  const index = Math.min(9999 * 12 - 1, Math.max(0, (year - 1) * 12 + number - 1 + step))
  return `${String(Math.floor(index / 12) + 1).padStart(4, '0')}-${String(index % 12 + 1).padStart(2, '0')}`
}

export function monthRange(month: string): DateRange {
  return {
    start: `${month}-01`,
    end: month === '9999-12' ? '9999-12-31' : addDays(`${shiftMonth(month, 1)}-01`, -1),
  }
}

export function daysInRange({ start, end }: DateRange) {
  const dates: string[] = []
  for (let date = start; isoDate.test(date) && date <= end; date = addDays(date, 1)) dates.push(date)
  return dates
}

export function weekday(date: string) {
  return (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7
}

export function calendarRange(month: string): DateRange {
  const { start, end } = monthRange(month)
  const sunday = addDays(end, 6 - weekday(end))
  return { start: addDays(start, -weekday(start)), end: isoDate.test(sunday) ? sunday : end }
}

export function calendarDays(month: string) {
  const range = calendarRange(month)
  // The final supported year ends before the Sunday of its last week.
  const unavailable = Array<null>(6 - weekday(range.end)).fill(null)
  return [...daysInRange(range), ...unavailable]
}

export function weeksForMonth(month: string): DateRange[] {
  const { start, end } = monthRange(month)
  const firstThursday = addDays(start, (3 - weekday(start) + 7) % 7)
  const weeks: DateRange[] = []
  for (let thursday = firstThursday; isoDate.test(thursday) && thursday <= end; thursday = addDays(thursday, 7)) {
    weeks.push({ start: addDays(thursday, -3), end: month === '9999-12' && thursday === '9999-12-30' ? end : addDays(thursday, 3) })
  }
  return weeks
}

export function containsDate(range: DateRange, date: string) {
  return date >= range.start && date <= range.end
}

export const weekdayLabels = ['Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy', 'Chủ Nhật']
export const weekLabel = ({ start, end }: DateRange) => `Tuần ${shortDate(start)} – ${shortDate(end)}`
