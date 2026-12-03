import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { Avatar } from '../components/Avatar'
import { Icon } from '../components/Icon'
import { Brand } from '../components/Layout'
import { Toggle } from '../components/Toggle'
import { ApiError } from '../lib/api'
import { useStore } from '../lib/store'

type Mode = 'signin' | 'signup'

export function Login() {
  const navigate = useNavigate()
  const { signIn, signUp } = useStore()
  const [mode, setMode] = useState<Mode>('signin')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [hideEmail, setHideEmail] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const switchMode = (next: Mode) => {
    setMode(next)
    setError(null)
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (mode === 'signup' && !name.trim()) return setError('Add the name the people you support will see.')
    if (!/^\S+@\S+\.\S+$/.test(email)) return setError('That email doesn’t look quite right.')
    if (mode === 'signup' && password.length < 10) return setError('Use at least 10 characters for your password.')
    setError(null)
    setBusy(true)
    try {
      if (mode === 'signup') await signUp({ name: name.trim(), email, password, hideEmail })
      else await signIn(email, password)
      navigate(mode === 'signup' ? '/verify' : '/', { replace: true })
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Something went wrong. Try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="auth-page">
      <form className="auth-panel login" onSubmit={submit} noValidate>
        <div className="auth-head">
          <Brand />
        </div>

        <div className="tabs" role="tablist" aria-label="Account">
          <button type="button" role="tab" aria-selected={mode === 'signin'} onClick={() => switchMode('signin')}>
            Sign in
          </button>
          <button type="button" role="tab" aria-selected={mode === 'signup'} onClick={() => switchMode('signup')}>
            Create account
          </button>
        </div>

        <div>
          <h1 className="display">{mode === 'signin' ? 'Welcome back' : 'For support workers'}</h1>
          {mode === 'signup' && (
            <p className="lede">
              Social workers, peer support workers and counsellors host sessions here. We verify every worker before
              they can meet anyone.
            </p>
          )}
        </div>

        {mode === 'signup' && (
          <>
            <label className="field">
              <span>Your name</span>
              <input
                type="text"
                autoComplete="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Sam Rivera"
              />
            </label>
            <div className="identity">
              <Avatar seed={name.trim() || 'you'} size={56} />
              <div>
                <p className="kicker">The people you support will see</p>
                <p className="identity-alias">{name.trim() || 'Your name'}</p>
              </div>
            </div>
            <p className="hint">They stay anonymous. You show your name so they know who they’re talking to.</p>
          </>
        )}

        <label className="field">
          <span>Email</span>
          <input
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.org"
          />
        </label>

        {mode === 'signup' && (
          <div className="hide-email">
            <Toggle
              checked={hideEmail}
              onChange={setHideEmail}
              label={
                <>
                  <Icon name="eyeOff" size={18} /> Hide My Email
                </>
              }
              hint="Your email is only used to sign in. We store a scrambled version, never the address itself."
            />
          </div>
        )}

        <label className="field">
          <span>Password</span>
          <input
            type="password"
            autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={mode === 'signup' ? 'At least 10 characters' : ''}
          />
        </label>

        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}

        <button type="submit" className="btn btn-primary btn-block btn-lg" disabled={busy}>
          {mode === 'signin' ? 'Sign in' : 'Create account'} <Icon name="arrowRight" size={18} />
        </button>
        <p className="hint">
          Getting support? You don’t need an account. Use the link your support worker sent you.
        </p>
      </form>
    </div>
  )
}
