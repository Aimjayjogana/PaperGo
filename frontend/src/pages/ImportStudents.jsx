import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Sparkles, Trash2, Plus, CheckCircle2, ArrowLeft } from 'lucide-react'
import api, { errMsg } from '../services/api'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../components/Toast'
import ImagePicker from '../components/ImagePicker'
import { PageHeader, SectionClassPicker, ErrorBox, Spinner, Select } from '../components/ui'

export default function ImportStudents() {
  const { school } = useAuth()
  const toast = useToast()
  const [sc, setSc] = useState({ section: school.sections[0]?.name || '', class_name: '' })
  const [files, setFiles] = useState([])
  const [rows, setRows] = useState(null)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [done, setDone] = useState(null)

  const scan = async () => {
    if (!sc.section || !sc.class_name) return setError('Please choose a section and class first.')
    if (!files.length) return setError('Please add at least one picture.')
    setBusy('scan'); setError('')
    const fd = new FormData()
    fd.append('section', sc.section); fd.append('class_name', sc.class_name)
    files.forEach((f) => fd.append('images', f))
    try {
      const { data } = await api.post('/api/import/students/scan', fd)
      if (!data.students.length) setError('We could not find any students in the pictures. Try clearer photos.')
      else setRows(data.students)
    } catch (e) { setError(errMsg(e)) }
    setBusy('')
  }

  const confirm = async () => {
    const valid = rows.filter((r) => r.name.trim())
    if (!valid.length) return setError('There are no students to import.')
    setBusy('save'); setError('')
    try {
      const { data } = await api.post('/api/import/students/confirm', { ...sc, students: valid })
      setDone(data); toast(data.message)
    } catch (e) { setError(errMsg(e)) }
    setBusy('')
  }
  const edit = (i, k, v) => setRows(rows.map((r, j) => (j === i ? { ...r, [k]: v } : r)))

  if (done) return (
    <div className="card text-center py-10">
      <CheckCircle2 size={56} className="mx-auto text-brand" />
      <h2 className="text-2xl mt-3">{done.message}</h2>
      {done.skipped > 0 && <p className="text-gray-500 mt-1">{done.skipped} skipped (already in this class or empty).</p>}
      <div className="grid grid-cols-2 gap-3 mt-6 max-w-sm mx-auto">
        <Link to="/students" className="btn-primary">View Students</Link>
        <button className="btn-outline" onClick={() => { setDone(null); setRows(null); setFiles([]) }}>Import More</button>
      </div>
    </div>
  )

  return (
    <div>
      <PageHeader title="Import Students" subtitle="Take a photo of your register and let AI read it." />
      <ErrorBox message={error} />
      {!rows ? (
        <div className="card space-y-5 mt-3">
          <div><p className="label">1. Choose section and class</p><SectionClassPicker sections={school.sections} section={sc.section} className={sc.class_name} onChange={(section, class_name) => setSc({ section, class_name })} /></div>
          <div><p className="label">2. Add pictures (up to 10)</p><ImagePicker files={files} setFiles={setFiles} /></div>
          <button className="btn-gold w-full" onClick={scan} disabled={busy === 'scan'}>{busy === 'scan' ? <><Spinner /> Reading your pictures...</> : <><Sparkles size={20} /> Scan With AI</>}</button>
          <p className="text-xs text-gray-500 text-center">Photos are only read to find names. They are not saved.</p>
        </div>
      ) : (
        <div className="space-y-3 mt-3">
          <p className="text-sm text-gray-600">Check the list. Fix any mistakes, remove wrong rows, or add missing students. <b>{rows.length}</b> found for {sc.section} - {sc.class_name}.</p>
          <div className="space-y-2">
            {rows.map((r, i) => (
              <div key={i} className="card !p-3 space-y-2">
                <div className="flex gap-2">
                  <input className="input" aria-label="Name" placeholder="Student name" value={r.name} onChange={(e) => edit(i, 'name', e.target.value)} />
                  <button aria-label="Delete row" className="h-12 w-12 shrink-0 grid place-items-center rounded-2xl bg-red-50 text-red-600" onClick={() => setRows(rows.filter((_, j) => j !== i))}><Trash2 size={18} /></button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <Select value={r.gender} onChange={(v) => edit(i, 'gender', v)} placeholder="Gender" options={['Male', 'Female']} />
                  <input className="input" aria-label="Parent phone" type="tel" inputMode="tel" placeholder="Parent phone" value={r.parent_phone} onChange={(e) => edit(i, 'parent_phone', e.target.value)} />
                </div>
              </div>
            ))}
          </div>
          <button className="btn-outline w-full" onClick={() => setRows([...rows, { name: '', gender: '', parent_phone: '' }])}><Plus size={18} /> Add Row</button>
          <div className="grid grid-cols-3 gap-3 sticky bottom-20 md:bottom-4">
            <button className="btn-outline" onClick={() => setRows(null)}><ArrowLeft size={18} /></button>
            <button className="btn-primary col-span-2" onClick={confirm} disabled={busy === 'save'}>{busy === 'save' ? <Spinner /> : 'Confirm & Import All'}</button>
          </div>
        </div>
      )}
    </div>
  )
}
