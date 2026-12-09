import type * as XLSX from 'xlsx'
import { addDays, formatDate, todayDate, weekday, weekLabel } from './dates'
import type { DailyNote, Entry, PinType, Transaction, WeekNote } from './ledger'
import { flow, parseQuickEntry, parseTransactionAmount, searchText, transactionTypes, typeFromAmountPrefix, type TransactionType } from './money'

const transactionHeaders = ['Ngày (DD/MM/YYYY)', 'Ghi chú', 'Số tiền']
const dailyNoteHeaders = ['Ngày (DD/MM/YYYY)', 'Ghi chú ngày', 'Lặp lại']
const weekNoteHeaders = ['Ngày đầu tuần (DD/MM/YYYY)', 'Khoảng tuần', 'Ghi chú tuần']
const calendarHeaders = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN', 'Ghi chú tuần']
export const dailyNotePinLabels: Record<PinType, string> = {
  none: 'Không lặp lại',
  weekly: 'Lặp lại hằng tuần',
  monthly: 'Lặp lại hằng tháng',
}

export type CellIssue = { cell: string; message: string }

export type DailyNoteInput = Omit<DailyNote, 'id'>

export type PreviewRow = {
  id: string
  line: number
  rawDate: string
  rawNote: string
  rawAmount: string
} & ({ entry: Entry; issues?: never } | { entry?: never; issues: CellIssue[] })

export type PreviewDailyNote = {
  id: string
  line: number
  rawDate: string
  rawContent: string
  rawPinType?: string
} & ({ dailyNote: DailyNoteInput; issues?: never } | { dailyNote?: never; issues: CellIssue[] })

function previewDailyNote(
  source: Pick<PreviewDailyNote, 'id' | 'line' | 'rawDate'>,
  content: string,
  date: string | undefined,
  issues: CellIssue[] = [],
): PreviewDailyNote {
  const base = { ...source, rawContent: content }
  if (!date || issues.length) return { ...base, issues }
  return { ...base, dailyNote: { note_date: date, content, pin_type: 'none' } }
}

export type PreviewWeekNote = {
  id: string
  line: number
  rawWeek: string
  rawContent: string
} & ({ weekNote: WeekNote; issues?: never } | { weekNote?: never; issues: CellIssue[] })

export type ReadWorkbookOptions = {
  defaultYear?: number
  rolloverYear?: boolean
}

export type WorkbookPreview = {
  sheetName: string | null
  rows: PreviewRow[]
  dailyNotes: PreviewDailyNote[]
  weekNotes: PreviewWeekNote[]
  hasShortDates: boolean
}

type DateContext = {
  year: number
  rolloverYear: boolean
  previousMonth: number | null
  hasShortDates: boolean
}

type ParsedDate = {
  date: string
  display: string
  month: number
  hasYear: boolean
}

const weekdayAliases = [
  ['t2', 'thu 2', 'thu hai', 'mon', 'monday'],
  ['t3', 'thu 3', 'thu ba', 'tue', 'tuesday'],
  ['t4', 'thu 4', 'thu tu', 'wed', 'wednesday'],
  ['t5', 'thu 5', 'thu nam', 'thu', 'thursday'],
  ['t6', 'thu 6', 'thu sau', 'fri', 'friday'],
  ['t7', 'thu 7', 'thu bay', 'sat', 'saturday'],
  ['cn', 'chu nhat', 'sun', 'sunday'],
]

const normalizeLines = (text: string) => text.replace(/\r\n?/g, '\n')
const isBlankRow = (row: unknown[]) => row.every(value => !String(value).trim())
const isPlaceholderCell = (text: string) => /^[-–—]+$/.test(text.trim())

function buildIsoDate(year: number, month: number, day: number): string | null {
  if (!Number.isInteger(year) || year < 1 || year > 9999) return null
  if (!Number.isInteger(month) || month < 1 || month > 12) return null
  if (!Number.isInteger(day) || day < 1 || day > 31) return null
  const iso = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
  const value = new Date(`${iso}T00:00:00Z`)
  return Number.isFinite(value.getTime()) && value.toISOString().slice(0, 10) === iso ? iso : null
}

function defaultImportYear(options?: ReadWorkbookOptions) {
  return options?.defaultYear && Number.isInteger(options.defaultYear)
    ? options.defaultYear
    : Number(todayDate().slice(0, 4))
}

function createDateContext(options?: ReadWorkbookOptions): DateContext {
  return {
    year: defaultImportYear(options),
    rolloverYear: options?.rolloverYear ?? true,
    previousMonth: null,
    hasShortDates: false,
  }
}

