import { createContext, useContext, useEffect, useState, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import api, { TOKEN_KEY, SA_TOKEN_KEY } from '../services/api'
import { useToast } from '../components/Toast'

const Ctx = createContext(null)
export const useAuth = () => useContext(Ctx)

export function AuthProvider({ children }) {
  const [school, setSchool] = useState(null)
  const [user, setUser] = useState(null)
  const [readonly, setReadonly] = useState(false)
  const [loading, setLoading] = useState(!!localStorage.getItem(TOKEN_KEY))
  const [saToken, setSaToken] = useState(localStorage.getItem(SA_TOKEN_KEY))
  const navigate = useNavigate()
  const toast = useToast()

  const refresh = useCallback(async () => {
    if (!localStorage.getItem(TOKEN_KEY)) { setSchool(null); setUser(null); setLoading(false); return }
    try {
      const { data } = await api.get('/api/auth/me')
      setSchool(data.school); setUser(data.user); setReadonly(!!data.readonly)
    } catch { /* interceptor handles 401 */ }
    setLoading(false)
  }, [])

  useEffect(() => { refresh() }, [refresh])

  // Subscription expired (HTTP 402): admins go to Billing, teachers get a message.
  useEffect(() => {
    const onExpired = () => {
      if (user?.role === 'teacher') toast('Your school subscription has expired. Please ask the school admin to renew.', 'error')
      else if (!window.location.pathname.startsWith('/billing')) navigate('/billing')
      refresh()
    }
    window.addEventListener('pg:expired', onExpired)
    return () => window.removeEventListener('pg:expired', onExpired)
  }, [user, navigate, toast, refresh])

  const login = (token, s, u) => {
    localStorage.setItem(TOKEN_KEY, token)
    setSchool(s); setUser(u); setReadonly(false); setLoading(false)
  }
  const logout = () => {
    localStorage.removeItem(TOKEN_KEY); localStorage.removeItem('pg_imp'); localStorage.removeItem('pg_imp_name')
    setSchool(null); setUser(null); navigate('/login')
  }
  const saLogin = (token) => { localStorage.setItem(SA_TOKEN_KEY, token); setSaToken(token) }
  const saLogout = () => { localStorage.removeItem(SA_TOKEN_KEY); setSaToken(null); navigate('/superadmin/login') }

  // Super admin "view as school" (read-only, 1 hour)
  const startImpersonation = (token, s) => {
    localStorage.setItem(TOKEN_KEY, token); localStorage.setItem('pg_imp', '1'); localStorage.setItem('pg_imp_name', s.name)
    setSchool(s); setReadonly(true); setUser({ role: 'admin', name: 'Super Admin (view only)' }); navigate('/dashboard')
  }
  const exitImpersonation = () => {
    localStorage.removeItem(TOKEN_KEY); localStorage.removeItem('pg_imp'); localStorage.removeItem('pg_imp_name')
    setSchool(null); setUser(null); setReadonly(false); navigate('/superadmin')
  }

  return (
    <Ctx.Provider value={{ school, user, readonly, loading, saToken, refresh, login, logout, saLogin, saLogout,
      startImpersonation, exitImpersonation, isAdmin: user?.role === 'admin', impersonating: !!localStorage.getItem('pg_imp') }}>
      {children}
    </Ctx.Provider>
  )
}
