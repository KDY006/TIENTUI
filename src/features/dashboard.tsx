import { CalendarDays, WalletCards } from 'lucide-react'
import { lazy, Suspense, useState } from 'react'
import { useBudget, useTransactions } from '@/hooks/ledger'
import { containsDate, dayOf, daysInRange, formatDate, monthRange, shortDate, todayDate, weekLabel, weeksForMonth, type DateRange } from '@/lib/dates'
import { totalsFor, type Transaction } from '@/lib/ledger'
import { flow, formatMoney, signedMoney, type TransactionType } from '@/lib/money'
import { ErrorNotice, FlowBadge, Loading, MonthPicker, PageHeading } from '@/components/shared'
import { Button } from '@/components/ui/button'
import type { EditorTarget } from '@/components/editors'
import type { ChartPoint } from './charts'

const Chart = lazy(() => import('./charts').then(module => ({ default: module.FlowChart })))
const modes = { day: 'Ngày', week: 'Tuần', month: 'Tháng' } as const
type Mode = keyof typeof modes

function reportPeriods(month: string, mode: Mode): (DateRange & { label: string; shortLabel?: string })[] {
  const year = month.slice(0, 4)
  if (mode === 'month') {
    return Array.from({ length: 12 }, (_, index) => {
      const monthNumber = String(index + 1).padStart(2, '0')
      return { ...monthRange(`${year}-${monthNumber}`), label: `Th${monthNumber}` }
    })
  }
  if (mode === 'week') {
    return weeksForMonth(month).map(range => ({
      ...range, label: weekLabel(range), shortLabel: `${shortDate(range.start)}–${shortDate(range.end)}`,
    }))
  }
  return daysInRange(monthRange(month)).map(date => ({ start: date, end: date, label: dayOf(date) }))
}

export function Dashboard({ month, setMonth, edit, openBudget }: {
  month: string; setMonth: (month: string) => void; edit: (target: EditorTarget) => void; openBudget: () => void;
}) {
  const [mode, setMode] = useState<Mode>('month')
  const [day, setDay] = useState('')
  const [week, setWeek] = useState('')
  const monthlyRange = monthRange(month)
  const periods = reportPeriods(month, mode)
  const today = todayDate()
  const selected = mode === 'month' ? monthlyRange : mode === 'day'
    ? periods.find(item => item.start === day) ?? periods.find(item => item.start === today) ?? periods[0]
    : periods.find(item => item.start === week) ?? periods.find(item => containsDate(item, today)) ?? periods[0]
  const first = periods[0].start
  const last = periods[periods.length - 1].end
  const query = useTransactions({ start: first < monthlyRange.start ? first : monthlyRange.start, end: last > monthlyRange.end ? last : monthlyRange.end })
  const budget = useBudget(month)
  const totals = totalsFor(query.transactions, selected)
  const monthTotals = totalsFor(query.transactions, monthlyRange)
  const points: ChartPoint[] = periods.map(period => ({
    ...totalsFor(query.transactions, period), label: period.label,
    shortLabel: period.shortLabel,
  }))
  const fundEntries = query.transactions.filter(entry =>
    containsDate(selected, entry.transaction_date) && (entry.type === 'fund_in' || entry.type === 'fund_out'),
  ).sort((a, b) => b.transaction_date.localeCompare(a.transaction_date))
  const periodLabel = mode === 'day' ? formatDate(selected.start) : `${formatDate(selected.start)} – ${formatDate(selected.end)}`
  const chartTitle = mode === 'month' ? `12 tháng năm ${month.slice(0, 4)}` : mode === 'week' ? 'Các tuần trong tháng' : 'Các ngày trong tháng'
  const spent = monthTotals.expense + monthTotals.fund_out

  return <>
    <PageHeading title="Tổng quan" />
    <section className="surface report-controls" aria-label="Bộ lọc kỳ báo cáo">
      <div className="segmented" role="group" aria-label="Chế độ báo cáo">
        {Object.entries(modes).map(([key, label]) => <button key={key} type="button" aria-pressed={mode === key}
          onClick={() => setMode(key as Mode)}>{label}</button>)}
      </div>
      <MonthPicker month={month} onChange={setMonth} />
      {mode === 'day' && <select className="input" aria-label="Ngày báo cáo" value={selected.start} onChange={event => setDay(event.target.value)}>
        {periods.map(period => <option key={period.start} value={period.start}>{formatDate(period.start)}</option>)}
      </select>}
      {mode === 'week' && <select className="input" aria-label="Tuần báo cáo" value={selected.start} onChange={event => setWeek(event.target.value)}>
        {periods.map(period => <option key={period.start} value={period.start}>{weekLabel(period)}</option>)}
      </select>}
      <span className="report-period"><CalendarDays size={15} /> {periodLabel}</span>
    </section>
    {query.isError && <ErrorNotice retry={() => void query.refetch()}>Chưa tải được dữ liệu báo cáo.</ErrorNotice>}
    {budget.isError && <ErrorNotice retry={() => void budget.refetch()}>Chưa tải được hạn mức tháng.</ErrorNotice>}
    {query.isPending ? <Loading label="Đang tải báo cáo…" /> : query.data && <>
      {budget.data != null && <BudgetProgress limit={budget.data} spent={spent} />}
      <div className="report-columns">
        <section className="surface report-panel" aria-labelledby="personal-title">
          <header className="report-panel-header">
            <h2 id="personal-title">Tài chính cá nhân</h2>
          </header>
          <dl className="report-details">
            <Metric type="income" total={totals.income} />
            <Metric type="expense" total={totals.expense} />
            <Metric type="fund_in" total={totals.fund_in} label="Đã góp vào quỹ" />
            <div className="report-balance"><dt>Số dư cá nhân</dt><dd>{formatMoney(totals.income - totals.expense - totals.fund_in)}</dd></div>
          </dl>
          <ReportChart title="Dòng tiền cá nhân" subtitle={chartTitle} points={points} types={['income', 'expense']} />
        </section>
        <section className="surface report-panel" aria-labelledby="fund-title">
          <header className="report-panel-header">
            <h2 id="fund-title">Quỹ chung</h2>
          </header>
          <dl className="report-details">
            <Metric type="fund_in" total={totals.fund_in} label="Đã góp vào quỹ" />
            <Metric type="fund_out" total={totals.fund_out} label="Đã tiêu từ quỹ" />
            <div className="report-balance"><dt>Số dư quỹ</dt><dd>{formatMoney(totals.fund_in - totals.fund_out)}</dd></div>
          </dl>
          <ReportChart title="Dòng tiền quỹ chung" subtitle={chartTitle} points={points} types={['fund_in', 'fund_out']} />
        </section>
      </div>
      <FundList rows={fundEntries} edit={edit} pendingIds={query.pendingIds} />
      {budget.data === null && <div className="budget-shortcut"><WalletCards size={17} /> <button type="button" className="text-link" onClick={openBudget}>Đặt hạn mức tổng chi tháng</button></div>}
    </>}
  </>
}

