import axios from 'axios'

export const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:5000').replace(/\/$/, '')
export const TOKEN_KEY = 'pg_token' // school token (admin / teacher / view-only)
export const SA_TOKEN_KEY = 'pg_sa_token' // super admin token

const api = axios.create({ baseURL: API_URL, timeout: 120000 })

const isSuper = (url = '') => url.startsWith('/api/superadmin')

// Attach the JWT to every request.
api.interceptors.request.use((config) => {
  const token = localStorage.getItem(isSuper(config.url) ? SA_TOKEN_KEY : TOKEN_KEY)
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

api.interceptors.response.use(
  (r) => r,
  async (error) => {
    const res = error.response
    const url = error.config?.url || ''
    // Blob responses hide the JSON error text, so decode it.
    if (res?.data instanceof Blob && res.data.type?.includes('json')) {
      try { res.data = JSON.parse(await res.data.text()) } catch { /* ignore */ }
    }
    const code = res?.data?.code
    if (res?.status === 401 && !url.includes('/login')) {
      if (isSuper(url)) {
        localStorage.removeItem(SA_TOKEN_KEY)
        window.location.href = '/superadmin/login'
      } else {
        localStorage.removeItem(TOKEN_KEY)
        window.location.href = localStorage.getItem('pg_imp') ? '/superadmin' : '/login'
      }
    } else if (res?.status === 402) {
      window.dispatchEvent(new CustomEvent('pg:expired'))
    } else if (res?.status === 403 && code === 'suspended') {
      localStorage.removeItem(TOKEN_KEY)
      window.location.href = '/login?suspended=1'
    }
    return Promise.reject(error)
  }
)

/** Turn any error into a short, simple message. */
export function errMsg(e) {
  if (e?.response?.data?.error) return e.response.data.error
  if (e?.code === 'ERR_NETWORK') return 'Cannot reach the server. Check your internet and try again.'
  if (e?.code === 'ECONNABORTED') return 'This is taking too long. Please try again.'
  return 'Something went wrong. Please try again.'
}

export default api
