import { useEffect, useState, useCallback } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Plus, Receipt, MessageCircle, Search, Wallet, Save } from 'lucide-react'
import api, { errMsg } from '../services/api'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../components/Toast'
import { PageHeader, Tabs, Skeleton, EmptyState, Modal, Field, ErrorBox, Select, SectionClassPicker, Spinner } from '../components/ui'
import { naira, TERMS, today, fmtDate, whatsappLink } from '../utils/format'
import { downloadPdf, printPdf } from '../utils/pdf'

function RecordFee({ onClose, onSaved }) {
  const { school } = useAuth()
  const [q, setQ] = useState('')
  const [results, setResults] = useState([])
  const [student, setStudent] = useState(null)
  const [f, setF] = useState({ section: '', amount: '', term: school.current_term, session: school.current_session, method: 'Cash', paid_on: today() })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [receipt, setReceipt] = useState(null)

  useEffect(() => {
    if (q.trim().length < 2 || student) return setResults([])
    const t = setTimeout(() => api.get('/api/students', { params: { q } }).then((r) => setResults(r.data.students.slice(0, 6))), 250)
    return () => clearTimeout(t)
  }, [q, student])

  const pick = (s) => { setStudent(s); setQ(s.name); setF((x) => ({ ...x, section: s.enrollments.length === 1 ? s.enrollments[0].section : '' })) }

  const save = async (e) => {
    e.preventDefault()
    if (!student) return setError('Please search and choose a student.')
    if (!f.section) return setError('Please choose which section this payment is for.')
    if (!(Number(f.amount) > 0)) return setError('Please enter the amount paid.')
    setBusy(true); setError('')
    try {
      const { data } = await api.post('/api/fees', { ...f, student_id: student.id, amount: Number(f.amount) })
      setReceipt(data.fee); onSaved()
    } catch (err) { setError(errMsg(err)) }
    setBusy(false)
  }

  if (receipt) return (
    <Modal title="Payment recorded" onClose={onClose}>
      <div className="text-center">
        <p className="text-gray-500">Receipt {receipt.receipt_no}</p>
        <p className="text-3xl font-extrabold text-brand my-2">{naira(receipt.amount)}</p>
        <p className="font-semibold">{receipt.student_name}</p>
        <div className="grid grid-cols-2 gap-3 mt-5">
          <button className="btn-outline" onClick={() => downloadPdf(`/api/fees/receipt/${receipt.id}`, {}, `${receipt.receipt_no}.pdf`).catch(() => {})}>Download</button>
          <button className="btn-primary" onClick={() => printPdf(`/api/fees/receipt/${receipt.id}`).catch(() => {})}>Print Receipt</button>
        </div>
        <button className="btn-ghost w-full mt-2" onClick={onClose}>Done</button>
      </div>
    </Modal>
  )

  return (
    <Modal title="Record Fee" onClose={onClose}>
      <form onSubmit={save} className="space-y-4" noValidate>
        <ErrorBox message={error} />
        <Field label="Student">
          <div className="relative"><Search className="absolute left-4 top-3.5 text-gray-400" size={20} />
            <input className="input pl-12" placeholder="Type the student's name" value={q} onChange={(e) => { setQ(e.target.value); setStudent(null) }} /></div>
          {results.length > 0 && (
            <div className="mt-2 rounded-2xl border border-gray-200 divide-y overflow-hidden">
              {results.map((s) => <button type="button" key={s.id} onClick={() => pick(s)} className="w-full text-left px-4 min-h-[48px] hover:bg-brand-light">
                <span className="font-semibold">{s.name}</span> <span className="text-xs text-gray-500">{s.enrollments.map((e) => e.class_name).join(' + ')}</span></button>)}
            </div>
          )}
        </Field>
        {student && student.enrollments.length > 1 && (
          <Field label="Which section is this payment for?">
            <Select value={f.section} onChange={(v) => setF({ ...f, section: v })} placeholder="Choose section" options={student.enrollments.map((e) => ({ value: e.section, label: `${e.section} - ${e.class_name}` }))} />
          </Field>
        )}
        <Field label="Amount paid (Naira)"><input className="input" type="number" inputMode="numeric" min="1" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Term"><Select value={f.term} onChange={(v) => setF({ ...f, term: v })} options={TERMS} /></Field>
          <Field label="Session"><input className="input" value={f.session} onChange={(e) => setF({ ...f, session: e.target.value })} /></Field>
        </div>
        <Field label="Paid by">
          <div className="grid grid-cols-2 gap-3">
            {['Cash', 'Transfer'].map((m) => <button type="button" key={m} onClick={() => setF({ ...f, method: m })} className={`min-h-[48px] rounded-2xl font-semibold border ${f.method === m ? 'bg-brand text-white border-brand' : 'bg-white border-gray-200'}`}>{m}</button>)}
          </div>
        </Field>
        <button className="btn-primary w-full" disabled={busy}>{busy ? <Spinner /> : 'Save Payment'}</button>
      </form>
    </Modal>
  )
}

