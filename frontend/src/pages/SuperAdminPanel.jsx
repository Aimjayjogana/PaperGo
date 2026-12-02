import { useEffect, useState, useCallback } from 'react'
import { Navigate } from 'react-router-dom'
import { LogOut, Search, Eye, Ban, CheckCircle2, Trash2, CalendarPlus, Banknote } from 'lucide-react'
import api, { errMsg } from '../services/api'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../components/Toast'
import Logo from '../components/Logo'
import { Tabs, Skeleton, Modal, Field, Select, ErrorBox, Spinner, EmptyState } from '../components/ui'
import { naira, fmtDate, timeAgo } from '../utils/format'

const STATE = { trial: 'badge-gold', active: 'badge', expired: 'badge-red', suspended: 'badge-red' }

function Overview() {
  const [d, setD] = useState(null)
  useEffect(() => { api.get('/api/superadmin/overview').then((r) => setD(r.data)) }, [])
  if (!d) return <Skeleton rows={4} className="h-24" />
  const cards = [['Schools', d.schools], ['Students', d.students], ['Active trials', d.active_trials], ['Paying schools', d.paying_schools], ['Expired', d.expired],
    ['Monthly recurring revenue', naira(d.mrr)], ['Total revenue', naira(d.total_revenue)], ['New schools (30 days)', d.new_schools_30d]]
  return <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">{cards.map(([l, v]) => <div key={l} className="card"><p className="text-2xl font-extrabold text-brand">{v}</p><p className="text-sm text-gray-500">{l}</p></div>)}</div>
}

function SchoolModal({ id, onClose, onChanged }) {
  const { startImpersonation } = useAuth()
  const toast = useToast()
  const [s, setS] = useState(null)
  const [days, setDays] = useState('30')
  const [target, setTarget] = useState('subscription')
  const [confirmName, setConfirmName] = useState('')
  const [showDelete, setShowDelete] = useState(false)
  const [busy, setBusy] = useState('')
  const load = useCallback(() => api.get(`/api/superadmin/schools/${id}`).then((r) => setS(r.data.school)), [id])
  useEffect(() => { load() }, [load])

  const act = async (key, fn, msg, close) => {
    setBusy(key)
    try { await fn(); toast(msg); onChanged(); close ? onClose() : await load() } catch (e) { toast(errMsg(e), 'error') }
    setBusy('')
  }
  const view = async () => {
    try { const { data } = await api.post(`/api/superadmin/schools/${id}/impersonate`); startImpersonation(data.token, data.school) } catch (e) { toast(errMsg(e), 'error') }
  }
  if (!s) return <Modal title="School" onClose={onClose}><Skeleton rows={3} /></Modal>

  return (
    <Modal title={s.name} onClose={onClose} wide>
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2"><span className={STATE[s.access_state]}>{s.access_state}</span><span className="badge">{s.plan}</span><span className="badge">{s.students} students</span><span className="badge">{s.teachers} teachers</span><span className="badge">{s.ai_scans_month} AI scans this month</span></div>
        <div className="text-sm text-gray-600 space-y-0.5"><p>{s.owner_name} &middot; {s.email} &middot; {s.phone}</p><p>{s.address}</p>
          <p>Trial ends {fmtDate(s.trial_ends_at)} &middot; Subscription ends {fmtDate(s.subscription_ends_at)}</p></div>
        <div className="grid grid-cols-2 gap-3">
          <button className="btn-outline" onClick={view}><Eye size={18} /> View as school</button>
          {s.status === 'suspended'
            ? <button className="btn-primary" disabled={!!busy} onClick={() => act('st', () => api.patch(`/api/superadmin/schools/${id}/status`, { status: 'active' }), 'School reactivated.')}><CheckCircle2 size={18} /> Reactivate</button>
            : <button className="btn-outline !text-red-600" disabled={!!busy} onClick={() => act('st', () => api.patch(`/api/superadmin/schools/${id}/status`, { status: 'suspended' }), 'School suspended.')}><Ban size={18} /> Suspend</button>}
        </div>
        <div className="rounded-2xl bg-surface p-3 space-y-3">
          <p className="font-bold text-sm">Change plan</p>
          <Select value={s.plan} onChange={(v) => act('plan', () => api.put(`/api/superadmin/schools/${id}/plan`, { plan: v }), 'Plan changed.')} options={[{ value: 'trial', label: 'Free trial' }, { value: 'small', label: 'Small School' }, { value: 'big', label: 'Big School' }]} />
        </div>
        <div className="rounded-2xl bg-surface p-3 space-y-3">
          <p className="font-bold text-sm">Extend days</p>
          <div className="grid grid-cols-2 gap-3">
            <Select value={target} onChange={setTarget} options={[{ value: 'subscription', label: 'Subscription' }, { value: 'trial', label: 'Free trial' }]} />
            <input className="input" type="number" min="1" value={days} onChange={(e) => setDays(e.target.value)} aria-label="Days" />
          </div>
          <button className="btn-primary w-full" disabled={!!busy} onClick={() => act('ext', () => api.post(`/api/superadmin/schools/${id}/extend`, { days: Number(days), target }), 'Days added.')}><CalendarPlus size={18} /> Extend</button>
        </div>
        {s.payments.length > 0 && <div><p className="font-bold text-sm mb-1">Recent payments</p>{s.payments.map((p) => <p key={p.reference} className="text-xs text-gray-600">{fmtDate(p.created_at)} &middot; {p.plan} &middot; {naira(p.amount)} &middot; {p.method} &middot; {p.status}</p>)}</div>}
        {!showDelete ? <button className="btn-ghost w-full !text-red-600" onClick={() => setShowDelete(true)}><Trash2 size={18} /> Delete school</button> : (
          <div className="rounded-2xl border border-red-200 p-3 space-y-3">
            <p className="text-sm text-red-700 font-semibold">This permanently deletes all data. Type the school name to confirm:</p>
            <input className="input" placeholder={s.name} value={confirmName} onChange={(e) => setConfirmName(e.target.value)} />
            <button className="btn-danger w-full" disabled={!!busy || confirmName.trim().toLowerCase() !== s.name.toLowerCase()}
              onClick={() => act('del', () => api.delete(`/api/superadmin/schools/${id}`, { data: { confirm_name: confirmName } }), 'School deleted.', true)}>Delete forever</button>
          </div>
        )}
      </div>
    </Modal>
  )
}

