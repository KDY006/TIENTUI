import { AlertCircle, ChevronLeft, ChevronRight } from 'lucide-react'
import type { FormEvent, ReactNode } from 'react'
import { monthOf, shiftMonth, todayDate } from '@/lib/dates'
import type { Totals } from '@/lib/ledger'
import { flow, formatMoney, transactionTypes, type TransactionType } from '@/lib/money'
import { Button } from './ui/button'

export function PageHeading({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="page-heading">
      <h1>{title}</h1>
      {children && <div className="page-actions">{children}</div>}
    </div>
  )
}

export function MonthPicker({ month, onChange }: { month: string; onChange: (value: string) => void }) {
  const [year, number] = month.split('-')
  function changeYear(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const input = event.currentTarget.elements.namedItem('year') as HTMLInputElement
    const next = Number(input.value)
    if (Number.isInteger(next) && next >= 1 && next <= 9999) onChange(`${String(next).padStart(4, '0')}-${number}`)
    else input.value = year
  }
  return (
    <div className="month-picker">
      <div className="month-arrows">
        <Button variant="outline" size="icon" aria-label="Tháng trước" disabled={month === '0001-01'} onClick={() => onChange(shiftMonth(month, -1))}><ChevronLeft size={17} /></Button>
        <Button variant="outline" size="icon" aria-label="Tháng sau" disabled={month === '9999-12'} onClick={() => onChange(shiftMonth(month, 1))}><ChevronRight size={17} /></Button>
      </div>
      <div className="month-values">
        <select aria-label="Tháng" value={number} onChange={event => onChange(`${year}-${event.target.value}`)}>
          {Array.from({ length: 12 }, (_, index) => <option key={index} value={String(index + 1).padStart(2, '0')}>Tháng {index + 1}</option>)}
        </select>
        <form key={year} onSubmit={changeYear}>
          <input name="year" type="text" inputMode="numeric" aria-label="Năm" defaultValue={year} maxLength={4}
            onBlur={event => event.currentTarget.form?.requestSubmit()} />
        </form>
      </div>
      <Button variant="outline" size="sm" onClick={() => onChange(monthOf(todayDate()))}>Hôm nay</Button>
    </div>
  )
}

export function FlowBadge({ type }: { type: TransactionType }) {
  return <span className={`flow-badge ${type}`}><i className="flow-dot" />{flow[type].label}</span>
}

export function MonthSummary({ totals, waiting }: { totals: Totals; waiting: boolean }) {
  return <dl className="month-summary" aria-label="Tổng thu chi tháng">
    {transactionTypes.map(type => <div className={`summary-item ${type}`} key={type}>
      <dt><i className="flow-dot" aria-hidden="true" />{flow[type].label}</dt>
      <dd>{waiting ? '—' : formatMoney(totals[type])}</dd>
    </div>)}
  </dl>
}

export function ErrorNotice({ children, retry }: { children: ReactNode; retry?: () => void }) {
  return <div className="error-notice" role="alert"><AlertCircle size={17} /><div>{children}</div>
    {retry && <Button variant="outline" size="sm" onClick={retry}>Thử lại</Button>}
  </div>
}

export function Loading({ label = 'Đang tải dữ liệu…' }: { label?: string }) {
  return <div className="loading" role="status"><span>{label}</span><div /><div /><div /></div>
}
