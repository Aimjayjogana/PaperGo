import { Link } from 'react-router-dom'
import { initials } from '../utils/format'

export function PaperGoMark({ size = 36 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <rect width="48" height="48" rx="12" fill="#0F5C3F" />
      <rect x="13" y="8" width="22" height="31" rx="3" fill="#fff" />
      <path d="M27 8l8 8h-8z" fill="#F2B705" />
      <rect x="17" y="21" width="14" height="2.5" rx="1.2" fill="#0F5C3F" />
      <rect x="17" y="27" width="14" height="2.5" rx="1.2" fill="#0F5C3F" />
      <rect x="17" y="33" width="8" height="2.5" rx="1.2" fill="#0F5C3F" />
      <circle cx="35" cy="37" r="7" fill="#F2B705" />
      <path d="M32 37l2.2 2.4L38.5 34" stroke="#0F5C3F" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

/** PaperGo logo, top-left of every page. */
export default function Logo({ to = '/', light = false }) {
  return (
    <Link to={to} className="inline-flex items-center gap-2.5">
      <PaperGoMark />
      <span className={`text-xl font-extrabold tracking-tight ${light ? 'text-white' : 'text-brand'}`}>Paper<span className="text-gold">Go</span></span>
    </Link>
  )
}

/** School logo with initials fallback. */
export function SchoolAvatar({ school, size = 40 }) {
  if (school?.logo_url) return <img src={school.logo_url} alt="" style={{ width: size, height: size }} className="rounded-full object-cover bg-white border border-gray-200" />
  return (
    <div style={{ width: size, height: size }} className="rounded-full bg-brand text-white grid place-items-center text-sm font-bold border-2 border-gold">
      {initials(school?.name)}
    </div>
  )
}
