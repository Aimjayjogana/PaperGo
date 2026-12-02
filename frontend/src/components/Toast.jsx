import { createContext, useContext, useState, useCallback } from 'react'
import { CheckCircle2, AlertCircle, X } from 'lucide-react'

const ToastCtx = createContext(() => {})
export const useToast = () => useContext(ToastCtx)

export function ToastProvider({ children }) {
  const [items, setItems] = useState([])
  const remove = (id) => setItems((l) => l.filter((t) => t.id !== id))
  const toast = useCallback((message, type = 'success') => {
    const id = Math.random().toString(36).slice(2)
    setItems((l) => [...l.slice(-2), { id, message, type }])
    setTimeout(() => remove(id), type === 'error' ? 6000 : 3500)
  }, [])
  return (
    <ToastCtx.Provider value={toast}>
      {children}
      <div className="fixed z-[100] left-3 right-3 top-3 sm:left-auto sm:right-4 sm:w-96 space-y-2 pointer-events-none" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
        {items.map((t) => (
          <div key={t.id} role="status" className={`pointer-events-auto flex items-start gap-3 rounded-2xl px-4 py-3 shadow-lift text-sm font-medium text-white ${t.type === 'error' ? 'bg-red-600' : 'bg-brand'}`}>
            {t.type === 'error' ? <AlertCircle size={20} className="shrink-0 mt-0.5" /> : <CheckCircle2 size={20} className="shrink-0 mt-0.5" />}
            <span className="flex-1">{t.message}</span>
            <button onClick={() => remove(t.id)} aria-label="Close"><X size={18} /></button>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  )
}
