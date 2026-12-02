import { useEffect, useState } from 'react'
import { Check, X, ClipboardCheck } from 'lucide-react'
import api, { errMsg } from '../services/api'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../components/Toast'
import { PageHeader, SectionClassPicker, Skeleton, EmptyState, Spinner } from '../components/ui'
import { today, initials } from '../utils/format'

export default function Attendance() {
  const { school } = useAuth()
  const toast = useToast()
  const [sc, setSc] = useState({ section: school.sections[0]?.name || '', class_name: '' })
  const [date, setDate] = useState(today())
  const [list, setList] = useState(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!sc.section || !sc.class_name) return setList(null)
    setList(null)
    api.get('/api/attendance', { params: { ...sc, date } })
      .then((r) => setList(r.data.students.map((s) => ({ ...s, status: s.status || 'present' }))))
      .catch((e) => toast(errMsg(e), 'error'))
  }, [sc, date])

  const present = list?.filter((s) => s.status === 'present').length || 0
  const absent = (list?.length || 0) - present
  const set = (id, status) => setList(list.map((s) => (s.id === id ? { ...s, status } : s)))

  const save = async () => {
    setBusy(true)
    try {
      const { data } = await api.post('/api/attendance', { ...sc, date, records: list.map((s) => ({ student_id: s.id, status: s.status })) })
      toast(data.message)
    } catch (e) { toast(errMsg(e), 'error') }
    setBusy(false)
  }

  return (
    <div>
      <PageHeader title="Attendance" />
      <div className="space-y-3 mb-4">
        <SectionClassPicker sections={school.sections} section={sc.section} className={sc.class_name} onChange={(section, class_name) => setSc({ section, class_name })} />
        <input type="date" className="input" value={date} max={today()} onChange={(e) => setDate(e.target.value || today())} />
      </div>
      {!sc.class_name ? <EmptyState icon={ClipboardCheck} title="Choose a class" text="Pick a section and class to mark attendance." /> :
        !list ? <Skeleton rows={5} className="h-16" /> :
        list.length === 0 ? <EmptyState icon={ClipboardCheck} title="No students in this class" text="Add students to this class first." /> : (
          <>
            <div className="card flex items-center justify-around text-center mb-3 !py-3">
              <div><p className="text-2xl font-extrabold text-brand">{present}</p><p className="text-xs text-gray-500">Present</p></div>
              <div><p className="text-2xl font-extrabold text-red-600">{absent}</p><p className="text-xs text-gray-500">Absent</p></div>
              <button className="btn-ghost btn-sm" onClick={() => setList(list.map((s) => ({ ...s, status: 'present' })))}>All Present</button>
            </div>
            <div className="space-y-2 pb-24">
              {list.map((s) => (
                <div key={s.id} className="card flex items-center gap-3 !py-2.5">
                  <div className="h-10 w-10 rounded-full bg-brand-light text-brand grid place-items-center text-sm font-bold shrink-0">{initials(s.name)}</div>
                  <p className="flex-1 font-semibold truncate">{s.name}</p>
                  <div className="flex rounded-2xl overflow-hidden border border-gray-200">
                    <button onClick={() => set(s.id, 'present')} aria-label="Present" className={`h-12 w-14 grid place-items-center ${s.status === 'present' ? 'bg-brand text-white' : 'bg-white text-gray-400'}`}><Check size={22} /></button>
                    <button onClick={() => set(s.id, 'absent')} aria-label="Absent" className={`h-12 w-14 grid place-items-center ${s.status === 'absent' ? 'bg-red-600 text-white' : 'bg-white text-gray-400'}`}><X size={22} /></button>
                  </div>
                </div>
              ))}
            </div>
            <div className="fixed md:static bottom-[72px] inset-x-0 px-4 md:px-0 z-30">
              <button className="btn-primary w-full shadow-lift" onClick={save} disabled={busy}>{busy ? <Spinner /> : `Save (${present} Present, ${absent} Absent)`}</button>
            </div>
          </>
        )}
    </div>
  )
}
