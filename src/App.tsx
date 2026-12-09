import type { Session } from '@supabase/supabase-js'
import { useQueryClient } from '@tanstack/react-query'
import { CalendarDays, ChartNoAxesCombined, CircleHelp, List, LogIn, LogOut, Settings as SettingsIcon } from 'lucide-react'
import { lazy, Suspense, useEffect, useMemo, useState, type MouseEvent } from 'react'
import { EntryEditor, QuickHelp, type EditorTarget } from '@/components/editors'
import { HeaderTools, useTheme, type ThemeControls } from '@/components/header-tools'
import { ErrorNotice, Loading } from '@/components/shared'
import { Button } from '@/components/ui/button'
import { Calendar, type QuickFailure } from '@/features/calendar'
import { LedgerProvider } from '@/hooks/ledger'
import { allowedEmail, demoRepository, isDemo, liveRepository, supabase } from '@/lib/backend'
import { calendarRange, containsDate, formatDate, monthOf, todayDate } from '@/lib/dates'

const Dashboard = lazy(() => import('@/features/dashboard').then(module => ({ default: module.Dashboard })))
const Transactions = lazy(() => import('@/features/transactions').then(module => ({ default: module.Transactions })))
const Settings = lazy(() => import('@/features/settings').then(module => ({ default: module.Settings })))

const navigation = {
  lich: { label: 'Lịch giao dịch', icon: CalendarDays },
  'tong-quan': { label: 'Tổng quan', icon: ChartNoAxesCombined },
  'giao-dich': { label: 'Giao dịch', icon: List },
  'cai-dat': { label: 'Cài đặt', icon: SettingsIcon },
}
type Page = keyof typeof navigation

function currentPage(): Page {
  const path = window.location.hash.slice(1)
  return Object.hasOwn(navigation, path) ? path as Page : 'lich'
}

type AuthState = { kind: 'loading' | 'signed-out' | 'denied' } | { kind: 'allowed'; session: Session }

export default function App() {
  const [access, setAccess] = useState<AuthState>(() => supabase ? { kind: 'loading' } : { kind: 'signed-out' })
  const appearance = useTheme()
  const cache = useQueryClient()
  useEffect(() => {
    const auth = supabase?.auth
    if (!auth) return
    let denied = false
    const { data } = auth.onAuthStateChange((_event, session) => {
      if (!session) {
        cache.clear()
        if (!denied) setAccess({ kind: 'signed-out' })
        return
      }
      if (session.user.email?.trim().toLowerCase() === allowedEmail && session.user.app_metadata.provider === 'google') {
        denied = false
        setAccess({ kind: 'allowed', session })
      } else {
        denied = true
        cache.clear()
        setAccess({ kind: 'denied' })
      }
    })
    return () => data.subscription.unsubscribe()
  }, [cache])

  useEffect(() => {
    if (access.kind === 'denied') void supabase?.auth.signOut({ scope: 'local' }).catch(() => undefined)
  }, [access.kind])

  const userId = access.kind === 'allowed' ? access.session.user.id : null
  const repository = useMemo(() => isDemo ? demoRepository() : userId ? liveRepository(userId) : null, [userId])

  if (repository && (isDemo || access.kind === 'allowed')) {
    return <LedgerProvider key={userId ?? 'demo'} repository={repository} userId={userId ?? 'demo'}>
      <Workspace appearance={appearance} email={access.kind === 'allowed' ? access.session.user.email : undefined}
        signOut={async () => {
          const result = await supabase?.auth.signOut({ scope: 'local' })
          if (result?.error) throw result.error
        }} />
    </LedgerProvider>
  }
  return <Login access={access} appearance={appearance} />
}