function parseCellDate(cell: unknown, context: DateContext, xlsx: typeof XLSX, date1904?: boolean): {
  parsed?: ParsedDate
  raw: string
} {
  if (typeof cell === 'number') {
    const serial = xlsx.SSF.parse_date_code(cell, { date1904 })
    const date = serial ? buildIsoDate(serial.y, serial.m, serial.d) : null
    if (!date) return { raw: String(cell) }
    context.year = serial.y
    context.previousMonth = serial.m
    return { parsed: { date, display: formatDate(date), month: serial.m, hasYear: true }, raw: formatDate(date) }
  }
  if (cell instanceof Date && Number.isFinite(cell.getTime())) {
    const year = cell.getUTCFullYear()
    const month = cell.getUTCMonth() + 1
    const date = buildIsoDate(year, month, cell.getUTCDate())
    if (!date) return { raw: '' }
    context.year = year
    context.previousMonth = month
    return { parsed: { date, display: formatDate(date), month, hasYear: true }, raw: formatDate(date) }
  }

  const raw = String(cell ?? '').trim()
  const full = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(raw)
  if (full) {
    const year = Number(full[3])
    const month = Number(full[2])
    const date = buildIsoDate(year, month, Number(full[1]))
    if (!date) return { raw }
    context.year = year
    context.previousMonth = month
    return { parsed: { date, display: formatDate(date), month, hasYear: true }, raw: formatDate(date) }
  }

  const short = /^(\d{1,2})\/(\d{1,2})$/.exec(raw)
  if (short) {
    context.hasShortDates = true
    const month = Number(short[2])
    const day = Number(short[1])
    let year = context.year
    if (context.rolloverYear && context.previousMonth !== null && context.previousMonth >= 10 && month <= 3) {
      year += 1
    }
    const date = buildIsoDate(year, month, day)
    if (!date) return { raw }
    context.year = year
    context.previousMonth = month
    return { parsed: { date, display: formatDate(date), month, hasYear: false }, raw: formatDate(date) }
  }

  return { raw }
}

function parseWeekReference(cell: unknown, context: DateContext, xlsx: typeof XLSX, date1904?: boolean): {
  weekStart?: string
  raw: string
  error?: string
} {
  if (typeof cell === 'number' || cell instanceof Date) {
    const { parsed, raw } = parseCellDate(cell, context, xlsx, date1904)
    if (!parsed) return { raw, error: 'Tuần hoặc ngày không hợp lệ, dùng DD/MM/YYYY hoặc DD/MM.' }
    return { weekStart: addDays(parsed.date, -weekday(parsed.date)), raw }
  }

  const text = String(cell ?? '').trim()
  if (!text) return { raw: '', error: 'Thiếu tuần hoặc ngày cho ghi chú tuần.' }

  const stripped = text.replace(/^tuần\s+/iu, '').trim()
  const range = /^(.+?)\s*[–—-]\s*(.+)$/.exec(stripped)
  if (!range) {
    const { parsed, raw } = parseCellDate(stripped, context, xlsx, date1904)
    if (!parsed) return { raw: text, error: 'Tuần hoặc ngày không hợp lệ, dùng DD/MM/YYYY hoặc DD/MM.' }
    return { weekStart: addDays(parsed.date, -weekday(parsed.date)), raw }
  }

  const leftRaw = range[1].trim()
  const rightRaw = range[2].trim()
  const rightFull = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(rightRaw)
  const leftShort = /^(\d{1,2})\/(\d{1,2})$/.exec(leftRaw)

  let leftRes: { parsed?: ParsedDate; raw: string }
  let rightRes: { parsed?: ParsedDate; raw: string }
  if (rightFull && leftShort) {
    context.hasShortDates = true
    const rightMonth = Number(rightFull[2])
    const leftMonth = Number(leftShort[2])
    const rightYear = Number(rightFull[3])
    const leftYear = leftMonth >= 10 && rightMonth <= 3 ? rightYear - 1 : rightYear
    const leftIso = buildIsoDate(leftYear, leftMonth, Number(leftShort[1]))
    leftRes = leftIso
      ? { parsed: { date: leftIso, display: formatDate(leftIso), month: leftMonth, hasYear: false }, raw: formatDate(leftIso) }
      : { raw: leftRaw }
    rightRes = parseCellDate(rightRaw, { ...context, rolloverYear: false }, xlsx, date1904)
  } else {
    leftRes = parseCellDate(leftRaw, context, xlsx, date1904)
    rightRes = parseCellDate(rightRaw, context, xlsx, date1904)
  }

  if (!leftRes.parsed || !rightRes.parsed) {
    return { raw: text, error: 'Khoảng tuần không hợp lệ, dùng DD/MM/YYYY hoặc DD/MM – DD/MM.' }
  }
  const leftWeek = addDays(leftRes.parsed.date, -weekday(leftRes.parsed.date))
  const rightWeek = addDays(rightRes.parsed.date, -weekday(rightRes.parsed.date))
  if (leftRes.parsed.date > rightRes.parsed.date || leftWeek !== rightWeek) {
    return { raw: text, error: 'Khoảng ngày phải nằm trong cùng một tuần (Thứ Hai–Chủ Nhật).' }
  }
  return { weekStart: leftWeek, raw: formatWeekRange(leftWeek) }
}

function formatWeekRange(weekStart: string) {
  return `${formatDate(weekStart)} – ${formatDate(addDays(weekStart, 6))}`
}

function parseType(value: string): TransactionType | undefined {
  const normalized = searchText(value)
  return transactionTypes.find(type => type === normalized || searchText(flow[type].label) === normalized)
}

function parsePinType(value: string): PinType | undefined {
  const normalized = searchText(value.trim())
  if (!normalized || normalized === 'none' || normalized === 'khong lap lai' || normalized === 'khong') return 'none'
  if (normalized === 'weekly' || normalized === 'lap lai hang tuan' || normalized === 'hang tuan' || normalized === 'tuan') return 'weekly'
  if (normalized === 'monthly' || normalized === 'lap lai hang thang' || normalized === 'hang thang' || normalized === 'thang') return 'monthly'
  return undefined
}

function parseDailyNoteLine(line: string): { content: string; pinType: PinType } | undefined {
  const explicit = /^(?:ghi\s*ch[uú]\s*ng[aà]y|note|gc)\s*:\s*(.+)$/iu.exec(line) ?? /^#\s*(.+)$/u.exec(line)
  if (explicit) {
    const content = explicit[1].trim()
    return content ? { content, pinType: 'none' } : undefined
  }
  const generic = /^ghi\s*ch[uú]\s*:\s*(.+)$/iu.exec(line)
  if (generic) {
    const content = generic[1].trim()
    return content ? { content, pinType: 'none' } : undefined
  }
  return undefined
}

