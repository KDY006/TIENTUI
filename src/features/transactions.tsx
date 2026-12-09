import { useQueryClient } from '@tanstack/react-query'
import { ChevronLeft, ChevronRight, Download, FileSpreadsheet, List, Pencil, Plus, Search, Upload } from 'lucide-react'
import { useId, useMemo, useState, type FormEvent } from 'react'
import { useLedger, useNotes, useTransactions, useWeekNotes } from '@/hooks/ledger'
import { calendarRange, containsDate, formatDate, monthOf, monthRange, parseDate, todayDate, type DateRange } from '@/lib/dates'
import { mergeNoteContent, mergePinType, type DailyNote, type PinType, type WeekNote } from '@/lib/ledger'
import { flow, searchText, signedMoney, transactionTypes, type TransactionType } from '@/lib/money'
import type { PreviewDailyNote, PreviewRow, PreviewWeekNote } from '@/lib/workbook'
import type { EditorTarget } from '@/components/editors'
import { ErrorNotice, FlowBadge, Loading, MonthPicker, PageHeading } from '@/components/shared'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'

const pageSize = 14
const previewPageSize = 50
const countFormat = new Intl.NumberFormat('vi-VN')

type Filter = { type: TransactionType | 'all'; keyword: string }

export function Transactions({ month, setMonth, edit }: {
  month: string; setMonth: (month: string) => void; edit: (target: EditorTarget) => void;
}) {
  const [range, setRange] = useState<DateRange>()
  const [rangeMode, setRangeMode] = useState(false)
  const [filter, setFilter] = useState<Filter>({ type: 'all', keyword: '' })
  const [dialog, setDialog] = useState<'import' | 'export'>()
  const [requestedPage, setPage] = useState(0)
  const query = useTransactions(rangeMode && range ? range : monthRange(month))
  const keyword = searchText(filter.keyword.trim())
  const filtered = query.transactions.filter(row =>
    (filter.type === 'all' || filter.type === row.type) && searchText(row.note).includes(keyword),
  ).sort((a, b) => b.transaction_date.localeCompare(a.transaction_date))
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize))
  const page = Math.min(requestedPage, pages - 1)
  const items = filtered.slice(page * pageSize, (page + 1) * pageSize)
  const close = () => setDialog(undefined)
  const today = todayDate()

  return <>
    <PageHeading title="Giao dịch">
      <Button variant="outline" onClick={() => setDialog('import')}><Upload size={16} /> Nhập Excel</Button>
      <Button variant="outline" onClick={() => setDialog('export')}><Download size={16} /> Xuất Excel</Button>
      <Button onClick={() => edit({ date: monthOf(today) === month ? today : `${month}-01` })}><Plus size={17} /> Ghi giao dịch</Button>
    </PageHeading>
    <section className="surface transaction-list" aria-label="Danh sách giao dịch">
      <div className="list-controls">
        <div className="list-toolbar">
          <div className="segmented" role="group" aria-label="Phạm vi giao dịch">
            <button type="button" aria-pressed={!rangeMode} onClick={() => { setRangeMode(false); setPage(0) }}>Tháng</button>
            <button type="button" aria-pressed={rangeMode} onClick={() => { setRangeMode(true); setPage(0) }}>Khoảng ngày</button>
          </div>
          {rangeMode ? <RangeForm range={range ?? monthRange(month)} apply={value => { setRange(value); setPage(0) }} /> :
            <MonthPicker month={month} onChange={value => { setMonth(value); setPage(0) }} />}
        </div>
        <div className="list-filters">
          <label className="search-input"><Search size={17} /><Input aria-label="Tìm theo ghi chú" placeholder="Tìm theo ghi chú…" type="search"
            value={filter.keyword} onChange={event => { setFilter({ ...filter, keyword: event.target.value }); setPage(0) }} /></label>
          <select className="input" aria-label="Lọc theo loại giao dịch" value={filter.type}
            onChange={event => { setFilter({ ...filter, type: event.target.value as Filter['type'] }); setPage(0) }}>
            <option value="all">Tất cả loại giao dịch</option>
            {transactionTypes.map(type => <option key={type} value={type}>{flow[type].label}</option>)}
          </select>
        </div>
      </div>
      {query.isError && <ErrorNotice retry={() => void query.refetch()}>Chưa tải được danh sách giao dịch.</ErrorNotice>}
      {query.isPending ? <Loading /> : !!query.data || items.length > 0 ? <>
        <div className="table-scroll">
          <table className="data-table">
            <thead><tr><th scope="col">Ngày</th><th scope="col">Ghi chú</th><th scope="col">Loại giao dịch</th>
              <th scope="col" className="align-end">Số tiền</th><th scope="col" className="action-column"><span className="sr-only">Thao tác</span></th></tr></thead>
            <tbody>{items.map(entry => <tr key={entry.id}>
              <td className="tabular muted nowrap"><time dateTime={entry.transaction_date}>{formatDate(entry.transaction_date)}</time></td>
              <td><button className="row-edit" disabled={query.pendingIds.has(entry.id)} onClick={() => edit({ date: entry.transaction_date, entry })}>{entry.note}</button></td>
              <td><FlowBadge type={entry.type} /></td>
              <td className={`tabular align-end amount-text ${entry.type}`}>{signedMoney(entry.type, entry.amount)}</td>
              <td className="action-column"><Button size="icon" variant="ghost" aria-label={`Sửa ${entry.note}`}
                disabled={query.pendingIds.has(entry.id)} onClick={() => edit({ date: entry.transaction_date, entry })}><Pencil size={15} /></Button></td>
            </tr>)}</tbody>
          </table>
        </div>
        {!items.length && <div className="empty-state">
          <List size={23} /><p>{filter.keyword || filter.type !== 'all' ? 'Không tìm thấy giao dịch phù hợp' : 'Chưa có giao dịch trong khoảng này'}</p>
          {filter.keyword || filter.type !== 'all' ? <Button variant="outline" size="sm" onClick={() => setFilter({ keyword: '', type: 'all' })}>Xóa bộ lọc</Button> :
            <Button variant="outline" size="sm" onClick={() => edit({ date: rangeMode && range ? range.start : `${month}-01` })}><Plus size={15} /> Ghi giao dịch</Button>}
        </div>}
        <div className="list-footer" aria-live="polite">
          <span>{filtered.length ? `${page * pageSize + 1}–${Math.min((page + 1) * pageSize, filtered.length)} / ` : ''}{filtered.length} giao dịch</span>
          {pages > 1 && <div className="pager">
            <Button variant="outline" size="icon" aria-label="Trang trước" disabled={!page} onClick={() => setPage(page - 1)}><ChevronLeft size={16} /></Button>
            <span>{page + 1} / {pages}</span>
            <Button variant="outline" size="icon" aria-label="Trang sau" disabled={page === pages - 1} onClick={() => setPage(page + 1)}><ChevronRight size={16} /></Button>
          </div>}
        </div>
      </> : null}
    </section>
    {dialog === 'import' && <ImportDialog defaultYear={Number(month.slice(0, 4))} close={close} />}
    {dialog === 'export' && <ExportDialog month={month} close={close} />}
  </>
}