function Schools() {
  const [q, setQ] = useState('')
  const [list, setList] = useState(null)
  const [open, setOpen] = useState(null)
  const load = useCallback(() => api.get('/api/superadmin/schools', { params: { q } }).then((r) => setList(r.data.schools)), [q])
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t) }, [load])
  return (
    <div className="space-y-3">
      <div className="relative"><Search className="absolute left-4 top-3.5 text-gray-400" size={20} /><input className="input pl-12" placeholder="Search schools" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      {!list ? <Skeleton rows={4} /> : list.length === 0 ? <EmptyState title="No schools found" /> : list.map((s) => (
        <button key={s.id} onClick={() => setOpen(s.id)} className="card w-full text-left flex items-center justify-between gap-3 !py-3">
          <div className="min-w-0"><p className="font-bold truncate">{s.name}</p><p className="text-xs text-gray-500 truncate">{s.owner_name} &middot; {s.email}</p><p className="text-xs text-gray-400">{s.students} students &middot; joined {fmtDate(s.created_at)}</p></div>
          <div className="flex flex-col items-end gap-1"><span className={STATE[s.access_state]}>{s.access_state}</span><span className="text-xs text-gray-500">{s.plan}</span></div>
        </button>
      ))}
      {open && <SchoolModal id={open} onClose={() => setOpen(null)} onChanged={load} />}
    </div>
  )
}

