import { dayOf, monthOf, todayDate } from './dates'
import type { DailyNote, Transaction } from './ledger'

export function demoLedger() {
  const month = monthOf(todayDate())
  const transactions: Transaction[] = [
    [1, 'Lương tháng này', 18_500_000, 'income'],
    [2, 'Cà phê sáng', 45_000, 'expense'],
    [3, 'Góp quỹ đầu tháng', 2_500_000, 'fund_in'],
    [3, 'Đi chợ', 285_000, 'expense'],
    [4, 'Ăn tối', 420_000, 'fund_out'],
    [5, 'Tiền điện', 360_000, 'expense'],
    [6, 'Xem phim', 180_000, 'fund_out'],
    [7, 'Ăn trưa', 65_000, 'expense'],
    [8, 'Thưởng dự án', 1_500_000, 'income'],
    [9, 'Đổ xăng', 80_000, 'expense'],
    [11, 'Cà phê cuối tuần', 135_000, 'fund_out'],
    [12, 'Mua sách', 240_000, 'expense'],
    [14, 'Phí internet', 220_000, 'expense'],
    [15, 'Bổ sung quỹ', 1_000_000, 'fund_in'],
    [17, 'Ăn lẩu', 320_000, 'fund_out'],
    [20, 'Siêu thị', 415_000, 'expense'],
    [23, 'Làm thêm', 750_000, 'income'],
    [26, 'Đặt đồ ăn', 195_000, 'fund_out'],
  ].map(([day, note, amount, type], index) => ({
    id: `demo-${index}`, category_id: null,
    transaction_date: `${month}-${String(day).padStart(2, '0')}`,
    note: String(note), amount: Number(amount), type: type as Transaction['type'],
  }))
  const notes: DailyNote[] = [
    { id: 'demo-note-1', note_date: `${month}-01`, content: 'Nhận lương đầu tháng', pin_type: 'monthly' },
    { id: 'demo-note-2', note_date: `${month}-${dayOf(todayDate())}`, content: 'Xem lại kế hoạch chi tiêu', pin_type: 'none' },
  ].filter((note, index, all) => all.findIndex(item => item.note_date === note.note_date) === index) as DailyNote[]
  return { transactions, notes, budgets: { [month]: 6_000_000 } as Record<string, number | null> }
}
