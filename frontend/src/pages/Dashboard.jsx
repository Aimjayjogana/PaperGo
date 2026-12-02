import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Users, Wallet, AlertCircle, UserCheck, UserPlus, ClipboardCheck, Camera, Activity } from 'lucide-react'
import api, { errMsg } from '../services/api'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../components/Toast'
import { Skeleton, EmptyState, PageHeader } from '../components/ui'
import { naira, timeAgo } from '../utils/format'

function Stat({ icon: Icon, label, value, tone = 'brand' }) {
  const tones = { brand: 'bg-brand-light text-brand', gold: 'bg-gold/20 text-[#7a5b00]', red: 'bg-red-50 text-red-600' }
  return (
    <div className="card">
      <div className={`h-10 w-10 rounded-xl grid place-items-center ${tones[tone]}`}><Icon size={20} /></div>
      <p className="text-2xl font-extrabold mt-3">{value}</p>
      <p className="text-sm text-gray-500">{label}</p>
    </div>
  )
}

export default function Dashboard() {
  const { school, isAdmin } = useAuth()
  const [d, setD] = useState(null)
  const toast = useToast()
  useEffect(() => { api.get('/api/dashboard').then((r) => setD(r.data)).catch((e) => toast(errMsg(e), 'error')) }, [])

  const actions = [
    { to: '/students?add=1', label: 'Add Student', icon: UserPlus },
    ...(isAdmin ? [{ to: '/fees?record=1', label: 'Record Fee', icon: Wallet }] : []),
    { to: '/attendance', label: 'Mark Attendance', icon: ClipboardCheck },
    { to: '/students/import', label: 'Import From Photo', icon: Camera },
  ]
  const max = d?.fees_week ? Math.max(...d.fees_week.map((x) => x.amount), 1) : 1

  return (
    <div>
      <PageHeader title={`Hello, ${school.name}`} subtitle={`${school.current_term}, ${school.current_session}`} />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
        {actions.map((a) => (
          <Link key={a.to} to={a.to} className="card flex flex-col items-center gap-2 py-5 text-center hover:shadow-lift transition active:scale-[.98]">
            <span className="h-12 w-12 rounded-2xl bg-brand text-white grid place-items-center"><a.icon size={22} /></span>
            <span className="text-sm font-bold">{a.label}</span>
          </Link>
        ))}
      </div>

      {!d ? <Skeleton rows={3} className="h-24" /> : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <Stat icon={Users} label="Total students" value={d.students} />
            {isAdmin && <Stat icon={Wallet} label="Fees collected today" value={naira(d.fees_today)} tone="gold" />}
            {isAdmin && <Stat icon={AlertCircle} label="Fees owing (this term)" value={naira(d.fees_owing)} tone="red" />}
            <Stat icon={UserCheck} label="Present today" value={d.present_today} />
          </div>

          {isAdmin && (
            <div className="card mt-5">
              <h2 className="text-lg mb-4">Fees this week</h2>
              <div className="flex items-end gap-2 h-40">
                {d.fees_week.map((x) => (
                  <div key={x.date} className="flex-1 flex flex-col items-center justify-end h-full gap-1">
                    <span className="text-[10px] text-gray-500">{x.amount ? Math.round(x.amount / 1000) + 'k' : ''}</span>
                    <div className="w-full rounded-t-lg bg-brand" style={{ height: `${Math.max(4, (x.amount / max) * 100)}%`, opacity: x.amount ? 1 : 0.15 }} />
                    <span className="text-[11px] text-gray-500">{new Date(x.date + 'T12:00').toLocaleDateString('en', { weekday: 'short' })}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="mt-5">
            <h2 className="text-lg mb-3">Recent activity</h2>
            {d.recent.length === 0 ? <EmptyState icon={Activity} title="Nothing yet" text="Your latest actions will show here." /> : (
              <div className="card divide-y divide-gray-100 p-0">
                {d.recent.map((r, i) => (
                  <div key={i} className="px-4 py-3 flex items-start justify-between gap-3">
                    <div><p className="text-sm font-medium">{r.action}</p>{r.user && <p className="text-xs text-gray-500">{r.user}</p>}</div>
                    <span className="text-xs text-gray-400 whitespace-nowrap">{timeAgo(r.at)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  )
}
