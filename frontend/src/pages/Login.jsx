import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import api, { errMsg } from '../services/api'
import { useAuth } from '../context/AuthContext'
import Logo from '../components/Logo'
import { ErrorBox, Field, Spinner } from '../components/ui'

export default function Login() {
  const [f, setF] = useState({ email: '', password: '' })
  const [error, setError] = useState(new URLSearchParams(window.location.search).get('suspended') ? 'This school account is suspended. Please contact PaperGo support.' : '')
  const [busy, setBusy] = useState(false)
  const { login } = useAuth()
  const navigate = useNavigate()

  const submit = async (e) => {
    e.preventDefault()
    if (!f.email.trim() || !f.password) return setError('Please enter your email and password.')
    setBusy(true); setError('')
    try {
      const { data } = await api.post('/api/auth/login', f)
      login(data.token, data.school, data.user)
      navigate(data.school.access_state === 'expired' && data.user.role === 'admin' ? '/billing' : '/dashboard')
    } catch (err) { setError(errMsg(err)) }
    setBusy(false)
  }

  return (
    <div className="min-h-screen grid place-items-center p-4">
      <div className="w-full max-w-md">
        <div className="mb-6"><Logo /></div>
        <form onSubmit={submit} className="card space-y-4" noValidate>
          <h1 className="text-2xl">Welcome back</h1>
          <ErrorBox message={error} />
          <Field label="Email"><input className="input" type="email" autoComplete="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
          <Field label="Password"><input className="input" type="password" autoComplete="current-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></Field>
          <button className="btn-primary w-full" disabled={busy}>{busy ? <Spinner /> : 'Log in'}</button>
          <p className="text-center text-sm text-gray-600">New school? <Link to="/signup" className="font-semibold text-brand">Create Your School - Free</Link></p>
        </form>
      </div>
    </div>
  )
}
