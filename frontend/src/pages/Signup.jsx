import { useState, useRef } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ImagePlus, Plus, X } from 'lucide-react'
import api, { errMsg } from '../services/api'
import { useAuth } from '../context/AuthContext'
import Logo from '../components/Logo'
import { ErrorBox, Field, Spinner } from '../components/ui'

const DEFAULT_SECTIONS = ['Primary', 'Junior Secondary', 'Senior Secondary', 'Islamiyya']

export default function Signup() {
  const [f, setF] = useState({ school_name: '', owner_name: '', email: '', phone: '', password: '', address: '' })
  const [sections, setSections] = useState(['Primary'])
  const [custom, setCustom] = useState('')
  const [extra, setExtra] = useState([])
  const [logo, setLogo] = useState(null)
  const [errors, setErrors] = useState({})
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const ref = useRef(null)
  const { login } = useAuth()
  const navigate = useNavigate()
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const toggle = (s) => setSections(sections.includes(s) ? sections.filter((x) => x !== s) : [...sections, s])
  const addCustom = () => {
    const n = custom.trim()
    if (n.length < 2 || [...DEFAULT_SECTIONS, ...extra].some((x) => x.toLowerCase() === n.toLowerCase())) return setCustom('')
    setExtra([...extra, n]); setSections([...sections, n]); setCustom('')
  }
  const pickLogo = (file) => {
    if (!file) return
    if (!['image/jpeg', 'image/png'].includes(file.type)) return setErrors({ ...errors, logo: 'Logo must be a JPG or PNG picture.' })
    if (file.size > 5 * 1024 * 1024) return setErrors({ ...errors, logo: 'Logo must be 5MB or smaller.' })
    setLogo(file); setErrors({ ...errors, logo: '' })
  }

  const validate = () => {
    const e = {}
    if (f.school_name.trim().length < 2) e.school_name = 'Enter the school name.'
    if (f.owner_name.trim().length < 2) e.owner_name = 'Enter the owner\u2019s name.'
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.email)) e.email = 'Enter a valid email.'
    if (f.phone.replace(/\D/g, '').length < 7) e.phone = 'Enter a valid phone number.'
    if (f.address.trim().length < 3) e.address = 'Enter the school address.'
    if (f.password.length < 8) e.password = 'Password must be at least 8 characters.'
    if (!logo) e.logo = 'Please upload your school logo.'
    if (!sections.length) e.sections = 'Choose at least one section.'
    setErrors(e)
    return !Object.keys(e).length
  }

  const submit = async (ev) => {
    ev.preventDefault()
    if (!validate()) return
    setBusy(true); setError('')
    const fd = new FormData()
    Object.entries(f).forEach(([k, v]) => fd.append(k, v.trim ? (k === 'password' ? v : v.trim()) : v))
    fd.append('sections', JSON.stringify(sections))
    fd.append('logo', logo)
    try {
      const { data } = await api.post('/api/auth/signup', fd)
      login(data.token, data.school, data.user)
      navigate('/dashboard')
    } catch (err) { setError(errMsg(err)) }
    setBusy(false)
  }

  return (
    <div className="min-h-screen p-4 flex justify-center">
      <div className="w-full max-w-xl py-4">
        <div className="mb-5"><Logo /></div>
        <form onSubmit={submit} className="card space-y-4" noValidate>
          <div><h1 className="text-2xl">Create Your School</h1><p className="text-gray-500 text-sm">14 days free. No card needed.</p></div>
          <ErrorBox message={error} />
          <Field label="School Name" error={errors.school_name}><input className="input" value={f.school_name} onChange={set('school_name')} /></Field>
          <Field label="Owner Name" error={errors.owner_name}><input className="input" value={f.owner_name} onChange={set('owner_name')} /></Field>
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Email" error={errors.email}><input className="input" type="email" autoComplete="email" value={f.email} onChange={set('email')} /></Field>
            <Field label="Phone" error={errors.phone}><input className="input" type="tel" inputMode="tel" value={f.phone} onChange={set('phone')} /></Field>
          </div>
          <Field label="Address" error={errors.address}><input className="input" value={f.address} onChange={set('address')} /></Field>
          <Field label="Password" error={errors.password} hint="At least 8 characters"><input className="input" type="password" autoComplete="new-password" value={f.password} onChange={set('password')} /></Field>

          <Field label="School Logo (required)" error={errors.logo}>
            <button type="button" onClick={() => ref.current.click()} className="w-full min-h-[96px] rounded-2xl border-2 border-dashed border-brand/40 bg-brand-light/50 flex items-center justify-center gap-3 text-brand font-semibold">
              {logo ? <><img src={URL.createObjectURL(logo)} alt="Logo preview" className="h-16 w-16 rounded-full object-cover" /> Change logo</> : <><ImagePlus /> Tap to add your logo</>}
            </button>
            <input ref={ref} type="file" accept="image/jpeg,image/png" className="hidden" onChange={(e) => pickLogo(e.target.files[0])} />
          </Field>

          <Field label="Sections in your school" error={errors.sections}>
            <div className="flex flex-wrap gap-2">
              {[...DEFAULT_SECTIONS, ...extra].map((s) => (
                <button type="button" key={s} onClick={() => toggle(s)}
                  className={`min-h-[44px] px-4 rounded-full text-sm font-semibold border ${sections.includes(s) ? 'bg-brand text-white border-brand' : 'bg-white text-gray-700 border-gray-200'}`}>{s}</button>
              ))}
            </div>
            <div className="flex gap-2 mt-3">
              <input className="input" placeholder="Add your own section (e.g. Nursery)" value={custom} onChange={(e) => setCustom(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addCustom())} />
              <button type="button" className="btn-outline px-4" onClick={addCustom} aria-label="Add section"><Plus size={20} /></button>
            </div>
          </Field>

          <button className="btn-primary w-full" disabled={busy}>{busy ? <><Spinner /> Creating...</> : 'Create Your School - Free'}</button>
          <p className="text-center text-sm text-gray-600">Already registered? <Link to="/login" className="font-semibold text-brand">Log in</Link></p>
        </form>
      </div>
    </div>
  )
}