function findCalendarStartColumn(headerRow: unknown[]): number {
  for (let start = 0; start <= headerRow.length - 7; start++) {
    const matches = weekdayAliases.every((aliases, offset) => aliases.includes(searchText(String(headerRow[start + offset] ?? '').trim())))
    if (matches) return start
  }
  return -1
}

function looksLikeHeaderlessCalendarRow(row: unknown[]): number {
  for (let start = 0; start <= row.length - 7; start++) {
    let dateCells = 0
    let hasMultiLine = false
    for (let offset = 0; offset < 7; offset++) {
      const value = row[start + offset]
      if (typeof value === 'number') {
        dateCells++
        continue
      }
      const lines = normalizeLines(String(value ?? '')).split('\n').map(line => line.trim()).filter(Boolean)
      if (!lines.length) continue
      if (/^\d{1,2}\/\d{1,2}(?:\/\d{4})?$/.test(lines[0])) {
        dateCells++
        if (lines.length > 1) hasMultiLine = true
      }
    }
    if (dateCells >= 2 && (hasMultiLine || dateCells >= 3)) return start
  }
  return -1
}

function findDailyNoteColumns(columns: string[]) {
  const dateAliases = ['ngay (dd/mm/yyyy)', 'ngay ghi chu', 'ngay']
  const contentAliases = ['ghi chu ngay', 'noi dung', 'ghi chu']
  const pinAliases = ['lap lai', 'tan suat', 'ghim', 'pin_type']
  const dateColumn = dateAliases.map(alias => columns.indexOf(alias)).find(index => index !== -1) ?? -1
  const contentColumn = contentAliases.map(alias => columns.indexOf(alias)).find(index => index !== -1 && index !== dateColumn) ?? -1
  const pinColumn = pinAliases.map(alias => columns.indexOf(alias)).find(index => index !== -1) ?? -1
  return { dateColumn, contentColumn, pinColumn }
}

function findWeeklyNoteColumns(columns: string[]) {
  const weekAliases = [
    'ngay dau tuan (dd/mm/yyyy)',
    'ngay dau tuan',
    'ngay trong tuan (dd/mm/yyyy)',
    'ngay trong tuan',
    'ngay bat dau',
    'ngay (dd/mm/yyyy)',
    'ngay',
    'thu hai',
    'tuan',
    'khoang tuan',
  ]
  const contentAliases = ['ghi chu tuan', 'noi dung', 'ghi chu']
  let weekColumn = -1
  for (const alias of weekAliases) {
    weekColumn = columns.indexOf(alias)
    if (weekColumn !== -1) break
  }
  let contentColumn = -1
  for (const alias of contentAliases) {
    contentColumn = columns.indexOf(alias)
    if (contentColumn !== -1 && contentColumn !== weekColumn) break
  }
  return { weekColumn, contentColumn }
}

function splitFailedQuickLine(line: string) {
  const colon = line.lastIndexOf(':')
  if (colon <= 0) return { rawNote: line, rawAmount: '' }
  return { rawNote: line.slice(0, colon).trim() || line, rawAmount: line.slice(colon + 1).trim() }
}

function extractQuickAmount(line: string) {
  const parts = /^(?:"[^"]+"|“[^”]+”|[^"“”]+)\s*:\s*(\S[\s\S]*)$/u.exec(line.trim())
  return parts?.[1].trim() ?? ''
}

function parseStandardTransactionsSheet(
  cells: unknown[][],
  headerIndex: number,
  headerLine: number,
  range: XLSX.Range,
  sheetTag: string,
  context: DateContext,
  xlsx: typeof XLSX,
  date1904?: boolean,
): (PreviewRow | PreviewDailyNote)[] {
  const columns = cells[headerIndex].map(value => searchText(String(value).trim()))
  const dateColumn = columns.findIndex(column => column === 'ngay' || column === 'ngay (dd/mm/yyyy)')
  const noteColumn = columns.indexOf('ghi chu')
  const amountColumn = columns.indexOf('so tien')
  const typeColumn = columns.indexOf('loai giao dich')
  const missing = transactionHeaders.filter((_, index) => [dateColumn, noteColumn, amountColumn][index] === -1)
  if (missing.length) {
    throw new Error(`Dòng tiêu đề ${headerLine} thiếu cột ${missing.join(', ')}. Kiểm tra lại theo tệp mẫu.`)
  }

  return cells.slice(headerIndex + 1).flatMap<PreviewRow | PreviewDailyNote>((row, index) => {
    if (isBlankRow(row)) return []
    const line = headerLine + index + 1
    const issues: CellIssue[] = []
    const addIssue = (column: number, message: string) => issues.push({
      cell: xlsx.utils.encode_cell({ r: line - 1, c: range.s.c + column }),
      message,
    })

    const rawNote = String(row[noteColumn] ?? '').trim()
    const rawAmount = String(row[amountColumn] ?? '').trim()
    const { parsed: parsedDate, raw: rawDate } = parseCellDate(row[dateColumn], context, xlsx, date1904)
    if (!parsedDate) addIssue(dateColumn, rawDate ? 'Ngày không hợp lệ, dùng DD/MM/YYYY.' : 'Thiếu ngày giao dịch.')
    if (!rawNote) addIssue(noteColumn, 'Thiếu ghi chú.')

    let parsedAmount: ReturnType<typeof parseTransactionAmount> | undefined
    if (!rawAmount) addIssue(amountColumn, 'Thiếu số tiền.')
    else {
      try { parsedAmount = parseTransactionAmount(rawAmount) } catch (error) {
        addIssue(amountColumn, (error as Error).message)
      }
    }

    const explicitType = typeColumn >= 0 ? String(row[typeColumn] ?? '').trim() : ''
    const id = `${sheetTag}-tx-${line}`
    if (parsedAmount && !parsedAmount.type && rawNote) {
      return [previewDailyNote({ id, line, rawDate }, `${rawNote}: ${rawAmount}`, parsedDate?.date, issues)]
    }

    const type = parsedAmount?.type
    const declaredType = explicitType ? parseType(explicitType) : undefined
    if (explicitType && !declaredType) addIssue(typeColumn, 'Loại giao dịch không hợp lệ.')
    else if (type && declaredType && type !== declaredType) {
      addIssue(amountColumn, `Dùng tiền tố ${flow[declaredType].input} cho loại giao dịch đã chọn.`)
    }
    const base = { id, line, rawDate, rawNote, rawAmount }
    if (issues.length || !parsedDate || !parsedAmount || !type) return [{ ...base, issues }]
    return [{ ...base, entry: { transaction_date: parsedDate.date, note: rawNote, amount: parsedAmount.amount, type } }]
  })
}

