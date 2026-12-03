import { NavLink, Outlet } from 'react-router-dom'
import { useStore } from '../lib/store'
import { quickExit } from '../lib/quickExit'
import { Avatar } from './Avatar'
import { Icon } from './Icon'

export function Brand() {
  return (
    <span className="brand">
      <svg className="brand-mark" viewBox="0 0 24 24" aria-hidden="true">
        <rect width="24" height="24" rx="3" fill="currentColor" />
        <path d="M5 19V11l7-5 7 5v8h-5v-5h-4v5z" fill="var(--surface)" />
      </svg>
      Safe Haven
    </span>
  )
}

export function Layout() {
  const { user, signOut } = useStore()
  const verified = user?.verification.status === 'verified'

  return (
    <div className="app">
      <header className="topbar">
        <div className="topbar-inner">
          <NavLink to="/" className="brand-link" aria-label="Safe Haven home">
            <Brand />
          </NavLink>
          <nav className="nav" aria-label="Main">
            <NavLink to="/" end>
              Home
            </NavLink>
            <NavLink to="/book">Book</NavLink>
            {!verified && <NavLink to="/verify">Verification</NavLink>}
            <NavLink to="/privacy">Privacy</NavLink>
          </nav>
          <div className="topbar-end">
            {user && (
              <span className="whoami">
                <Avatar seed={user.avatarSeed} size={32} />
                <span>{user.name}</span>
                {verified && (
                  <span className="verified-dot" title="Verified">
                    <Icon name="shield" size={14} />
                    <span className="sr-only">Verified</span>
                  </span>
                )}
              </span>
            )}
            <button type="button" className="btn btn-text" onClick={() => void signOut()}>
              Sign out
            </button>
            <button type="button" className="btn btn-exit" onClick={quickExit} title="Leave this site instantly">
              <Icon name="exit" size={16} /> Quick exit
            </button>
          </div>
        </div>
      </header>

      <main className="main">
        <Outlet />
      </main>

      <footer className="footer">
        Calls go directly between you and the other person and are never recorded. Session details are erased on your timer.
      </footer>
    </div>
  )
}
