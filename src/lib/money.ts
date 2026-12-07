export const transactionTypes = ['income', 'expense', 'fund_in', 'fund_out'] as const
export type TransactionType = typeof transactionTypes[number]

export const flow = {
  income: { label: 'Thu cá nhân', sign: '+', input: '+' },
  expense: { label: 'Chi cá nhân', sign: '−', input: '-' },
  fund_in: { label: 'Góp quỹ', sign: '+', input: 'q+' },
  fund_out: { label: 'Tiêu quỹ', sign: '−', input: 'q-' },
} satisfies Record<TransactionType, { label: string; sign: string; input: string }>

const moneyFormat = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 })
const suffixScale: Record<string, number> = { k: 1_000, nghìn: 1_000, tr: 1_000_000, m: 1_000_000, triệu: 1_000_000 }
const grouped = /^\d{1,3}([.,])\d{3}(?:\1\d{3})*$/
const decimal = /^\d+[.,]\d{1,2}$/
const maxAmount = 9_999_999_999_999
const currencyUnit = /\s*(?:vnđ|vnd|đồng|đ|₫)\s*$/iu
const signPattern = /^(q[+-]|[+−-])/i
const signTypes = { '+': 'income', '-': 'expense', '−': 'expense', 'q+': 'fund_in', 'q-': 'fund_out' } as const
type SignPrefix = keyof typeof signTypes

function amountPrefix(text: string) {
  return signPattern.exec(text.trimStart())?.[0].toLowerCase() as SignPrefix | undefined
}

export function typeFromAmountPrefix(text: string): TransactionType | undefined {
  const prefix = amountPrefix(text)
  return prefix && signTypes[prefix]
}

export function formatMoney(value: number) {
  return `${moneyFormat.format(value)} đ`
}

export function signedMoney(type: TransactionType, value: number) {
  return flow[type].sign + formatMoney(value)
}

export function parseAmount(raw: string) {
  const text = raw.trim().normalize('NFC').replace(currencyUnit, '')
  const match = /^(\d+(?:[.,]\d+)*)\s*(?:(nghìn|triệu|tr|k|m)(?:\s*(\d{1,3})(?:\s*(k|nghìn))?)?)?$/iu.exec(text)
  if (!match) throw new Error('Nhập số tiền như 30.000đ, 2tr9 hoặc 1tr940k.')
  const [, integer, suffix, compactFraction, thousandsUnit] = match
  let digits = integer
  if (grouped.test(integer)) digits = integer.replace(/[.,]/g, '')
  else if (suffix && !compactFraction && decimal.test(integer)) digits = integer.replace(',', '.')
  else if (!/^\d+$/.test(integer)) throw new Error('Kiểm tra dấu phân cách trong số tiền.')

  const scale = suffix ? suffixScale[suffix.toLocaleLowerCase('vi')] : 1
  if (thousandsUnit && scale !== suffixScale.tr) throw new Error('Dùng đơn vị nghìn sau triệu, ví dụ 1tr940k.')
  const [whole, decimalFraction = ''] = digits.split('.')
  const fraction = compactFraction ?? decimalFraction
  const remainder = thousandsUnit
    ? Number(fraction) * suffixScale.k
    : (Number(fraction) * scale) / 10 ** fraction.length
  const amount = Number(whole) * scale + remainder
  if (!Number.isSafeInteger(amount) || amount <= 0 || amount > maxAmount) {
    throw new Error('Số tiền phải từ 1 đến 9.999.999.999.999 đ.')
  }
  return amount
}

export function searchText(value: string) {
  return value.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/đ/g, 'd')
}

export function parseTransactionAmount(rawAmount: string, note: string) {
  const text = rawAmount.trim()
  const prefix = amountPrefix(text)
  const amount = parseAmount(text.slice(prefix?.length ?? 0))
  const contribution = /\b(gop|nap)\s+quy\b/.test(searchText(note))
  const type: TransactionType = prefix ? signTypes[prefix] : contribution ? 'fund_in' : 'fund_out'
  return { amount, type }
}

export function parseTransactionParts(rawNote: string, rawAmount: string) {
  const note = rawNote.trim()
  if (!note) throw new Error('Nhập ghi chú cho giao dịch.')
  return { note, ...parseTransactionAmount(rawAmount, note) }
}

export function parseQuickEntry(input: string) {
  const parts = /^(?:"([^"]+)"|“([^”]+)”|([^"“”]+))\s*:\s*(\S[\s\S]*)$/u.exec(input.trim())
  if (!parts) throw new Error('Dùng cú pháp Ghi chú: số tiền. Ví dụ: Cà phê: -30k.')
  return parseTransactionParts(parts[1] ?? parts[2] ?? parts[3], parts[4])
}

function amountStart(value: string, quick: boolean) {
  let start = 0
  if (quick) {
    const beginsWithQuote = /^\s*["“]/.test(value)
    const quotedPrefix = beginsWithQuote ? /^\s*(?:"[^"]*"|“[^”]*”)\s*:/.exec(value)?.[0] : undefined
    const colon = beginsWithQuote ? (quotedPrefix?.length ?? 0) - 1 : value.lastIndexOf(':')
    if (colon < 0) return value.length
    start = colon + 1
  }
  const prefix = /^\s*(?:(?:q[+-]|[+−-])\s*)?/i.exec(value.slice(start))?.[0] ?? ''
  return start + prefix.length
}

export function formatAmountDraft(value: string, previous: string, caret: number, quick = false, inputType = '') {
  const start = amountStart(value, quick)
  const unit = currencyUnit.exec(value.slice(start))?.[0] ?? ''
  const end = value.length - unit.length
  const amount = value.slice(start, end)
  const priorAmount = previous.slice(amountStart(previous, quick)).replace(currencyUnit, '')
  const insertedDigit = inputType === 'insertText' && amount.split('.').length === priorAmount.split('.').length
  const editedGroupedInteger = grouped.test(priorAmount) && /^\d[\d.]*$/.test(amount)
    && (inputType.startsWith('delete') || insertedDigit)

  if (!/^\d+$/.test(amount) && !grouped.test(amount) && !editedGroupedInteger) return { value, caret }

  const digits = amount.replace(/[.,]/g, '')
  const formatted = digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  if (formatted === amount) return { value, caret }

  let remaining = amount.slice(0, Math.max(0, caret - start)).replace(/\D/g, '').length
  let position = 0
  while (remaining > 0 && position < formatted.length) {
    if (formatted[position++] !== '.') remaining--
  }
  // A forward delete skips an inserted separator so the next press reaches the next digit.
  if (inputType === 'deleteContentForward' && formatted === priorAmount && formatted[position] === '.') position++
  const nextCaret = caret < start ? caret : caret > end ? start + formatted.length + caret - end : start + position
  return { value: value.slice(0, start) + formatted + unit, caret: nextCaret }
}

export function abbreviatedAmount(value: string, quick = false): string | undefined {
  const text = value.trim().normalize('NFC').replace(currencyUnit, '')
  if (!/(?:nghìn|triệu|tr|k|m)(?:\s*\d{1,3})?$/iu.test(text)) return
  try {
    return formatMoney(quick ? parseQuickEntry(value).amount : parseTransactionAmount(value, '').amount)
  } catch {
    return undefined
  }
}