function parseDailyNotesSheet(
  cells: unknown[][],
  headerIndex: number,
  headerLine: number,
  range: XLSX.Range,
  sheetTag: string,
  dateColumn: number,
  contentColumn: number,
  pinColumn: number,
  context: DateContext,
  xlsx: typeof XLSX,
  date1904?: boolean,
): PreviewDailyNote[] {
  return cells.slice(headerIndex + 1).flatMap<PreviewDailyNote>((row, index) => {
    if (isBlankRow(row)) return []
    const line = headerLine + index + 1
    const issues: CellIssue[] = []
    const addIssue = (column: number, message: string) => issues.push({
      cell: xlsx.utils.encode_cell({ r: line - 1, c: range.s.c + column }),
      message,
    })
    const { parsed: parsedDate, raw: rawDate } = parseCellDate(row[dateColumn], context, xlsx, date1904)
    const rawContent = normalizeLines(String(row[contentColumn] ?? '')).trim()
    const rawPinType = pinColumn >= 0 ? String(row[pinColumn] ?? '').trim() : ''
    const pinType = parsePinType(rawPinType)
    if (!parsedDate) addIssue(dateColumn, rawDate ? 'Ngày không hợp lệ, dùng DD/MM/YYYY.' : 'Thiếu ngày ghi chú.')
    if (!rawContent) addIssue(contentColumn, 'Thiếu nội dung ghi chú ngày.')
    if (rawPinType && !pinType) addIssue(pinColumn, 'Kiểu lặp lại không hợp lệ (Không lặp lại, Lặp lại hằng tuần, Lặp lại hằng tháng).')

    const id = `${sheetTag}-dn-${line}`
    const base = { id, line, rawDate, rawContent, rawPinType: rawPinType || undefined }
    if (issues.length || !parsedDate || !pinType) return [{ ...base, issues }]
    return [{ ...base, dailyNote: { note_date: parsedDate.date, content: rawContent, pin_type: pinType } }]
  })
}

function parseWeeklyNotesSheet(
  cells: unknown[][],
  headerIndex: number,
  headerLine: number,
  range: XLSX.Range,
  sheetTag: string,
  weekColumn: number,
  contentColumn: number,
  context: DateContext,
  xlsx: typeof XLSX,
  date1904?: boolean,
): PreviewWeekNote[] {
  return cells.slice(headerIndex + 1).flatMap<PreviewWeekNote>((row, index) => {
    if (isBlankRow(row)) return []
    const line = headerLine + index + 1
    const issues: CellIssue[] = []
    const addIssue = (column: number, message: string) => issues.push({
      cell: xlsx.utils.encode_cell({ r: line - 1, c: range.s.c + column }),
      message,
    })
    const week = parseWeekReference(row[weekColumn], context, xlsx, date1904)
    const rawContent = normalizeLines(String(row[contentColumn] ?? '')).trim()
    if (!week.weekStart) addIssue(weekColumn, week.error ?? 'Tuần hoặc ngày không hợp lệ.')
    if (!rawContent) addIssue(contentColumn, 'Thiếu nội dung ghi chú tuần.')

    const id = `${sheetTag}-wn-${line}`
    if (issues.length || !week.weekStart) return [{ id, line, rawWeek: week.raw, rawContent, issues }]
    return [{ id, line, rawWeek: week.raw, rawContent, weekNote: { week_start: week.weekStart, content: rawContent } }]
  })
}

