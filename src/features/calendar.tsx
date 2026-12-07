import { ArrowUpRight, CornerDownLeft, Pencil, Plus, StickyNote } from 'lucide-react'
import { useId, useMemo, useRef, useState, type FormEvent } from 'react'
import { useLedger, useNotes, useTransactions, useWeekNotes } from '@/hooks/ledger'
import { calendarDays, calendarRange, formatDate, monthOf, monthRange, todayDate, weekdayLabels, weekLabel } from '@/lib/dates'
import { notesOnDate, totalsFor, type DailyNote, type Transaction } from '@/lib/ledger'
import { abbreviatedAmount, flow, parseQuickEntry, signedMoney } from '@/lib/money'
import { amountInputValue } from '@/components/amount-input'
import { NoteEditor, type EditorTarget } from '@/components/editors'
import { ErrorNotice, Loading, MonthPicker, MonthSummary, PageHeading } from '@/components/shared'
import { Button } from '@/components/ui/button'

export type QuickFailure = { date: string; raw: string }

type CalendarProps = {
  month: string
  setMonth: (month: string) => void
  edit: (target: EditorTarget) => void
  showHelp: () => void
  quickFailures: QuickFailure[]
  setQuickFailure: (failure: QuickFailure, failed: boolean) => void
}

export function Calendar({ month, setMonth, edit, showHelp, quickFailures, setQuickFailure }: CalendarProps) {
  const { createEntries, saveWeekNote } = useLedger()
  const [noteDate, setNoteDate] = useState<string>()
  const monthDates = monthRange(month)
  const entries = useTransactions(calendarRange(month))
  const notes = useNotes()
  const weekNotes = useWeekNotes()
  const notesByWeek = useMemo(() =>
    new Map(weekNotes.data?.map(note => [note.week_start, note.content])), [weekNotes.data])
  const today = todayDate()
  const dates = calendarDays(month)
  const byDate = useMemo(() => {
    const groups = new Map<string, Transaction[]>()
    for (const row of entries.transactions) {
      const group = groups.get(row.transaction_date) ?? []
      group.push(row)
      groups.set(row.transaction_date, group)
    }
    return groups
  }, [entries.transactions])
  const heading = `Tháng ${Number(month.slice(5))}, ${month.slice(0, 4)}`
  const failed = entries.isError && !entries.data

  return <>
    <PageHeading title="Lịch giao dịch">
      <Button onClick={() => edit({ date: monthOf(today) === month ? today : `${month}-01` })}><Plus size={17} /> Ghi giao dịch</Button>
    </PageHeading>
    <section className="calendar-surface" aria-label={heading}>
      <div className="calendar-toolbar"><MonthPicker month={month} onChange={setMonth} /></div>
      <MonthSummary totals={totalsFor(entries.transactions, monthDates)} waiting={entries.isPending || failed} />
      {failed && <ErrorNotice retry={() => void entries.refetch()}>Chưa tải được giao dịch tháng này.</ErrorNotice>}
      {notes.isError && <ErrorNotice retry={() => void notes.refetch()}>Chưa tải được ghi chú ngày.</ErrorNotice>}
      {weekNotes.isError && <ErrorNotice retry={() => void weekNotes.refetch()}>Chưa tải được ghi chú tuần.</ErrorNotice>}
      {entries.isPending ? <Loading label="Đang tải lịch tháng…" /> : <div className="calendar-scroll" tabIndex={0} role="region" aria-label="Lưới lịch tháng">
        <table className="calendar-grid">
          <colgroup><col span={7} /><col className="week-note-column" /></colgroup>
          <thead><tr>{weekdayLabels.map(day => <th key={day} scope="col">{day}</th>)}<th scope="col">Ghi chú tuần</th></tr></thead>
          <tbody>{Array.from({ length: dates.length / 7 }, (_, week) => {
            const weekDates = dates.slice(week * 7, week * 7 + 7)
            const weekStart = weekDates[0] ?? monthDates.start
            const weekEnd = weekDates.at(-1) ?? monthDates.end
            return <tr key={weekStart}>
              {weekDates.map((date, position) => date ? <CalendarDay
                key={date} date={date} isToday={date === today} outsideMonth={monthOf(date) !== month}
                transactions={byDate.get(date) ?? []} pendingIds={entries.pendingIds}
                notes={notesOnDate(notes.notes, date)} noteDisabled={notes.isPending || notes.isError}
                edit={edit} add={createEntries} openNote={() => setNoteDate(date)}
                failedEntries={quickFailures.filter(item => item.date === date).map(item => item.raw)}
                setFailed={(raw, failed) => setQuickFailure({ date, raw }, failed)}
              /> : <td key={position} className="outside-month" aria-label="Ngày ngoài phạm vi lịch" />)}
              <CalendarWeekNote start={weekStart} end={weekEnd} content={notesByWeek.get(weekStart) ?? ''}
                disabled={weekNotes.isPending || weekNotes.isError} save={saveWeekNote} />
            </tr>
          })}</tbody>
        </table>
      </div>}
      <div className="calendar-footer">
        <span><CornerDownLeft size={15} /> Nhấn <kbd>Enter</kbd> để lưu trong ô ngày</span>
        <button type="button" className="text-link" onClick={showHelp}>Cú pháp nhập nhanh <ArrowUpRight size={14} /></button>
      </div>
    </section>
    {noteDate && <NoteEditor date={noteDate} notes={notesOnDate(notes.notes, noteDate)} close={() => setNoteDate(undefined)} />}
  </>
}

