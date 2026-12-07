import { describe, expect, it } from 'vitest'
import { abbreviatedAmount, formatAmountDraft, formatMoney, parseAmount, parseQuickEntry, parseTransactionParts, typeFromAmountPrefix } from './money'

describe('VNĐ', () => {
  it.each([
    ['30k', 30_000], ['30.000', 30_000], ['30,000', 30_000],
    ['1,5tr', 1_500_000], ['1.5tr', 1_500_000], ['1.500.000', 1_500_000], ['1,500,000', 1_500_000],
    ['2,5k', 2_500], ['2.09k', 2_090], ['0,29k', 290], ['1.500k', 1_500_000],
    [' 2 Triệu ', 2_000_000], ['4 NGHÌN', 4_000], ['2M', 2_000_000], ['1', 1],
    ['9.999.999.999.999', 9_999_999_999_999],
  ])('đọc %s', (input, amount) => expect(parseAmount(input)).toBe(amount))

  it.each(['', '0', '-100', '1,5', '1.500,000', '30kh', '1e5', '1..000', '1,2345tr', '10.000.000.000.000'])(
    'từ chối %s', input => expect(() => parseAmount(input)).toThrow(),
  )
  it('hiển thị dấu chấm và đơn vị', () => expect(formatMoney(1_234_567)).toBe('1.234.567 đ'))
})

describe('cú pháp nhập nhanh', () => {
  it.each([
    ['"Lương tháng 12": +15tr', 'Lương tháng 12', 'income', 15_000_000],
    ['Ăn lẩu:q-250k', 'Ăn lẩu', 'fund_out', 250_000],
    ['Cà phê: -30k', 'Cà phê', 'expense', 30_000],
    ['“Ăn tối: phần chung”: 250k', 'Ăn tối: phần chung', 'fund_out', 250_000],
    ['Góp quỹ: 2tr', 'Góp quỹ', 'fund_in', 2_000_000],
    ['NẠP QUỸ tuần: 1,5tr', 'NẠP QUỸ tuần', 'fund_in', 1_500_000],
    ['Nap quy: 1.5tr', 'Nap quy', 'fund_in', 1_500_000],
    ['Chuyển tiền: Q+2tr', 'Chuyển tiền', 'fund_in', 2_000_000],
    ['Góp quỹ đi chơi: -1k', 'Góp quỹ đi chơi', 'expense', 1_000],
    ['Cuộc góp quỹnh: 1k', 'Cuộc góp quỹnh', 'fund_out', 1_000],
  ])('bóc tách %s', (input, note, type, amount) =>
    expect(parseQuickEntry(input)).toEqual({ note, type, amount }),
  )
  it.each(['Cà phê -30k', ': 30k', 'Lương: +', '"Lương: +15tr', 'Ghi chú: ++2k'])(
    'từ chối %s', input => expect(() => parseQuickEntry(input)).toThrow(),
  )
  it('dùng cùng cú pháp cho số tiền Excel', () =>
    expect(parseTransactionParts('Góp quỹ', 'q+ 2tr')).toEqual({ note: 'Góp quỹ', type: 'fund_in', amount: 2_000_000 }),
  )
})



describe('định dạng số tiền trong lúc nhập', () => {
  it('đặt dấu chấm khi lần lượt gõ tới hàng triệu', () => {
    let value = ''
    for (const digit of '1500000') {
      const next = formatAmountDraft(value + digit, value, value.length + 1, false, 'insertText')
      value = next.value
      expect(next.caret).toBe(value.length)
    }
    expect(value).toBe('1.500.000')
    expect(parseAmount(value)).toBe(1_500_000)
  })

  it('giữ vị trí con trỏ khi chèn chữ số giữa số tiền', () => {
    expect(formatAmountDraft('1.2500', '1.500', 3, false, 'insertText')).toEqual({ value: '12.500', caret: 2 })
  })

  it('đặt con trỏ qua dấu phân cách khi nhấn Delete', () => {
    expect(formatAmountDraft('1000', '1.000', 1, false, 'deleteContentForward')).toEqual({ value: '1.000', caret: 2 })
  })

  it('chuẩn hóa số tiền dán có dấu phẩy mà giữ giá trị', () => {
    expect(formatAmountDraft('1,500,000', '', 9).value).toBe('1.500.000')
    expect(formatAmountDraft('1.2.345', '1.234', 7, false, 'insertFromPaste').value).toBe('1.2.345')
  })

  it('chỉ định dạng phần số tiền sau ghi chú và tiền tố', () => {
    const text = '"Mua đồ: tầng 1200": q+1500000'
    expect(formatAmountDraft(text, '', text.length, true).value).toBe('"Mua đồ: tầng 1200": q+1.500.000')
    const unfinishedNote = '"Mua đồ: tầng 1200'
    expect(formatAmountDraft(unfinishedNote, '', unfinishedNote.length, true).value).toBe(unfinishedNote)
  })

  it('giữ nguyên chữ viết tắt và hiển thị số tiền tương ứng', () => {
    expect(formatAmountDraft('1.5tr', '1.5t', 5).value).toBe('1.5tr')
    expect(abbreviatedAmount('1,5tr')).toBe('1.500.000 đ')
    expect(abbreviatedAmount('Góp quỹ: q+1.5tr', true)).toBe('1.500.000 đ')
    expect(abbreviatedAmount('1500000')).toBeUndefined()
  })
})



