import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/backend'
import { useLedger } from '@/hooks/ledger'
import { Button } from '@/components/ui/button'
import { ErrorNotice } from '@/components/shared'

export function LocalDataTransfer() {
  const { userId } = useLedger()
  const cache = useQueryClient()
  const [state, setState] = useState<'idle' | 'busy' | 'done' | 'error'>('idle')
  const [source] = useState(() => localStorage.getItem('tientui-local-demo-v1'))
  if (!supabase || !source) return null

  async function transfer() {
    if (!supabase || !source || state === 'busy') return
    setState('busy')
    try {
      const { error } = await supabase.rpc('import_local_ledger', { ledger: JSON.parse(source) })
      if (error) throw error
      await cache.invalidateQueries({ queryKey: [userId] })
      setState('done')
    } catch {
      setState('error')
    }
  }

  return <section className="surface settings-panel transaction-data">
    <h2>Chuyển dữ liệu từ bản dùng thử</h2>
    <p className="settings-detail">Sao chép giao dịch, ghi chú ngày, ghi chú tuần và hạn mức từ trình duyệt này vào tài khoản Supabase. Bản lưu trong trình duyệt được giữ lại.</p>
    <Button onClick={() => void transfer()} disabled={state === 'busy' || state === 'done'}>
      {state === 'busy' ? 'Đang chuyển…' : 'Chuyển vào Supabase'}
    </Button>
    {state === 'done' && <p role="status">Đã chuyển dữ liệu vào Supabase.</p>}
    {state === 'error' && <ErrorNotice>Chưa chuyển được dữ liệu. Hãy kiểm tra kết nối và SQL cập nhật rồi thử lại.</ErrorNotice>}
  </section>
}
