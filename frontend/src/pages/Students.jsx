import { useEffect, useState, useCallback } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Plus, Search, Pencil, Trash2, Camera, Users } from 'lucide-react'
import api, { errMsg } from '../services/api'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../components/Toast'
import { Skeleton, EmptyState, PageHeader, Modal, Field, ErrorBox, Select, SectionClassPicker, ConfirmModal, Spinner } from '../components/ui'
import { initials } from '../utils/format'

function StudentForm({ student, sections, onClose, onSaved }) {
  const [f, setF] = useState({ name: student?.name || '', gender: student?.gender || '', parent_phone: student?.parent_phone || '' })
  const [enr, setEnr] = useState(student?.enrollments?.length ? student.enrollments : [{ section: '', class_name: '' }])
  const [photo, setPhoto] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const save = async (e) => {
    e.preventDefault()
    if (f.name.trim().length < 2) return setError('Please enter the student\u2019s name.')
    if (enr.some((x) => !x.section || !x.class_name)) return setError('Please choose a section and class.')
    setBusy(true); setError('')
    try {
      const body = { ...f, enrollments: enr }
      const { data } = student ? await api.put(`/api/students/${student.id}`, body) : await api.post('/api/students', body)
      if (photo) { const fd = new FormData(); fd.append('photo', photo); await api.post(`/api/students/${data.student.id}/photo`, fd) }
      onSaved(student ? 'Student updated.' : 'Student added.')
    } catch (err) { setError(errMsg(err)) }
    setBusy(false)
  }

  return (
    <Modal title={student ? 'Edit Student' : 'Add Student'} onClose={onClose}>
      <form onSubmit={save} className="space-y-4" noValidate>
        <ErrorBox message={error} />
        <Field label="Full name"><input className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Gender"><Select value={f.gender} onChange={(v) => setF({ ...f, gender: v })} placeholder="Not set" options={['Male', 'Female']} /></Field>
          <Field label="Parent phone"><input className="input" type="tel" inputMode="tel" value={f.parent_phone} onChange={(e) => setF({ ...f, parent_phone: e.target.value })} /></Field>
        </div>
        {enr.map((x, i) => (
          <Field key={i} label={i === 0 ? 'Section and class' : 'Second section and class'}>
            <div className="flex gap-2 items-start">
              <div className="flex-1"><SectionClassPicker sections={sections.filter((s) => !enr.some((o, j) => j !== i && o.section === s.name))} section={x.section} className={x.class_name}
                onChange={(s, c) => setEnr(enr.map((o, j) => (j === i ? { section: s, class_name: c } : o)))} /></div>
              {i === 1 && <button type="button" aria-label="Remove second section" className="btn-ghost px-3" onClick={() => setEnr([enr[0]])}><Trash2 size={18} /></button>}
            </div>
          </Field>
        ))}
        {enr.length < 2 && sections.length > 1 && <button type="button" className="btn-ghost btn-sm" onClick={() => setEnr([...enr, { section: '', class_name: '' }])}><Plus size={18} /> Also enrol in a second section</button>}
        <Field label="Photo (optional)"><input type="file" accept="image/jpeg,image/png" className="input py-3" onChange={(e) => setPhoto(e.target.files[0] || null)} /></Field>
        <button className="btn-primary w-full" disabled={busy}>{busy ? <Spinner /> : 'Save Student'}</button>
      </form>
    </Modal>
  )
}

export default function Students() {
  const { school } = useAuth()
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const [list, setList] = useState(null)
  const [q, setQ] = useState('')
  const [flt, setFlt] = useState({ section: '', class_name: '' })
  const [form, setForm] = useState(params.get('add') ? {} : null)
  const [del, setDel] = useState(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(() => {
    api.get('/api/students', { params: { ...flt, q } }).then((r) => setList(r.data.students)).catch((e) => toast(errMsg(e), 'error'))
  }, [flt, q])
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t) }, [load])
  useEffect(() => { if (params.get('add')) setParams({}, { replace: true }) }, [])

  const remove = async () => {
    setBusy(true)
    try { await api.delete(`/api/students/${del.id}`); toast('Student deleted.'); setDel(null); load() } catch (e) { toast(errMsg(e), 'error') }
    setBusy(false)
  }

  return (
    <div>
      <PageHeader title="Students" subtitle={list ? `${list.length} student${list.length === 1 ? '' : 's'}` : ''}
        action={<button className="btn-primary btn-sm" onClick={() => setForm({})}><Plus size={18} /> Add</button>} />
      <div className="space-y-3 mb-4">
        <div className="relative"><Search className="absolute left-4 top-3.5 text-gray-400" size={20} /><input className="input pl-12" placeholder="Search by name" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <SectionClassPicker all sections={school.sections} section={flt.section} className={flt.class_name} onChange={(section, class_name) => setFlt({ section, class_name })} />
        <Link to="/students/import" className="btn-outline w-full"><Camera size={20} /> Import From Photo</Link>
      </div>

      {!list ? <Skeleton rows={5} /> : list.length === 0 ? (
        <EmptyState icon={Users} title="No students yet" text="Add a student, or snap your register to import the whole class." action={<button className="btn-primary" onClick={() => setForm({})}>Add Student</button>} />
      ) : (
        <div className="space-y-2">
          {list.map((s) => (
            <div key={s.id} className="card flex items-center gap-3 !py-3">
              {s.photo_url ? <img src={s.photo_url} alt="" className="h-12 w-12 rounded-full object-cover" /> :
                <div className="h-12 w-12 rounded-full bg-brand-light text-brand grid place-items-center font-bold">{initials(s.name)}</div>}
              <div className="min-w-0 flex-1">
                <p className="font-bold truncate">{s.name}</p>
                <div className="flex flex-wrap gap-1.5 mt-1">{s.enrollments.map((e) => <span key={e.section} className="badge">{e.section} &middot; {e.class_name}</span>)}</div>
                {s.parent_phone && <p className="text-xs text-gray-500 mt-1">{s.parent_phone}</p>}
              </div>
              <button aria-label={`Edit ${s.name}`} className="h-11 w-11 grid place-items-center rounded-full hover:bg-brand-light text-brand" onClick={() => setForm(s)}><Pencil size={18} /></button>
              <button aria-label={`Delete ${s.name}`} className="h-11 w-11 grid place-items-center rounded-full hover:bg-red-50 text-red-600" onClick={() => setDel(s)}><Trash2 size={18} /></button>
            </div>
          ))}
        </div>
      )}
      {form && <StudentForm student={form.id ? form : null} sections={school.sections} onClose={() => setForm(null)} onSaved={(m) => { toast(m); setForm(null); load() }} />}
      {del && <ConfirmModal title="Delete student?" text={`${del.name} and all their fees, attendance and results will be removed. This cannot be undone.`} busy={busy} onClose={() => setDel(null)} onConfirm={remove} />}
    </div>
  )
}
