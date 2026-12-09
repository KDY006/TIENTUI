import { describe, expect, it } from 'vitest'
import * as xlsx from 'xlsx'
import { mergePinType, mergeWeekNoteContent } from './ledger'
import { convertPreviewRowToDailyNote, readWorkbook, revalidatePreviewDailyNote, revalidatePreviewRow, revalidatePreviewWeekNote } from './workbook'

describe('đối chiếu dòng lỗi trong Excel', () => {
  it('trả đúng địa chỉ từng ô lỗi khi bảng lệch cột và có dòng trống', async () => {
    const sheet = xlsx.utils.aoa_to_sheet([])
    xlsx.utils.sheet_add_aoa(sheet, [
      ['Ngày (DD/MM/YYYY)', 'Ghi chú', 'Số tiền', 'Loại giao dịch'],
      ['07/12/2026', 'Đi siêu thị', '-30.000'],
      [],
      ['31/02/2026', '', '1.2.345', 'Lỗi loại'],
      ['08/12/2026', 'Nạp quỹ', '', 'Góp quỹ'],
    ], { origin: 'C5' })
    sheet['!ref'] = 'C5:F9'
    const workbook = xlsx.utils.book_new()
    xlsx.utils.book_append_sheet(workbook, sheet, 'Chi tiêu')
    const file = new File([xlsx.write(workbook, { type: 'array', bookType: 'xlsx' })], 'ket-qua.xlsx')
    const result = await readWorkbook(file)

    expect(result.sheetName).toBe('Chi tiêu')
    expect(result.rows.map(row => row.line)).toEqual([6, 8, 9])
    expect(result.rows[0].entry).toEqual({ transaction_date: '2026-12-07', note: 'Đi siêu thị', amount: 30_000, type: 'expense' })
    expect(result.rows[1].issues).toEqual([
      { cell: 'C8', message: 'Ngày không hợp lệ, dùng DD/MM/YYYY.' },
      { cell: 'D8', message: 'Thiếu ghi chú.' },
      { cell: 'E8', message: 'Kiểm tra dấu phân cách trong số tiền.' },
      { cell: 'F8', message: 'Loại giao dịch không hợp lệ.' },
    ])
    expect(result.rows[2].issues).toEqual([{ cell: 'E9', message: 'Thiếu số tiền.' }])
  })

  it('nêu dòng tiêu đề và tên cột còn thiếu', async () => {
    const file = new File(['\nNgày,Ghi chú\n07/12/2026,Ăn trưa'], 'thieu-cot.csv')
    await expect(readWorkbook(file)).rejects.toThrow(/Dòng tiêu đề \d+ thiếu cột Số tiền/)
  })
})



it('nhận dạng ký hiệu đồng và dạng triệu viết liền trong tệp nhập', async () => {
  const file = new File([
    'Ngày,Ghi chú,Số tiền\n07/12/2026,Đi chợ,-101.148đ\n07/12/2026,Chi lớn,-3tr5\n07/12/2026,Góp quỹ,q+2tr9',
  ], 'nhap-tien.csv')
  const { rows } = await readWorkbook(file)
  expect(rows.map(row => row.entry && [row.entry.amount, row.entry.type])).toEqual([
    [101_148, 'expense'], [3_500_000, 'expense'], [2_900_000, 'fund_in'],
  ])
})



