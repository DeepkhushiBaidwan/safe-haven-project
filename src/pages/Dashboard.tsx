import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Avatar } from '../components/Avatar'
import { Icon } from '../components/Icon'
import { makeAlias } from '../lib/alias'
import { autoDeleteLabel, dayLabel, greeting, relativeLabel, timeFormat } from '../lib/format'
import { useStore } from '../lib/store'
import { ROLE_LABELS } from '../lib/types'

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1)
}

export function Dashboard() {
  const { user, sessions, settings, addSession, refresh } = useStore()
  const navigate = useNavigate()
  const [now] = useState(() => new Date())
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    void refresh().catch(() => {})
  }, [refresh])

  if (!user) return null
  const v = user.verification
  const verified = v.status === 'verified'

  const upcoming = sessions
    .filter((s) => s.status === 'upcoming')
    .filter((s) => new Date(s.start).getTime() + s.durationMin * 60_000 > now.getTime())
    .sort((a, b) => a.start.localeCompare(b.start))
  const [next, ...later] = upcoming

  const startNow = async () => {
    try {
      const session = await addSession({ clientAlias: makeAlias(), start: new Date().toISOString(), durationMin: 30 })
      navigate(`/call/${session.id}`)
    } catch {
      setError('Couldn’t start a session. Try again.')
    }
  }

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <p className="kicker">{capitalize(greeting(now))}</p>
          <h1 className="display">{user.name}</h1>
          {verified && v.role && (
            <p className="verified-badge">
              <Icon name="shield" size={16} /> Verified {ROLE_LABELS[v.role].toLowerCase()}
              {v.organisation ? ` · ${v.organisation}` : ''}
            </p>
          )}
        </div>
        {verified && (
          <div className="row">
            <button type="button" className="btn btn-outline" onClick={startNow}>
              <Icon name="bolt" size={18} /> Start instant session
            </button>
            <Link to="/book" className="btn btn-primary">
              <Icon name="calendar" size={18} /> Book a session
            </Link>
          </div>
        )}
      </header>

      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}

      {!verified && (
        <section className="panel notice verify-banner">
          <div>
            <h2 className="section-title">
              <Icon name={v.status === 'pending' ? 'clock' : 'shield'} size={18} />{' '}
              {v.status === 'pending' ? 'Your verification is in review' : 'Get verified to host sessions'}
            </h2>
            <p className="muted">
              {v.status === 'pending'
                ? 'You can book sessions as soon as a reviewer approves your registration.'
                : 'People who reach out here are often in danger, so we check every worker’s registration first.'}
            </p>
          </div>
          {v.status !== 'pending' && (
            <Link to="/verify" className="btn btn-primary">
              {v.status === 'rejected' ? 'Try again' : 'Get verified'} <Icon name="arrowRight" size={18} />
            </Link>
          )}
        </section>
      )}

      <div className="dash-grid">
        <div className="dash-main">
          {next ? (
            <section className="panel next" aria-labelledby="next-title">
              <div className="panel-label">
                <h2 id="next-title">Next session</h2>
                <span className="tag">{capitalize(relativeLabel(new Date(next.start), next.durationMin, now))}</span>
              </div>
              <div className="next-body">
                <p className="next-time">{timeFormat.format(new Date(next.start))}</p>
                <div className="next-meta">
                  <span className="person">
                    <Avatar seed={next.clientAlias} size={36} label={next.clientAlias} />
                    {next.clientAlias}
                  </span>
                  <span className="muted">
                    {capitalize(dayLabel(new Date(next.start), now))} · {next.durationMin} minutes
                  </span>
                </div>
                <Link to={`/call/${next.id}`} className="btn btn-primary btn-lg">
                  Join session <Icon name="arrowRight" size={18} />
                </Link>
              </div>
            </section>
          ) : (
            <section className="panel">
              <p className="muted">No upcoming sessions.</p>
            </section>
          )}

          <section className="panel" aria-labelledby="later-title">
            <div className="panel-label">
              <h2 id="later-title">Upcoming</h2>
              <span className="muted small">{later.length} scheduled</span>
            </div>
            {later.length > 0 ? (
              <table className="table">
                <thead>
                  <tr>
                    <th scope="col">Person you’re supporting</th>
                    <th scope="col">When</th>
                    <th scope="col">Length</th>
                    <th scope="col">Join code</th>
                  </tr>
                </thead>
                <tbody>
                  {later.map((s) => (
                    <tr key={s.id}>
                      <td>
                        <span className="person">
                          <Avatar seed={s.clientAlias} size={28} />
                          {s.clientAlias}
                        </span>
                      </td>
                      <td>
                        {capitalize(dayLabel(new Date(s.start), now))}, {timeFormat.format(new Date(s.start))}
                      </td>
                      <td>{s.durationMin} min</td>
                      <td>
                        <Link to={`/j/${s.code}`} className="code" title="Preview what they’ll see">
                          {s.code}
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="muted">Nothing else booked.</p>
            )}
          </section>
        </div>

        <aside className="panel privacy-panel" aria-labelledby="privacy-title">
          <div className="panel-label">
            <h2 id="privacy-title">Your privacy</h2>
          </div>
          <dl className="status-list">
            <div>
              <dt>Email</dt>
              <dd className={user.hideEmail ? 'ok' : ''}>{user.hideEmail ? 'Hidden behind a relay' : 'Visible to you only'}</dd>
            </div>
            <div>
              <dt>Calls</dt>
              <dd className="ok">Encrypted, never recorded</dd>
            </div>
            <div>
              <dt>Session details</dt>
              <dd className="ok">Erased {autoDeleteLabel(settings.autoDeleteHours)}</dd>
            </div>
            <div>
              <dt>Camera at start</dt>
              <dd>{settings.incognitoByDefault ? 'Avatar only' : settings.blurByDefault ? 'On, blurred' : 'On'}</dd>
            </div>
          </dl>
          <Link to="/privacy" className="link">
            Change privacy settings <Icon name="arrowRight" size={16} />
          </Link>
        </aside>
      </div>
    </div>
  )
}
