import { Check, Pin, Plus, Trash2 } from 'lucide-react'
import { useId, useState, type ChangeEvent, type FormEvent } from 'react'
import { useLedger } from '@/hooks/ledger'
import { formatDate, parseDate, weekLabel } from '@/lib/dates'
import type { DailyNote, PinType, Transaction } from '@/lib/ledger'
import { abbreviatedAmount, flow, formatAmountDraft, formatMoney, parseTransactionAmount, transactionTypes, typeFromAmountPrefix, type TransactionType } from '@/lib/money'
import { amountInputValue } from './amount-input'
import { ErrorNotice } from './shared'
import { Button } from './ui/button'
import { Dialog, DialogContent } from './ui/dialog'
import { Input } from './ui/input'

export type EditorTarget = { date: string; entry?: Transaction }

export function EntryEditor({ target, close }: { target: EditorTarget; close: () => void }) {
  const ledger = useLedger()
  const entry = target.entry
  const [date, setDate] = useState(formatDate(target.date))
  const [note, setNote] = useState(entry?.note ?? '')
  const [amount, setAmount] = useState(() => entry ? formatAmountDraft(String(entry.amount), '', 0).value : '')
  const [type, setType] = useState<TransactionType>(entry?.type ?? 'expense')
  const [confirm, setConfirm] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const amountHintId = useId()
  const amountHint = abbreviatedAmount(amount)

  function changeAmount(event: ChangeEvent<HTMLInputElement>) {
    const value = amountInputValue(event, amount)
    const nextType = typeFromAmountPrefix(value)
    setAmount(value)
    if (nextType && nextType !== typeFromAmountPrefix(amount)) setType(nextType)
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return
    setError('')
    const transaction_date = parseDate(date)
    if (!transaction_date || !note.trim()) {
      setError(transaction_date ? 'Nhập ghi chú cho giao dịch.' : 'Nhập ngày hợp lệ theo DD/MM/YYYY.')
      return
    }
    let value: number
    try { value = parseTransactionAmount(amount).amount } catch (issue) {
      setError((issue as Error).message)
      return
    }
    setSaving(true)
    const fields = { transaction_date, note: note.trim(), amount: value, type }
    try {
      if (entry) await ledger.updateEntry({ ...entry, ...fields })
      else await ledger.createEntries([fields])
      close()
    } catch {
      setError('Chưa lưu được giao dịch. Kiểm tra kết nối rồi thử lại.')
    } finally {
      setSaving(false)
    }
  }

  async function remove() {
    if (!entry || saving) return
    setSaving(true)
    setError('')
    try {
      await ledger.deleteEntry(entry.id)
      close()
    } catch {
      setError('Chưa xóa được giao dịch. Thử lại sau khi kiểm tra kết nối.')
    } finally {
      setSaving(false)
    }
  }

  return <Dialog open onOpenChange={open => !open && !saving && close()}>
    <DialogContent title={confirm ? 'Xóa giao dịch?' : entry ? 'Sửa giao dịch' : 'Ghi giao dịch'}
      description={confirm && entry ? `${entry.note} · ${formatMoney(entry.amount)} · ${formatDate(entry.transaction_date)}` : undefined}>
      {confirm ? <>
        {error && <ErrorNotice>{error}</ErrorNotice>}
        <div className="dialog-actions">
          <Button variant="outline" onClick={() => { setConfirm(false); setError('') }} disabled={saving}>Quay lại</Button>
          <Button variant="danger" onClick={() => void remove()} disabled={saving}>{saving ? 'Đang xóa…' : 'Xóa giao dịch'}</Button>
        </div>
      </> : <form className="form-stack" onSubmit={save}>
        <label>Ghi chú<Input value={note} onChange={event => setNote(event.target.value)} required /></label>
        <div className="form-columns">
          <div>
            <label>Số tiền (VNĐ)<Input className="tabular" value={amount}
              onChange={changeAmount}
              aria-describedby={amountHint ? amountHintId : undefined} placeholder="30.000" required /></label>
            {amountHint && <p className="amount-equivalent" id={amountHintId}>{amountHint}</p>}
          </div>
          <label>Ngày<Input value={date} onChange={event => setDate(event.target.value)} placeholder="DD/MM/YYYY" required /></label>
        </div>
        <label>Loại giao dịch<select className="input" value={type} onChange={event => setType(event.target.value as TransactionType)}>
          {transactionTypes.map(item => <option key={item} value={item}>{flow[item].label}</option>)}
        </select></label>
        {error && <ErrorNotice>{error}</ErrorNotice>}
        <div className="dialog-actions">
          {entry && <Button className="push-left" variant="ghost" onClick={() => { setConfirm(true); setError('') }} disabled={saving}><Trash2 size={16} /> Xóa</Button>}
          <Button variant="outline" onClick={close} disabled={saving}>Hủy</Button>
          <Button type="submit" disabled={saving}><Check size={16} /> {saving ? 'Đang lưu…' : 'Lưu giao dịch'}</Button>
        </div>
      </form>}
    </DialogContent>
  </Dialog>
}

