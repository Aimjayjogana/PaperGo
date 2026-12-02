import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Download, Printer, FileText, Camera, PencilLine } from 'lucide-react'
import api, { errMsg } from '../services/api'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../components/Toast'
import { PageHeader, SectionClassPicker, Select, Skeleton, EmptyState } from '../components/ui'
import { TERMS, ordinal } from '../utils/format'
import { downloadPdf, printPdf } from '../utils/pdf'

export function SheetList({ sheets, mode, params }) {
  const toast = useToast()
  const run = (fn) => fn().catch((e) => toast(errMsg(e), 'error'))
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <button className="btn-primary" onClick={() => run(() => downloadPdf('/api/results/report-sheets/pdf', params, 'report-sheets.pdf'))}><Download size={18} /> Download All</button>
        <button className="btn-outline" onClick={() => run(() => printPdf('/api/results/report-sheets/pdf', params))}><Printer size={18} /> Print All</button>
      </div>
      {sheets.map((s) => (
        <div key={s.id} className="card flex items-center gap-3 !py-3">
          <div className="h-11 w-11 rounded-full bg-gold/20 text-[#7a5b00] grid place-items-center font-extrabold text-sm shrink-0">{ordinal(s.position)}</div>
          <div className="min-w-0 flex-1">
            <p className="font-bold truncate">{s.name}</p>
            <p className="text-xs text-gray-500">{s.section} - {s.class_name}</p>
            <p className="text-xs text-gray-500">
              {mode === 'position' ? <>Total {s.total_score} &middot; Average {s.average.toFixed(1)}</> : <>Total {s.total_score} &middot; Position {ordinal(s.position)} of {s.out_of}</>}
            </p>
          </div>
          <div className="text-right shrink-0">
            {mode === 'position' ? <p className="font-extrabold text-brand text-sm">{ordinal(s.position)} of {s.out_of}</p> : <p className="font-extrabold text-brand text-xl">{s.average.toFixed(1)}</p>}
          </div>
          <button aria-label={`Download report sheet for ${s.name}`} className="h-11 w-11 grid place-items-center rounded-full bg-brand-light text-brand"
            onClick={() => run(() => downloadPdf(`/api/results/report/${s.student_id}`, { ...params, section: s.section, class_name: s.class_name }, `${s.name}-${s.section}.pdf`))}><Download size={18} /></button>
        </div>
      ))}
    </div>
  )
}

export default function Results() {
  const { school } = useAuth()
  const toast = useToast()
  const [flt, setFlt] = useState({ section: school.sections[0]?.name || '', class_name: '', term: school.current_term, session: school.current_session })
  const [data, setData] = useState(null)
  useEffect(() => {
    setData(null)
    api.get('/api/results/report-sheets', { params: flt }).then((r) => setData(r.data)).catch((e) => toast(errMsg(e), 'error'))
  }, [flt])

  return (
    <div>
      <PageHeader title="Results" subtitle={`Showing by ${school.result_mode === 'position' ? 'position' : 'average'}`} />
      <div className="grid grid-cols-2 gap-3 mb-4">
        <Link to="/results/import" className="btn-gold"><Camera size={18} /> Import From Photo</Link>
        <Link to="/results/import?mode=manual" className="btn-outline"><PencilLine size={18} /> Enter Scores</Link>
      </div>
      <div className="space-y-3 mb-4">
        <SectionClassPicker all sections={school.sections} section={flt.section} className={flt.class_name} onChange={(section, class_name) => setFlt({ ...flt, section, class_name })} />
        <div className="grid grid-cols-2 gap-3">
          <Select value={flt.term} onChange={(v) => setFlt({ ...flt, term: v })} options={TERMS} />
          <input className="input" aria-label="Session" value={flt.session} onChange={(e) => setFlt({ ...flt, session: e.target.value })} />
        </div>
      </div>
      {!data ? <Skeleton rows={4} /> : data.sheets.length === 0 ? (
        <EmptyState icon={FileText} title="No report sheets yet" text="Import scores from a photo or type them in to create report sheets." />
      ) : <SheetList sheets={data.sheets} mode={data.mode} params={flt} />}
    </div>
  )
}
