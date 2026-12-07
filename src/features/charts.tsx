import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { Totals } from '@/lib/ledger'
import { flow, formatMoney, type TransactionType } from '@/lib/money'

export type ChartPoint = Totals & { label: string; shortLabel?: string }
const compact = new Intl.NumberFormat('vi-VN', { notation: 'compact', maximumFractionDigits: 1 })

export function FlowChart({ points, types }: { points: ChartPoint[]; types: TransactionType[] }) {
  return <div className="flow-chart" role="group" aria-label={types.map(type => flow[type].label).join(' và ')}>
    <div className="chart-legend">{types.map(type => <span key={type}><i className={`flow-dot ${type}`} />{flow[type].label}</span>)}</div>
    <ResponsiveContainer width="100%" height={216}>
      <BarChart data={points} margin={{ top: 7, right: 8, left: 0, bottom: 0 }} accessibilityLayer>
        <CartesianGrid stroke="var(--line)" vertical={false} strokeDasharray="3 4" />
        <XAxis dataKey="label" tickFormatter={(label: string, index: number) => points[index]?.shortLabel ?? label}
          tickLine={false} axisLine={false} minTickGap={12} tick={{ fill: 'var(--muted)', fontSize: 11 }} />
        <YAxis width={46} tickLine={false} axisLine={false} tickFormatter={(value: number) => compact.format(value)} tick={{ fill: 'var(--muted)', fontSize: 11 }} />
        <Tooltip cursor={{ fill: 'var(--tint)' }} formatter={(value, name) => [formatMoney(Number(value)), String(name)]}
          labelStyle={{ color: 'var(--ink)' }} itemStyle={{ color: 'var(--ink)' }}
          contentStyle={{ borderColor: 'var(--line)', borderRadius: 8, fontSize: 12, background: 'var(--surface)' }} />
        {types.map(type => <Bar key={type} dataKey={type} name={flow[type].label} fill={`var(--${type}-chart)`} radius={[3, 3, 0, 0]}
          maxBarSize={21} isAnimationActive={false} />)}
      </BarChart>
    </ResponsiveContainer>
  </div>
}