const pinLabels: Record<PinType, string> = {
  none: 'Không lặp lại', weekly: 'Lặp lại hằng tuần', monthly: 'Lặp lại hằng tháng',
}

export function NoteEditor({ date, notes, close }: { date: string; notes: DailyNote[]; close: () => void }) {
  const ownNote = notes.find(note => note.note_date === date)
  const [selected, setSelected] = useState<DailyNote | undefined>(ownNote ?? notes[0])
  return <Dialog open onOpenChange={open => !open && close()}>
    <DialogContent title="Ghi chú ngày" description={formatDate(date)}>
      {!!notes.length && (notes.length > 1 || !ownNote) && <div className="note-selector">
        {notes.map(note => <Button key={note.id} variant={selected?.id === note.id ? 'default' : 'outline'} size="sm"
          onClick={() => setSelected(note)}>{formatDate(note.note_date)}</Button>)}
        {!ownNote && <Button variant={selected ? 'outline' : 'default'} size="sm" onClick={() => setSelected(undefined)}>
          <Plus size={15} /> Ghi chú mới
        </Button>}
      </div>}
      <NoteForm key={selected?.id ?? date} date={date} note={selected} close={close} />
    </DialogContent>
  </Dialog>
}

function NoteForm({ date, note, close }: { date: string; note?: DailyNote; close: () => void }) {
  const ledger = useLedger()
  const [content, setContent] = useState(note?.content ?? '')
  const [pinType, setPinType] = useState<PinType>(note?.pin_type ?? 'none')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [confirm, setConfirm] = useState(false)

  async function run(action: () => Promise<void>, errorMessage: string) {
    if (saving) return
    setSaving(true)
    setError('')
    try {
      await action()
      close()
    } catch {
      setError(errorMessage)
    } finally {
      setSaving(false)
    }
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!content.trim()) {
      setError('Nhập nội dung ghi chú.')
      return
    }
    void run(() => ledger.saveNote({
      id: note?.id ?? crypto.randomUUID(), note_date: note?.note_date ?? date,
      content: content.trim(), pin_type: pinType,
    }, !note), 'Chưa lưu được ghi chú. Vui lòng thử lại.')
  }

  if (confirm && note) return <div className="form-stack">
    <p>{note.pin_type === 'none' ? 'Bạn muốn xóa ghi chú này?' : 'Xóa ghi chú gốc sẽ xóa cả những lần lặp lại.'}</p>
    {error && <ErrorNotice>{error}</ErrorNotice>}
    <div className="dialog-actions">
      <Button variant="outline" onClick={() => { setConfirm(false); setError('') }} disabled={saving}>Quay lại</Button>
      <Button variant="danger" disabled={saving}
        onClick={() => void run(() => ledger.deleteNote(note.id), 'Chưa xóa được ghi chú. Vui lòng thử lại.')}>Xóa ghi chú</Button>
    </div>
  </div>

  return <form className="form-stack" onSubmit={save}>
    {note && note.note_date !== date && <p className="note-origin"><Pin size={15} /> Ghi chú gốc từ {formatDate(note.note_date)}</p>}
    <label>Nội dung<textarea className="input" rows={4} value={content} onChange={event => setContent(event.target.value)} required /></label>
    <label>Lặp lại<select className="input" value={pinType} onChange={event => setPinType(event.target.value as PinType)}>
      {Object.entries(pinLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
    </select></label>
    {error && <ErrorNotice>{error}</ErrorNotice>}
    <div className="dialog-actions">
      {note && <Button className="push-left" variant="ghost" onClick={() => setConfirm(true)} disabled={saving}><Trash2 size={16} /> Xóa</Button>}
      <Button variant="outline" onClick={close} disabled={saving}>Hủy</Button>
      <Button type="submit" disabled={saving}>{saving ? 'Đang lưu…' : 'Lưu ghi chú'}</Button>
    </div>
  </form>
}

export type WeekNoteTarget = { start: string; end: string; content: string }

export function WeekNoteEditor({ target, close }: { target: WeekNoteTarget; close: () => void }) {
  const { saveWeekNote } = useLedger()
  const [content, setContent] = useState(target.content)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const hasExisting = target.content.trim().length > 0

  async function run(nextContent: string, errorMessage: string) {
    if (saving) return
    setSaving(true)
    setError('')
    try {
      await saveWeekNote(target.start, nextContent)
      close()
    } catch {
      setError(errorMessage)
    } finally {
      setSaving(false)
    }
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const trimmed = content.trim()
    if (!hasExisting && !trimmed) {
      setError('Nhập nội dung ghi chú.')
      return
    }
    if (trimmed === target.content) {
      close()
      return
    }
    void run(trimmed, 'Chưa lưu được ghi chú tuần. Hãy thử lại.')
  }

  return <Dialog open onOpenChange={open => !open && !saving && close()}>
    <DialogContent title="Ghi chú tuần" description={weekLabel({ start: target.start, end: target.end })}>
      {confirm ? <div className="form-stack">
        <p>Bạn muốn xóa ghi chú tuần này?</p>
        {error && <ErrorNotice>{error}</ErrorNotice>}
        <div className="dialog-actions">
          <Button variant="outline" onClick={() => { setConfirm(false); setError('') }} disabled={saving}>Quay lại</Button>
          <Button variant="danger" disabled={saving}
            onClick={() => void run('', 'Chưa xóa được ghi chú tuần. Vui lòng thử lại.')}>Xóa ghi chú</Button>
        </div>
      </div> : <form className="form-stack" onSubmit={save}>
        <label>Nội dung<textarea className="input" rows={4} value={content} placeholder="Việc đáng nhớ trong tuần…"
          disabled={saving} onChange={event => { setContent(event.target.value); setError('') }} /></label>
        {error && <ErrorNotice>{error}</ErrorNotice>}
        <div className="dialog-actions">
          {hasExisting && <Button className="push-left" variant="ghost" onClick={() => { setConfirm(true); setError('') }} disabled={saving}><Trash2 size={16} /> Xóa</Button>}
          <Button variant="outline" onClick={close} disabled={saving}>Hủy</Button>
          <Button type="submit" disabled={saving}>{saving ? 'Đang lưu…' : 'Lưu ghi chú'}</Button>
        </div>
      </form>}
    </DialogContent>
  </Dialog>
}

export function QuickHelp({ close }: { close: () => void }) {
  const examples = { income: 'Lương: +15tr', expense: 'Cà phê: -30k', fund_in: 'Góp quỹ: q+2tr', fund_out: 'Ăn lẩu: q-250k' }
  return <Dialog open onOpenChange={open => !open && close()}>
    <DialogContent title="Cú pháp nhập nhanh" description={<>Gõ ghi chú và số tiền trong ô ngày, sau đó nhấn <kbd>Enter</kbd>.</>}>
      <dl className="syntax-list">{transactionTypes.map(type => <div key={type}>
        <dt><i className={`flow-dot ${type}`} />{flow[type].label}</dt><dd><code>{examples[type]}</code></dd>
      </div>)}<div><dt>Ghi chú ngày</dt><dd><code>Dự trù: 250k</code></dd></div></dl>
      <p className="dialog-hint">Số tiền không có dấu sẽ lưu nguyên dòng vào ghi chú ngày. Có thể nhập 1,5tr, 2tr9, 1tr940k hoặc 1.500.000đ.</p>
    </DialogContent>
  </Dialog>
}
