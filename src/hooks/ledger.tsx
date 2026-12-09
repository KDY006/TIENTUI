import { useQuery, useQueryClient } from '@tanstack/react-query'
import { createContext, useContext, useRef, useState, type ReactNode } from 'react'
import type { Repository } from '@/lib/backend'
import { containsDate, type DateRange } from '@/lib/dates'
import type { Budget, DailyNote, Entry, Transaction, WeekNote } from '@/lib/ledger'

type Changes<T extends { id: string }> = { upsert: T[]; remove: string[] }
type Pending = { id: number; entries?: Changes<Transaction>; notes?: Changes<DailyNote> }

function merge<T extends { id: string }>(rows: T[], { upsert, remove }: Changes<T>) {
  const changes = new Set([...remove, ...upsert.map(row => row.id)])
  return [...rows.filter(row => !changes.has(row.id)), ...upsert]
}

const emptyTransactions: Transaction[] = []
const emptyNotes: DailyNote[] = []
let nextOperation = 0

function useLedgerStore(repository: Repository, userId: string) {
  const queryClient = useQueryClient()
  const [pending, setPending] = useState<Pending[]>([])
  const dataWrites = useRef(0)
  const clearingData = useRef(false)
  const appendingDays = useRef(new Set<string>())
  const savingWeeks = useRef(new Set<string>())
  const transactionsKey = [userId, 'transactions'] as const
  const notesKey = [userId, 'notes'] as const
  const weekNotesKey = [userId, 'week-notes'] as const

  async function write(changes: Omit<Pending, 'id'>, save: () => Promise<void>) {
    if (clearingData.current) throw new Error('Đang xóa toàn bộ giao dịch.')
    dataWrites.current++
    const operation = { ...changes, id: ++nextOperation }
    const key = changes.entries ? transactionsKey : notesKey
    setPending(current => [...current, operation])
    try {
      await save()
      await queryClient.cancelQueries({ queryKey: key })
      if (changes.entries) {
        const entries = changes.entries
        const cached = queryClient.getQueriesData<Transaction[]>({ queryKey: transactionsKey })
        for (const [cacheKey, rows] of cached) {
          if (rows) {
            const range = cacheKey[2] as DateRange | null
            queryClient.setQueryData(cacheKey, projectTransactions(rows, entries, range ?? undefined))
          }
        }
      }
      if (changes.notes) {
        const notes = changes.notes
        queryClient.setQueryData<DailyNote[]>(notesKey, current => current && merge(current, notes))
      }
    } finally {
      dataWrites.current--
      setPending(current => current.filter(item => item.id !== operation.id))
      void queryClient.invalidateQueries({ queryKey: key })
    }
  }

  return {
    repository, pending, transactionsKey, notesKey, weekNotesKey, userId,
    createEntries(entries: Entry[]) {
      const rows = entries.map(entry => ({ ...entry, id: crypto.randomUUID(), category_id: null }))
      return write({ entries: { upsert: rows, remove: [] } }, () => repository.insertTransactions(rows))
    },
    updateEntry(entry: Transaction) {
      return write({ entries: { upsert: [entry], remove: [] } }, () => repository.updateTransaction(entry))
    },
    deleteEntry(id: string) {
      return write({ entries: { upsert: [], remove: [id] } }, () => repository.deleteTransaction(id))
    },
    async clearUserData(confirmation: string) {
      if (clearingData.current || dataWrites.current > 0 || savingWeeks.current.size > 0) throw new Error('Vui lòng đợi giao dịch hiện tại xử lý xong.')
      clearingData.current = true
      try {
        await repository.clearUserData(confirmation)
        await queryClient.resetQueries({ queryKey: [userId] })
      } finally {
        clearingData.current = false
      }
    },
    saveNote(note: DailyNote, isNew: boolean) {
      return write({ notes: { upsert: [note], remove: [] } }, () => repository.saveNote(note, isNew))
    },
    async appendDailyNote(date: string, content: string) {
      const notes = queryClient.getQueryData<DailyNote[]>(notesKey)
      if (!notes || appendingDays.current.has(date)) throw new Error('Ghi chú ngày chưa sẵn sàng để lưu.')
      const existing = notes.find(note => note.note_date === date)
      const note: DailyNote = existing
        ? { ...existing, content: `${existing.content}\n${content}` }
        : { id: crypto.randomUUID(), note_date: date, content, pin_type: 'none' }
      appendingDays.current.add(date)
      try {
        await write({ notes: { upsert: [note], remove: [] } }, () => repository.saveNote(note, !existing))
      } finally {
        appendingDays.current.delete(date)
      }
    },
    saveNotes(notes: DailyNote[]) {
      const normalized = notes.filter(note => note.content.trim())
      if (!normalized.length) return Promise.resolve()
      return write({ notes: { upsert: normalized, remove: [] } }, () => repository.saveNotes(normalized))
    },
    deleteNote(id: string) {
      return write({ notes: { upsert: [], remove: [id] } }, () => repository.deleteNote(id))
    },
    async saveWeekNote(weekStart: string, content: string) {
      if (clearingData.current) throw new Error('Đang xóa dữ liệu.')
      if (savingWeeks.current.has(weekStart)) throw new Error('Ghi chú tuần đang được lưu.')
      savingWeeks.current.add(weekStart)
      try {
        await repository.saveWeekNote(weekStart, content)
        await queryClient.cancelQueries({ queryKey: weekNotesKey })
        queryClient.setQueryData<WeekNote[]>(weekNotesKey, previous => {
          const notes = (previous ?? []).filter(note => note.week_start !== weekStart)
          if (content) notes.push({ week_start: weekStart, content })
          return notes
        })
        void queryClient.invalidateQueries({ queryKey: weekNotesKey })
      } finally {
        savingWeeks.current.delete(weekStart)
      }
    },
    async saveWeekNotes(entries: WeekNote[]) {
      if (clearingData.current) throw new Error('Đang xóa dữ liệu.')
      const normalized = entries.filter(item => item.content.trim())
      if (!normalized.length) return
      const weeks = normalized.map(item => item.week_start)
      if (weeks.some(week => savingWeeks.current.has(week))) throw new Error('Ghi chú tuần đang được lưu.')
      for (const week of weeks) savingWeeks.current.add(week)
      try {
        await repository.saveWeekNotes(normalized)
        await queryClient.cancelQueries({ queryKey: weekNotesKey })
        queryClient.setQueryData<WeekNote[]>(weekNotesKey, previous => {
          const merged = new Map((previous ?? []).map(note => [note.week_start, note.content]))
          for (const note of normalized) merged.set(note.week_start, note.content)
          return Array.from(merged, ([week_start, content]) => ({ week_start, content }))
        })
        void queryClient.invalidateQueries({ queryKey: weekNotesKey })
      } finally {
        for (const week of weeks) savingWeeks.current.delete(week)
      }
    },
    async saveBudget(month: string, budget: Budget) {
      if (clearingData.current) throw new Error('Đang xóa dữ liệu.')
      dataWrites.current++
      try {
        await repository.saveBudget(month, budget)
        const queryKey = [userId, 'budget', month]
        await queryClient.cancelQueries({ queryKey })
        queryClient.setQueryData(queryKey, budget)
      } finally {
        dataWrites.current--
      }
    },
  }
}

