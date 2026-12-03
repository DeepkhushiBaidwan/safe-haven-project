import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { ApiError } from '../lib/api'
import { useStore } from '../lib/store'
import { ROLE_LABELS, ROLES, type WorkerRole } from '../lib/types'

const ISSUER_HINT: Record<WorkerRole, string> = {
  social_worker: 'Your provincial or state regulator, e.g. a college of social workers',
  peer_support: 'Who certified you, e.g. Peer Support Canada, or your organisation',
  counsellor: 'Your regulator or professional association',
}

const dateFormat = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'long' })

export function Verify() {
  const { user, submitVerification } = useStore()
  const [role, setRole] = useState<WorkerRole>('social_worker')
  const [organisation, setOrganisation] = useState('')
  const [credentialIssuer, setCredentialIssuer] = useState('')
  const [credentialNumber, setCredentialNumber] = useState('')
  const [workEmail, setWorkEmail] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  if (!user) return null
  const v = user.verification

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await submitVerification({ role, organisation, credentialIssuer, credentialNumber, workEmail })
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Something went wrong. Try again.')
    } finally {
      setBusy(false)
    }
  }

  if (v.status === 'verified' && v.role) {
    return (
      <div className="page narrow">
        <section className="panel success">
          <p className="kicker">
            <Icon name="shield" size={18} /> Verified
          </p>
          <h1 className="display">You’re verified</h1>
          <p className="lede">
            People you support see you as <strong>{user.name}</strong>, {ROLE_LABELS[v.role].toLowerCase()}
            {v.organisation ? ` at ${v.organisation}` : ''}.
          </p>
          <div className="row">
            <Link to="/book" className="btn btn-primary">
              Book a session
            </Link>
          </div>
        </section>
      </div>
    )
  }

  if (v.status === 'pending') {
    return (
      <div className="page narrow">
        <section className="panel">
          <p className="kicker">
            <Icon name="clock" size={18} /> In review
          </p>
          <h1 className="display">We’re checking your details</h1>
          <p className="lede">
            A Safe Haven reviewer is checking your registration
            {v.submittedAt ? `, sent ${dateFormat.format(new Date(v.submittedAt))}` : ''}. You can host sessions as
            soon as you’re verified.
          </p>
          <dl className="status-list">
            <div>
              <dt>Role</dt>
              <dd>{v.role ? ROLE_LABELS[v.role] : '—'}</dd>
            </div>
            <div>
              <dt>Organisation</dt>
              <dd>{v.organisation}</dd>
            </div>
          </dl>
        </section>
      </div>
    )
  }

  return (
    <div className="page narrow">
      <header className="page-head">
        <div>
          <p className="kicker">One-time check</p>
          <h1 className="display">Get verified</h1>
        </div>
      </header>

      {v.status === 'rejected' && (
        <section className="panel notice" role="status">
          <p>
            <strong>We couldn’t verify you last time.</strong> {v.note ?? 'Check your details and try again.'}
          </p>
        </section>
      )}

      <form className="panel form-stack" onSubmit={submit}>
        <p className="lede">
          People who reach out here are often in danger. Before you can meet anyone, a reviewer checks your
          registration against the public register or with your organisation.
        </p>

        <h2 className="section-title">Your role</h2>
        <div className="seg seg-wrap" role="radiogroup" aria-label="Your role">
          {ROLES.map((r) => (
            <button
              key={r}
              type="button"
              role="radio"
              aria-checked={role === r}
              className="seg-btn"
              onClick={() => setRole(r)}
            >
              {ROLE_LABELS[r]}
            </button>
          ))}
        </div>

        <label className="field">
          <span>Organisation</span>
          <input value={organisation} onChange={(e) => setOrganisation(e.target.value)} placeholder="e.g. Harbour House" />
        </label>
        <label className="field">
          <span>Who issued your registration or certificate</span>
          <input
            value={credentialIssuer}
            onChange={(e) => setCredentialIssuer(e.target.value)}
            placeholder={ISSUER_HINT[role]}
          />
        </label>
        <label className="field">
          <span>Registration or certificate number</span>
          <input value={credentialNumber} onChange={(e) => setCredentialNumber(e.target.value)} autoComplete="off" />
        </label>
        <label className="field">
          <span>Work email</span>
          <input
            type="email"
            value={workEmail}
            onChange={(e) => setWorkEmail(e.target.value)}
            placeholder="you@your-organisation.org"
          />
        </label>

        <p className="hint private-note">
          <Icon name="lock" size={14} /> Once a reviewer decides, we delete your registration number and work email and
          keep only the result.
        </p>

        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}

        <button type="submit" className="btn btn-primary btn-block btn-lg" disabled={busy}>
          Send for review <Icon name="arrowRight" size={18} />
        </button>
      </form>
    </div>
  )
}
