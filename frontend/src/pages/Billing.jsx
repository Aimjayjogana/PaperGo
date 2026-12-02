import { useEffect, useState } from 'react'
import { Check, CreditCard } from 'lucide-react'
import api, { errMsg } from '../services/api'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../components/Toast'
import { PageHeader, Skeleton, Spinner } from '../components/ui'
import { naira, fmtDate } from '../utils/format'

const STATE = { trial: ['Free trial', 'badge-gold'], active: ['Active', 'badge'], expired: ['Expired', 'badge-red'], suspended: ['Suspended', 'badge-red'] }

export default function Billing() {
  const { school } = useAuth()
  const toast = useToast()
  const [d, setD] = useState(null)
  const [busy, setBusy] = useState('')
  useEffect(() => { api.get('/api/billing/status').then((r) => setD(r.data)).catch((e) => toast(errMsg(e), 'error')) }, [])

  const pay = async (plan) => {
    setBusy(plan)
    try { const { data } = await api.post('/api/billing/initialize', { plan }); window.location.href = data.authorization_url }
    catch (e) { toast(errMsg(e), 'error'); setBusy('') }
  }
  if (!d) return <Skeleton rows={3} className="h-28" />
  const [label, cls] = STATE[d.access_state] || STATE.expired
  const end = d.access_state === 'active' ? d.subscription_ends_at : d.trial_ends_at

  return (
    <div className="space-y-4">
      <PageHeader title="Billing" subtitle={school.name} />
      {d.access_state === 'expired' && <div className="rounded-2xl bg-red-50 text-red-700 font-semibold p-4">Your subscription has expired. Choose a plan below to continue using PaperGo.</div>}
      <div className="card">
        <div className="flex items-center justify-between"><p className="text-gray-500 text-sm">Current status</p><span className={cls}>{label}</span></div>
        <p className="text-2xl font-extrabold mt-2">{d.access_state === 'trial' ? '14-day free trial' : d.plan === 'big' ? 'Big School' : d.plan === 'small' ? 'Small School' : 'No plan'}</p>
        {end && <p className="text-sm text-gray-600 mt-1">{d.access_state === 'expired' ? 'Ended' : 'Ends'} on {fmtDate(end)}{d.access_state !== 'expired' && ` (${d.days_left} day${d.days_left === 1 ? '' : 's'} left)`}</p>}
      </div>
      <div className="grid sm:grid-cols-2 gap-4">
        {d.plans.map((p) => (
          <div key={p.id} className={`card ${p.id === 'big' ? 'ring-2 ring-gold' : ''}`}>
            <h3 className="text-lg">{p.name}</h3>
            <p className="mt-1"><span className="text-3xl font-extrabold text-brand">{naira(p.amount)}</span><span className="text-gray-500"> / month</span></p>
            <ul className="mt-3 space-y-1.5 text-sm">{['All features', '30 days of access per payment', 'Pay safely with Paystack'].map((t) => <li key={t} className="flex gap-2"><Check size={18} className="text-brand" />{t}</li>)}</ul>
            <button className={`${p.id === 'big' ? 'btn-gold' : 'btn-primary'} w-full mt-4`} disabled={!!busy} onClick={() => pay(p.id)}>{busy === p.id ? <Spinner /> : <><CreditCard size={18} /> Pay with Paystack</>}</button>
          </div>
        ))}
      </div>
      <div>
        <h2 className="text-lg mb-2">Payment history</h2>
        {d.payments.length === 0 ? <p className="text-sm text-gray-500">No payments yet.</p> : (
          <div className="card divide-y divide-gray-100 p-0">
            {d.payments.map((p) => (
              <div key={p.reference} className="px-4 py-3 flex items-center justify-between gap-3">
                <div><p className="font-semibold text-sm">{p.plan === 'big' ? 'Big School' : 'Small School'} &middot; {naira(p.amount)}</p><p className="text-xs text-gray-500">{fmtDate(p.created_at)} &middot; {p.method}</p></div>
                <span className={p.status === 'success' ? 'badge' : p.status === 'pending' ? 'badge-gold' : 'badge-red'}>{p.status}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