function parseCalendarSheet(
  cells: unknown[][],
  startRowIndex: number,
  calendarCol: number,
  range: XLSX.Range,
  sheetTag: string,
  context: DateContext,
  xlsx: typeof XLSX,
  date1904?: boolean,
): { rows: PreviewRow[]; dailyNotes: PreviewDailyNote[]; weekNotes: PreviewWeekNote[] } {
  const rows: PreviewRow[] = []
  const dailyNotes: PreviewDailyNote[] = []
  const weekNotes: PreviewWeekNote[] = []
  let entrySerial = 0

  for (let index = startRowIndex; index < cells.length; index++) {
    const row = cells[index]
    if (isBlankRow(row)) continue
    const line = range.s.r + index + 1
    const rowWeekStarts = new Set<string>()
    let firstValidDate: string | undefined

    for (let dayOffset = 0; dayOffset < 7; dayOffset++) {
      const col = calendarCol + dayOffset
      const value = row[col]
      const cellCoord = xlsx.utils.encode_cell({ r: line - 1, c: range.s.c + col })

      if (typeof value === 'number' || value instanceof Date) {
        const { parsed, raw } = parseCellDate(value, context, xlsx, date1904)
        if (!parsed) {
          rows.push({
            id: `${sheetTag}-cal-${++entrySerial}`, line, rawDate: raw, rawNote: '', rawAmount: '',
            issues: [{ cell: cellCoord, message: 'Ngày không hợp lệ, dùng DD/MM hoặc DD/MM/YYYY.' }],
          })
          continue
        }
        firstValidDate ??= parsed.date
        rowWeekStarts.add(addDays(parsed.date, -weekday(parsed.date)))
        continue
      }

      const text = normalizeLines(String(value ?? '')).trim()
      if (!text || isPlaceholderCell(text)) continue
      const lines = text.split('\n').map(item => item.trim()).filter(Boolean)
      const [firstLine, ...entryLines] = lines
      const { parsed: parsedDate, raw: rawDate } = parseCellDate(firstLine, context, xlsx, date1904)
      if (!parsedDate) {
        const fallback = splitFailedQuickLine(firstLine)
        rows.push({
          id: `${sheetTag}-cal-${++entrySerial}`, line, rawDate: firstLine, rawNote: fallback.rawNote, rawAmount: fallback.rawAmount,
          issues: [{ cell: cellCoord, message: 'Dòng đầu ô lịch phải là ngày (DD/MM hoặc DD/MM/YYYY).' }],
        })
        continue
      }

      firstValidDate ??= parsedDate.date
      rowWeekStarts.add(addDays(parsedDate.date, -weekday(parsedDate.date)))

      for (let lineIdx = 0; lineIdx < entryLines.length; lineIdx++) {
        const entryLine = entryLines[lineIdx]
        if (isPlaceholderCell(entryLine)) continue
        const id = `${sheetTag}-cal-${++entrySerial}`
        try {
          const parsed = parseQuickEntry(entryLine)
          if (!parsed.type) {
            dailyNotes.push(previewDailyNote({ id, line, rawDate: parsedDate.display }, parsed.content, parsedDate.date))
            continue
          }
          rows.push({
            id, line, rawDate: parsedDate.display, rawNote: parsed.note, rawAmount: extractQuickAmount(entryLine),
            entry: { transaction_date: parsedDate.date, note: parsed.note, amount: parsed.amount, type: parsed.type },
          })
        } catch (error) {
          const rawEntryAmount = extractQuickAmount(entryLine)
          const noteLine = typeFromAmountPrefix(rawEntryAmount) ? undefined : parseDailyNoteLine(entryLine)
          if (noteLine) {
            dailyNotes.push({
              id: `${sheetTag}-dn-${entrySerial}`, line, rawDate: parsedDate.display, rawContent: noteLine.content,
              dailyNote: { note_date: parsedDate.date, content: noteLine.content, pin_type: noteLine.pinType },
            })
            continue
          }
          const { rawNote, rawAmount } = splitFailedQuickLine(entryLine)
          rows.push({
            id, line, rawDate: parsedDate.display, rawNote, rawAmount,
            issues: [{ cell: `${cellCoord} (dòng ${lineIdx + 2})`, message: (error as Error).message }],
          })
        }
      }
    }

    const noteCol = calendarCol + 7
    const noteText = normalizeLines(String(row[noteCol] ?? '')).trim()
    if (noteText && !isPlaceholderCell(noteText)) {
      const noteCoord = xlsx.utils.encode_cell({ r: line - 1, c: range.s.c + noteCol })
      const id = `${sheetTag}-wn-${line}`
      if (!firstValidDate) {
        weekNotes.push({
          id, line, rawWeek: '', rawContent: noteText,
          issues: [{ cell: noteCoord, message: 'Chưa xác định được tuần vì hàng lịch chưa có ngày hợp lệ.' }],
        })
      } else if (rowWeekStarts.size > 1) {
        const weekStart = addDays(firstValidDate, -weekday(firstValidDate))
        weekNotes.push({
          id, line, rawWeek: formatWeekRange(weekStart), rawContent: noteText,
          issues: [{ cell: noteCoord, message: 'Các ngày trong cùng hàng đang thuộc nhiều tuần khác nhau.' }],
        })
      } else {
        const weekStart = addDays(firstValidDate, -weekday(firstValidDate))
        weekNotes.push({
          id, line, rawWeek: formatWeekRange(weekStart), rawContent: noteText,
          weekNote: { week_start: weekStart, content: noteText },
        })
      }
    }
  }

  return { rows, dailyNotes, weekNotes }
}

