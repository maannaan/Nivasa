import { Navigate, Route, Routes } from 'react-router-dom'
import { Layout } from './components/Layout'
import { useApp } from './context/AppContext'
import { JoinPage, LoginPage, SetupPage, SignupPage } from './pages/AuthPages'
import { DashboardPage } from './pages/DashboardPage'
import { BillsPage } from './pages/BillsPage'
import { BillDetailPage } from './pages/BillDetailPage'
import { TenantsPage } from './pages/TenantsPage'
import { ExpensesPage } from './pages/ExpensesPage'
import { HistoryPage } from './pages/HistoryPage'
import { RemindersPage } from './pages/RemindersPage'
import { SettingsPage } from './pages/SettingsPage'
import { nextHouseholdPath } from './lib/invite'

function Guard({ children }: { children: React.ReactNode }) {
  const { loading, session, household } = useApp()
  if (loading) return <p className="p-8 text-center text-[var(--ink-soft)]">Loading…</p>
  if (!session) return <Navigate to="/login" replace />
  if (!household) return <Navigate to={nextHouseholdPath()} replace />
  return children
}

export default function App() {
  const { loading, session, household } = useApp()

  return (
    <Routes>
      <Route
        path="/login"
        element={
          loading ? (
            <p className="p-8 text-center text-[var(--ink-soft)]">Loading…</p>
          ) : session ? (
            <Navigate to={household ? '/' : nextHouseholdPath()} replace />
          ) : (
            <LoginPage />
          )
        }
      />
      <Route
        path="/signup"
        element={
          loading ? (
            <p className="p-8 text-center text-[var(--ink-soft)]">Loading…</p>
          ) : session ? (
            <Navigate to={household ? '/' : nextHouseholdPath()} replace />
          ) : (
            <SignupPage />
          )
        }
      />
      <Route
        path="/setup"
        element={
          loading ? (
            <p className="p-8 text-center text-[var(--ink-soft)]">Loading…</p>
          ) : !session ? (
            <Navigate to="/login" replace />
          ) : household ? (
            <Navigate to="/" replace />
          ) : (
            <SetupPage />
          )
        }
      />
      <Route
        path="/join"
        element={
          loading ? (
            <p className="p-8 text-center text-[var(--ink-soft)]">Loading…</p>
          ) : !session ? (
            <Navigate to="/login" replace />
          ) : household ? (
            <Navigate to="/" replace />
          ) : (
            <JoinPage />
          )
        }
      />
      <Route
        element={
          <Guard>
            <Layout />
          </Guard>
        }
      >
        <Route path="/" element={<DashboardPage />} />
        <Route path="/bills" element={<BillsPage />} />
        <Route path="/bills/:billId" element={<BillDetailPage />} />
        <Route path="/tenants" element={<TenantsPage />} />
        <Route path="/expenses" element={<ExpensesPage />} />
        <Route path="/history" element={<HistoryPage />} />
        <Route path="/reminders" element={<RemindersPage />} />
        <Route path="/settings" element={<SettingsPage />} />
      </Route>
      <Route path="*" element={<Navigate to={loading ? '/' : '/'} replace />} />
    </Routes>
  )
}