function Payments({ refreshKey }) {
  const { school } = useAuth()
  const toast = useToast()
  const [flt, setFlt] = useState({ section: '', class_name: '', term: school.current_term, date_from: '', date_to: '' })
  const [data, setData] = useState(null)
  useEffect(() => {
    setData(null)
    api.get('/api/fees', { params: { ...flt, session: school.current_session } }).then((r) => setData(r.data)).catch((e) => toast(errMsg(e), 'error'))
  }, [flt, refreshKey])
  return (
    <div className="space-y-3">
      <SectionClassPicker all sections={school.sections} section={flt.section} className={flt.class_name} onChange={(section, class_name) => setFlt({ ...flt, section, class_name })} />
      <Select value={flt.term} onChange={(v) => setFlt({ ...flt, term: v })} placeholder="All terms" options={TERMS} />
      <div className="grid grid-cols-2 gap-3">
        <input type="date" aria-label="From date" className="input" value={flt.date_from} onChange={(e) => setFlt({ ...flt, date_from: e.target.value })} />
        <input type="date" aria-label="To date" className="input" value={flt.date_to} onChange={(e) => setFlt({ ...flt, date_to: e.target.value })} />
      </div>
      {!data ? <Skeleton rows={4} /> : data.fees.length === 0 ? <EmptyState icon={Wallet} title="No payments found" text="Payments you record will show here." /> : (
        <>
          <p className="text-sm text-gray-600">{data.fees.length} payments, total <b>{naira(data.total)}</b></p>
          {data.fees.map((f) => (
            <div key={f.id} className="card flex items-center gap-3 !py-3">
              <div className="min-w-0 flex-1">
                <p className="font-bold truncate">{f.student_name}</p>
                <p className="text-xs text-gray-500">{f.section} - {f.class_name} &middot; {f.term} &middot; {f.method}</p>
                <p className="text-xs text-gray-400">{f.receipt_no} &middot; {fmtDate(f.paid_on)}</p>
              </div>
              <p className="font-extrabold text-brand">{naira(f.amount)}</p>
              <button aria-label="Download receipt" className="h-11 w-11 grid place-items-center rounded-full bg-brand-light text-brand" onClick={() => printPdf(`/api/fees/receipt/${f.id}`).catch((e) => toast(errMsg(e), 'error'))}><Receipt size={18} /></button>
            </div>
          ))}
        </>
      )}
    </div>
  )
}

