import { Fragment, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Sparkles, Plus, Trash2, X, CheckCircle2, ArrowLeft } from 'lucide-react'
import api, { errMsg } from '../services/api'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../components/Toast'
import ImagePicker from '../components/ImagePicker'
import { PageHeader, Tabs, SectionClassPicker, Select, ErrorBox, Spinner, Skeleton } from '../components/ui'
import { TERMS, gradeFor } from '../utils/format'
import { SheetList } from './Results'

const num = (v) => (v === '' || v == null ? 0 : Number(v) || 0)
let keySeq = 0

function toGrid(apiRows) {
  const subjects = []
  const rows = apiRows.map((r) => {
    const scores = {}
    ;(r.subjects || []).forEach((s) => {
      if (!subjects.includes(s.subject)) subjects.push(s.subject)
      const test = num(s.test), exam = num(s.exam), total = num(s.total)
      scores[s.subject] = test + exam === 0 && total > 0 ? { test: '', exam: String(total) } : { test: String(test), exam: String(exam) }
    })
    return { key: ++keySeq, student_id: r.student_id || '', name: r.name, scores }
  })
  return { subjects, rows }
}

function Grid({ subjects, setSubjects, rows, setRows, roster, fixedNames }) {
  const [newSub, setNewSub] = useState('')
  const setCell = (ri, sub, k, v) => setRows(rows.map((r, i) => (i === ri ? { ...r, scores: { ...r.scores, [sub]: { test: '', exam: '', ...r.scores[sub], [k]: v } } } : r)))
  const addSub = () => { const n = newSub.trim(); if (n && !subjects.includes(n)) setSubjects([...subjects, n]); setNewSub('') }
  const total = (r, s) => num(r.scores[s]?.test) + num(r.scores[s]?.exam)
  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        <input className="input" placeholder="Add a subject (e.g. English)" value={newSub} onChange={(e) => setNewSub(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addSub())} />
        <button className="btn-outline px-4" onClick={addSub} aria-label="Add subject"><Plus size={20} /></button>
      </div>
      <div className="overflow-x-auto rounded-2xl border border-gray-200 bg-white">
        <table className="text-sm min-w-full">
          <thead>
            <tr className="bg-brand text-white">
              <th className="sticky left-0 bg-brand text-left px-3 py-2 min-w-[170px]">Student</th>
              {subjects.map((s) => (
                <th key={s} colSpan={3} className="px-2 py-2 border-l border-white/20 whitespace-nowrap">
                  {s} <button aria-label={`Remove ${s}`} onClick={() => setSubjects(subjects.filter((x) => x !== s))} className="ml-1 opacity-70"><X size={14} className="inline" /></button>
                </th>
              ))}
              <th className="px-2" />
            </tr>
            <tr className="bg-brand-light text-brand text-xs">
              <th className="sticky left-0 bg-brand-light" />
              {subjects.map((s) => ['Test', 'Exam', 'Total'].map((h) => <th key={s + h} className="px-1 py-1 font-semibold">{h}</th>))}
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map((r, ri) => (
              <tr key={r.key} className="border-t border-gray-100">
                <td className="sticky left-0 bg-white px-2 py-1.5">
                  {fixedNames ? <span className="font-semibold px-1">{r.name}</span> : (
                    <div className="space-y-1">
                      <input className="input !min-h-[40px] !py-1 !text-sm" aria-label="Name" value={r.name} onChange={(e) => setRows(rows.map((x, i) => (i === ri ? { ...x, name: e.target.value } : x)))} />
                      <select className="input !min-h-[40px] !py-1 !text-xs" aria-label="Match student" value={r.student_id} onChange={(e) => setRows(rows.map((x, i) => (i === ri ? { ...x, student_id: e.target.value ? Number(e.target.value) : '' } : x)))}>
                        <option value="">New student</option>
                        {roster.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                      </select>
                    </div>
                  )}
                </td>
                {subjects.map((s) => (
                  <Fragment key={s}>
                    {['test', 'exam'].map((k) => (
                      <td key={s + k} className="px-0.5 py-1"><input type="number" inputMode="decimal" min="0" max="100" aria-label={`${r.name} ${s} ${k}`} className="w-16 min-h-[44px] rounded-xl border border-gray-200 text-center" value={r.scores[s]?.[k] ?? ''} onChange={(e) => setCell(ri, s, k, e.target.value)} /></td>
                    ))}
                    <td key={s + 't'} className={`px-1 text-center font-bold ${total(r, s) > 100 ? 'text-red-600' : 'text-brand'}`}>{total(r, s) || ''}<span className="block text-[10px] font-semibold text-gray-400">{total(r, s) ? gradeFor(total(r, s)) : ''}</span></td>
                  </Fragment>
                ))}
                <td className="px-1">{!fixedNames && <button aria-label="Delete row" className="h-10 w-10 grid place-items-center text-red-600" onClick={() => setRows(rows.filter((_, i) => i !== ri))}><Trash2 size={18} /></button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!fixedNames && <button className="btn-outline w-full" onClick={() => setRows([...rows, { key: ++keySeq, student_id: '', name: '', scores: {} }])}><Plus size={18} /> Add Student Row</button>}
    </div>
  )
}

export default function ImportResults() {
  const { school } = useAuth()
  const toast = useToast()
  const [params] = useSearchParams()
  const [mode, setMode] = useState(params.get('mode') === 'manual' ? 'manual' : 'photo')
  const [ctx, setCtx] = useState({ section: school.sections[0]?.name || '', class_name: '', term: school.current_term, session: school.current_session })
  const [files, setFiles] = useState([])
  const [subjects, setSubjects] = useState([])
  const [rows, setRows] = useState(null)
  const [roster, setRoster] = useState([])
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [done, setDone] = useState(null)

  // roster for matching names / manual entry
  useEffect(() => {
    setRows(null); setSubjects([])
    if (!ctx.section || !ctx.class_name) return setRoster([])
    api.get('/api/students', { params: { section: ctx.section, class_name: ctx.class_name } }).then((r) => setRoster(r.data.students)).catch(() => {})
  }, [ctx.section, ctx.class_name, mode])

  const loadManual = async () => {
    if (!ctx.section || !ctx.class_name) return setError('Please choose a section and class first.')
    setBusy('load'); setError('')
    try {
      const { data } = await api.get('/api/results', { params: ctx })
      const g = toGrid(data.rows)
      setSubjects(g.subjects.length ? g.subjects : ['English', 'Mathematics']); setRows(g.rows.map((r, i) => ({ ...r, student_id: data.rows[i].student_id })))
    } catch (e) { setError(errMsg(e)) }
    setBusy('')
  }

  const scan = async () => {
    if (!ctx.section || !ctx.class_name) return setError('Please choose a section and class first.')
    if (!files.length) return setError('Please add at least one picture.')
    setBusy('scan'); setError('')
    const fd = new FormData()
    fd.append('section', ctx.section); fd.append('class_name', ctx.class_name)
    files.forEach((f) => fd.append('images', f))
    try {
      const { data } = await api.post('/api/import/results/scan', fd)
      if (!data.rows.length) return setError('We could not find any scores in the pictures. Try clearer photos.')
      const g = toGrid(data.rows); setSubjects(g.subjects); setRows(g.rows)
    } catch (e) { setError(errMsg(e)) }
    setBusy('')
  }

  const confirm = async () => {
    setError('')
    for (const r of rows) for (const s of subjects) if (num(r.scores[s]?.test) + num(r.scores[s]?.exam) > 100) return setError(`${r.name || 'A student'} - ${s}: total cannot be more than 100.`)
    const payload = { ...ctx, rows: rows.filter((r) => r.name.trim()).map((r) => ({
      student_id: r.student_id || null, name: r.name,
      subjects: subjects.filter((s) => r.scores[s] && (r.scores[s].test !== '' || r.scores[s].exam !== '')).map((s) => ({ subject: s, test: num(r.scores[s].test), exam: num(r.scores[s].exam) })) })) }
    setBusy('save')
    try {
      const { data } = await api.post(mode === 'photo' ? '/api/import/results/confirm' : '/api/results/manual', payload)
      const sheets = await api.get('/api/results/report-sheets', { params: ctx })
      setDone({ ...data, sheets: sheets.data.sheets, mode: sheets.data.mode }); toast(data.message)
    } catch (e) { setError(errMsg(e)) }
    setBusy('')
  }

  if (done) return (
    <div className="space-y-4">
      <div className="card text-center py-8">
        <CheckCircle2 size={56} className="mx-auto text-brand" />
        <h2 className="text-2xl mt-3">{done.message}</h2>
        <p className="text-gray-500">{done.section} - {done.class_name}, {done.term}</p>
      </div>
      <SheetList sheets={done.sheets} mode={done.mode} params={ctx} />
      <button className="btn-ghost w-full" onClick={() => { setDone(null); setRows(null); setFiles([]) }}>Add more results</button>
    </div>
  )

  return (
    <div>
      <PageHeader title="Results" subtitle="Import from photos or type the scores." />
      <div className="mb-4"><Tabs value={mode} onChange={(m) => { setMode(m); setRows(null); setError('') }} tabs={[{ id: 'photo', label: 'Import From Photo' }, { id: 'manual', label: 'Enter Manually' }]} /></div>
      <ErrorBox message={error} />
      <div className="card space-y-3 mt-3">
        <SectionClassPicker sections={school.sections} section={ctx.section} className={ctx.class_name} onChange={(section, class_name) => setCtx({ ...ctx, section, class_name })} />
        <div className="grid grid-cols-2 gap-3">
          <Select value={ctx.term} onChange={(v) => setCtx({ ...ctx, term: v })} options={TERMS} />
          <input className="input" aria-label="Session" value={ctx.session} onChange={(e) => setCtx({ ...ctx, session: e.target.value })} />
        </div>
        {!rows && mode === 'photo' && <>
          <ImagePicker files={files} setFiles={setFiles} />
          <button className="btn-gold w-full" onClick={scan} disabled={busy === 'scan'}>{busy === 'scan' ? <><Spinner /> Reading your pictures...</> : <><Sparkles size={20} /> Scan With AI</>}</button>
          <p className="text-xs text-gray-500 text-center">Up to 10 pictures, for example 5 sheets of 20 students. Photos are not saved.</p>
        </>}
        {!rows && mode === 'manual' && <button className="btn-primary w-full" onClick={loadManual} disabled={busy === 'load'}>{busy === 'load' ? <Spinner /> : 'Open Score Sheet'}</button>}
      </div>
      {rows && (
        <div className="mt-4 space-y-3">
          {mode === 'photo' && <p className="text-sm text-gray-600">Check the scores below. Fix mistakes, link each row to the right student, or remove wrong rows.</p>}
          <Grid subjects={subjects} setSubjects={setSubjects} rows={rows} setRows={setRows} roster={roster} fixedNames={mode === 'manual'} />
          <div className="grid grid-cols-3 gap-3 sticky bottom-20 md:bottom-4">
            <button className="btn-outline" onClick={() => setRows(null)} aria-label="Back"><ArrowLeft size={18} /></button>
            <button className="btn-primary col-span-2" onClick={confirm} disabled={busy === 'save'}>{busy === 'save' ? <Spinner /> : 'Confirm & Generate Report Sheets'}</button>
          </div>
        </div>
      )}
    </div>
  )
}