function Payments() {
  const toast = useToast()
  const [list, setList] = useState(null)
  const [schools, setSchools] = useState([])
  const [f, setF] = useState({ school_id: '', plan: 'small', amount: '10000', days: '30' })
  const [error, setError] = useState('')
  const load = () => api.get('/api/superadmin/payments').then((r) => setList(r.data.payments))
  useEffect(() => { load(); api.get('/api/superadmin/schools').then((r) => setSchools(r.data.schools)) }, [])
  const mark = async () => {
    if (!f.school_id) return setError('Please choose a school.')
    setError('')
    try { const { data } = await api.post('/api/superadmin/payments/manual', { school_id: Number(f.school_id), plan: f.plan, amount: Number(f.amount), days: Number(f.days) }); toast(data.message); load() } catch (e) { setError(errMsg(e)) }
  }
  return (
    <div className="space-y-4">
      <div className="card space-y-3">
        <h3 className="text-lg flex items-center gap-2"><Banknote size={20} /> Mark a school as paid</h3>
        <ErrorBox message={error} />
        <Select value={f.school_id} onChange={(v) => setF({ ...f, school_id: v })} placeholder="Choose school" options={schools.map((s) => ({ value: s.id, label: s.name }))} />
        <div className="grid grid-cols-3 gap-2">
          <Select value={f.plan} onChange={(v) => setF({ ...f, plan: v, amount: v === 'big' ? '20000' : '10000' })} options={[{ value: 'small', label: 'Small' }, { value: 'big', label: 'Big' }]} />
          <input className="input" type="number" aria-label="Amount" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} />
          <input className="input" type="number" aria-label="Days" value={f.days} onChange={(e) => setF({ ...f, days: e.target.value })} />
        </div>
        <button className="btn-primary w-full" onClick={mark}>Mark as Paid</button>
      </div>
      {!list ? <Skeleton rows={4} /> : list.length === 0 ? <EmptyState title="No payments yet" /> : (
        <div className="card divide-y divide-gray-100 p-0">
          {list.map((p) => (
            <div key={p.id} className="px-4 py-3 flex items-center justify-between gap-3">
              <div className="min-w-0"><p className="font-semibold text-sm truncate">{p.school}</p><p className="text-xs text-gray-500">{p.plan} &middot; {p.method} &middot; {fmtDate(p.created_at)}</p></div>
              <div className="text-right"><p className="font-bold text-sm">{naira(p.amount)}</p><span className={p.status === 'success' ? 'badge' : p.status === 'pending' ? 'badge-gold' : 'badge-red'}>{p.status}</span></div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function Logs() {
  const [list, setList] = useState(null)
  useEffect(() => { api.get('/api/superadmin/audit-logs').then((r) => setList(r.data.logs)) }, [])
  if (!list) return <Skeleton rows={5} className="h-14" />
  return <div className="card divide-y divide-gray-100 p-0">{list.map((l) => (
    <div key={l.id} className="px-4 py-3"><p className="text-sm font-medium">{l.action}</p><p className="text-xs text-gray-500">{l.school}{l.user ? ` \u00b7 ${l.user}` : ''} &middot; {timeAgo(l.created_at)}</p></div>
  ))}</div>
}

function AiUsage() {
  const [d, setD] = useState(null)
  useEffect(() => { api.get('/api/superadmin/ai-usage').then((r) => setD(r.data)) }, [])
  if (!d) return <Skeleton rows={4} />
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3"><div className="card"><p className="text-2xl font-extrabold text-brand">{d.total_scans}</p><p className="text-sm text-gray-500">Scans this month</p></div><div className="card"><p className="text-2xl font-extrabold text-brand">{d.total_images}</p><p className="text-sm text-gray-500">Images read</p></div></div>
      {d.usage.length === 0 ? <EmptyState title="No AI scans this month" /> : <div className="card divide-y divide-gray-100 p-0">{d.usage.map((u) => (
        <div key={u.school_id} className="px-4 py-3 flex justify-between"><p className="font-semibold text-sm">{u.school}</p><p className="text-sm text-gray-600">{u.scans} scans &middot; {u.images} images</p></div>))}</div>}
    </div>
  )
}

export default function SuperAdminPanel() {
  const { saToken, saLogout } = useAuth()
  const [tab, setTab] = useState('overview')
  if (!saToken) return <Navigate to="/superadmin/login" replace />
  return (
    <div className="min-h-screen">
      <header className="bg-white border-b border-gray-100 sticky top-0 z-30">
        <div className="max-w-5xl mx-auto px-4 h-14 flex items-center justify-between"><div className="flex items-center gap-3"><Logo to="/superadmin" /><span className="badge-gold">Super Admin</span></div>
          <button onClick={saLogout} aria-label="Log out" className="h-11 w-11 grid place-items-center rounded-full hover:bg-gray-100"><LogOut size={20} /></button></div>
      </header>
      <main className="max-w-5xl mx-auto p-4 sm:p-6 space-y-4">
        <Tabs value={tab} onChange={setTab} tabs={[{ id: 'overview', label: 'Overview' }, { id: 'schools', label: 'Schools' }, { id: 'payments', label: 'Payments' }, { id: 'logs', label: 'Audit Logs' }, { id: 'ai', label: 'AI Usage' }]} />
        {tab === 'overview' && <Overview />}
        {tab === 'schools' && <Schools />}
        {tab === 'payments' && <Payments />}
        {tab === 'logs' && <Logs />}
        {tab === 'ai' && <AiUsage />}
      </main>
    </div>
  )
}
