import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Icon } from '../components/Icon'
import { Brand } from '../components/Layout'
import { ApiError, api } from '../lib/api'
import { ROLE_LABELS, type VerificationRequest } from '../lib/types'

const ADMIN_KEY = 'safehaven:admin-token'
const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })

function readSaved(): string {
  try {
    return sessionStorage.getItem(ADMIN_KEY) ?? ''
  } catch {
    return ''
  }
}

/** Reviewer page: check each worker's registration, then approve or decline. */
export function Admin() {
  const [token, setToken] = useState(readSaved)
  const [draft, setDraft] = useState('')
  const [list, setList] = useState<VerificationRequest[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notes, setNotes] = useState<Record<string, string>>({})

  const headers = useCallback(() => ({ 'x-admin-token': token }), [token])

  const load = useCallback(async () => {
    try {
      setList(await api<VerificationRequest[]>('/admin/verifications', { headers: headers() }))
      setError(null)
    } catch (e) {
      setList(null)
      setError(e instanceof ApiError ? e.message : 'Could not load requests.')
      if (e instanceof ApiError && e.status === 401) setToken('')
    }
  }, [headers])

  useEffect(() => {
    if (token) void load()
  }, [token, load])

  const unlock = (e: FormEvent) => {
    e.preventDefault()
    const t = draft.trim()
    try {
      sessionStorage.setItem(ADMIN_KEY, t)
    } catch {
      /* ignore */
    }
    setDraft('')
    setToken(t)
  }

  const decide = async (workerId: string, decision: 'approve' | 'reject') => {
    try {
      await api(`/admin/verifications/${workerId}`, {
        method: 'POST',
        headers: headers(),
        body: { decision, note: notes[workerId] ?? '' },
      })
      await load()
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not save that decision.')
    }
  }

  const pending = list?.filter((r) => r.status === 'pending') ?? []
  const reviewed = list?.filter((r) => r.status !== 'pending') ?? []

  return (
    <div className="auth-page admin-page">
      <div className="auth-panel admin-panel">
        <div className="auth-head">
          <Brand />
          <span className="tag">Reviewer</span>
        </div>
        <h1 className="display">Worker verification</h1>

        {!token ? (
          <form className="form-stack" onSubmit={unlock}>
            <label className="field">
              <span>Reviewer token</span>
              <input type="password" value={draft} onChange={(e) => setDraft(e.target.value)} autoComplete="off" />
            </label>
            <p className="hint">It’s the ADMIN_TOKEN value in the server’s .env.local file.</p>
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}
            <button type="submit" className="btn btn-primary" disabled={!draft.trim()}>
              Open requests
            </button>
          </form>
        ) : (
          <>
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}
            <section>
              <h2 className="section-title">Waiting for review ({pending.length})</h2>
              {pending.length === 0 && <p className="muted">Nothing to review.</p>}
              <ul className="review-list">
                {pending.map((r) => (
                  <li key={r.workerId} className="panel">
                    <div className="panel-label">
                      <h3>{r.name}</h3>
                      {r.submittedAt && <span className="muted small">{dateFormat.format(new Date(r.submittedAt))}</span>}
                    </div>
                    <dl className="status-list">
                      <div>
                        <dt>Role</dt>
                        <dd>{r.role ? ROLE_LABELS[r.role] : '—'}</dd>
                      </div>
                      <div>
                        <dt>Organisation</dt>
                        <dd>{r.organisation}</dd>
                      </div>
                      <div>
                        <dt>Issued by</dt>
                        <dd>{r.credentialIssuer}</dd>
                      </div>
                      <div>
                        <dt>Number</dt>
                        <dd>
                          <code>{r.credentialNumber}</code>
                        </dd>
                      </div>
                      <div>
                        <dt>Work email</dt>
                        <dd>{r.workEmail}</dd>
                      </div>
                    </dl>
                    <label className="field">
                      <span>Note to the worker (optional)</span>
                      <input
                        value={notes[r.workerId] ?? ''}
                        onChange={(e) => setNotes({ ...notes, [r.workerId]: e.target.value })}
                        placeholder="e.g. We couldn’t find that number on the register."
                      />
                    </label>
                    <div className="row">
                      <button type="button" className="btn btn-outline" onClick={() => decide(r.workerId, 'reject')}>
                        Decline
                      </button>
                      <button type="button" className="btn btn-primary" onClick={() => decide(r.workerId, 'approve')}>
                        <Icon name="check" size={16} /> Approve
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </section>

            {reviewed.length > 0 && (
              <section>
                <h2 className="section-title">Reviewed</h2>
                <table className="table">
                  <tbody>
                    {reviewed.map((r) => (
                      <tr key={r.workerId}>
                        <td>{r.name}</td>
                        <td>{r.role ? ROLE_LABELS[r.role] : '—'}</td>
                        <td>{r.status === 'verified' ? 'Verified' : 'Declined'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="hint">Registration numbers and work emails are deleted once you decide.</p>
              </section>
            )}
          </>
        )}
      </div>
    </div>
  )
}