type DayProps = {
  date: string
  isToday: boolean
  outsideMonth: boolean
  transactions: Transaction[]
  pendingIds: Set<string>
  notes: DailyNote[]
  noteDisabled: boolean
  edit: CalendarProps['edit']
  add: ReturnType<typeof useLedger>['createEntries']
  openNote: () => void
  failedEntries: string[]
  setFailed: (input: string, failed: boolean) => void
}

function CalendarDay({ date, isToday, outsideMonth, transactions, pendingIds, notes, noteDisabled, edit, add, openNote, failedEntries, setFailed }: DayProps) {
  const [input, setInput] = useState('')
  const [syntaxIssue, setSyntaxIssue] = useState('')
  const errorId = useId()
  const amountHintId = useId()
  const amountHint = abbreviatedAmount(input, true)
  const label = formatDate(date)
  const incoming = transactions.filter(row => row.type === 'income' || row.type === 'fund_in')
  const outgoing = transactions.filter(row => row.type === 'expense' || row.type === 'fund_out')
  const ordered = (rows: Transaction[]) => rows.map(entry => <button
    key={entry.id} type="button" className={`transaction-chip ${entry.type}`}
    aria-label={`Sửa ${entry.note} ${signedMoney(entry.type, entry.amount)} · ${flow[entry.type].label}`}
    title={`${entry.note} · ${signedMoney(entry.type, entry.amount)}`}
    disabled={pendingIds.has(entry.id)} onClick={() => edit({ date, entry })}>
    <span className="chip-note">{entry.note}</span>{' '}<span className="chip-amount">{signedMoney(entry.type, entry.amount)}</span>
  </button>)

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!input.trim()) return
    let parsed: ReturnType<typeof parseQuickEntry>
    try { parsed = parseQuickEntry(input) } catch (issue) {
      setSyntaxIssue((issue as Error).message)
      return
    }
    const submitted = input
    setSyntaxIssue('')
    setInput('')
    setFailed(submitted, false)
    void add([{ ...parsed, transaction_date: date }]).catch(() => {
      setFailed(submitted, true)
    })
  }

  return <td className={`calendar-day${outsideMonth ? ' is-outside-month' : ''}${isToday ? ' is-today' : ''}`}>
    <div className="day-content">
      <div className="day-header">
        <time dateTime={date} aria-current={isToday ? 'date' : undefined} title={outsideMonth ? 'Ngày của tháng liền kề' : undefined}>{label}</time>
        <button type="button" className={`note-button${notes.length ? ' has-note' : ''}`}
          title={notes.length ? notes.map(note => note.content).join('\n') : 'Thêm ghi chú ngày'}
          aria-label={`${notes.length ? 'Xem ghi chú' : 'Thêm ghi chú'} ngày ${label}`}
          disabled={noteDisabled} onClick={openNote}><StickyNote size={15} /></button>
      </div>
      {notes.length > 0 && <ul className="calendar-notes" aria-label={`Ghi chú ngày ${label}`}>
        {notes.map(note => <li key={note.id}>{note.content}</li>)}
      </ul>}
      <div className="transaction-zone incoming" role="group" aria-label={`Thu và góp quỹ ngày ${label}`}>{ordered(incoming)}</div>
      <div className="transaction-zone outgoing" role="group" aria-label={`Chi và tiêu quỹ ngày ${label}`}>{ordered(outgoing)}</div>
      <form className="quick-entry" onSubmit={submit}>
        <input className="tabular" aria-label={`Nhập nhanh ngày ${label}`} value={input}
          onChange={event => { setInput(amountInputValue(event, input, true)); setSyntaxIssue('') }}
          aria-invalid={!!syntaxIssue} aria-describedby={syntaxIssue ? errorId : amountHint ? amountHintId : undefined} placeholder="Nhập nhanh…" />
        <button type="submit" aria-label={`Lưu giao dịch ngày ${label}`} disabled={!input.trim()}><Plus size={14} /></button>
      </form>
      {amountHint && !syntaxIssue && <p className="amount-equivalent calendar-amount" id={amountHintId}>{amountHint}</p>}
      {syntaxIssue && <p id={errorId} className="cell-error" role="alert">{syntaxIssue}</p>}
      {failedEntries.map(item => <button key={item} type="button" className="cell-error failed-entry" title={item}
        aria-label={`Khôi phục giao dịch chưa lưu: ${item}`} onClick={event => {
          if (input.trim() && input !== item) return
          setInput(item)
          event.currentTarget.parentElement?.querySelector('input')?.focus()
        }} disabled={!!input.trim() && input !== item}>Chưa lưu · Thử lại</button>)}
    </div>
  </td>
}



