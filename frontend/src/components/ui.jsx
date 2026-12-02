import { X, Loader2, Inbox } from 'lucide-react'

export function Spinner({ className = '' }) { return <Loader2 className={`animate-spin ${className}`} size={20} /> }

export function Skeleton({ rows = 3, className = 'h-16' }) {
  return <div className="space-y-3">{Array.from({ length: rows }).map((_, i) => <div key={i} className={`skeleton ${className}`} />)}</div>
}

export function EmptyState({ icon: Icon = Inbox, title, text, action }) {
  return (
    <div className="card text-center py-10">
      <div className="mx-auto h-14 w-14 rounded-full bg-brand-light text-brand grid place-items-center mb-3"><Icon size={26} /></div>
      <p className="font-bold text-lg">{title}</p>
      {text && <p className="text-gray-500 text-sm mt-1 max-w-sm mx-auto">{text}</p>}
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  )
}

export function Modal({ title, onClose, children, wide = false }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 p-0 sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`bg-white w-full ${wide ? 'sm:max-w-2xl' : 'sm:max-w-md'} max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl shadow-lift`}>
        <div className="sticky top-0 bg-white flex items-center justify-between px-5 pt-4 pb-3 border-b border-gray-100 z-10">
          <h3 className="text-lg">{title}</h3>
          <button onClick={onClose} aria-label="Close" className="h-10 w-10 grid place-items-center rounded-full hover:bg-gray-100"><X size={20} /></button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  )
}

export function Field({ label, error, children, hint }) {
  return (
    <div>
      {label && <label className="label">{label}</label>}
      {children}
      {hint && !error && <p className="text-xs text-gray-500 mt-1">{hint}</p>}
      {error && <p className="text-sm text-red-600 mt-1">{error}</p>}
    </div>
  )
}

export function ErrorBox({ message }) {
  if (!message) return null
  return <div role="alert" className="rounded-2xl bg-red-50 text-red-700 text-sm font-medium px-4 py-3">{message}</div>
}

export function Tabs({ tabs, value, onChange }) {
  return (
    <div className="flex gap-1 p-1 bg-white rounded-2xl shadow-soft overflow-x-auto">
      {tabs.map((t) => (
        <button key={t.id} onClick={() => onChange(t.id)}
          className={`flex-1 whitespace-nowrap min-h-[44px] px-4 rounded-xl text-sm font-semibold transition ${value === t.id ? 'bg-brand text-white' : 'text-gray-600 hover:bg-brand-light'}`}>
          {t.label}
        </button>
      ))}
    </div>
  )
}

export function Select({ value, onChange, options, placeholder, className = '' }) {
  return (
    <select className={`input ${className}`} value={value} onChange={(e) => onChange(e.target.value)}>
      {placeholder !== undefined && <option value="">{placeholder}</option>}
      {options.map((o) => <option key={o.value ?? o} value={o.value ?? o}>{o.label ?? o}</option>)}
    </select>
  )
}

/** Section + class selects. `all` adds an "All" choice (for filters). */
export function SectionClassPicker({ sections, section, className: cls, onChange, all = false }) {
  const classes = sections.find((s) => s.name === section)?.classes || []
  return (
    <div className="grid grid-cols-2 gap-3">
      <Select value={section} placeholder={all ? 'All sections' : 'Section'} options={sections.map((s) => s.name)}
        onChange={(v) => onChange(v, '')} />
      <Select value={cls} placeholder={all ? 'All classes' : 'Class'} options={classes.map((c) => c.name)}
        onChange={(v) => onChange(section, v)} />
    </div>
  )
}

export function PageHeader({ title, subtitle, action }) {
  return (
    <div className="flex items-start justify-between gap-3 mb-4">
      <div>
        <h1 className="page-title">{title}</h1>
        {subtitle && <p className="text-gray-500 text-sm mt-0.5">{subtitle}</p>}
      </div>
      {action}
    </div>
  )
}

export function ConfirmModal({ title, text, confirmLabel = 'Delete', onConfirm, onClose, busy }) {
  return (
    <Modal title={title} onClose={onClose}>
      <p className="text-gray-600 mb-5">{text}</p>
      <div className="grid grid-cols-2 gap-3">
        <button className="btn-outline" onClick={onClose}>Cancel</button>
        <button className="btn-danger" onClick={onConfirm} disabled={busy}>{busy ? 'Please wait...' : confirmLabel}</button>
      </div>
    </Modal>
  )
}