export async function readWorkbook(file: File, options?: ReadWorkbookOptions): Promise<WorkbookPreview> {
  const xlsx = await import('xlsx')
  const isCsv = /\.csv$/i.test(file.name)
  const workbook = isCsv
    ? xlsx.read((await file.text()).replace(/^\uFEFF/, ''), { type: 'string', raw: true })
    : xlsx.read(await file.arrayBuffer(), { type: 'array', raw: true })
  const firstSheet = workbook.SheetNames[0]
  const sheetName = isCsv ? null : firstSheet
  const date1904 = workbook.Workbook?.WBProps?.date1904
  const firstSheetObj = workbook.Sheets[firstSheet]
  if (!firstSheetObj?.['!ref']) throw new Error('Tệp không có dữ liệu trên trang tính đầu tiên.')

  const context = createDateContext(options)
  const rows: PreviewRow[] = []
  const dailyNotes: PreviewDailyNote[] = []
  const weekNotes: PreviewWeekNote[] = []
  let recognizedAnySheet = false

  for (let sheetIndex = 0; sheetIndex < workbook.SheetNames.length; sheetIndex++) {
    const name = workbook.SheetNames[sheetIndex]
    const sheet = workbook.Sheets[name]
    if (!sheet?.['!ref']) continue
    const range = xlsx.utils.decode_range(sheet['!ref'])
    const cells = xlsx.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '', raw: true, blankrows: true })
    const headerIndex = cells.findIndex(row => !isBlankRow(row))
    if (headerIndex < 0) continue

    const headerLine = range.s.r + headerIndex + 1
    const headerRow = cells[headerIndex]
    const columns = headerRow.map(value => searchText(String(value).trim()))
    const sheetTag = `s${sheetIndex}`

    function appendStandardRows() {
      const parsed = parseStandardTransactionsSheet(cells, headerIndex, headerLine, range, sheetTag, context, xlsx, date1904)
      for (const row of parsed) {
        if ('rawContent' in row) dailyNotes.push(row)
        else rows.push(row)
      }
    }

    const calendarWithHeaderCol = findCalendarStartColumn(headerRow)
    if (calendarWithHeaderCol >= 0) {
      recognizedAnySheet = true
      const parsed = parseCalendarSheet(cells, headerIndex + 1, calendarWithHeaderCol, range, sheetTag, context, xlsx, date1904)
      rows.push(...parsed.rows)
      dailyNotes.push(...parsed.dailyNotes)
      weekNotes.push(...parsed.weekNotes)
      continue
    }

    const isNamedDailyNotesSheet = searchText(name) === 'ghi chu ngay' && !columns.includes('so tien')
    if (isNamedDailyNotesSheet || (!columns.includes('so tien') && columns.includes('ghi chu ngay'))) {
      const { dateColumn, contentColumn, pinColumn } = findDailyNoteColumns(columns)
      if (dateColumn >= 0 && contentColumn >= 0) {
        recognizedAnySheet = true
        dailyNotes.push(...parseDailyNotesSheet(cells, headerIndex, headerLine, range, sheetTag, dateColumn, contentColumn, pinColumn, context, xlsx, date1904))
        continue
      }
    }

    const isNamedWeekNotesSheet = searchText(name) === 'ghi chu tuan' && !columns.includes('so tien')
    if (isNamedWeekNotesSheet) {
      const { weekColumn, contentColumn } = findWeeklyNoteColumns(columns)
      if (weekColumn >= 0 && contentColumn >= 0) {
        recognizedAnySheet = true
        weekNotes.push(...parseWeeklyNotesSheet(cells, headerIndex, headerLine, range, sheetTag, weekColumn, contentColumn, context, xlsx, date1904))
        continue
      }
    }

    const hasTransactionSignature = columns.includes('so tien')
      || (columns.some(c => c === 'ngay' || c === 'ngay (dd/mm/yyyy)') && columns.includes('ghi chu'))
    if (hasTransactionSignature) {
      recognizedAnySheet = true
      appendStandardRows()
      continue
    }

    const { weekColumn, contentColumn } = findWeeklyNoteColumns(columns)
    if (weekColumn >= 0 && contentColumn >= 0) {
      recognizedAnySheet = true
      weekNotes.push(...parseWeeklyNotesSheet(cells, headerIndex, headerLine, range, sheetTag, weekColumn, contentColumn, context, xlsx, date1904))
      continue
    }

    const headerlessCalendarCol = looksLikeHeaderlessCalendarRow(headerRow)
    if (headerlessCalendarCol >= 0) {
      recognizedAnySheet = true
      const parsed = parseCalendarSheet(cells, headerIndex, headerlessCalendarCol, range, sheetTag, context, xlsx, date1904)
      rows.push(...parsed.rows)
      dailyNotes.push(...parsed.dailyNotes)
      weekNotes.push(...parsed.weekNotes)
      continue
    }

    if (sheetIndex === 0 && !recognizedAnySheet) appendStandardRows()
  }

  return { sheetName, rows, dailyNotes, weekNotes, hasShortDates: context.hasShortDates }
}

export function revalidatePreviewRow(
  row: PreviewRow,
  draft: { rawDate: string; rawNote: string; rawAmount: string },
  options?: ReadWorkbookOptions,
): PreviewRow | PreviewDailyNote {
  const issues: CellIssue[] = []
  const rawDate = draft.rawDate.trim()
  const rawNote = draft.rawNote.trim()
  const rawAmount = draft.rawAmount.trim()
  const dateContext = createDateContext(options)
  const parsedDate = parseManualDateString(rawDate, dateContext)
  if (!parsedDate) issues.push({ cell: row.issues?.[0]?.cell ?? `Dòng ${row.line}`, message: rawDate ? 'Ngày không hợp lệ, dùng DD/MM/YYYY.' : 'Thiếu ngày giao dịch.' })
  if (!rawNote) issues.push({ cell: row.issues?.[0]?.cell ?? `Dòng ${row.line}`, message: 'Thiếu ghi chú.' })

  let parsedAmount: ReturnType<typeof parseTransactionAmount> | undefined
  if (!rawAmount) issues.push({ cell: row.issues?.[0]?.cell ?? `Dòng ${row.line}`, message: 'Thiếu số tiền.' })
  else {
    try { parsedAmount = parseTransactionAmount(rawAmount) } catch (error) {
      issues.push({ cell: row.issues?.[0]?.cell ?? `Dòng ${row.line}`, message: (error as Error).message })
    }
  }

  const type = parsedAmount?.type
  if (parsedAmount && !type && rawNote) {
    return previewDailyNote({ id: row.id, line: row.line, rawDate: parsedDate?.display ?? rawDate }, `${rawNote}: ${rawAmount}`, parsedDate?.date, issues)
  }

  if (issues.length || !parsedDate || !parsedAmount || !type) {
    return { id: row.id, line: row.line, rawDate, rawNote, rawAmount, issues }
  }
  return {
    id: row.id, line: row.line, rawDate: parsedDate.display, rawNote, rawAmount,
    entry: { transaction_date: parsedDate.date, note: rawNote, amount: parsedAmount.amount, type },
  }
}

