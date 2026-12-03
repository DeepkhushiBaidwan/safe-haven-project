import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import { Layout } from './components/Layout'
import { RequireUser } from './components/RequireUser'
import { StoreProvider } from './lib/store'
import { Admin } from './pages/Admin'
import { Book } from './pages/Book'
import { ClientCall, WorkerCall } from './pages/Call'
import { ClientJoin } from './pages/ClientJoin'
import { Dashboard } from './pages/Dashboard'
import { Login } from './pages/Login'
import { Privacy } from './pages/Privacy'
import { Verify } from './pages/Verify'
import { Welcome } from './pages/Welcome'

// HashRouter so the app works on static hosting without server rewrites.
export default function App() {
  return (
    <HashRouter>
      <StoreProvider>
        <Routes>
          <Route path="/welcome" element={<Welcome />} />
          <Route path="/login" element={<Login />} />
          <Route path="/admin" element={<Admin />} />
          {/* People getting support: opened from an invite link, no account. */}
          <Route path="/j/:code" element={<ClientJoin />} />
          <Route path="/j/:code/call" element={<ClientCall />} />
          {/* Support workers. */}
          <Route element={<RequireUser />}>
            <Route path="/call/:id" element={<WorkerCall />} />
            <Route element={<Layout />}>
              <Route index element={<Dashboard />} />
              <Route path="/book" element={<Book />} />
              <Route path="/verify" element={<Verify />} />
              <Route path="/privacy" element={<Privacy />} />
            </Route>
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </StoreProvider>
    </HashRouter>
  )
}
