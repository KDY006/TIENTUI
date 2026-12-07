import { createClient } from '@supabase/supabase-js'
import { containsDate, type DateRange } from './dates'
import { demoLedger } from './demo'
import type { Budget, DailyNote, Transaction, WeekNote } from './ledger'

const url = import.meta.env.VITE_SUPABASE_URL?.trim()
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim()
export const allowedEmail = import.meta.env.VITE_ALLOWED_EMAIL?.trim().toLowerCase()
const validUrl = url && URL.canParse(url) && /^https?:\/\//i.test(url)
const configured = Boolean(validUrl && anonKey && /^[^\s@]+@gmail\.com$/.test(allowedEmail ?? '') && allowedEmail !== 'your_gmail@gmail.com')
export const isDemo = !url && !anonKey && !allowedEmail && (import.meta.env.DEV || import.meta.env.MODE === 'demo')
export const supabase = configured && url && anonKey ? createClient(url, anonKey, {
  auth: { flowType: 'pkce' },
}) : null

export type Repository = {
  transactions: (range?: DateRange, signal?: AbortSignal) => Promise<Transaction[]>
  insertTransactions: (rows: Transaction[]) => Promise<void>
  updateTransaction: (row: Transaction) => Promise<void>
  deleteTransaction: (id: string) => Promise<void>
  clearUserData: (confirmation: string) => Promise<void>
  notes: (signal?: AbortSignal) => Promise<DailyNote[]>
  saveNote: (note: DailyNote, isNew: boolean) => Promise<void>
  saveNotes: (notes: DailyNote[]) => Promise<void>
  deleteNote: (id: string) => Promise<void>
  weekNotes: (signal?: AbortSignal) => Promise<WeekNote[]>
  saveWeekNote: (weekStart: string, content: string) => Promise<void>
  saveWeekNotes: (notes: WeekNote[]) => Promise<void>
  budget: (month: string, signal?: AbortSignal) => Promise<Budget>
  saveBudget: (month: string, budget: Budget) => Promise<void>
}

const transactionColumns = 'id,category_id,note,amount,type,transaction_date'
const noteColumns = 'id,note_date,content,pin_type'
const pageSize = 500

async function paginate<T>(getPage: (start: number, end: number) =>
  PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> {
  const result: T[] = []
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await getPage(offset, offset + pageSize - 1)
    if (error) throw error
    if (!data?.length) return result
    result.push(...data)
    if (data.length < pageSize) return result
  }
}

export function liveRepository(userId: string): Repository {
  const db = supabase
  if (!db) throw new Error('Supabase chưa được cấu hình.')

  function requireRow(result: { data: unknown[] | null; error: unknown }) {
    if (result.error) throw result.error
    if (!result.data?.length) throw new Error('Dữ liệu đã thay đổi hoặc tài khoản không có quyền truy cập.')
  }

  return {
    async transactions(range, signal) {
      const rows = await paginate<Transaction>((start, end) => {
        let query = db.from('transactions').select(transactionColumns).eq('user_id', userId)
          .order('transaction_date', { ascending: false }).order('id').range(start, end)
        if (range) query = query.gte('transaction_date', range.start).lte('transaction_date', range.end)
        return signal ? query.abortSignal(signal) : query
      })
      return rows.map(row => ({ ...row, amount: Number(row.amount) }))
    },
    async insertTransactions(rows) {
      const { error } = await db.from('transactions').insert(rows.map(row => ({ ...row, user_id: userId })))
      if (error) throw error
    },
    async updateTransaction({ id, ...entry }) {
      requireRow(await db.from('transactions').update(entry).eq('id', id).eq('user_id', userId).select('id'))
    },
    async deleteTransaction(id) {
      requireRow(await db.from('transactions').delete().eq('id', id).eq('user_id', userId).select('id'))
    },
    async clearUserData(confirmation) {
      const { error } = await db.rpc('clear_user_data', { confirmation })
      if (error) throw error
    },
    notes(signal) {
      return paginate<DailyNote>((start, end) => {
        const query = db.from('daily_notes').select(noteColumns).eq('user_id', userId).order('id').range(start, end)
        return signal ? query.abortSignal(signal) : query
      })
    },
    async saveNote(note, isNew) {
      if (isNew) {
        const { error } = await db.from('daily_notes').insert({ ...note, user_id: userId })
        if (error) throw error
      } else {
        const { id, ...changes } = note
        requireRow(await db.from('daily_notes').update(changes).eq('id', id).eq('user_id', userId).select('id'))
      }
    },
    async saveNotes(notes) {
      if (!notes.length) return
      const { error } = await db.from('daily_notes').upsert(
        notes.map(note => ({ ...note, user_id: userId })),
        { onConflict: 'user_id,note_date' },
      )
      if (error) throw error
    },
    async deleteNote(id) {
      requireRow(await db.from('daily_notes').delete().eq('id', id).eq('user_id', userId).select('id'))
    },
    weekNotes(signal) {
      return paginate<WeekNote>((start, end) => {
        const query = db.from('weekly_notes').select('week_start,content').eq('user_id', userId).order('week_start').range(start, end)
        return signal ? query.abortSignal(signal) : query
      })
    },
    async saveWeekNote(weekStart, content) {
      const query = db.from('weekly_notes')
      const { error } = await (content
        ? query.upsert({ user_id: userId, week_start: weekStart, content }, { onConflict: 'user_id,week_start' })
        : query.delete().eq('user_id', userId).eq('week_start', weekStart))
      if (error) throw error
    },
    async saveWeekNotes(notes) {
      if (!notes.length) return
      const { error } = await db.from('weekly_notes').upsert(
        notes.map(note => ({ user_id: userId, week_start: note.week_start, content: note.content })),
        { onConflict: 'user_id,week_start' },
      )
      if (error) throw error
    },
    async budget(month, signal) {
      const [year, number] = month.split('-').map(Number)
      const query = db.from('monthly_settings').select('budget_limit').eq('user_id', userId)
        .eq('year', year).eq('month', number)
      const { data, error } = await (signal ? query.abortSignal(signal) : query).maybeSingle()
      if (error) throw error
      return data?.budget_limit == null ? null : Number(data.budget_limit)
    },
    async saveBudget(month, budget) {
      const [year, number] = month.split('-').map(Number)
      const { error } = await db.from('monthly_settings').upsert(
        { user_id: userId, year, month: number, budget_limit: budget },
        { onConflict: 'user_id,year,month' },
      )
      if (error) throw error
    },
  }
}