export function revalidatePreviewWeekNote(
  item: PreviewWeekNote,
  draft: { rawWeek: string; rawContent: string },
  options?: ReadWorkbookOptions,
): PreviewWeekNote {
  const issues: CellIssue[] = []
  const rawWeekInput = draft.rawWeek.trim()
  const rawContent = normalizeLines(draft.rawContent).trim()
  const week = parseManualWeekString(rawWeekInput, createDateContext(options))
  if (!week.weekStart) issues.push({ cell: item.issues?.[0]?.cell ?? `Dòng ${item.line}`, message: week.error ?? 'Tuần không hợp lệ.' })
  if (!rawContent) issues.push({ cell: item.issues?.[0]?.cell ?? `Dòng ${item.line}`, message: 'Thiếu nội dung ghi chú tuần.' })

  if (issues.length || !week.weekStart) {
    return { id: item.id, line: item.line, rawWeek: rawWeekInput, rawContent, issues }
  }
  return {
    id: item.id, line: item.line, rawWeek: week.raw, rawContent,
    weekNote: { week_start: week.weekStart, content: rawContent },
  }
}

export function revalidatePreviewDailyNote(
  item: PreviewDailyNote,
  draft: { rawDate: string; rawContent: string; rawPinType?: string },
  options?: ReadWorkbookOptions,
): PreviewDailyNote {
  const issues: CellIssue[] = []
  const rawDate = draft.rawDate.trim()
  const rawContent = normalizeLines(draft.rawContent).trim()
  const rawPinType = draft.rawPinType?.trim() || undefined
  const parsedDate = parseManualDateString(rawDate, createDateContext(options))
  const pinType = parsePinType(rawPinType ?? '')
  if (!parsedDate) issues.push({ cell: item.issues?.[0]?.cell ?? `Dòng ${item.line}`, message: rawDate ? 'Ngày không hợp lệ, dùng DD/MM/YYYY.' : 'Thiếu ngày ghi chú.' })
  if (!rawContent) issues.push({ cell: item.issues?.[0]?.cell ?? `Dòng ${item.line}`, message: 'Thiếu nội dung ghi chú ngày.' })
  if (rawPinType && !pinType) issues.push({ cell: item.issues?.[0]?.cell ?? `Dòng ${item.line}`, message: 'Kiểu lặp lại không hợp lệ.' })

  if (issues.length || !parsedDate || !pinType) {
    return { id: item.id, line: item.line, rawDate, rawContent, rawPinType, issues }
  }
  return {
    id: item.id, line: item.line, rawDate: parsedDate.display, rawContent, rawPinType,
    dailyNote: { note_date: parsedDate.date, content: rawContent, pin_type: pinType },
  }
}

export function convertPreviewRowToDailyNote(row: PreviewRow, options?: ReadWorkbookOptions): PreviewDailyNote {
  const combined = row.rawAmount ? `${row.rawNote}: ${row.rawAmount}` : row.rawNote
  const noteText = parseDailyNoteLine(combined)?.content ?? combined
  return revalidatePreviewDailyNote(
    { id: `${row.id}-to-dn`, line: row.line, rawDate: row.rawDate, rawContent: noteText, issues: row.issues ?? [] },
    { rawDate: row.rawDate, rawContent: noteText, rawPinType: 'none' },
    options,
  )
}

function parseManualDateString(raw: string, context: DateContext): ParsedDate | undefined {
  const full = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(raw)
  if (full) {
    const year = Number(full[3])
    const month = Number(full[2])
    const date = buildIsoDate(year, month, Number(full[1]))
    return date ? { date, display: formatDate(date), month, hasYear: true } : undefined
  }
  const short = /^(\d{1,2})\/(\d{1,2})$/.exec(raw)
  if (short) {
    const month = Number(short[2])
    const date = buildIsoDate(context.year, month, Number(short[1]))
    return date ? { date, display: formatDate(date), month, hasYear: false } : undefined
  }
  return undefined
}

function parseManualWeekString(raw: string, context: DateContext): { weekStart?: string; raw: string; error?: string } {
  const stripped = raw.replace(/^tuần\s+/iu, '').trim()
  if (!stripped) return { raw, error: 'Thiếu tuần hoặc ngày.' }
  const range = /^(.+?)\s*[–—-]\s*(.+)$/.exec(stripped)
  if (!range) {
    const parsed = parseManualDateString(stripped, context)
    if (!parsed) return { raw, error: 'Tuần hoặc ngày không hợp lệ, dùng DD/MM/YYYY hoặc DD/MM.' }
    const weekStart = addDays(parsed.date, -weekday(parsed.date))
    return { weekStart, raw: formatWeekRange(weekStart) }
  }
  const left = parseManualDateString(range[1].trim(), context)
  const right = parseManualDateString(range[2].trim(), context)
  if (!left || !right) return { raw, error: 'Khoảng tuần không hợp lệ, dùng DD/MM/YYYY hoặc DD/MM – DD/MM.' }
  const leftWeek = addDays(left.date, -weekday(left.date))
  const rightWeek = addDays(right.date, -weekday(right.date))
  if (left.date > right.date || leftWeek !== rightWeek) {
    return { raw, error: 'Khoảng ngày phải nằm trong cùng một tuần (Thứ Hai–Chủ Nhật).' }
  }
  return { weekStart: leftWeek, raw: formatWeekRange(leftWeek) }
}