function Metric({ type, total, label }: { type: TransactionType; total: number; label?: string }) {
  return <div className="report-metric">
    <dt><i className={`flow-dot ${type}`} />{label ?? flow[type].label}</dt>
    <dd className={`amount-text ${type}`}>{formatMoney(total)}</dd>
  </div>
}

function ReportChart({ title, subtitle, points, types }: { title: string; subtitle: string; points: ChartPoint[]; types: TransactionType[] }) {
  return <div className="report-chart">
    <div className="chart-heading"><h3>{title}</h3><span>{subtitle}</span></div>
    <Suspense fallback={<Loading label="Đang tải biểu đồ…" />}>
      <Chart points={points} types={types} />
    </Suspense>
    {!points.some(point => types.some(type => point[type] > 0)) && <p className="chart-empty">Chưa có giao dịch trong các kỳ này.</p>}
  </div>
}

function BudgetProgress({ limit, spent }: { limit: number; spent: number }) {
  const percent = Math.round(spent / limit * 100)
  return <section className="surface budget-progress" aria-label="Hạn mức tháng">
    <div>
      <h2>Hạn mức tổng chi tháng</h2>
      <p className="muted">Chi cá nhân và tiêu từ quỹ chung</p>
    </div>
    <div className={spent > limit ? 'over-budget' : ''}>
      <p><strong>{formatMoney(spent)}</strong> / {formatMoney(limit)} <span>{percent}%</span></p>
      <progress value={Math.min(spent, limit)} max={limit} aria-label="Mức sử dụng hạn mức tháng" />
    </div>
  </section>
}

function FundList({ rows, edit, pendingIds }: { rows: Transaction[]; edit: (target: EditorTarget) => void; pendingIds: Set<string> }) {
  const [visible, setVisible] = useState(10)
  return <section className="surface fund-list" aria-labelledby="fund-list-title">
    <h2 id="fund-list-title">Giao dịch quỹ chung trong kỳ</h2>
    {!rows.length ? <p className="muted">Chưa có giao dịch quỹ chung trong kỳ này.</p> : <>
      <div className="table-scroll">
        <table className="data-table">
          <thead><tr><th scope="col">Ngày</th><th scope="col">Ghi chú</th><th scope="col">Loại giao dịch</th><th className="align-end" scope="col">Số tiền</th></tr></thead>
          <tbody>{rows.slice(0, visible).map(entry => <tr key={entry.id}>
            <td className="tabular muted nowrap"><time dateTime={entry.transaction_date}>{formatDate(entry.transaction_date)}</time></td>
            <td><button type="button" className="row-edit" disabled={pendingIds.has(entry.id)} onClick={() => edit({ date: entry.transaction_date, entry })}>{entry.note}</button></td>
            <td><FlowBadge type={entry.type} /></td>
            <td className={`tabular align-end amount-text ${entry.type}`}>{signedMoney(entry.type, entry.amount)}</td>
          </tr>)}</tbody>
        </table>
      </div>
      {rows.length > visible && <Button className="show-more" variant="outline" size="sm" onClick={() => setVisible(visible + 10)}>Xem thêm giao dịch</Button>}
    </>}
  </section>
}