export function demoRepository(): Repository {
  const key = 'tientui-local-demo-v1'
  type Ledger = ReturnType<typeof demoLedger> & { weekNotes?: WeekNote[] }
  function read(): Ledger {
    const stored = localStorage.getItem(key)
    if (stored) {
      try { return JSON.parse(stored) as Ledger } catch { /* Use the fixture if the saved data is invalid. */ }
    }
    return demoLedger()
  }
  function write(update: (ledger: Ledger) => Ledger) {
    localStorage.setItem(key, JSON.stringify(update(read())))
  }
  return {
    async transactions(range) {
      return read().transactions.filter(row => !range || containsDate(range, row.transaction_date))
    },
    async insertTransactions(rows) {
      write(ledger => ({ ...ledger, transactions: [...ledger.transactions, ...rows] }))
    },
    async updateTransaction(row) {
      write(ledger => ({ ...ledger, transactions: ledger.transactions.map(item => item.id === row.id ? row : item) }))
    },
    async deleteTransaction(id) {
      write(ledger => ({ ...ledger, transactions: ledger.transactions.filter(row => row.id !== id) }))
    },
    async clearUserData(confirmation) {
      if (confirmation !== 'xóa toàn bộ dữ liệu') throw new Error('Invalid confirmation')
      write(ledger => ({ ...ledger, transactions: [], notes: [], weekNotes: [], budgets: {} }))
    },
    async notes() { return read().notes },
    async saveNote(note, isNew) {
      write(ledger => ({
        ...ledger,
        notes: isNew ? [...ledger.notes, note] : ledger.notes.map(item => item.id === note.id ? note : item),
      }))
    },
    async saveNotes(notes) {
      if (!notes.length) return
      write(ledger => {
        const byDate = new Map(ledger.notes.map(note => [note.note_date, note]))
        for (const note of notes) {
          const existing = byDate.get(note.note_date)
          byDate.set(note.note_date, existing ? { ...existing, content: note.content, pin_type: note.pin_type } : note)
        }
        return { ...ledger, notes: Array.from(byDate.values()) }
      })
    },
    async deleteNote(id) {
      write(ledger => ({ ...ledger, notes: ledger.notes.filter(note => note.id !== id) }))
    },
    async weekNotes() { return read().weekNotes ?? [] },
    async saveWeekNote(weekStart, content) {
      write(ledger => {
        const notes = (ledger.weekNotes ?? []).filter(note => note.week_start !== weekStart)
        if (content) notes.push({ week_start: weekStart, content })
        return { ...ledger, weekNotes: notes }
      })
    },
    async saveWeekNotes(notes) {
      if (!notes.length) return
      write(ledger => {
        const merged = new Map((ledger.weekNotes ?? []).map(note => [note.week_start, note.content]))
        for (const note of notes) {
          if (note.content) merged.set(note.week_start, note.content)
          else merged.delete(note.week_start)
        }
        return { ...ledger, weekNotes: Array.from(merged, ([week_start, content]) => ({ week_start, content })) }
      })
    },
    async budget(month) { return read().budgets[month] ?? null },
    async saveBudget(month, budget) {
      write(ledger => ({ ...ledger, budgets: { ...ledger.budgets, [month]: budget } }))
    },
  }
}
