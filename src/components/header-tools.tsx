import { Moon, Sun } from 'lucide-react'
import { useEffect, useLayoutEffect, useState, type ReactNode } from 'react'
import { formatDate, todayDate } from '@/lib/dates'
import { Button } from './ui/button'

type Theme = 'light' | 'dark'
const storageKey = 'tientui-theme'

function initialTheme(): Theme {
  try {
    const preference = localStorage.getItem(storageKey)
    if (preference === 'light' || preference === 'dark') return preference
  } catch { /* The theme remains available when storage is disabled. */ }
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

export function useTheme() {
  const [theme, setTheme] = useState<Theme>(initialTheme)
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme
    const background = getComputedStyle(document.documentElement).getPropertyValue('--surface').trim()
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', background)
  }, [theme])

  function toggleTheme() {
    const nextTheme = theme === 'dark' ? 'light' : 'dark'
    setTheme(nextTheme)
    try { localStorage.setItem(storageKey, nextTheme) } catch { /* Keep the choice for this visit. */ }
  }

  return { theme, toggleTheme }
}

export type ThemeControls = ReturnType<typeof useTheme>

const clockFormat = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
})

function LiveClock() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    let timer: number
    function tick() {
      const current = new Date()
      setNow(current)
      timer = window.setTimeout(tick, 1000 - current.getMilliseconds())
    }
    tick()
    return () => window.clearTimeout(timer)
  }, [])

  return <time className="live-clock" dateTime={now.toISOString()} title="Giờ Việt Nam (UTC+7)">
    <span className="sr-only">Giờ Việt Nam </span>
    <span className="clock-time">{clockFormat.format(now)}</span>
    <span className="clock-date">{formatDate(todayDate(now))}</span>
  </time>
}

export function HeaderTools({ theme, toggleTheme, demo, children }: ThemeControls & { demo?: boolean; children?: ReactNode }) {
  const nextMode = theme === 'dark' ? 'Nền sáng' : 'Nền tối'
  const Icon = theme === 'dark' ? Sun : Moon
  return <div className="topbar-meta">
    {demo && <span className="demo-label"><i aria-hidden="true" /> Dữ liệu mẫu</span>}
    <Button variant="ghost" size="sm" className="theme-toggle" onClick={toggleTheme} aria-label={nextMode} title={nextMode}>
      <Icon size={17} /><span>{nextMode}</span>
    </Button>
    {children}
    <LiveClock />
  </div>
}
