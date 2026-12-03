import { useMemo, useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { Avatar } from '../components/Avatar'
import { Icon } from '../components/Icon'
import { makeAlias } from '../lib/alias'
import { dayLabel, timeFormat } from '../lib/format'

import { inviteLink } from '../lib/api'
import { useStore } from '../lib/store'
import type { Session } from '../lib/types'

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

const DURATIONS = [30, 50, 60]
const DAYS_AHEAD = 7

function slotsFor(day: Date, now: Date): Date[] {
  const slots: Date[] = []
  for (let mins = 9 * 60; mins <= 17 * 60; mins += 30) {
    const d = new Date(day.getFullYear(), day.getMonth(), day.getDate(), Math.floor(mins / 60), mins % 60)
    if (d.getTime() > now.getTime() + 10 * 60_000) slots.push(d)
  }
  return slots
}

export function Book() {
  const { user, addSession } = useStore()
  const [now] = useState(() => new Date())
  const days = useMemo(
    () =>
      Array.from({ length: DAYS_AHEAD }, (_, i) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + i)).filter(
        (d) => slotsFor(d, now).length > 0,
      ),
    [now],
  )

  const [dayIndex, setDayIndex] = useState(0)
  const [slot, setSlot] = useState<Date | null>(null)
  const [duration, setDuration] = useState(50)
  const [clientAlias, setClientAlias] = useState(makeAlias)
  const [created, setCreated] = useState<Session | null>(null)
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const slots = slotsFor(days[dayIndex], now)
  const link = created ? inviteLink(created.code) : ''

  const create = async () => {
    if (!slot) return
    setError(null)
    try {
      setCreated(await addSession({ clientAlias, start: slot.toISOString(), durationMin: duration }))
    } catch {
      setError('Couldn’t create the invite. Try again.')
    }
  }

  if (user?.verification.status !== 'verified') return <Navigate to="/verify" replace />

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopied(false)
    }
  }

  const reset = () => {
    setCreated(null)
    setSlot(null)
    setClientAlias(makeAlias())
  }

  if (created) {
    return (
      <div className="page narrow">
        <section className="panel success">
          <p className="kicker">
            <Icon name="check" size={18} /> Invite created
          </p>
          <h1 className="display">Send this link to the person you’re supporting</h1>
          <p className="muted">
            {cap(dayLabel(new Date(created.start)))} · {timeFormat.format(new Date(created.start))} · {created.durationMin} min
            with {created.clientAlias}
          </p>
          <div className="link-box">
            <code>{link}</code>
            <button type="button" className="btn btn-primary" onClick={copy}>
              <Icon name={copied ? 'check' : 'copy'} size={16} /> {copied ? 'Copied' : 'Copy link'}
            </button>
          </div>
          <p className="hint">
            Only one person can use the link at a time. They’ll appear as <strong>{created.clientAlias}</strong>. They won’t be asked for a
            name, email or phone number.
          </p>
          <div className="row">
            <button type="button" className="btn btn-outline" onClick={reset}>
              Book another
            </button>
            <Link to={`/j/${created.code}`} className="btn btn-outline">
              Preview what they’ll see
            </Link>
            <Link to="/" className="btn btn-primary">
              Back to home
            </Link>
          </div>
        </section>
      </div>
    )
  }

  return (
    <div className="page narrow">
      <header className="page-head">
        <div>
          <p className="kicker">Anonymous booking</p>
          <h1 className="display">Book a session</h1>
        </div>
      </header>

      <section className="panel">
        <h2 className="section-title">Day</h2>
        <div className="day-row" role="radiogroup" aria-label="Day">
          {days.map((d, i) => (
            <button
              key={d.toISOString()}
              type="button"
              role="radio"
              aria-checked={i === dayIndex}
              className="day"
              onClick={() => {
                setDayIndex(i)
                setSlot(null)
              }}
            >
              <span className="day-name">{cap(dayLabel(d, now))}</span>
              <span className="day-num">{d.getDate()}</span>
            </button>
          ))}
        </div>

        <h2 className="section-title">Time</h2>
        <div className="slot-grid" role="radiogroup" aria-label="Time">
          {slots.map((s) => (
            <button
              key={s.toISOString()}
              type="button"
              role="radio"
              aria-checked={slot?.getTime() === s.getTime()}
              className="slot"
              onClick={() => setSlot(s)}
            >
              {timeFormat.format(s)}
            </button>
          ))}
        </div>

        <h2 className="section-title">Length</h2>
        <div className="seg" role="radiogroup" aria-label="Duration">
          {DURATIONS.map((m) => (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={m === duration}
              className="seg-btn"
              onClick={() => setDuration(m)}
            >
              {m} min
            </button>
          ))}
        </div>
      </section>

      <section className="panel">
        <h2 className="section-title">They’ll appear to you as</h2>
        <div className="identity">
          <Avatar seed={clientAlias} size={48} label={clientAlias} />
          <p className="identity-alias grow">{clientAlias}</p>
          <button
            type="button"
            className="btn btn-outline btn-icon"
            onClick={() => setClientAlias(makeAlias())}
            aria-label="Shuffle their alias"
          >
            <Icon name="shuffle" />
          </button>
        </div>
        <p className="hint">The people you support are never asked for a name, email or phone number. They can add their own name on their side, and only they will see it.</p>
      </section>

      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <button type="button" className="btn btn-primary btn-block btn-lg" disabled={!slot} onClick={create}>
        {slot ? (
          <>
            Create invite for {dayLabel(slot, now)} at {timeFormat.format(slot)}
          </>
        ) : (
          'Choose a time to continue'
        )}
      </button>
    </div>
  )
}