function Owing() {
  const { school } = useAuth()
  const toast = useToast()
  const [flt, setFlt] = useState({ section: '', class_name: '', term: school.current_term, session: school.current_session })
  const [data, setData] = useState(null)
  useEffect(() => { setData(null); api.get('/api/fees/owing', { params: flt }).then((r) => setData(r.data)).catch((e) => toast(errMsg(e), 'error')) }, [flt])
  const msg = (r) => `Assalamu alaikum. This is a reminder from ${school.name}. ${r.name} (${r.class_name}) still owes ${naira(r.balance)} for ${flt.term}, ${flt.session}. Please pay as soon as you can. Thank you.`
  return (
    <div className="space-y-3">
      <SectionClassPicker all sections={school.sections} section={flt.section} className={flt.class_name} onChange={(section, class_name) => setFlt({ ...flt, section, class_name })} />
      <Select value={flt.term} onChange={(v) => setFlt({ ...flt, term: v })} options={TERMS} />
      {!data ? <Skeleton rows={4} /> : data.owing.length === 0 ? <EmptyState icon={Wallet} title="Nobody owes" text="Everyone has paid, or fee amounts are not set yet." /> : (
        <>
          <p className="text-sm text-gray-600">{data.owing.length} owing, total <b className="text-red-600">{naira(data.total)}</b></p>
          {data.owing.map((r) => (
            <div key={`${r.student_id}-${r.section}`} className="card flex items-center gap-3 !py-3">
              <div className="min-w-0 flex-1">
                <p className="font-bold truncate">{r.name}</p>
                <p className="text-xs text-gray-500">{r.section} - {r.class_name}</p>
                <p className="text-xs text-gray-400">Paid {naira(r.paid)} of {naira(r.expected)}</p>
              </div>
              <p className="font-extrabold text-red-600">{naira(r.balance)}</p>
              {r.whatsapp ? <a aria-label={`WhatsApp parent of ${r.name}`} href={whatsappLink(r.whatsapp, msg(r))} target="_blank" rel="noreferrer" className="h-11 w-11 grid place-items-center rounded-full bg-[#25D366] text-white"><MessageCircle size={20} /></a>
                : <span className="badge-gold">No phone</span>}
            </div>
          ))}
        </>
      )}
    </div>
  )
}

function Structure() {
  const toast = useToast()
  const [items, setItems] = useState(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => { api.get('/api/fees/structures').then((r) => setItems(r.data.structures)).catch((e) => toast(errMsg(e), 'error')) }, [])
  const save = async () => {
    setBusy(true)
    try { await api.put('/api/fees/structures', { structures: items }); toast('Fee amounts saved.') } catch (e) { toast(errMsg(e), 'error') }
    setBusy(false)
  }
  if (!items) return <Skeleton rows={5} />
  const sections = [...new Set(items.map((i) => i.section))]
  return (
    <div className="space-y-4">
      <p className="text-sm text-gray-600">Set the school fee for each class (per term). This is used to work out who owes.</p>
      {sections.map((sec) => (
        <div key={sec} className="card space-y-3">
          <h3 className="text-lg">{sec}</h3>
          {items.map((it, idx) => it.section !== sec ? null : (
            <div key={idx} className="flex items-center gap-3">
              <label className="flex-1 font-semibold text-sm">{it.class_name}</label>
              <input className="input !w-40" type="number" inputMode="numeric" min="0" aria-label={`${it.class_name} fee`} value={it.amount} onChange={(e) => setItems(items.map((x, j) => (j === idx ? { ...x, amount: e.target.value } : x)))} />
            </div>
          ))}
        </div>
      ))}
      <button className="btn-primary w-full" onClick={save} disabled={busy}>{busy ? <Spinner /> : <><Save size={18} /> Save Fee Amounts</>}</button>
    </div>
  )
}

export default function Fees() {
  const [tab, setTab] = useState('payments')
  const [params, setParams] = useSearchParams()
  const [record, setRecord] = useState(!!params.get('record'))
  const [key, setKey] = useState(0)
  useEffect(() => { if (params.get('record')) setParams({}, { replace: true }) }, [])
  return (
    <div>
      <PageHeader title="Fees" action={<button className="btn-primary btn-sm" onClick={() => setRecord(true)}><Plus size={18} /> Record</button>} />
      <div className="mb-4"><Tabs value={tab} onChange={setTab} tabs={[{ id: 'payments', label: 'Payments' }, { id: 'owing', label: 'Owing' }, { id: 'structure', label: 'Fee Amounts' }]} /></div>
      {tab === 'payments' && <Payments refreshKey={key} />}
      {tab === 'owing' && <Owing key={key} />}
      {tab === 'structure' && <Structure />}
      {record && <RecordFee onClose={() => setRecord(false)} onSaved={() => setKey((k) => k + 1)} />}
    </div>
  )
}
