import { containsDate, dayOf, weekday, type DateRange } from './dates'
import type { TransactionType } from './money'

export type Entry = {
  transaction_date: string
  note: string
  amount: number
  type: TransactionType
}

export type Transaction = Entry & { id: string; category_id: string | null }
export type PinType = 'none' | 'weekly' | 'monthly'
export type DailyNote = { id: string; note_date: string; content: string; pin_type: PinType }
export type WeekNote = { week_start: string; content: string }
export type Budget = number | null
export type Totals = Record<TransactionType, number>

export const emptyTotals: Totals = { income: 0, expense: 0, fund_in: 0, fund_out: 0 }

export function totalsFor(transactions: Transaction[], range?: DateRange) {
  const totals = { ...emptyTotals }
  for (const entry of transactions) {
    if (!range || containsDate(range, entry.transaction_date)) totals[entry.type] += entry.amount
  }
  return totals
}

export function notesOnDate(notes: DailyNote[], date: string) {
  return notes.filter(note =>
    note.note_date === date ||
    (note.note_date < date && (
      (note.pin_type === 'weekly' && weekday(note.note_date) === weekday(date)) ||
      (note.pin_type === 'monthly' && dayOf(note.note_date) === dayOf(date))
    )),
  ).sort((a, b) => b.note_date.localeCompare(a.note_date))
}

export function mergeNoteContent(existing: string | undefined, incoming: string) {
  const current = existing?.trim() ?? ''
  const next = incoming.trim()
  if (!current) return next
  if (!next || current === next) return current
  return `${current}\n${next}`
}

export const mergeWeekNoteContent = mergeNoteContent

export function mergePinType(existing: PinType | undefined, incoming: PinType): PinType {
  if (incoming !== 'none') return incoming
  return existing ?? 'none'
}