function RangeForm({ range, apply }: { range: DateRange; apply: (range: DateRange) => void }) {
  const [error, setError] = useState('')
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const start = parseDate(String(form.get('start')))
    const end = parseDate(String(form.get('end')))
    if (!start || !end || start > end) {
      setError('Nhập ngày DD/MM/YYYY và kiểm tra thứ tự ngày.')
      return
    }
    setError('')
    apply({ start, end })
  }
  return <form className="range-form" onSubmit={submit}>
    <label>Từ <Input name="start" aria-label="Từ ngày" placeholder="DD/MM/YYYY" defaultValue={formatDate(range.start)} required /></label>
    <label>Đến <Input name="end" aria-label="Đến ngày" placeholder="DD/MM/YYYY" defaultValue={formatDate(range.end)} required /></label>
    <Button type="submit" variant="outline" size="sm">Áp dụng</Button>
    {error && <span role="alert" className="field-error">{error}</span>}
  </form>
}

const pinOptions: { value: PinType; label: string }[] = [
  { value: 'none', label: 'Không lặp lại' },
  { value: 'weekly', label: 'Lặp lại hằng tuần' },
  { value: 'monthly', label: 'Lặp lại hằng tháng' },
]

function joinItems(items: string[]) {
  if (items.length <= 1) return items[0] ?? ''
  if (items.length === 2) return `${items[0]} và ${items[1]}`
  return `${items.slice(0, -1).join(', ')} và ${items.at(-1)}`
}

