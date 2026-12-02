import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { CheckCircle2, XCircle } from 'lucide-react'
import api, { errMsg } from '../services/api'
import { useAuth } from '../context/AuthContext'
import { Spinner } from '../components/ui'

/** Paystack sends the user back here with ?reference=... We verify it on the server. */
export default function BillingCallback() {
  const [params] = useSearchParams()
  const { refresh } = useAuth()
  const [state, setState] = useState({ status: 'loading', message: '' })
  useEffect(() => {
    const ref = params.get('reference') || params.get('trxref')
    if (!ref) return setState({ status: 'failed', message: 'No payment reference found.' })
    api.get(`/api/billing/verify/${encodeURIComponent(ref)}`)
      .then(async (r) => { await refresh(); setState({ status: r.data.status, message: r.data.message }) })
      .catch((e) => setState({ status: 'failed', message: errMsg(e) }))
  }, [])
  return (
    <div className="card text-center py-12 max-w-md mx-auto">
      {state.status === 'loading' && <><Spinner className="mx-auto text-brand" /><p className="mt-3 font-semibold">Confirming your payment...</p></>}
      {state.status === 'success' && <><CheckCircle2 size={56} className="mx-auto text-brand" /><h2 className="text-2xl mt-3">Payment successful</h2><p className="text-gray-600 mt-1">{state.message}</p><Link to="/dashboard" className="btn-primary mt-6">Go to Dashboard</Link></>}
      {state.status === 'failed' && <><XCircle size={56} className="mx-auto text-red-600" /><h2 className="text-2xl mt-3">Payment not confirmed</h2><p className="text-gray-600 mt-1">{state.message}</p><Link to="/billing" className="btn-primary mt-6">Back to Billing</Link></>}
    </div>
  )
}
