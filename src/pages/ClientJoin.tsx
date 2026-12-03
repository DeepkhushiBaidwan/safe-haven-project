import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { CameraPreview } from '../components/CameraPreview'
import { Icon } from '../components/Icon'
import { Brand } from '../components/Layout'
import { LiveAvatar } from '../components/LiveAvatar'
import { Toggle } from '../components/Toggle'
import { api } from '../lib/api'
import { neutralFace, type FaceState } from '../lib/face'
import { dayLabel, timeFormat } from '../lib/format'
import { loadPrivateName, savePrivateName } from '../lib/privateName'
import { quickExit } from '../lib/quickExit'
import { ROLE_LABELS, type Invite } from '../lib/types'

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/** Choices made on the join page, passed to the call through router state. */
export type ClientJoinChoices = { asAvatar: boolean; camOn: boolean; blur: boolean }

type Load = { code: string; invite: Invite | null }

/** What a person seeking support sees when they open their invite link. No account needed. */
export function ClientJoin() {
  const { code = '' } = useParams()
  const navigate = useNavigate()
  const [load, setLoad] = useState<Load | null>(null)

  const [name, setName] = useState(() => loadPrivateName(code))
  const [asAvatar, setAsAvatar] = useState(true)
  const [camOn, setCamOn] = useState(true)
  const [blur, setBlur] = useState(false)
  const [preview, setPreview] = useState(false)
  const previewFace = useRef<FaceState>(neutralFace())

  useEffect(() => {
    let cancelled = false
    api<Invite>(`/invites/${encodeURIComponent(code)}`)
      .then((invite) => !cancelled && setLoad({ code, invite }))
      .catch(() => !cancelled && setLoad({ code, invite: null }))
    return () => {
      cancelled = true
    }
  }, [code])

  const join = (e: FormEvent) => {
    e.preventDefault()
    savePrivateName(code, name)
    const choices: ClientJoinChoices = { asAvatar, camOn, blur }
    navigate(`/j/${code}/call`, { state: choices })
  }

  const shell = (children: ReactNode) => (
    <div className="auth-page">
      <div className="auth-panel">
        <div className="auth-head">
          <Brand />
          <button type="button" className="btn btn-exit" onClick={quickExit}>
            <Icon name="exit" size={16} /> Quick exit
          </button>
        </div>
        {children}
      </div>
    </div>
  )

  if (!load || load.code !== code) return shell(<p className="muted">Opening your invite…</p>)
  const { invite } = load
  if (!invite || invite.status === 'ended') {
    return shell(
      <>
        <h1 className="display">{invite ? 'This session has ended' : 'This link isn’t active'}</h1>
        <p className="lede">
          {invite
            ? 'Nothing was recorded. You can close this page.'
            : 'It may have expired. Ask your support worker for a new link.'}
        </p>
      </>,
    )
  }

  const start = new Date(invite.start)
  const worker = invite.worker

  return shell(
    <form className="form-stack" onSubmit={join}>
      <div>
        <p className="kicker">Private session</p>
        <h1 className="display">You’re invited to talk with {worker.name}</h1>
      </div>
      {worker.role && (
        <p className="verified-badge">
          <Icon name="shield" size={16} /> Verified {ROLE_LABELS[worker.role].toLowerCase()}
          {worker.organisation ? ` · ${worker.organisation}` : ''}
        </p>
      )}
      <p className="lede">
        {cap(dayLabel(start))} at {timeFormat.format(start)} · {invite.durationMin} minutes
      </p>

      <div className="identity">
        <LiveAvatar seed={invite.clientAlias} size={64} face={previewFace} />
        <div>
          <p className="kicker">{worker.name} will see you as</p>
          <p className="identity-alias">{invite.clientAlias}</p>
        </div>
      </div>

      <label className="field">
        <span>Your name (optional)</span>
        <input
          type="text"
          autoComplete="off"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="What should we call you?"
        />
      </label>
      <p className="hint private-note">
        <Icon name="lock" size={14} /> Only you see this. It stays on this device and is never shared with {worker.name}.
      </p>

      <div className="hide-email">
        <Toggle
          checked={camOn}
          onChange={setCamOn}
          label="Use my camera"
          hint={camOn ? 'So they can see your body language.' : 'They’ll see only your avatar, moving when you talk.'}
        />
        {camOn && (
          <Toggle
            checked={asAvatar}
            onChange={setAsAvatar}
            label="Cover my face with my avatar"
            hint="Your body and hands still show. Your face is swapped for an avatar that copies your expressions and lips as you talk. Your real face never leaves this device."
          />
        )}
        {camOn && (
          <Toggle checked={blur} onChange={setBlur} label="Blur my surroundings" hint="Makes your room harder to recognise." />
        )}
      </div>

      {camOn &&
        (preview ? (
          <CameraPreview seed={invite.clientAlias} camOn={camOn} asAvatar={asAvatar} blur={blur} />
        ) : (
          <button type="button" className="btn btn-outline" onClick={() => setPreview(true)}>
            <Icon name="cam" size={18} /> Check what they’ll see
          </button>
        ))}

      <button type="submit" className="btn btn-primary btn-block btn-lg">
        Join session <Icon name="arrowRight" size={18} />
      </button>
      <p className="hint">No account needed. We never ask for your email or phone number.</p>
    </form>,
  )
}