it('nhập khoản chi có cả triệu và nghìn từ tệp Excel', async () => {
  const sheet = xlsx.utils.aoa_to_sheet([
    ['Ngày', 'Ghi chú', 'Số tiền'],
    ['07/12/2026', 'Khoản chi 1', '-1tr940k'],
    ['08/12/2026', 'Khoản chi 2', '-1tr053k'],
    ['09/12/2026', 'Khoản chi 3', '-4tr030k'],
    ['10/12/2026', 'Khoản chi 4', '-1tr380k'],
    ['10/12/2026', 'Dự trù', '1tr380k'],
    ['10/12/2026', 'Ăn lẩu', 'q-250k'],
  ])
  const workbook = xlsx.utils.book_new()
  xlsx.utils.book_append_sheet(workbook, sheet, 'Chi tiêu')
  const file = new File([xlsx.write(workbook, { type: 'array', bookType: 'xlsx' })], 'chi-tieu.xlsx')
  const { rows, dailyNotes } = await readWorkbook(file)
  expect(rows.every(row => !row.issues)).toBe(true)
  expect(rows.map(row => row.entry && [row.entry.amount, row.entry.type])).toEqual([
    [1_940_000, 'expense'], [1_053_000, 'expense'], [4_030_000, 'expense'], [1_380_000, 'expense'], [250_000, 'fund_out'],
  ])
  expect(dailyNotes.map(item => item.dailyNote)).toEqual([
    { note_date: '2026-12-10', content: 'Dự trù: 1tr380k', pin_type: 'none' },
  ])
})

