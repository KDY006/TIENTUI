import { CircleCheck, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useBudget, useLedger } from '@/hooks/ledger'
import { parseAmount } from '@/lib/money'
import { ErrorNotice, Loading, MonthPicker, PageHeading } from '@/components/shared'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'

import { LocalDataTransfer } from './local-data-transfer'

export function Settings({ month, setMonth, onTransactionsCleared }: {
  month: string
  setMonth: (month: string) => void
  onTransactionsCleared: () => void
}) {
  const budget = useBudget(month)
  return <>
    <PageHeading title="Cài đặt" />
    <section className="surface settings-panel" aria-labelledby="budget-title">
      <div className="settings-heading">
        <h2 id="budget-title">Hạn mức tổng chi tháng</h2>
        <p>Hạn mức tính trên chi cá nhân và tiêu từ quỹ chung.</p>
      </div>
      <MonthPicker month={month} onChange={setMonth} />
      {budget.isError && <ErrorNotice retry={() => void budget.refetch()}>Chưa tải được hạn mức tháng.</ErrorNotice>}
      {budget.isPending ? <Loading /> : budget.data !== undefined && <BudgetForm key={month} month={month} limit={budget.data} />}
    </section>
    <LocalDataTransfer />
    <TransactionData onCleared={onTransactionsCleared} />
  </>
}

function BudgetForm({ month, limit }: { month: string; limit: number | null }) {
  const { saveBudget } = useLedger()
  const [enabled, setEnabled] = useState(limit !== null)
  const [amount, setAmount] = useState(limit == null ? '' : String(limit))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setSaved(false)
    let budget = null
    try { budget = enabled ? parseAmount(amount) : null } catch (issue) {
      setError((issue as Error).message)
      return
    }
    setBusy(true)
    try {
      await saveBudget(month, budget)
      setSaved(true)
    } catch {
      setError('Chưa lưu được hạn mức. Kiểm tra kết nối rồi thử lại.')
    } finally {
      setBusy(false)
    }
  }

  return <form className="form-stack budget-form" onSubmit={save}>
    <label className="checkbox-row">
      <input type="checkbox" checked={enabled} disabled={busy} onChange={event => { setEnabled(event.target.checked); setSaved(false) }} />
      Bật hạn mức tháng
    </label>
    {enabled && <label>Hạn mức (VNĐ)<Input placeholder="Ví dụ: 6tr" value={amount} required disabled={busy}
      onChange={event => { setAmount(event.target.value); setSaved(false) }} /></label>}
    {error && <ErrorNotice>{error}</ErrorNotice>}
    <div className="save-budget"><Button type="submit" disabled={busy}>{busy ? 'Đang lưu…' : 'Lưu hạn mức'}</Button>
      {saved && <span className="success-message" role="status"><CircleCheck size={17} /> Đã lưu</span>}</div>
  </form>
}



const clearPhrase = 'xóa toàn bộ giao dịch'

function TransactionData({ onCleared }: { onCleared: () => void }) {
  const [confirming, setConfirming] = useState(false)
  const [cleared, setCleared] = useState(false)
  return <section className="surface settings-panel transaction-data" aria-labelledby="transaction-data-title">
    <h2 id="transaction-data-title">Dữ liệu giao dịch</h2>
    <p className="settings-detail">Xóa lịch sử thu chi và quỹ chung của tất cả các tháng.</p>
    <div className="data-actions">
      <Button variant="danger" onClick={() => { setCleared(false); setConfirming(true) }}>
        <Trash2 size={16} /> Xóa toàn bộ giao dịch
      </Button>
      {cleared && <span className="success-message" role="status"><CircleCheck size={17} /> Đã xóa toàn bộ giao dịch.</span>}
    </div>
    {confirming && <ClearTransactionsDialog close={() => setConfirming(false)} onCleared={() => {
      setCleared(true)
      setConfirming(false)
      onCleared()
    }} />}
  </section>
}

function ClearTransactionsDialog({ close, onCleared }: { close: () => void; onCleared: () => void }) {
  const { deleteAllEntries, pending } = useLedger()
  const [confirmation, setConfirmation] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const hasPendingEntries = pending.some(operation => operation.entries)
  const canDelete = confirmation === clearPhrase && !hasPendingEntries && !busy

  async function confirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!canDelete) return
    setBusy(true)
    setError('')
    try {
      await deleteAllEntries()
      onCleared()
    } catch {
      setError('Chưa xóa được toàn bộ giao dịch. Kiểm tra kết nối rồi thử lại.')
    } finally {
      setBusy(false)
    }
  }

  return <Dialog open onOpenChange={open => !open && !busy && close()}>
    <DialogContent title="Xóa toàn bộ giao dịch?" description="Toàn bộ giao dịch của tài khoản sẽ bị xóa vĩnh viễn, kể cả các tháng ngoài kỳ đang xem. Thao tác này không thể hoàn tác.">
      <form className="form-stack" onSubmit={confirm}>
        <p id="clear-phrase" className="dialog-hint">Nhập đúng <strong>{clearPhrase}</strong> để xác nhận.</p>
        <label>Câu xác nhận<Input aria-describedby="clear-phrase" autoComplete="off" spellCheck={false}
          value={confirmation} disabled={busy} onChange={event => setConfirmation(event.target.value)} /></label>
        {hasPendingEntries && <p className="dialog-hint" role="status">Đang lưu giao dịch. Vui lòng đợi trong giây lát.</p>}
        {error && <ErrorNotice>{error}</ErrorNotice>}
        <div className="dialog-actions">
          <Button variant="outline" onClick={close} disabled={busy}>Hủy</Button>
          <Button variant="danger" type="submit" disabled={!canDelete}>{busy ? 'Đang xóa…' : 'Xóa vĩnh viễn'}</Button>
        </div>
      </form>
    </DialogContent>
  </Dialog>
}
