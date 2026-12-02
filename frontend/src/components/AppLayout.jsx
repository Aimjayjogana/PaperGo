import { NavLink, Outlet, Navigate, useLocation } from 'react-router-dom'
import { LayoutDashboard, Users, Wallet, ClipboardCheck, FileText, Settings, LogOut, CreditCard, Eye } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import Logo, { SchoolAvatar } from './Logo'
import { Skeleton } from './ui'

const NAV = [
  { to: '/dashboard', label: 'Home', icon: LayoutDashboard },
  { to: '/students', label: 'Students', icon: Users },
  { to: '/fees', label: 'Fees', icon: Wallet, admin: true },
  { to: '/attendance', label: 'Attendance', icon: ClipboardCheck },
  { to: '/results', label: 'Results', icon: FileText },
  { to: '/settings', label: 'Settings', icon: Settings, admin: true },
]

export default function AppLayout() {
  const { school, user, loading, logout, isAdmin, readonly, impersonating, exitImpersonation } = useAuth()
  const { pathname } = useLocation()
  if (!localStorage.getItem('pg_token')) return <Navigate to="/login" replace />
  if (loading || !school) return <div className="p-6 max-w-md mx-auto"><Skeleton rows={4} /></div>

  const items = NAV.filter((n) => !n.admin || isAdmin)
  const expired = school.access_state === 'expired' && !readonly
  const link = (n, mobile) => (
    <NavLink key={n.to} to={n.to}
      className={({ isActive }) => mobile
        ? `flex flex-col items-center justify-center gap-0.5 flex-1 min-h-[56px] text-[11px] font-semibold ${isActive ? 'text-brand' : 'text-gray-500'}`
        : `flex items-center gap-3 min-h-[48px] px-4 rounded-2xl font-semibold ${isActive ? 'bg-brand text-white shadow-soft' : 'text-gray-700 hover:bg-brand-light'}`}>
      {({ isActive }) => <><n.icon size={mobile ? 22 : 20} strokeWidth={isActive ? 2.5 : 2} />{n.label}</>}
    </NavLink>
  )

  return (
    <div className="min-h-screen md:flex">
      {/* Desktop sidebar */}
      <aside className="hidden md:flex md:w-64 shrink-0 flex-col bg-white border-r border-gray-100 p-4 sticky top-0 h-screen">
        <div className="px-2 py-3"><Logo to="/dashboard" /></div>
        <nav className="mt-4 space-y-1 flex-1">
          {items.map((n) => link(n, false))}
          {isAdmin && <NavLink to="/billing" className={({ isActive }) => `flex items-center gap-3 min-h-[48px] px-4 rounded-2xl font-semibold ${isActive ? 'bg-brand text-white' : 'text-gray-700 hover:bg-brand-light'}`}><CreditCard size={20} />Billing</NavLink>}
        </nav>
        <div className="border-t border-gray-100 pt-3 flex items-center gap-3">
          <SchoolAvatar school={school} />
          <div className="min-w-0 flex-1"><p className="text-sm font-bold truncate">{school.name}</p><p className="text-xs text-gray-500 truncate">{user?.name}</p></div>
          <button onClick={logout} aria-label="Log out" className="h-11 w-11 grid place-items-center rounded-full hover:bg-gray-100"><LogOut size={20} /></button>
        </div>
      </aside>

      <div className="flex-1 min-w-0 pb-24 md:pb-8">
        {/* Top bar (mobile): PaperGo logo top-left */}
        <header className="md:hidden sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-gray-100 flex items-center justify-between px-4 h-14" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
          <Logo to="/dashboard" />
          <div className="flex items-center gap-1">
            {isAdmin && <NavLink to="/billing" aria-label="Billing" className="h-11 w-11 grid place-items-center rounded-full text-gray-600"><CreditCard size={20} /></NavLink>}
            <button onClick={logout} aria-label="Log out" className="h-11 w-11 grid place-items-center rounded-full text-gray-600"><LogOut size={20} /></button>
          </div>
        </header>

        {impersonating && (
          <div className="bg-gold text-ink px-4 py-2.5 flex items-center justify-between gap-3 text-sm font-semibold">
            <span className="flex items-center gap-2"><Eye size={18} /> Viewing {school.name} (read-only)</span>
            <button onClick={exitImpersonation} className="rounded-full bg-ink text-white px-4 min-h-[40px]">Exit</button>
          </div>
        )}
        {school.access_state === 'trial' && !readonly && isAdmin && (
          <NavLink to="/billing" className="block bg-brand-light text-brand text-sm font-semibold px-4 py-2.5 text-center">
            Free trial: {school.days_left} day{school.days_left === 1 ? '' : 's'} left. Tap to choose a plan.
          </NavLink>
        )}

        <main className="max-w-5xl mx-auto p-4 sm:p-6">
          {expired && isAdmin && pathname !== '/billing' ? <Navigate to="/billing" replace />
            : expired && !isAdmin ? (
              <div className="card text-center py-10"><p className="font-bold text-lg">Subscription expired</p><p className="text-gray-500 mt-1">Please ask the school admin to renew PaperGo.</p></div>
            ) : <Outlet />}
        </main>
      </div>

      {/* Mobile bottom navigation */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white border-t border-gray-100 flex" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
        {items.map((n) => link(n, true))}
      </nav>
    </div>
  )
}
