import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ShieldCheck } from 'lucide-react'
import api, { errMsg } from '../services/api'
import { useAuth } from '../context/AuthContext'
import Logo from '../components/Logo'
import { ErrorBox, Field, Spinner } from '../components/ui'

export default function SuperAdminLogin() {
  const [f, setF] = useState({ email: '', password: '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const { saLogin } = useAuth()
  const navigate = useNavigate()
  const submit = async (e) => {
    e.preventDefault()
    if (!f.email || !f.password) return setError('Please enter your email and password.')
    setBusy(true); setError('')
    try { const { data } = await api.post('/api/superadmin/login', f); saLogin(data.token); navigate('/superadmin') }
    catch (err) { setError(errMsg(err)) }
    setBusy(false)
  }
  return (
    <div className="min-h-screen grid place-items-center p-4 bg-brand">
      <div className="w-full max-w-md">
        <div className="mb-6"><Logo light /></div>
        <form onSubmit={submit} className="card space-y-4" noValidate>
          <h1 className="text-2xl flex items-center gap-2"><ShieldCheck className="text-brand" /> Super Admin</h1>
          <ErrorBox message={error} />
          <Field label="Email"><input className="input" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
          <Field label="Password"><input className="input" type="password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></Field>
          <button className="btn-primary w-full" disabled={busy}>{busy ? <Spinner /> : 'Log in'}</button>
        </form>
      </div>
    </div>
  )
}