describe('nhập ghi chú tuần và bảng lịch tuần Excel', () => {
  it('đọc sheet Giao dịch kèm sheet Ghi chú tuần với nhiều định dạng tuần', async () => {
    const workbook = xlsx.utils.book_new()
    xlsx.utils.book_append_sheet(workbook, xlsx.utils.aoa_to_sheet([
      ['Ngày (DD/MM/YYYY)', 'Ghi chú', 'Số tiền'],
      ['02/11/2026', 'Cơm tấm Ngân', '-35k'],
    ]), 'Giao dịch')
    xlsx.utils.book_append_sheet(workbook, xlsx.utils.aoa_to_sheet([
      ['Ngày trong tuần', 'Ghi chú tuần'],
      ['04/11/2026', 'Mua đồ shoppe: 153k\n507.150 10,5% BH'],
      ['Tuần 09/11 – 15/11', 'Tuần thứ hai'],
      ['31/02/2026', 'Tuần sai'],
      ['16/11/2026', ''],
    ]), 'Ghi chú tuần')
    const file = new File([xlsx.write(workbook, { type: 'array', bookType: 'xlsx' })], 'giao-dich-va-tuan.xlsx')

    const result = await readWorkbook(file, { defaultYear: 2026 })
    expect(result.hasShortDates).toBe(true)
    expect(result.rows).toHaveLength(1)
    expect(result.rows[0].entry).toEqual({
      transaction_date: '2026-11-02',
      note: 'Cơm tấm Ngân',
      amount: 35_000,
      type: 'expense',
    })
    expect(result.weekNotes).toHaveLength(4)
    expect(result.weekNotes[0].weekNote).toEqual({
      week_start: '2026-11-02',
      content: 'Mua đồ shoppe: 153k\n507.150 10,5% BH',
    })
    expect(result.weekNotes[1].weekNote).toEqual({
      week_start: '2026-11-09',
      content: 'Tuần thứ hai',
    })
    expect(result.weekNotes[2].issues?.[0].cell).toBe('A4')
    expect(result.weekNotes[3].issues?.[0].cell).toBe('B5')
  })

  it('đọc bảng lịch 8 cột T2–CN + Ghi chú tuần dạng DD/MM và tự tăng năm qua tháng 1', async () => {
    const workbook = xlsx.utils.book_new()
    xlsx.utils.book_append_sheet(workbook, xlsx.utils.aoa_to_sheet([
      ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN', 'Ghi chú tuần'],
      [
        '2/11\nCơm tấm Ngân: -35k',
        '3/11\nĂn trưa: -30k\nDòng lỗi thiếu dấu hai chấm',
        '4/11\nVân gửi tiền mua đồ: +70k',
        '5/11',
        '6/11\nĂn chè với Vân: 45k\nLương tháng 10 Sangrimar (4.830.000 - 507.150 10,5% BH): +4.322.850đ',
        '7/11\nTrà sữa: -31k',
        '8/11\nBún đậu với Vân: q-122k',
        'Mua đồ shoppe bánh gấu, chip, cài tóc: 153k\n507.150 10,5% BH',
      ],
      [
        '28/12\nMua quà: -100k',
        '29/12',
        '30/12',
        '31/12',
        '1/1\nLì xì: +500k',
        '2/1',
        '3/1',
        'Tuần giao năm mới',
      ],
    ]), 'Lịch Notion')
    const file = new File([xlsx.write(workbook, { type: 'array', bookType: 'xlsx' })], 'lich-tuan.xlsx')

    const result = await readWorkbook(file, { defaultYear: 2026, rolloverYear: true })
    expect(result.hasShortDates).toBe(true)
    const validEntries = result.rows.flatMap(row => row.entry ? [row.entry] : [])
    const errorRows = result.rows.filter(row => row.issues)
    expect(validEntries).toEqual([
      { transaction_date: '2026-11-02', note: 'Cơm tấm Ngân', amount: 35_000, type: 'expense' },
      { transaction_date: '2026-11-03', note: 'Ăn trưa', amount: 30_000, type: 'expense' },
      { transaction_date: '2026-11-04', note: 'Vân gửi tiền mua đồ', amount: 70_000, type: 'income' },
      { transaction_date: '2026-11-06', note: 'Lương tháng 10 Sangrimar (4.830.000 - 507.150 10,5% BH)', amount: 4_322_850, type: 'income' },
      { transaction_date: '2026-11-07', note: 'Trà sữa', amount: 31_000, type: 'expense' },
      { transaction_date: '2026-11-08', note: 'Bún đậu với Vân', amount: 122_000, type: 'fund_out' },
      { transaction_date: '2026-12-28', note: 'Mua quà', amount: 100_000, type: 'expense' },
      { transaction_date: '2027-01-01', note: 'Lì xì', amount: 500_000, type: 'income' },
    ])
    expect(result.dailyNotes.map(item => item.dailyNote)).toEqual([
      { note_date: '2026-11-06', content: 'Ăn chè với Vân: 45k', pin_type: 'none' },
    ])
    expect(errorRows).toHaveLength(1)
    expect(errorRows[0].issues?.[0].cell).toBe('B2 (dòng 3)')
    expect(result.weekNotes.map(item => item.weekNote)).toEqual([
      { week_start: '2026-11-02', content: 'Mua đồ shoppe bánh gấu, chip, cài tóc: 153k\n507.150 10,5% BH' },
      { week_start: '2026-12-28', content: 'Tuần giao năm mới' },
    ])
  })

  it('sửa lại dòng lỗi và nối ghi chú tuần đã có đúng quy tắc', () => {
    const fixedTx = revalidatePreviewRow(
      { id: 'r1', line: 2, rawDate: '3/11', rawNote: 'Sửa lại', rawAmount: '', issues: [{ cell: 'B2', message: 'Thiếu số tiền.' }] },
      { rawDate: '3/11', rawNote: 'Sửa lại', rawAmount: '-45k' },
      { defaultYear: 2026 },
    )
    expect(fixedTx).toHaveProperty('entry', { transaction_date: '2026-11-03', note: 'Sửa lại', amount: 45_000, type: 'expense' })

    const fixedWn = revalidatePreviewWeekNote(
      { id: 'w1', line: 2, rawWeek: '', rawContent: 'Việc tuần', issues: [{ cell: 'H2', message: 'Thiếu tuần' }] },
      { rawWeek: '4/11', rawContent: 'Việc tuần' },
      { defaultYear: 2026 },
    )
    expect(fixedWn.weekNote).toEqual({ week_start: '2026-11-02', content: 'Việc tuần' })

    expect(mergeWeekNoteContent('', 'Ghi chú mới')).toBe('Ghi chú mới')
    expect(mergeWeekNoteContent('Ghi chú cũ', 'Ghi chú mới')).toBe('Ghi chú cũ\nGhi chú mới')
    expect(mergeWeekNoteContent('Trùng nhau', 'Trùng nhau')).toBe('Trùng nhau')
  })

  it('đọc sheet Ghi chú ngày và dòng ghi chú ngày trong bảng lịch tuần', async () => {
    const workbook = xlsx.utils.book_new()
    xlsx.utils.book_append_sheet(workbook, xlsx.utils.aoa_to_sheet([
      ['Ngày (DD/MM/YYYY)', 'Ghi chú ngày', 'Lặp lại'],
      ['01/11/2026', 'Nhận lương đầu tháng', 'Lặp lại hằng tháng'],
      ['03/11', 'Đổ rác', 'Lặp lại hằng tuần'],
      ['31/02/2026', 'Sai ngày', 'Không lặp lại'],
      ['04/11/2026', '', 'Không lặp lại'],
      ['05/11/2026', 'Sai lặp', 'Mỗi năm'],
    ]), 'Ghi chú ngày')
    xlsx.utils.book_append_sheet(workbook, xlsx.utils.aoa_to_sheet([
      ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN', 'Ghi chú tuần'],
      [
        '2/11\nGhi chú ngày: Kiểm tra hóa đơn\nGhi chú: -30k\n# Gọi điện về nhà',
        '3/11\nGhi chú: Xem lại ngân sách',
        '4/11',
        '5/11',
        '6/11',
        '7/11',
        '8/11',
        'Tuần mẫu',
      ],
    ]), 'Lịch')
    const file = new File([xlsx.write(workbook, { type: 'array', bookType: 'xlsx' })], 'ghi-chu-ngay.xlsx')

    const result = await readWorkbook(file, { defaultYear: 2026 })
    expect(result.rows.map(row => row.entry)).toEqual([
      { transaction_date: '2026-11-02', note: 'Ghi chú', amount: 30_000, type: 'expense' },
    ])
    const validDaily = result.dailyNotes.flatMap(item => item.dailyNote ? [item.dailyNote] : [])
    const errorDaily = result.dailyNotes.filter(item => item.issues)
    expect(validDaily).toEqual([
      { note_date: '2026-11-01', content: 'Nhận lương đầu tháng', pin_type: 'monthly' },
      { note_date: '2026-11-03', content: 'Đổ rác', pin_type: 'weekly' },
      { note_date: '2026-11-02', content: 'Kiểm tra hóa đơn', pin_type: 'none' },
      { note_date: '2026-11-02', content: 'Gọi điện về nhà', pin_type: 'none' },
      { note_date: '2026-11-03', content: 'Xem lại ngân sách', pin_type: 'none' },
    ])
    expect(errorDaily.map(item => item.issues?.[0].cell)).toEqual(['A4', 'B5', 'C6'])

    const converted = convertPreviewRowToDailyNote(
      { id: 'tx-err', line: 2, rawDate: '5/11', rawNote: 'Mua đồ', rawAmount: 'chưa trả', issues: [{ cell: 'D2', message: 'Lỗi' }] },
      { defaultYear: 2026 },
    )
    expect(converted.dailyNote).toEqual({ note_date: '2026-11-05', content: 'Mua đồ: chưa trả', pin_type: 'none' })
    const revalidated = revalidatePreviewDailyNote(
      { id: 'dn1', line: 2, rawDate: '', rawContent: 'Nhắc việc', issues: [{ cell: 'A2', message: 'Thiếu' }] },
      { rawDate: '6/11', rawContent: 'Nhắc việc', rawPinType: 'Lặp lại hằng tuần' },
      { defaultYear: 2026 },
    )
    expect(revalidated.dailyNote).toEqual({ note_date: '2026-11-06', content: 'Nhắc việc', pin_type: 'weekly' })
    expect(mergePinType('weekly', 'none')).toBe('weekly')
    expect(mergePinType('none', 'monthly')).toBe('monthly')
  })
})
