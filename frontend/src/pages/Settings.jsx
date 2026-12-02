import { useState, useRef } from 'react'
import { Plus, Trash2, ImagePlus, KeyRound } from 'lucide-react'
import api, { errMsg } from '../services/api'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../components/Toast'
import { PageHeader, Field, Select, Spinner, ConfirmModal, Modal, ErrorBox } from '../components/ui'
import { SchoolAvatar } from '../components/Logo'
import { TERMS } from '../utils/format'
import { useEffect } from 'react'

function Section({ title, children }) { return <div className="card space-y-4"><h2 className="text-lg">{title}</h2>{children}</div> }

export default function Settings() {
  const { school, refresh } = useAuth()
  const toast = useToast()
  const [p, setP] = useState({ name: school.name, owner_name: school.owner_name, phone: school.phone, address: school.address })
  const [ts, setTs] = useState({ current_term: school.current_term, current_session: school.current_session })
  const [mode, setMode] = useState(school.result_mode)
  const [busy, setBusy] = useState('')
  const [newSec, setNewSec] = useState('')
  const [newCls, setNewCls] = useState({})
  const [teachers, setTeachers] = useState([])
  const [tForm, setTForm] = useState({ name: '', email: '', password: '' })
  const [confirm, setConfirm] = useState(null)
  const [pwFor, setPwFor] = useState(null)
  const [pw, setPw] = useState('')
  const fileRef = useRef(null)

  const loadTeachers = () => api.get('/api/settings/teachers').then((r) => setTeachers(r.data.teachers)).catch(() => {})
  useEffect(() => { loadTeachers() }, [])

  const call = async (key, fn, okMsg) => {
    setBusy(key)
    try { const r = await fn(); await refresh(); if (okMsg) toast(okMsg); return r } catch (e) { toast(errMsg(e), 'error') }
    finally { setBusy('') }
  }
  const put = (key, body, msg) => call(key, () => api.put('/api/settings', body), msg)

  const uploadLogo = (file) => {
    if (!file) return
    if (!['image/jpeg', 'image/png'].includes(file.type) || file.size > 5 * 1024 * 1024) return toast('Logo must be a JPG or PNG up to 5MB.', 'error')
    const fd = new FormData(); fd.append('logo', file)
    call('logo', () => api.post('/api/settings/logo', fd), 'Logo updated.')
  }

  return (
    <div className="space-y-4">
      <PageHeader title="Settings" />

      <Section title="School profile">
        <div className="flex items-center gap-4">
          <SchoolAvatar school={school} size={64} />
          <button className="btn-outline btn-sm" onClick={() => fileRef.current.click()} disabled={busy === 'logo'}>{busy === 'logo' ? <Spinner /> : <><ImagePlus size={18} /> Change Logo</>}</button>
          <input ref={fileRef} type="file" accept="image/jpeg,image/png" className="hidden" onChange={(e) => { uploadLogo(e.target.files[0]); e.target.value = '' }} />
        </div>
        <Field label="School name"><input className="input" value={p.name} onChange={(e) => setP({ ...p, name: e.target.value })} /></Field>
        <Field label="Owner name"><input className="input" value={p.owner_name} onChange={(e) => setP({ ...p, owner_name: e.target.value })} /></Field>
        <Field label="Phone"><input className="input" type="tel" value={p.phone} onChange={(e) => setP({ ...p, phone: e.target.value })} /></Field>
        <Field label="Address"><input className="input" value={p.address} onChange={(e) => setP({ ...p, address: e.target.value })} /></Field>
        <button className="btn-primary w-full" disabled={busy === 'profile'} onClick={() => put('profile', p, 'School profile saved.')}>{busy === 'profile' ? <Spinner /> : 'Save Profile'}</button>
      </Section>

      <Section title="Current term and session">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Term"><Select value={ts.current_term} onChange={(v) => setTs({ ...ts, current_term: v })} options={TERMS} /></Field>
          <Field label="Session"><input className="input" value={ts.current_session} placeholder="2026/2027" onChange={(e) => setTs({ ...ts, current_session: e.target.value })} /></Field>
        </div>
        <button className="btn-primary w-full" disabled={busy === 'term'} onClick={() => put('term', ts, 'Term and session saved.')}>{busy === 'term' ? <Spinner /> : 'Save'}</button>
      </Section>

      <Section title="Result settings">
        <p className="text-sm text-gray-600">Choose how report sheets show results. You can switch any time and all sheets update automatically.</p>
        {[{ id: 'average', t: 'Mode A: Average', d: 'Shows the average score (for example 750 / 10 subjects = 75.0).' },
          { id: 'position', t: 'Mode B: Position', d: 'Shows position in class (for example 1st Position out of 45 Students). Ties share a position: 1, 1, 3, 4.' }].map((m) => (
          <button key={m.id} onClick={() => setMode(m.id)} className={`w-full text-left rounded-2xl border p-4 ${mode === m.id ? 'border-brand bg-brand-light' : 'border-gray-200'}`}>
            <p className="font-bold">{m.t}</p><p className="text-sm text-gray-600 mt-0.5">{m.d}</p>
          </button>
        ))}
        <button className="btn-primary w-full" disabled={busy === 'mode'} onClick={() => put('mode', { result_mode: mode }, 'Result mode saved.')}>{busy === 'mode' ? <Spinner /> : 'Save Result Mode'}</button>
      </Section>

      <Section title="Sections and classes">
        {school.sections.map((s) => (
          <div key={s.id} className="rounded-2xl border border-gray-200 p-3 space-y-3">
            <div className="flex items-center justify-between"><p className="font-bold">{s.name}</p>
              <button aria-label={`Delete ${s.name}`} className="h-10 w-10 grid place-items-center text-red-600" onClick={() => setConfirm({ title: `Delete ${s.name}?`, text: 'This removes the section and its classes. It only works when there are no students in it.', fn: () => api.delete(`/api/settings/sections/${s.id}`) })}><Trash2 size={18} /></button></div>
            <div className="flex flex-wrap gap-2">
              {s.classes.map((c) => (
                <span key={c.id} className="badge !text-sm !py-1.5 gap-1.5">{c.name}
                  <button aria-label={`Delete ${c.name}`} onClick={() => setConfirm({ title: `Delete ${c.name}?`, text: 'Only works when the class has no students.', fn: () => api.delete(`/api/settings/classes/${c.id}`) })}>&times;</button></span>
              ))}
            </div>
            <div className="flex gap-2">
              <input className="input" placeholder="New class name" value={newCls[s.name] || ''} onChange={(e) => setNewCls({ ...newCls, [s.name]: e.target.value })} />
              <button className="btn-outline px-4" aria-label="Add class" onClick={async () => { await call('cls', () => api.post('/api/settings/classes', { section: s.name, name: newCls[s.name] || '' })); setNewCls({ ...newCls, [s.name]: '' }) }}><Plus size={20} /></button>
            </div>
          </div>
        ))}
        <div className="flex gap-2">
          <input className="input" placeholder="New section (e.g. Nursery)" value={newSec} onChange={(e) => setNewSec(e.target.value)} />
          <button className="btn-primary px-4" aria-label="Add section" onClick={async () => { await call('sec', () => api.post('/api/settings/sections', { name: newSec }), 'Section added.'); setNewSec('') }}><Plus size={20} /></button>
        </div>
      </Section>

      <Section title="Teachers">
        <p className="text-sm text-gray-600">Teachers can use students, attendance and results. They cannot see fees or settings.</p>
        {teachers.map((t) => (
          <div key={t.id} className="flex items-center gap-2 rounded-2xl border border-gray-200 p-3">
            <div className="min-w-0 flex-1"><p className="font-bold truncate">{t.name}</p><p className="text-xs text-gray-500 truncate">{t.email}</p></div>
            <button aria-label="Change password" className="h-11 w-11 grid place-items-center rounded-full hover:bg-brand-light text-brand" onClick={() => { setPwFor(t); setPw('') }}><KeyRound size={18} /></button>
            <button aria-label={`Remove ${t.name}`} className="h-11 w-11 grid place-items-center rounded-full hover:bg-red-50 text-red-600" onClick={() => setConfirm({ title: `Remove ${t.name}?`, text: 'This teacher will no longer be able to log in.', fn: async () => { await api.delete(`/api/settings/teachers/${t.id}`); loadTeachers() } })}><Trash2 size={18} /></button>
          </div>
        ))}
        <div className="space-y-3 rounded-2xl bg-surface p-3">
          <input className="input" placeholder="Teacher name" value={tForm.name} onChange={(e) => setTForm({ ...tForm, name: e.target.value })} />
          <input className="input" type="email" placeholder="Teacher email" value={tForm.email} onChange={(e) => setTForm({ ...tForm, email: e.target.value })} />
          <input className="input" type="password" placeholder="Password (8+ characters)" value={tForm.password} onChange={(e) => setTForm({ ...tForm, password: e.target.value })} />
          <button className="btn-primary w-full" disabled={busy === 'teacher'} onClick={async () => { const r = await call('teacher', () => api.post('/api/settings/teachers', tForm), 'Teacher added.'); if (r) { setTForm({ name: '', email: '', password: '' }); loadTeachers() } }}>Add Teacher</button>
        </div>
      </Section>

      {confirm && <ConfirmModal title={confirm.title} text={confirm.text} busy={busy === 'confirm'} onClose={() => setConfirm(null)}
        onConfirm={async () => { await call('confirm', confirm.fn, 'Done.'); setConfirm(null) }} />}
      {pwFor && (
        <Modal title={`New password for ${pwFor.name}`} onClose={() => setPwFor(null)}>
          <div className="space-y-4">
            <input className="input" type="password" placeholder="At least 8 characters" value={pw} onChange={(e) => setPw(e.target.value)} />
            <button className="btn-primary w-full" onClick={async () => { const r = await call('pw', () => api.put(`/api/settings/teachers/${pwFor.id}`, { password: pw }), 'Password changed.'); if (r) setPwFor(null) }}>Save Password</button>
          </div>
        </Modal>
      )}
    </div>
  )
}