describe('số tiền có đơn vị đồng và viết tắt phần lẻ', () => {
  it.each([
    ['101.148đ', 101_148], ['118.173 ₫', 118_173], ['4.961.880 VNĐ', 4_961_880], ['1.570.000 VND', 1_570_000],
    ['2tr9', 2_900_000], ['3tr5', 3_500_000], ['2tr05', 2_050_000], ['2tr095đ', 2_095_000],
    ['2 triệu 9 đồng', 2_900_000], ['30k5', 30_500],
  ])('đọc %s', (input, value) => expect(parseAmount(input)).toBe(value))

  it.each(['2tr9000', '2,5tr9', '2tr,9', '3đ5', '0tr0', '10.000.000.000tr9'])(
    'từ chối giá trị mơ hồ hoặc vượt giới hạn %s', input => expect(() => parseAmount(input)).toThrow(),
  )

  it('xử lý dấu của tiền trong Excel, ghi nhanh và form giao dịch', () => {
    expect(parseTransactionParts('Đi chợ', '-101.148đ')).toEqual({ note: 'Đi chợ', amount: 101_148, type: 'expense' })
    expect(parseTransactionParts('Nhận tiền', '+4.961.880đ')).toEqual({ note: 'Nhận tiền', amount: 4_961_880, type: 'income' })
    expect(parseQuickEntry('Điện: −3tr5')).toEqual({ note: 'Điện', amount: 3_500_000, type: 'expense' })
    expect(typeFromAmountPrefix(' -101.148đ')).toBe('expense')
    expect(typeFromAmountPrefix(' 2tr9')).toBeUndefined()
    expect(abbreviatedAmount('Mua đồ: -2tr9đ', true)).toBe('2.900.000 đ')
  })

  it('phân nhóm số khi có dấu và đơn vị, giữ vị trí con trỏ', () => {
    expect(formatAmountDraft('-101148đ', '', 8)).toEqual({ value: '-101.148đ', caret: 9 })
    expect(formatAmountDraft('2tr9', '2tr', 4).value).toBe('2tr9')
  })
})



describe('số tiền viết theo dạng triệu và nghìn', () => {
  it.each([
    ['1tr940k', 1_940_000], ['1tr053k', 1_053_000], ['4tr030k', 4_030_000], ['1tr380k', 1_380_000],
    ['1tr9k', 1_009_000], ['1tr9', 1_900_000], ['1 triệu 53 nghìn', 1_053_000], ['1TR053Kđ', 1_053_000],
  ])('đọc %s', (input, value) => expect(parseAmount(input)).toBe(value))

  it.each(['30k5k', '1,5tr30k', '1tr0940k', '1trk'])(
    'từ chối %s', input => expect(() => parseAmount(input)).toThrow(),
  )

  it('giữ loại giao dịch và hiện số tiền tương ứng', () => {
    expect(parseQuickEntry('Mua đồ: -1tr940k')).toEqual({ note: 'Mua đồ', amount: 1_940_000, type: 'expense' })
    expect(abbreviatedAmount('Mua đồ: -1tr053k', true)).toBe('1.053.000 đ')
    expect(abbreviatedAmount('1tr940k')).toBe('1.940.000 đ')
  })
})
