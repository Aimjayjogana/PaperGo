import { Link } from 'react-router-dom'
import { Camera, Wallet, ClipboardCheck, FileText, MessageCircle, ShieldCheck, Check } from 'lucide-react'
import Logo from '../components/Logo'
import { naira } from '../utils/format'

const FEATURES = [
  { icon: Camera, title: 'AI Photo Import', text: 'Snap your record book. We read the names and scores for you.' },
  { icon: Wallet, title: 'Fee Tracking', text: 'Record payments, print receipts and see who owes at a glance.' },
  { icon: ClipboardCheck, title: 'Attendance', text: 'Mark the whole class present or absent in under a minute.' },
  { icon: FileText, title: 'Results', text: 'Report sheets with grades and positions, ready to print.' },
  { icon: MessageCircle, title: 'WhatsApp to Parents', text: 'Remind parents of school fees with one tap.' },
  { icon: ShieldCheck, title: 'Private and Safe', text: 'Your pupils\u2019 data is never shared, sold or used to train AI.' },
]
const PLANS = [
  { name: 'Small School', price: 10000, text: ['Up to 300 pupils', 'All features', 'Receipts and report sheets'] },
  { name: 'Big School', price: 20000, text: ['Unlimited pupils', 'All features', 'Priority support'], hot: true },
]

export default function Landing() {
  const loggedIn = !!localStorage.getItem('pg_token')
  return (
    <div className="min-h-screen bg-surface">
      <header className="max-w-6xl mx-auto flex items-center justify-between px-4 h-16">
        <Logo />
        <div className="flex items-center gap-2">
          <Link to={loggedIn ? '/dashboard' : '/login'} className="btn-ghost btn-sm">{loggedIn ? 'Dashboard' : 'Log in'}</Link>
        </div>
      </header>

      <section className="bg-brand text-white">
        <div className="max-w-6xl mx-auto px-4 py-14 sm:py-24 grid md:grid-cols-2 gap-10 items-center">
          <div>
            <span className="badge-gold">Made for private and Islamiyya schools in Kano</span>
            <h1 className="mt-4 text-4xl sm:text-5xl font-extrabold leading-tight">Manage Your Whole School From Your Phone. Snap Your Record Book, We Do The Rest.</h1>
            <p className="mt-4 text-white/80 text-lg">Snap Paper. Go Digital. No computer training needed.</p>
            <div className="mt-7 flex flex-col sm:flex-row gap-3">
              <Link to="/signup" className="btn-gold text-base">Create Your School - Free</Link>
              <Link to="/login" className="btn bg-white/10 text-white hover:bg-white/20">I already have an account</Link>
            </div>
            <p className="mt-3 text-sm text-white/70">14-day free trial. No card needed.</p>
          </div>
          <div className="hidden md:block">
            <div className="rounded-3xl bg-white/10 p-6 backdrop-blur">
              {['45 students imported successfully!', 'Receipt RCPT-2026-014 ready', '45 Report Sheets Generated'].map((t, i) => (
                <div key={i} className="flex items-center gap-3 bg-white text-ink rounded-2xl p-4 mb-3 last:mb-0 shadow-soft">
                  <span className="h-9 w-9 rounded-full bg-gold grid place-items-center"><Check size={18} /></span>
                  <span className="font-semibold">{t}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="max-w-6xl mx-auto px-4 py-14">
        <h2 className="text-3xl text-center">Everything your school office needs</h2>
        <div className="mt-8 grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {FEATURES.map((f) => (
            <div key={f.title} className="card">
              <div className="h-12 w-12 rounded-2xl bg-brand-light text-brand grid place-items-center mb-3"><f.icon size={24} /></div>
              <h3 className="text-lg">{f.title}</h3>
              <p className="text-gray-600 text-sm mt-1">{f.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="max-w-4xl mx-auto px-4 pb-14">
        <h2 className="text-3xl text-center">Simple pricing</h2>
        <div className="mt-8 grid sm:grid-cols-2 gap-4">
          {PLANS.map((p) => (
            <div key={p.name} className={`card ${p.hot ? 'ring-2 ring-gold' : ''}`}>
              <h3 className="text-xl">{p.name}</h3>
              <p className="mt-2"><span className="text-4xl font-extrabold text-brand">{naira(p.price)}</span><span className="text-gray-500"> / month</span></p>
              <ul className="mt-4 space-y-2">{p.text.map((t) => <li key={t} className="flex gap-2 text-sm"><Check size={18} className="text-brand shrink-0" />{t}</li>)}</ul>
              <Link to="/signup" className={`${p.hot ? 'btn-gold' : 'btn-primary'} w-full mt-5`}>Start free trial</Link>
            </div>
          ))}
        </div>
      </section>

      <section className="bg-brand text-white text-center px-4 py-12">
        <h2 className="text-3xl">Ready to go digital?</h2>
        <Link to="/signup" className="btn-gold mt-5 text-base">Create Your School - Free</Link>
      </section>
      <footer className="text-center text-sm text-gray-500 py-6">&copy; {new Date().getFullYear()} PaperGo. We never sell parent phone numbers or share student data.</footer>
    </div>
  )
}