function Workspace({ email, signOut, appearance }: { email?: string; signOut: () => Promise<void>; appearance: ThemeControls }) {
  const [page, setPage] = useState(currentPage)
  const [month, setMonth] = useState(() => monthOf(todayDate()))
  const [editor, setEditor] = useState<EditorTarget>()
  const [help, setHelp] = useState(false)
  const [quickFailures, setQuickFailures] = useState<QuickFailure[]>([])
  const [authError, setAuthError] = useState(false)
  const [signingOut, setSigningOut] = useState(false)

  useEffect(() => {
    function sync() { setPage(currentPage()) }
    window.addEventListener('hashchange', sync)
    window.addEventListener('popstate', sync)
    return () => { window.removeEventListener('hashchange', sync); window.removeEventListener('popstate', sync) }
  }, [])

  useEffect(() => {
    document.title = `${navigation[page].label} · TIENTUI`
  }, [page])

  function navigate(target: Page) {
    if (page === target) return
    window.history.pushState(null, '', `#${target}`)
    setPage(target)
    window.scrollTo(0, 0)
  }

  function link(event: MouseEvent<HTMLAnchorElement>, target: Page) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    navigate(target)
    document.querySelector<HTMLElement>('main')?.focus({ preventScroll: true })
  }

  async function logout() {
    setSigningOut(true)
    setAuthError(false)
    try { await signOut() } catch { setAuthError(true) } finally { setSigningOut(false) }
  }

  function navItem(target: Page) {
    const { icon: Icon, label } = navigation[target]
    return <a key={target} className="nav-item" href={`#${target}`} onClick={event => link(event, target)} aria-current={page === target ? 'page' : undefined}
      title={label}><Icon size={17} strokeWidth={1.75} /><span>{label}</span></a>
  }

  function setQuickFailure(failure: QuickFailure, failed: boolean) {
    setQuickFailures(current => {
      const index = current.findIndex(item => item.date === failure.date && item.raw === failure.raw)
      if (failed) return index === -1 ? [...current, failure] : current
      return index === -1 ? current : current.filter((_, position) => position !== index)
    })
  }

  const visibleDates = calendarRange(month)
  const hiddenFailure = quickFailures.find(item => page !== 'lich' || !containsDate(visibleDates, item.date))
  const pageProps = { month, setMonth, edit: setEditor }
  return <div className="workspace">
    <a className="skip-link" href="#main-content" onClick={event => {
      event.preventDefault()
      document.getElementById('main-content')?.focus()
    }}>Đến nội dung chính</a>
    <header className="topbar">
      <div className="topbar-inner">
        <a className="workspace-brand" href="#lich" onClick={event => link(event, 'lich')}>
          <picture><source media="(max-width: 600px)" srcSet="/logo-mark.svg" /><img src={appearance.theme === 'dark' ? '/logo-dark.svg' : '/logo.svg'} alt="TIENTUI" width={150} height={34} /></picture>
        </a>
        <nav aria-label="Điều hướng chính" className="topbar-nav">
          {navItem('lich')}{navItem('tong-quan')}{navItem('giao-dich')}{navItem('cai-dat')}
          <button className="nav-item topbar-help" type="button" title="Cú pháp nhập" onClick={() => setHelp(true)}>
            <CircleHelp size={17} strokeWidth={1.75} /><span>Cú pháp nhập</span>
          </button>
        </nav>
        <HeaderTools {...appearance} demo={isDemo}>
          {!isDemo && <div className="topbar-account">
            <span className="account-email" title={email}>{email}</span>
            <Button variant="ghost" size="icon" disabled={signingOut} onClick={() => void logout()} aria-label="Đăng xuất" title="Đăng xuất"><LogOut size={16} /></Button>
          </div>}
        </HeaderTools>
      </div>
    </header>
    <main className="main-content" id="main-content" tabIndex={-1}>
      {authError && <ErrorNotice retry={() => void logout()}>Chưa đăng xuất được. Vui lòng thử lại.</ErrorNotice>}
      {hiddenFailure && <ErrorNotice retry={() => {
        setMonth(monthOf(hiddenFailure.date))
        navigate('lich')
      }}>Có nội dung nhập nhanh ngày {formatDate(hiddenFailure.date)} chưa được lưu.</ErrorNotice>}
      <Suspense fallback={<Loading />}>
        {page === 'lich' && <Calendar {...pageProps} showHelp={() => setHelp(true)} quickFailures={quickFailures} setQuickFailure={setQuickFailure} />}
        {page === 'tong-quan' && <Dashboard {...pageProps} openBudget={() => navigate('cai-dat')} />}
        {page === 'giao-dich' && <Transactions {...pageProps} />}
        {page === 'cai-dat' && <Settings month={month} setMonth={setMonth} onTransactionsCleared={() => setQuickFailures([])} />}
      </Suspense>
    </main>
    {editor && <EntryEditor target={editor} close={() => setEditor(undefined)} />}
    {help && <QuickHelp close={() => setHelp(false)} />}
  </div>
}

function Login({ access, appearance }: { access: AuthState; appearance: ThemeControls }) {
  const [busy, setBusy] = useState(false)
  const [issue, setIssue] = useState(() => {
    const search = new URLSearchParams(window.location.search)
    return search.has('error') || new URLSearchParams(window.location.hash.slice(1)).has('error')
      ? 'Google chưa hoàn tất đăng nhập. Vui lòng thử lại.' : ''
  })
  const waiting = access.kind === 'loading'

  useEffect(() => {
    if (!waiting) document.title = 'Đăng nhập · TIENTUI'
  }, [waiting])

  async function login() {
    if (!supabase) return
    setBusy(true)
    setIssue('')
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: new URL(import.meta.env.BASE_URL, window.location.origin).href,
          queryParams: { prompt: 'select_account' },
        },
      })
      if (error) throw error
    } catch {
      setIssue('Chưa kết nối được với Google. Kiểm tra cấu hình hoặc thử lại.')
      setBusy(false)
    }
  }

  return <main className="login-page">
    <div className="login-controls"><HeaderTools {...appearance} /></div>
    <div className="login-form">
      <img className="login-brand" src={appearance.theme === 'dark' ? '/logo-dark.svg' : '/logo.svg'} alt="TIENTUI" width={185} height={42} />
      <h1>Đăng nhập</h1>
      <p>Dùng tài khoản Google được cấp quyền để mở sổ tài chính.</p>
      {access.kind === 'denied' && <ErrorNotice>Tài khoản Google này chưa được cấp quyền. Hãy chọn tài khoản được phép.</ErrorNotice>}
      {issue && <ErrorNotice>{issue}</ErrorNotice>}
      {!supabase && <ErrorNotice>Ứng dụng chưa được kết nối với Supabase. Xem các bước cấu hình trong README.</ErrorNotice>}
      <Button className="login-button" disabled={!supabase || busy || waiting} onClick={() => void login()}>
        <LogIn size={18} /> {waiting ? 'Đang kiểm tra phiên…' : busy ? 'Đang kết nối…' : 'Đăng nhập bằng Google'}
      </Button>
    </div>
  </main>
}
