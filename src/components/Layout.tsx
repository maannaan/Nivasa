import { NavLink, Outlet } from 'react-router-dom'
import {
  Bell,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Home,
  LogOut,
  Receipt,
  Settings,
  Users,
  Wallet,
} from 'lucide-react'
import { useApp } from '../context/AppContext'
import { monthLabel, shiftMonth } from '../lib/money'
import { supabase } from '../lib/supabase'
import { Badge } from './ui'

const links = [
  { to: '/', label: 'Home', icon: Home },
  { to: '/bills', label: 'Bills', icon: Receipt },
  { to: '/tenants', label: 'Tenants', icon: Users },
  { to: '/expenses', label: 'Family', icon: Wallet },
  { to: '/history', label: 'History', icon: BookOpen },
  { to: '/reminders', label: 'Reminders', icon: Bell },
  { to: '/settings', label: 'Settings', icon: Settings },
]

export function Layout() {
  const { household, member, year, month, setYearMonth, monthRow } = useApp()
  const locked = monthRow?.status === 'locked'

  return (
    <div className="min-h-screen md:grid md:grid-cols-[260px_1fr]">
      <aside className="sticky top-0 hidden h-screen bg-[var(--forest-deep)] text-[#f4efe6] md:flex md:flex-col">
        <div className="border-b border-white/10 px-6 py-7">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#d7c4a3] font-display text-lg text-[var(--forest-deep)]">
              N
            </span>
            <div>
              <p className="gk-kicker text-[#d7c4a3]">Nivasa</p>
              <p className="text-xs text-white/55">Household ledger</p>
            </div>
          </div>
          <h1 className="mt-5 text-2xl leading-tight">{household?.name ?? 'Household'}</h1>
          <p className="mt-1 text-sm text-white/70">{member?.display_name}</p>
        </div>
        <nav className="flex flex-1 flex-col gap-1 overflow-y-auto px-3 py-4">
          {links.map((link) => {
            const Icon = link.icon
            return (
              <NavLink
                key={link.to}
                to={link.to}
                end={link.to === '/'}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                    isActive ? 'bg-white/12 text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,0.06)]' : 'text-white/70 hover:bg-white/8 hover:text-white'
                  }`
                }
              >
                <Icon size={18} />
                {link.label}
              </NavLink>
            )
          })}
        </nav>
        <button
          className="m-4 flex items-center gap-2 rounded-xl px-3 py-2 text-sm text-white/70 hover:bg-white/8 hover:text-white"
          onClick={() => void supabase.auth.signOut()}
        >
          <LogOut size={16} />
          Sign out
        </button>
      </aside>

      <div className="flex min-h-screen flex-col pb-24 md:pb-0">
        <header className="sticky top-0 z-10 border-b border-[var(--line)] bg-[rgba(244,239,231,0.9)] px-4 py-3 backdrop-blur md:px-8">
          <div className="mx-auto flex max-w-6xl flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div className="flex items-center justify-between gap-3 md:hidden">
              <div className="min-w-0">
                <p className="gk-kicker whitespace-nowrap">Nivasa</p>
                <p className="truncate font-display text-lg leading-tight">{household?.name}</p>
              </div>
              <button
                className="rounded-xl p-2 text-[var(--ink-soft)]"
                onClick={() => void supabase.auth.signOut()}
                aria-label="Sign out"
              >
                <LogOut size={18} />
              </button>
            </div>
            <div className="flex items-center justify-center gap-2 md:ml-auto">
              <button
                className="rounded-xl border border-[var(--line)] bg-white p-2 text-[var(--ink)] shadow-sm"
                onClick={() => {
                  const next = shiftMonth(year, month, -1)
                  setYearMonth(next.year, next.month)
                }}
                aria-label="Previous month"
              >
                <ChevronLeft size={18} />
              </button>
              <div className="min-w-36 text-center">
                <p className="text-sm font-semibold">{monthLabel(year, month)}</p>
                <div className="mt-0.5 flex justify-center">
                  <Badge tone={locked ? 'warn' : 'ok'}>{locked ? 'Locked' : 'Draft'}</Badge>
                </div>
              </div>
              <button
                className="rounded-xl border border-[var(--line)] bg-white p-2 text-[var(--ink)] shadow-sm"
                onClick={() => {
                  const next = shiftMonth(year, month, 1)
                  setYearMonth(next.year, next.month)
                }}
                aria-label="Next month"
              >
                <ChevronRight size={18} />
              </button>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 md:px-8 md:py-8">
          <Outlet />
        </main>
      </div>

      <nav className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-7 border-t border-[var(--line)] bg-[rgba(255,253,249,0.96)] px-1 py-2 md:hidden">
        {links.map((link) => {
          const Icon = link.icon
          return (
            <NavLink
              key={link.to}
              to={link.to}
              end={link.to === '/'}
              className={({ isActive }) =>
                `flex flex-col items-center gap-1 rounded-xl px-1 py-1.5 text-[10px] font-semibold ${
                  isActive ? 'bg-[var(--brass-soft)] text-[var(--forest)]' : 'text-[var(--ink-soft)]'
                }`
              }
            >
              <Icon size={17} />
              {link.label}
            </NavLink>
          )
        })}
      </nav>
    </div>
  )
}
