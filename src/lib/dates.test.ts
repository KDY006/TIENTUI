import { describe, expect, it } from 'vitest'
import { calendarDays, calendarRange, daysInRange, formatDate, monthRange, parseDate, weekLabel, weeksForMonth } from './dates'
import { notesOnDate, totalsFor, type Transaction } from './ledger'

function entry(transaction_date: string, amount: number, type: Transaction['type'] = 'expense'): Transaction {
  return { id: transaction_date, category_id: null, transaction_date, amount, type, note: 'Test' }
}

describe('lịch tháng và tuần T2–CN', () => {
  it('hiển thị đúng ngày của tháng nhuận và bắt đầu từ thứ Hai', () => {
    const leap = calendarDays('2024-02')
    expect(leap.slice(0, 4)).toEqual(['2024-01-29', '2024-01-30', '2024-01-31', '2024-02-01'])
    expect(leap.filter(date => date?.startsWith('2024-02'))).toHaveLength(29)
    expect(leap.slice(-4)).toEqual(['2024-02-29', '2024-03-01', '2024-03-02', '2024-03-03'])
    expect(calendarDays('2025-02').filter(date => date?.startsWith('2025-02'))).toHaveLength(28)
    expect(formatDate('2026-12-07')).toBe('07/12/2026')
    expect(parseDate('29/02/2024')).toBe('2024-02-29')
    for (const invalid of ['29/02/2025', '31/04/2026', '00/12/2026', '01/13/2026', '7/12/2026', '2026-12-07']) {
      expect(parseDate(invalid)).toBeNull()
    }
  })

  it('chia sẻ nguyên hàng tuần giữa hai tháng và điền ngày giáp năm', () => {
    const december = calendarDays('2026-12')
    expect(calendarRange('2026-12')).toEqual({ start: '2026-11-30', end: '2027-01-03' })
    expect(december.slice(0, 7)).toEqual(calendarDays('2026-11').slice(-7))
    expect(december.slice(-7)).toEqual(calendarDays('2027-01').slice(0, 7))
    expect(december.slice(-3)).toEqual(['2027-01-01', '2027-01-02', '2027-01-03'])
  })

  it.each(['0001-01', '2021-02', '2026-12', '2026-08', '9999-12'])(
    'giữ số ô lịch là bội của bảy cho %s', month => {
      const days = calendarDays(month)
      expect(days.length % 7).toBe(0)
      expect(days.length).toBeGreaterThanOrEqual(28)
      expect(days.length).toBeLessThanOrEqual(42)
    },
  )

  it('xếp tuần 30/11–06/12 duy nhất vào tháng 12 theo Thứ 5', () => {
    const [week] = weeksForMonth('2026-12')
    expect(week).toEqual({ start: '2026-11-30', end: '2026-12-06' })
    expect(weekLabel(week)).toBe('Tuần 30/11 – 06/12')
    expect(daysInRange(week)).toHaveLength(7)
    expect(weeksForMonth('2026-11')).not.toContainEqual(week)
  })

  it('xếp tuần có đúng 4 ngày vào tháng cũ khi băng qua năm', () => {
    const week = { start: '2026-12-28', end: '2027-01-03' }
    expect(weeksForMonth('2026-12').at(-1)).toEqual(week)
    expect(weeksForMonth('2027-01')).not.toContainEqual(week)
  })

  it('xếp tuần có 4 ngày vào tháng mới khi Thứ 5 là ngày đầu tháng', () => {
    const week = { start: '2025-12-29', end: '2026-01-04' }
    expect(weeksForMonth('2026-01')[0]).toEqual(week)
    expect(weeksForMonth('2025-12')).not.toContainEqual(week)
  })

  it('tổng tuần giữ đủ 7 ngày và tổng tháng chỉ lấy đúng ngày trong tháng', () => {
    const entries = [entry('2026-11-30', 100), entry('2026-12-06', 200), entry('2026-12-31', 300)]
    expect(totalsFor(entries, weeksForMonth('2026-12')[0]).expense).toBe(300)
    expect(totalsFor(entries, monthRange('2026-12')).expense).toBe(500)
  })

  it('lặp ghi chú từ ngày gốc và không dịch ngày 31 sang tháng ngắn hơn', () => {
    const notes = [
      { id: 'a', note_date: '2026-01-31', content: 'Tiền nhà', pin_type: 'monthly' } as const,
      { id: 'b', note_date: '2026-01-31', content: 'Chợ', pin_type: 'weekly' } as const,
    ]
    expect(notesOnDate(notes, '2026-01-24')).toHaveLength(0)
    expect(notesOnDate(notes, '2026-02-28').map(note => note.id)).toEqual(['b'])
    expect(notesOnDate(notes, '2026-03-31').map(note => note.id)).toEqual(['a'])
  })
})