function ImportDialog({ defaultYear, close }: { defaultYear: number; close: () => void }) {
  const { createEntries, saveNotes, saveWeekNotes, repository, notesKey, weekNotesKey } = useLedger()
  const dailyNotesQuery = useNotes()
  const weekNotesQuery = useWeekNotes()
  const queryClient = useQueryClient()
  const [sourceFile, setSourceFile] = useState<File>()
  const [yearInput, setYearInput] = useState(String(defaultYear))
  const [rolloverYear, setRolloverYear] = useState(true)
  const [hasShortDates, setHasShortDates] = useState(false)
  const [rows, setRows] = useState<PreviewRow[]>([])
  const [dailyNotes, setDailyNotes] = useState<PreviewDailyNote[]>([])
  const [weekNotes, setWeekNotes] = useState<PreviewWeekNote[]>([])
  const [discardedCount, setDiscardedCount] = useState(0)
  const [activeTab, setActiveTab] = useState<'transactions' | 'dailyNotes' | 'weekNotes'>('transactions')
  const [sheetName, setSheetName] = useState<string | null>(null)
  const [errorsOnly, setErrorsOnly] = useState(false)
  const [previewPage, setPreviewPage] = useState(0)
  const [editingTxId, setEditingTxId] = useState<string | null>(null)
  const [txDraft, setTxDraft] = useState({ rawDate: '', rawNote: '', rawAmount: '' })
  const [editingDnId, setEditingDnId] = useState<string | null>(null)
  const [dnDraft, setDnDraft] = useState<{ rawDate: string; rawContent: string; rawPinType: PinType }>({ rawDate: '', rawContent: '', rawPinType: 'none' })
  const [editingWnId, setEditingWnId] = useState<string | null>(null)
  const [wnDraft, setWnDraft] = useState({ rawWeek: '', rawContent: '' })
  const [filename, setFilename] = useState('')
  const [reading, setReading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [committed, setCommitted] = useState({ tx: false, dn: false, wn: false })
  const [templateBusy, setTemplateBusy] = useState(false)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState<{ transactions: number; dailyNotes: number; weekNotes: number; skipped: number }>()
  const id = useId()
  const yearId = useId()

  const parsedYear = Number(yearInput)
  const effectiveYear = Number.isInteger(parsedYear) && parsedYear >= 1 && parsedYear <= 9999 ? parsedYear : defaultYear

  const existingDailyMap = useMemo(
    () => new Map(dailyNotesQuery.notes.map(item => [item.note_date, item])),
    [dailyNotesQuery.notes],
  )
  const existingWeekMap = useMemo(
    () => new Map((weekNotesQuery.data ?? []).map(item => [item.week_start, item.content])),
    [weekNotesQuery.data],
  )

  const { valid, invalidRows } = useMemo(() => ({
    valid: rows.flatMap(row => row.entry ? [row.entry] : []),
    invalidRows: rows.filter(row => row.issues),
  }), [rows])

  const { validDailyNotes, invalidDailyNotes } = useMemo(() => ({
    validDailyNotes: dailyNotes.flatMap(item => item.dailyNote ? [item.dailyNote] : []),
    invalidDailyNotes: dailyNotes.filter(item => item.issues),
  }), [dailyNotes])

  const { validWeekNotes, invalidWeekNotes } = useMemo(() => ({
    validWeekNotes: weekNotes.flatMap(item => item.weekNote ? [item.weekNote] : []),
    invalidWeekNotes: weekNotes.filter(item => item.issues),
  }), [weekNotes])

  const invalidTxCount = invalidRows.length
  const invalidDnCount = invalidDailyNotes.length
  const invalidWnCount = invalidWeekNotes.length
  const invalidTotal = invalidTxCount + invalidDnCount + invalidWnCount
  const showingDailyNotes = activeTab === 'dailyNotes' && dailyNotes.length > 0
  const showingWeekNotes = activeTab === 'weekNotes' && weekNotes.length > 0
  const hasSecondaryTabs = dailyNotes.length > 0 || weekNotes.length > 0

  const currentTotal = showingDailyNotes ? dailyNotes.length : showingWeekNotes ? weekNotes.length : rows.length
  const currentInvalidCount = showingDailyNotes ? invalidDnCount : showingWeekNotes ? invalidWnCount : invalidTxCount
  const visibleRows = showingDailyNotes
    ? (errorsOnly ? invalidDailyNotes : dailyNotes)
    : showingWeekNotes
      ? (errorsOnly ? invalidWeekNotes : weekNotes)
      : (errorsOnly ? invalidRows : rows)
  const pageStart = previewPage * previewPageSize
  const pageEnd = Math.min(pageStart + previewPageSize, visibleRows.length)

  function clearEditors() {
    setEditingTxId(null)
    setEditingDnId(null)
    setEditingWnId(null)
  }

  function changeFilter(onlyErrors: boolean) {
    setErrorsOnly(onlyErrors)
    setPreviewPage(0)
    clearEditors()
  }

  function changeTab(tab: 'transactions' | 'dailyNotes' | 'weekNotes') {
    setActiveTab(tab)
    const tabHasErrors = tab === 'dailyNotes' ? invalidDnCount > 0 : tab === 'weekNotes' ? invalidWnCount > 0 : invalidTxCount > 0
    changeFilter(tabHasErrors)
  }

  async function parseFile(file: File, nextYear: number, nextRollover: boolean) {
    setError('')
    setReading(true)
    clearEditors()
    try {
      const { readWorkbook } = await import('@/lib/workbook')
      const preview = await readWorkbook(file, { defaultYear: nextYear, rolloverYear: nextRollover })
      setRows(preview.rows)
      setDailyNotes(preview.dailyNotes)
      setWeekNotes(preview.weekNotes)
      setHasShortDates(preview.hasShortDates)
      setSheetName(preview.sheetName)
      setDiscardedCount(0)
      setCommitted({ tx: false, dn: false, wn: false })

      const nextHasTx = preview.rows.length > 0
      const nextHasDn = preview.dailyNotes.length > 0
      const nextHasWn = preview.weekNotes.length > 0
      const nextTxErrors = preview.rows.some(row => row.issues)
      const nextDnErrors = preview.dailyNotes.some(item => item.issues)
      const nextWnErrors = preview.weekNotes.some(item => item.issues)
      let nextTab: 'transactions' | 'dailyNotes' | 'weekNotes' = 'transactions'
      if ((!nextHasTx && nextHasDn) || (!nextTxErrors && nextDnErrors)) nextTab = 'dailyNotes'
      else if ((!nextHasTx && !nextHasDn && nextHasWn) || (!nextTxErrors && !nextDnErrors && nextWnErrors)) nextTab = 'weekNotes'
      setActiveTab(nextTab)
      setErrorsOnly(nextTab === 'dailyNotes' ? nextDnErrors : nextTab === 'weekNotes' ? nextWnErrors : nextTxErrors)
      setPreviewPage(0)
      if (!preview.rows.length && !preview.dailyNotes.length && !preview.weekNotes.length) {
        setError('Trang tính chưa có giao dịch hoặc ghi chú.')
      }
    } catch (issue) {
      setRows([])
      setDailyNotes([])
      setWeekNotes([])
      setHasShortDates(false)
      setError(issue instanceof Error ? issue.message : 'Không đọc được tệp.')
    } finally {
      setReading(false)
    }
  }

  async function load(file?: File) {
    if (!file) return
    setSourceFile(file)
    setFilename(file.name)
    await parseFile(file, effectiveYear, rolloverYear)
  }

  function applyYear(nextRaw: string) {
    setYearInput(nextRaw)
    const numeric = Number(nextRaw)
    if (sourceFile && /^\d{4}$/.test(nextRaw.trim()) && numeric >= 1 && numeric <= 9999) {
      void parseFile(sourceFile, numeric, rolloverYear)
    }
  }

  function toggleRollover(checked: boolean) {
    setRolloverYear(checked)
    if (sourceFile) void parseFile(sourceFile, effectiveYear, checked)
  }

  async function download(kind: 'standard' | 'calendar') {
    setTemplateBusy(true)
    setError('')
    try {
      const workbook = await import('@/lib/workbook')
      if (kind === 'calendar') await workbook.downloadCalendarTemplate()
      else await workbook.downloadTemplate()
    } catch {
      setError('Chưa tải được tệp mẫu. Vui lòng thử lại.')
    } finally {
      setTemplateBusy(false)
    }
  }

  async function applyTxEdit(row: PreviewRow) {
    const { revalidatePreviewRow } = await import('@/lib/workbook')
    const updated = revalidatePreviewRow(row, txDraft, { defaultYear: effectiveYear, rolloverYear })
    if ('rawContent' in updated) {
      setRows(current => current.filter(item => item.id !== row.id))
      setDailyNotes(current => [...current, updated])
      setEditingTxId(null)
      setActiveTab('dailyNotes')
      setErrorsOnly(!!updated.issues)
      return
    }
    setRows(current => current.map(item => item.id === row.id ? updated : item))
    if (!updated.issues) {
      setEditingTxId(null)
      if (invalidTxCount === 1 && row.issues) setErrorsOnly(false)
    }
  }

  function discardTxRow(rowId: string) {
    setRows(current => current.filter(item => item.id !== rowId))
    setDiscardedCount(count => count + 1)
    if (editingTxId === rowId) setEditingTxId(null)
    if (invalidTxCount === 1 && invalidRows[0]?.id === rowId) setErrorsOnly(false)
  }

  async function convertTxToDailyNote(row: PreviewRow) {
    const { convertPreviewRowToDailyNote } = await import('@/lib/workbook')
    const converted = convertPreviewRowToDailyNote(row, { defaultYear: effectiveYear, rolloverYear })
    setRows(current => current.filter(item => item.id !== row.id))
    setDailyNotes(current => [...current, converted])
    if (editingTxId === row.id) setEditingTxId(null)
    if (invalidTxCount === 1 && invalidRows[0]?.id === row.id) {
      if (converted.issues) {
        setActiveTab('dailyNotes')
        setErrorsOnly(true)
      } else {
        setErrorsOnly(false)
      }
    }
  }

  async function applyDnEdit(item: PreviewDailyNote) {
    const { revalidatePreviewDailyNote } = await import('@/lib/workbook')
    const updated = revalidatePreviewDailyNote(item, dnDraft, { defaultYear: effectiveYear, rolloverYear })
    setDailyNotes(current => current.map(note => note.id === item.id ? updated : note))
    if (!updated.issues) {
      setEditingDnId(null)
      if (invalidDnCount === 1 && item.issues) setErrorsOnly(false)
    }
  }

  function discardDnRow(noteId: string) {
    setDailyNotes(current => current.filter(item => item.id !== noteId))
    setDiscardedCount(count => count + 1)
    if (editingDnId === noteId) setEditingDnId(null)
    if (invalidDnCount === 1 && invalidDailyNotes[0]?.id === noteId) setErrorsOnly(false)
  }

  async function applyWnEdit(item: PreviewWeekNote) {
    const { revalidatePreviewWeekNote } = await import('@/lib/workbook')
    const updated = revalidatePreviewWeekNote(item, wnDraft, { defaultYear: effectiveYear, rolloverYear })
    setWeekNotes(current => current.map(note => note.id === item.id ? updated : note))
    if (!updated.issues) {
      setEditingWnId(null)
      if (invalidWnCount === 1 && item.issues) setErrorsOnly(false)
    }
  }

  function discardWnRow(noteId: string) {
    setWeekNotes(current => current.filter(item => item.id !== noteId))
    setDiscardedCount(count => count + 1)
    if (editingWnId === noteId) setEditingWnId(null)
    if (invalidWnCount === 1 && invalidWeekNotes[0]?.id === noteId) setErrorsOnly(false)
  }

  async function save() {
    if ((!valid.length && !validDailyNotes.length && !validWeekNotes.length) || saving) return
    setSaving(true)
    setError('')
    let nextCommitted = committed
    try {
      if (valid.length && !nextCommitted.tx) {
        await createEntries(valid)
        nextCommitted = { ...nextCommitted, tx: true }
        setCommitted(nextCommitted)
      }
      if (validDailyNotes.length && !nextCommitted.dn) {
        const existingDaily = await queryClient.fetchQuery({
          queryKey: notesKey,
          queryFn: ({ signal }) => repository.notes(signal),
        })
        const byDate = new Map(existingDaily.map(note => [note.note_date, note]))
        const affectedDates = new Set<string>()
        for (const incoming of validDailyNotes) {
          const current = byDate.get(incoming.note_date)
          byDate.set(incoming.note_date, {
            id: current?.id ?? crypto.randomUUID(),
            note_date: incoming.note_date,
            content: mergeNoteContent(current?.content, incoming.content),
            pin_type: mergePinType(current?.pin_type, incoming.pin_type),
          })
          affectedDates.add(incoming.note_date)
        }
        const notesToSave: DailyNote[] = Array.from(affectedDates, date => byDate.get(date))
          .filter((item): item is DailyNote => !!item && !!item.content.trim())
        await saveNotes(notesToSave)
        nextCommitted = { ...nextCommitted, dn: true }
        setCommitted(nextCommitted)
      }
      if (validWeekNotes.length && !nextCommitted.wn) {
        const existingNotes = await queryClient.fetchQuery({
          queryKey: weekNotesKey,
          queryFn: ({ signal }) => repository.weekNotes(signal),
        })
        const mergedByWeek = new Map(existingNotes.map(note => [note.week_start, note.content]))
        const affectedWeeks = new Set<string>()
        for (const incoming of validWeekNotes) {
          mergedByWeek.set(incoming.week_start, mergeNoteContent(mergedByWeek.get(incoming.week_start), incoming.content))
          affectedWeeks.add(incoming.week_start)
        }
        const notesToSave: WeekNote[] = Array.from(affectedWeeks, week_start => ({
          week_start,
          content: mergedByWeek.get(week_start) ?? '',
        })).filter(item => item.content.trim())
        await saveWeekNotes(notesToSave)
        nextCommitted = { ...nextCommitted, wn: true }
        setCommitted(nextCommitted)
      }
      setSaved({
        transactions: valid.length,
        dailyNotes: validDailyNotes.length,
        weekNotes: validWeekNotes.length,
        skipped: invalidTotal + discardedCount,
      })
    } catch {
      setError(nextCommitted.tx || nextCommitted.dn
        ? 'Một phần dữ liệu đã lưu, phần ghi chú còn lại chưa lưu được. Hãy thử lại.'
        : 'Chưa nhập được dữ liệu. Kiểm tra kết nối rồi thử lại.')
    } finally {
      setSaving(false)
    }
  }

  function submitLabel() {
    if (saving) return 'Đang nhập…'
    const parts: string[] = []
    if (valid.length) parts.push(`${countFormat.format(valid.length)} giao dịch`)
    if (validDailyNotes.length) parts.push(`${countFormat.format(validDailyNotes.length)} ghi chú ngày`)
    if (validWeekNotes.length) parts.push(`${countFormat.format(validWeekNotes.length)} ghi chú tuần`)
    const suffix = invalidTotal > 0 ? ' hợp lệ' : ''
    return `Nhập ${joinItems(parts) || '0 giao dịch'}${suffix}`
  }

  function completeMessage() {
    if (!saved) return ''
    const parts: string[] = []
    if (saved.transactions > 0) parts.push(`${saved.transactions} giao dịch`)
    if (saved.dailyNotes > 0) parts.push(`${saved.dailyNotes} ghi chú ngày`)
    if (saved.weekNotes > 0) parts.push(`${saved.weekNotes} ghi chú tuần`)
    const base = `Đã nhập ${joinItems(parts)}.`
    return saved.skipped > 0 ? `${base} Đã bỏ qua ${saved.skipped} dòng lỗi.` : base
  }

  return <Dialog open onOpenChange={open => !open && !saving && close()}>
    <DialogContent className="dialog-wide" title="Nhập giao dịch từ Excel"
      description="Chọn tệp .xlsx, .xls hoặc .csv để xem trước. Dùng q+ hoặc q- cho giao dịch quỹ. Số tiền không dấu được nhập thành ghi chú ngày.">
      {saved !== undefined ? <div className="import-complete" role="status">
        <p>{completeMessage()}</p>
        <Button onClick={close}>Hoàn tất</Button>
      </div> : <>
        <div className="upload-row">
          <input className="sr-only" id={id} type="file" accept=".xlsx,.xls,.csv" disabled={reading || saving}
            onChange={event => { const file = event.target.files?.[0]; event.target.value = ''; void load(file) }} />
          <label className="file-label" htmlFor={id}><FileSpreadsheet size={19} />
            <span>{reading ? 'Đang đọc tệp…' : filename || 'Chọn tệp giao dịch'}</span></label>
          <Button variant="outline" onClick={() => void download('standard')} disabled={templateBusy}><Download size={16} /> Tải tệp mẫu</Button>
        </div>
        <p className="import-hint">
          Hỗ trợ ngày <code>DD/MM</code>, dòng <code>Ghi chú ngày: …</code> trong lịch tuần và{' '}
          <button type="button" className="text-link" onClick={() => void download('calendar')} disabled={templateBusy}>Tải mẫu lịch tuần</button>
        </p>
        {hasShortDates && <div className="import-year-bar">
          <label htmlFor={yearId}>Năm cho ngày DD/MM
            <Input id={yearId} type="number" min={1} max={9999} value={yearInput} disabled={reading || saving}
              onChange={event => applyYear(event.target.value)} />
          </label>
          <label className="checkbox-row">
            <input type="checkbox" checked={rolloverYear} disabled={reading || saving}
              onChange={event => toggleRollover(event.target.checked)} />
            Tự tăng năm khi chuyển tháng 12 → 1
          </label>
        </div>}
        {error && <ErrorNotice>{error}</ErrorNotice>}
        {(rows.length > 0 || dailyNotes.length > 0 || weekNotes.length > 0) && <>
          <div className="preview-toolbar">
            <div className="preview-summary-group">
              <p className="preview-count">
                {sheetName && <><span>Trang tính <strong>{sheetName}</strong></span><span aria-hidden="true"> · </span></>}
                <strong>{countFormat.format(valid.length)}</strong> dòng hợp lệ
                {dailyNotes.length > 0 && <> · <strong>{countFormat.format(validDailyNotes.length)}</strong> ghi chú ngày</>}
                {weekNotes.length > 0 && <> · <strong>{countFormat.format(validWeekNotes.length)}</strong> ghi chú tuần</>}
              </p>
              {hasSecondaryTabs && <div className="segmented" role="group" aria-label="Loại dữ liệu xem trước">
                {rows.length > 0 && <button type="button" aria-pressed={activeTab === 'transactions'} onClick={() => changeTab('transactions')}>
                  Giao dịch ({countFormat.format(rows.length)})
                </button>}
                {dailyNotes.length > 0 && <button type="button" aria-pressed={activeTab === 'dailyNotes'} onClick={() => changeTab('dailyNotes')}>
                  Ghi chú ngày ({countFormat.format(dailyNotes.length)})
                </button>}
                {weekNotes.length > 0 && <button type="button" aria-pressed={activeTab === 'weekNotes'} onClick={() => changeTab('weekNotes')}>
                  Ghi chú tuần ({countFormat.format(weekNotes.length)})
                </button>}
              </div>}
            </div>
            {currentInvalidCount > 0 && <div className="segmented" role="group" aria-label="Lọc kết quả nhập">
              <button type="button" aria-pressed={!errorsOnly} onClick={() => changeFilter(false)}>
                Tất cả ({countFormat.format(currentTotal)})
              </button>
              <button type="button" className="preview-error-filter" aria-pressed={errorsOnly} onClick={() => changeFilter(true)}>
                {countFormat.format(currentInvalidCount)} dòng lỗi
              </button>
            </div>}
          </div>
          <div key={`${activeTab}-${errorsOnly}-${previewPage}`} className="table-scroll preview-table" tabIndex={0} role="region" aria-label="Bảng xem trước Excel">
            {showingDailyNotes ? <table className="data-table">
              <thead><tr><th scope="col" className="preview-line">Dòng trong tệp</th><th scope="col">Ngày</th>
                <th scope="col">Ghi chú ngày</th><th scope="col">Lặp lại</th><th scope="col">Trạng thái</th></tr></thead>
              <tbody>{(visibleRows as PreviewDailyNote[]).slice(pageStart, pageEnd).map(item => {
                const editing = editingDnId === item.id
                const existing = item.dailyNote ? existingDailyMap.get(item.dailyNote.note_date) : undefined
                const existingText = existing?.content.trim()
                return <tr key={item.id} className={item.issues ? 'invalid-row' : undefined}>
                  <th scope="row" className="preview-line tabular">{item.line}</th>
                  <td className="preview-date">{editing ? <Input aria-label={`Sửa ngày ghi chú dòng ${item.line}`} value={dnDraft.rawDate}
                    onChange={event => setDnDraft({ ...dnDraft, rawDate: event.target.value })} placeholder="DD/MM/YYYY" /> : item.rawDate || '—'}</td>
                  <td className="preview-week-content">{editing ? <textarea className="input" rows={2} aria-label={`Sửa ghi chú ngày dòng ${item.line}`}
                    value={dnDraft.rawContent} onChange={event => setDnDraft({ ...dnDraft, rawContent: event.target.value })} /> : item.rawContent || '—'}</td>
                  <td className="nowrap">{editing ? <select className="input" aria-label={`Sửa lặp lại dòng ${item.line}`} value={dnDraft.rawPinType}
                    onChange={event => setDnDraft({ ...dnDraft, rawPinType: event.target.value as PinType })}>
                    {pinOptions.map(opt => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
                  </select> : item.dailyNote ? pinOptions.find(o => o.value === item.dailyNote.pin_type)?.label : item.rawPinType || '—'}</td>
                  <td>{editing ? <div className="preview-inline-actions">
                    <Button size="sm" onClick={() => void applyDnEdit(item)}>Lưu</Button>
                    <Button size="sm" variant="ghost" onClick={() => setEditingDnId(null)}>Hủy</Button>
                  </div> : item.dailyNote ? <div className="preview-note-status">
                    <span>{existingText ? (existingText === item.dailyNote.content.trim() ? 'Trùng ghi chú hiện có' : 'Nối thêm vào ngày đã có') : 'Mới'}</span>
                    {existingText && existingText !== item.dailyNote.content.trim() && <small className="muted">Hiện có: {existingText}</small>}
                  </div> : <div className="preview-issue-cell">
                    <ul className="preview-issues">
                      {item.issues.map(issue => <li key={issue.cell}><span className="preview-cell tabular">Ô {issue.cell}</span> {issue.message}</li>)}
                    </ul>
                    <div className="preview-inline-actions">
                      <Button size="sm" variant="outline" aria-label={`Sửa ghi chú ngày dòng ${item.line}`} onClick={() => {
                        setEditingDnId(item.id)
                        setDnDraft({ rawDate: item.rawDate, rawContent: item.rawContent, rawPinType: 'none' })
                      }}>Sửa</Button>
                      <Button size="sm" variant="ghost" aria-label={`Bỏ qua ghi chú ngày dòng ${item.line}`} onClick={() => discardDnRow(item.id)}>Bỏ qua</Button>
                    </div>
                  </div>}</td>
                </tr>
              })}</tbody>
            </table> : showingWeekNotes ? <table className="data-table">
              <thead><tr><th scope="col" className="preview-line">Dòng trong tệp</th><th scope="col">Tuần</th>
                <th scope="col">Ghi chú tuần</th><th scope="col">Trạng thái</th></tr></thead>
              <tbody>{(visibleRows as PreviewWeekNote[]).slice(pageStart, pageEnd).map(item => {
                const editing = editingWnId === item.id
                const existing = item.weekNote ? existingWeekMap.get(item.weekNote.week_start)?.trim() : undefined
                return <tr key={item.id} className={item.issues ? 'invalid-row' : undefined}>
                  <th scope="row" className="preview-line tabular">{item.line}</th>
                  <td className="preview-date">{editing ? <Input aria-label={`Sửa tuần dòng ${item.line}`} value={wnDraft.rawWeek}
                    onChange={event => setWnDraft({ ...wnDraft, rawWeek: event.target.value })} placeholder="DD/MM/YYYY" /> : item.rawWeek || '—'}</td>
                  <td className="preview-week-content">{editing ? <textarea className="input" rows={2} aria-label={`Sửa nội dung tuần dòng ${item.line}`}
                    value={wnDraft.rawContent} onChange={event => setWnDraft({ ...wnDraft, rawContent: event.target.value })} /> : item.rawContent || '—'}</td>
                  <td>{editing ? <div className="preview-inline-actions">
                    <Button size="sm" onClick={() => void applyWnEdit(item)}>Lưu</Button>
                    <Button size="sm" variant="ghost" onClick={() => setEditingWnId(null)}>Hủy</Button>
                  </div> : item.weekNote ? <div className="preview-note-status">
                    <span>{existing ? (existing === item.weekNote.content.trim() ? 'Trùng ghi chú hiện có' : 'Nối thêm vào tuần đã có') : 'Mới'}</span>
                    {existing && existing !== item.weekNote.content.trim() && <small className="muted">Hiện có: {existing}</small>}
                  </div> : <div className="preview-issue-cell">
                    <ul className="preview-issues">
                      {item.issues.map(issue => <li key={issue.cell}><span className="preview-cell tabular">Ô {issue.cell}</span> {issue.message}</li>)}
                    </ul>
                    <div className="preview-inline-actions">
                      <Button size="sm" variant="outline" aria-label={`Sửa ghi chú tuần dòng ${item.line}`} onClick={() => {
                        setEditingWnId(item.id)
                        setWnDraft({ rawWeek: item.rawWeek, rawContent: item.rawContent })
                      }}>Sửa</Button>
                      <Button size="sm" variant="ghost" aria-label={`Bỏ qua ghi chú tuần dòng ${item.line}`} onClick={() => discardWnRow(item.id)}>Bỏ qua</Button>
                    </div>
                  </div>}</td>
                </tr>
              })}</tbody>
            </table> : <table className="data-table">
              <thead><tr><th scope="col" className="preview-line">Dòng trong tệp</th><th scope="col">Ngày</th><th scope="col">Ghi chú</th>
                <th scope="col">Kết quả</th><th scope="col" className="align-end">Số tiền</th></tr></thead>
              <tbody>{(visibleRows as PreviewRow[]).slice(pageStart, pageEnd).map(row => {
                const editing = editingTxId === row.id
                return <tr key={row.id} className={row.issues ? 'invalid-row' : undefined}>
                  <th scope="row" className="preview-line tabular">{row.line}</th>
                  <td className="preview-date">{editing ? <Input aria-label={`Sửa ngày dòng ${row.line}`} value={txDraft.rawDate}
                    onChange={event => setTxDraft({ ...txDraft, rawDate: event.target.value })} placeholder="DD/MM/YYYY" /> : row.rawDate || '—'}</td>
                  <td>{editing ? <Input aria-label={`Sửa ghi chú dòng ${row.line}`} value={txDraft.rawNote}
                    onChange={event => setTxDraft({ ...txDraft, rawNote: event.target.value })} /> : row.rawNote || '—'}</td>
                  <td>{editing ? <div className="preview-inline-actions">
                    <Button size="sm" onClick={() => void applyTxEdit(row)}>Lưu</Button>
                    <Button size="sm" variant="ghost" onClick={() => setEditingTxId(null)}>Hủy</Button>
                  </div> : row.entry ? <FlowBadge type={row.entry.type} /> : <div className="preview-issue-cell">
                    <ul className="preview-issues">
                      {row.issues.map(issue => <li key={issue.cell}><span className="preview-cell tabular">Ô {issue.cell}</span> {issue.message}</li>)}
                    </ul>
                    <div className="preview-inline-actions">
                      <Button size="sm" variant="outline" aria-label={`Sửa dòng ${row.line}`} onClick={() => {
                        setEditingTxId(row.id)
                        setTxDraft({ rawDate: row.rawDate, rawNote: row.rawNote, rawAmount: row.rawAmount })
                      }}>Sửa</Button>
                      {row.rawDate && row.rawNote && <Button size="sm" variant="outline" aria-label={`Chuyển dòng ${row.line} thành ghi chú ngày`}
                        onClick={() => void convertTxToDailyNote(row)}>Thành ghi chú ngày</Button>}
                      <Button size="sm" variant="ghost" aria-label={`Bỏ qua dòng ${row.line}`} onClick={() => discardTxRow(row.id)}>Bỏ qua</Button>
                    </div>
                  </div>}</td>
                  <td className="align-end tabular preview-amount">{editing ? <Input aria-label={`Sửa số tiền dòng ${row.line}`} value={txDraft.rawAmount}
                    onChange={event => setTxDraft({ ...txDraft, rawAmount: event.target.value })} placeholder="-30k" /> : row.entry ? signedMoney(row.entry.type, row.entry.amount) : row.rawAmount || '—'}</td>
                </tr>
              })}</tbody>
            </table>}
          </div>
          {visibleRows.length > previewPageSize && <div className="preview-pagination" aria-live="polite">
            <span>{countFormat.format(pageStart + 1)}–{countFormat.format(pageEnd)} / {countFormat.format(visibleRows.length)} dòng</span>
            <div className="pager">
              <Button variant="outline" size="icon" aria-label="Trang trước của bảng xem trước" disabled={previewPage === 0}
                onClick={() => setPreviewPage(previewPage - 1)}><ChevronLeft size={16} /></Button>
              <Button variant="outline" size="icon" aria-label="Trang xem trước tiếp theo" disabled={pageEnd === visibleRows.length}
                onClick={() => setPreviewPage(previewPage + 1)}><ChevronRight size={16} /></Button>
            </div>
          </div>}
        </>}
        <div className="dialog-actions">
          <Button variant="outline" onClick={close} disabled={saving}>Hủy</Button>
          <Button onClick={() => void save()} disabled={(!valid.length && !validDailyNotes.length && !validWeekNotes.length) || saving || reading}>{submitLabel()}</Button>
        </div>
      </>}
    </DialogContent>
  </Dialog>
}

function ExportDialog({ month, close }: { month: string; close: () => void }) {
  const { repository, transactionsKey, notesKey, weekNotesKey } = useLedger()
  const queryClient = useQueryClient()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [scope, setScope] = useState('month')
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const range = scope === 'month' ? monthRange(month) : undefined
      const calRange = scope === 'month' ? calendarRange(month) : undefined
      const [rows, dailyNotes, weekNotes, { downloadTransactions }] = await Promise.all([
        queryClient.fetchQuery({
          queryKey: [...transactionsKey, range ?? null],
          queryFn: ({ signal }) => repository.transactions(range, signal),
          staleTime: 0,
        }),
        queryClient.fetchQuery({
          queryKey: notesKey,
          queryFn: ({ signal }) => repository.notes(signal),
          staleTime: 0,
        }),
        queryClient.fetchQuery({
          queryKey: weekNotesKey,
          queryFn: ({ signal }) => repository.weekNotes(signal),
          staleTime: 0,
        }),
        import('@/lib/workbook'),
      ])
      const scopedDaily = range ? dailyNotes.filter(note => containsDate(range, note.note_date)) : dailyNotes
      const scopedWeek = calRange
        ? weekNotes.filter(note => note.week_start >= calRange.start && note.week_start <= calRange.end)
        : weekNotes
      await downloadTransactions(rows, scopedDaily, scopedWeek, scope === 'month' ? month : 'toan-bo')
      close()
    } catch {
      setError('Chưa xuất được tệp. Kiểm tra kết nối rồi thử lại.')
    } finally {
      setBusy(false)
    }
  }
  return <Dialog open onOpenChange={open => !open && !busy && close()}>
    <DialogContent title="Xuất Excel" description="Tải bản sao giao dịch, ghi chú ngày và ghi chú tuần dưới dạng .xlsx.">
      <form onSubmit={save} className="form-stack">
        <label>Phạm vi<select className="input" value={scope} onChange={event => setScope(event.target.value)}>
          <option value="month">Tháng {Number(month.slice(5))}/{month.slice(0, 4)}</option>
          <option value="all">Toàn bộ dữ liệu</option>
        </select></label>
        {error && <ErrorNotice>{error}</ErrorNotice>}
        <div className="dialog-actions"><Button variant="outline" onClick={close} disabled={busy}>Hủy</Button>
          <Button type="submit" disabled={busy}><Download size={16} /> {busy ? 'Đang xuất…' : 'Tải Excel'}</Button></div>
      </form>
    </DialogContent>
  </Dialog>
}
