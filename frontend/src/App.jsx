import { Routes, Route, Navigate } from 'react-router-dom'
import AppLayout from './components/AppLayout'
import ProtectedRoute from './components/ProtectedRoute'
import Landing from './pages/Landing'
import Signup from './pages/Signup'
import Login from './pages/Login'
import Dashboard from './pages/Dashboard'
import Students from './pages/Students'
import ImportStudents from './pages/ImportStudents'
import Fees from './pages/Fees'
import Attendance from './pages/Attendance'
import Results from './pages/Results'
import ImportResults from './pages/ImportResults'
import Settings from './pages/Settings'
import Billing from './pages/Billing'
import BillingCallback from './pages/BillingCallback'
import SuperAdminLogin from './pages/SuperAdminLogin'
import SuperAdminPanel from './pages/SuperAdminPanel'

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/signup" element={<Signup />} />
      <Route path="/login" element={<Login />} />
      <Route path="/superadmin/login" element={<SuperAdminLogin />} />
      <Route path="/superadmin" element={<SuperAdminPanel />} />
      <Route element={<AppLayout />}>
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/students" element={<Students />} />
        <Route path="/students/import" element={<ImportStudents />} />
        <Route path="/attendance" element={<Attendance />} />
        <Route path="/results" element={<Results />} />
        <Route path="/results/import" element={<ImportResults />} />
        <Route path="/fees" element={<ProtectedRoute adminOnly><Fees /></ProtectedRoute>} />
        <Route path="/settings" element={<ProtectedRoute adminOnly><Settings /></ProtectedRoute>} />
        <Route path="/billing" element={<ProtectedRoute adminOnly><Billing /></ProtectedRoute>} />
        <Route path="/billing/callback" element={<ProtectedRoute adminOnly><BillingCallback /></ProtectedRoute>} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