const LedgerContext = createContext<ReturnType<typeof useLedgerStore> | null>(null)

export function LedgerProvider({ repository, userId, children }: { repository: Repository; userId: string; children: ReactNode }) {
  const value = useLedgerStore(repository, userId)
  return <LedgerContext.Provider value={value}>{children}</LedgerContext.Provider>
}

export function useLedger() {
  const value = useContext(LedgerContext)
  if (!value) throw new Error('LedgerProvider is required')
  return value
}

function projectTransactions(rows: Transaction[], changes: Changes<Transaction>, range?: DateRange) {
  const merged = merge(rows, changes)
  return range ? merged.filter(row => containsDate(range, row.transaction_date)) : merged
}

export function useTransactions(range?: DateRange) {
  const { repository, pending, transactionsKey } = useLedger()
  const query = useQuery({
    queryKey: [...transactionsKey, range ?? null],
    queryFn: ({ signal }) => repository.transactions(range, signal),
  })
  const transactions = pending.reduce((rows, item) =>
    item.entries ? projectTransactions(rows, item.entries, range) : rows, query.data ?? emptyTransactions)
  const pendingIds = new Set(pending.flatMap(item => item.entries?.upsert.map(row => row.id) ?? []))
  return { ...query, transactions, pendingIds }
}

export function useNotes() {
  const { repository, pending, notesKey } = useLedger()
  const query = useQuery({ queryKey: notesKey, queryFn: ({ signal }) => repository.notes(signal) })
  const notes = pending.reduce((rows, item) => item.notes ? merge(rows, item.notes) : rows, query.data ?? emptyNotes)
  const pendingIds = new Set(pending.flatMap(item => item.notes?.upsert.map(row => row.id) ?? []))
  return { ...query, notes, pendingIds }
}

export function useWeekNotes() {
  const { repository, weekNotesKey } = useLedger()
  return useQuery({ queryKey: weekNotesKey, queryFn: ({ signal }) => repository.weekNotes(signal) })
}

export function useBudget(month: string) {
  const { repository, userId } = useLedger()
  return useQuery({
    queryKey: [userId, 'budget', month],
    queryFn: ({ signal }) => repository.budget(month, signal),
  })
}