type WeekNoteProps = {
  start: string
  end: string
  content: string
  disabled: boolean
  save: (weekStart: string, content: string) => Promise<void>
}

function CalendarWeekNote({ start, end, content, disabled, save }: WeekNoteProps) {
  const headingId = useId()
  const trigger = useRef<HTMLButtonElement>(null)
  const [draft, setDraft] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(false)
  const heading = weekLabel({ start, end })

  function closeEditor() {
    setDraft(null)
    setError(false)
    requestAnimationFrame(() => trigger.current?.focus())
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const text = draft?.trim() ?? ''
    if (saving || disabled || text === content) return
    setSaving(true)
    setError(false)
    try {
      await save(start, text)
      closeEditor()
    } catch {
      setError(true)
    } finally {
      setSaving(false)
    }
  }

  return <td className="week-note-cell">
    <div className="week-note-content">
      <div className="week-note-title tabular" id={headingId}>{heading}</div>
      {draft === null ? <button type="button" className={`week-note-trigger${content ? ' has-content' : ''}`}
        ref={trigger} disabled={disabled} aria-describedby={headingId} title={content ? 'Sửa ghi chú tuần' : undefined}
        onClick={() => setDraft(content)}>
        {content ? <><span>{content}</span><Pencil size={13} aria-hidden="true" /></> :
          <><Plus size={14} aria-hidden="true" /> <span>Thêm ghi chú</span></>}
      </button> : <form className="week-note-form" onSubmit={submit}>
        <textarea className="input" rows={3} aria-label={`Ghi chú ${heading.toLowerCase()}`} value={draft} autoFocus
          placeholder="Việc đáng nhớ trong tuần…" disabled={saving}
          onChange={event => { setDraft(event.target.value); setError(false) }} />
        {error && <p className="cell-error" role="alert">Chưa lưu được ghi chú tuần. Hãy thử lại.</p>}
        <div className="week-note-actions">
          <Button variant="ghost" size="sm" onClick={closeEditor} disabled={saving}>Hủy</Button>
          <Button type="submit" size="sm" disabled={disabled || saving || draft.trim() === content}>
            {saving ? 'Đang lưu…' : 'Lưu'}
          </Button>
        </div>
      </form>}
    </div>
  </td>
}