export async function downloadTemplate() {
  const xlsx = await import('xlsx')
  const workbook = xlsx.utils.book_new()

  const txSheet = xlsx.utils.aoa_to_sheet([
    transactionHeaders,
    ['01/12/2026', 'Lương', '+15tr'],
    ['02/12/2026', 'Cà phê', '-30k'],
    ['03/12/2026', 'Góp quỹ', 'q+2tr'],
    ['04/12/2026', 'Ăn lẩu', 'q-250k'],
    ['05/12/2026', 'Dự trù', '250k'],
  ])
  txSheet['!cols'] = [{ wch: 21 }, { wch: 34 }, { wch: 16 }]
  xlsx.utils.book_append_sheet(workbook, txSheet, 'Giao dịch')

  const dailySheet = xlsx.utils.aoa_to_sheet([
    dailyNoteHeaders,
    ['01/12/2026', 'Nhận lương đầu tháng', 'Lặp lại hằng tháng'],
    ['07/12/2026', 'Xem lại kế hoạch chi tiêu', 'Không lặp lại'],
  ])
  dailySheet['!cols'] = [{ wch: 21 }, { wch: 40 }, { wch: 22 }]
  xlsx.utils.book_append_sheet(workbook, dailySheet, 'Ghi chú ngày')

  const weekSheet = xlsx.utils.aoa_to_sheet([
    ['Ngày trong tuần (DD/MM/YYYY)', 'Ghi chú tuần'],
    ['01/12/2026', 'Tổng kết thu chi đầu tháng'],
    ['07/12/2026', 'Chuẩn bị tiền nhà tháng 12'],
  ])
  weekSheet['!cols'] = [{ wch: 28 }, { wch: 44 }]
  xlsx.utils.book_append_sheet(workbook, weekSheet, 'Ghi chú tuần')

  xlsx.writeFile(workbook, 'TIENTUI-mau.xlsx', { compression: true })
}

export async function downloadCalendarTemplate() {
  const xlsx = await import('xlsx')
  const workbook = xlsx.utils.book_new()
  const sheet = xlsx.utils.aoa_to_sheet([
    calendarHeaders,
    [
      '02/11/2026\nGhi chú ngày: Đầu tuần mới\nCơm tấm: -35k\nBách hóa xanh: -80k',
      '03/11/2026\nĂn trưa: -30k',
      '04/11/2026\nVân gửi tiền: +70k',
      '05/11/2026\nĂn tối: -30k',
      '06/11/2026\nĂn chè: 45k\nLương: +4.322.850đ',
      '07/11/2026\nTrà sữa: -31k',
      '08/11/2026\nBún đậu: q-122k',
      'Mua đồ Shopee: 153k\n507.150 10,5% BH',
    ],
  ])
  sheet['!cols'] = Array.from({ length: 8 }, () => ({ wch: 26 }))
  xlsx.utils.book_append_sheet(workbook, sheet, 'Lịch tuần')
  xlsx.writeFile(workbook, 'TIENTUI-mau-lich-tuan.xlsx', { compression: true })
}

export async function downloadTransactions(entries: Transaction[], dailyNotes: DailyNote[], weekNotes: WeekNote[], name: string) {
  const xlsx = await import('xlsx')
  const workbook = xlsx.utils.book_new()

  const rows = [...entries].sort((left, right) => left.transaction_date.localeCompare(right.transaction_date))
    .map(row => [formatDate(row.transaction_date), row.note, `${flow[row.type].input}${row.amount}`, flow[row.type].label])
  const txSheet = xlsx.utils.aoa_to_sheet([[...transactionHeaders, 'Loại giao dịch'], ...rows])
  txSheet['!cols'] = [{ wch: 21 }, { wch: 34 }, { wch: 16 }, { wch: 18 }]
  xlsx.utils.book_append_sheet(workbook, txSheet, 'Giao dịch')

  const dailyRows = [...dailyNotes].sort((left, right) => left.note_date.localeCompare(right.note_date))
    .map(note => [formatDate(note.note_date), note.content, dailyNotePinLabels[note.pin_type]])
  const dailySheet = xlsx.utils.aoa_to_sheet([dailyNoteHeaders, ...dailyRows])
  dailySheet['!cols'] = [{ wch: 21 }, { wch: 40 }, { wch: 22 }]
  xlsx.utils.book_append_sheet(workbook, dailySheet, 'Ghi chú ngày')

  const noteRows = [...weekNotes].sort((left, right) => left.week_start.localeCompare(right.week_start))
    .map(note => [
      formatDate(note.week_start),
      weekLabel({ start: note.week_start, end: addDays(note.week_start, 6) }),
      note.content,
    ])
  const noteSheet = xlsx.utils.aoa_to_sheet([weekNoteHeaders, ...noteRows])
  noteSheet['!cols'] = [{ wch: 26 }, { wch: 22 }, { wch: 48 }]
  xlsx.utils.book_append_sheet(workbook, noteSheet, 'Ghi chú tuần')

  xlsx.writeFile(workbook, `TIENTUI-${name}.xlsx`, { compression: true })
}
