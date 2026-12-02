export const naira = (n) => '\u20A6' + Number(n || 0).toLocaleString('en-NG')
export const TERMS = ['First Term', 'Second Term', 'Third Term']
export const today = () => {
  // Nigeria date (UTC+1)
  const d = new Date(Date.now() + 60 * 60 * 1000)
  return d.toISOString().slice(0, 10)
}
export const fmtDate = (iso) => (iso ? new Date(iso).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' }) : '-')
export const timeAgo = (iso) => {
  const s = Math.max(1, Math.floor((Date.now() - new Date(iso).getTime()) / 1000))
  if (s < 60) return 'just now'
  if (s < 3600) return `${Math.floor(s / 60)} min ago`
  if (s < 86400) return `${Math.floor(s / 3600)} hr ago`
  return `${Math.floor(s / 86400)} day${s >= 172800 ? 's' : ''} ago`
}
export const initials = (name = '') => name.split(' ').filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || 'S'
export const ordinal = (n) => {
  const v = n % 100
  if (v >= 11 && v <= 13) return `${n}th`
  return `${n}${({ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10]) || 'th'}`
}
export const gradeFor = (s) => (s >= 70 ? 'A' : s >= 60 ? 'B' : s >= 50 ? 'C' : s >= 40 ? 'D' : 'F')
export const whatsappLink = (phone, text) => `https://wa.me/${phone}?text=${encodeURIComponent(text)}`
export const currentSessionGuess = () => {
  const d = new Date()
  return d.getMonth() >= 8 ? `${d.getFullYear()}/${d.getFullYear() + 1}` : `${d.getFullYear() - 1}/${d.getFullYear()}`
}
