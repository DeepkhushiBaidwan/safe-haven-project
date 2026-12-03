import { useEffect, useRef, useState } from 'react'
import { Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import { Icon, type IconName } from '../components/Icon'
import { LiveAvatar } from '../components/LiveAvatar'
import { StreamVideo } from '../components/StreamVideo'
import { useOutgoingVideo, type VideoMode } from '../hooks/useOutgoingVideo'
import { usePeerCall, type CallStatus } from '../hooks/usePeerCall'
import { useUserMedia } from '../hooks/useUserMedia'
import { useVoiceLevel } from '../hooks/useVoiceLevel'
import { api, getToken, inviteLink } from '../lib/api'
import { neutralFace, type FaceState } from '../lib/face'
import { autoDeleteLabel } from '../lib/format'
import { loadPrivateName } from '../lib/privateName'
import { quickExit } from '../lib/quickExit'
import { useStore } from '../lib/store'
import { ROLE_LABELS, type Invite, type Session } from '../lib/types'
import type { ClientJoinChoices } from './ClientJoin'

function formatElapsed(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60)
  const s = totalSeconds % 60
  return `${m}:${s.toString().padStart(2, '0')}`
}

type ControlProps = {
  icon: IconName
  label: string
  active?: boolean
  danger?: boolean
  onClick: () => void
}

function Control({ icon, label, active = false, danger = false, onClick }: ControlProps) {
  return (
    <button
      type="button"
      className={`control${active ? ' is-active' : ''}${danger ? ' is-danger' : ''}`}
      onClick={onClick}
      aria-pressed={danger ? undefined : active}
    >
      <Icon name={icon} size={22} />
      <span>{label}</span>
    </button>
  )
}

// ── Entry points ────────────────────────────────────────────────────────────

/** The support worker's side. */
export function WorkerCall() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { ready, user, sessions, settings, endSession } = useStore()
  const live = sessions.find((s) => s.id === id)
  // Keep the session we joined, so ending it shows the "Session ended" screen instead of redirecting.
  const [joined, setJoined] = useState<Session | null>(null)
  if (!joined && live && live.status !== 'ended') setJoined(live)
  const session = joined ?? live

  if (!ready) return <div className="call" />
  if (!user || !session || (!joined && session.status === 'ended')) return <Navigate to="/" replace />

  return (
    <CallRoom
      role="worker"
      code={session.code}
      token={getToken()}
      me={{ name: user.name, seed: user.avatarSeed }}
      them={{ name: session.clientAlias, seed: session.clientAlias }}
      initial={{ camOn: true, asAvatar: settings.incognitoByDefault, blur: settings.blurByDefault }}
      inviteUrl={inviteLink(session.code)}
      onEndForAll={() => endSession(session.id)}
      endedNote={`Nothing was recorded. Details of this session will be erased ${autoDeleteLabel(settings.autoDeleteHours)}.`}
      onExit={() => navigate('/', { replace: true })}
    />
  )
}

/** The side of the person getting support. No account. */
export function ClientCall() {
  const { code = '' } = useParams()
  const navigate = useNavigate()
  const choices = useLocation().state as ClientJoinChoices | null
  const [load, setLoad] = useState<{ code: string; invite: Invite | null } | null>(null)
  // Their real name: read from this device only, never sent anywhere.
  const [privateName] = useState(() => loadPrivateName(code))

  useEffect(() => {
    let cancelled = false
    api<Invite>(`/invites/${encodeURIComponent(code)}`)
      .then((invite) => !cancelled && setLoad({ code, invite }))
      .catch(() => !cancelled && setLoad({ code, invite: null }))
    return () => {
      cancelled = true
    }
  }, [code])

  if (!load || load.code !== code) return <div className="call" />
  const { invite } = load
  if (!invite || invite.status === 'ended') return <Navigate to={`/j/${code}`} replace />

  const role = invite.worker.role
  return (
    <CallRoom
      role="client"
      code={invite.code}
      me={{ name: invite.clientAlias, seed: invite.clientAlias }}
      privateName={privateName}
      them={{
        name: invite.worker.name,
        seed: invite.worker.seed,
        detail: role ? `Verified ${ROLE_LABELS[role].toLowerCase()}` : undefined,
      }}
      initial={choices ?? { camOn: true, asAvatar: true, blur: false }}
      endedNote="Nothing was recorded."
      onExit={() => navigate(`/j/${code}`, { replace: true })}
    />
  )
}

// ── The call itself ─────────────────────────────────────────────────────────

type Person = { name: string; seed: string; detail?: string }

type RoomProps = {
  role: 'worker' | 'client'
  code: string
  token?: string | null
  me: Person
  them: Person
  privateName?: string
  initial: ClientJoinChoices
  inviteUrl?: string
  onEndForAll?: () => Promise<void>
  endedNote: string
  onExit: () => void
}

const STATUS_PROBLEMS: Partial<Record<CallStatus, { title: string; body: string }>> = {
  full: {
    title: 'Someone else is using this link',
    body: 'Only one person can join with each link. If this wasn’t you, tell your support worker.',
  },
  not_found: { title: 'This link isn’t active', body: 'It may have expired. Ask for a new link.' },
  unauthorized: { title: 'Please sign in again', body: 'Your sign-in has expired.' },
  bad_request: { title: 'Something went wrong', body: 'Try joining again.' },
}

function CallRoom({ role, code, token, me, them, privateName = '', initial, inviteUrl, onEndForAll, endedNote, onExit }: RoomProps) {
  const [micOn, setMicOn] = useState(true)
  const [camOn, setCamOn] = useState(initial.camOn)
  const [asAvatar, setAsAvatar] = useState(initial.asAvatar)
  const [blur, setBlur] = useState(initial.blur)
  const [spotlightSelf, setSpotlightSelf] = useState(false)
  const [left, setLeft] = useState(false)
  const [endedByThem, setEndedByThem] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const [copied, setCopied] = useState(false)

  const done = left || endedByThem
  const camera = useUserMedia('video', camOn && !done)
  const mic = useUserMedia('audio', !done)
  const audioTrack = mic.stream?.getAudioTracks()[0] ?? null

  useEffect(() => {
    if (audioTrack) audioTrack.enabled = micOn
  }, [audioTrack, micOn])

  const selfFace = useRef<FaceState>(neutralFace())
  const themFace = useRef<FaceState>(neutralFace())
  useVoiceLevel(micOn ? mic.stream : null, selfFace)

  const mode: VideoMode = !camera.stream ? 'avatar' : asAvatar ? 'masked' : 'video'
  const out = useOutgoingVideo({ camera: camera.stream, mode, blur, seed: me.seed, face: selfFace })
  const call = usePeerCall({ code, role, token, videoTrack: out.track, audioTrack, active: !done })

  // The other side ended the session: stop the camera and mic straight away.
  if (call.status === 'ended' && !endedByThem && !left) setEndedByThem(true)

  const connected = call.status === 'connected' && !done
  useEffect(() => {
    if (!connected) return
    const t = setInterval(() => setElapsed((e) => e + 1), 1000)
    return () => clearInterval(t)
  }, [connected])

  const end = () => {
    setLeft(true)
    void onEndForAll?.().catch(() => {})
  }

  const copy = async () => {
    if (!inviteUrl) return
    try {
      await navigator.clipboard.writeText(inviteUrl)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      /* clipboard blocked: the link is visible to copy by hand */
    }
  }

  let selfStatus: string
  if (mode === 'video') selfStatus = blur ? 'Background blurred' : 'Camera on'
  else if (mode === 'masked' && out.faceStatus === 'tracking') selfStatus = 'Avatar face on'
  else if (mode === 'masked' && out.faceStatus === 'loading') selfStatus = 'Starting avatar face…'
  else if (mode === 'masked' && out.faceStatus === 'searching') selfStatus = 'Finding your face'
  else selfStatus = 'Avatar only'

  const notes: string[] = []
  if (camOn && camera.error) notes.push(camera.error === 'blocked' ? 'Camera access is blocked.' : 'No camera found.')
  if (mic.error) notes.push(mic.error === 'blocked' ? 'Microphone access is blocked.' : 'No microphone found.')
  if (mode === 'masked' && out.faceStatus === 'searching') notes.push('Can’t see your face, so only your avatar is shown.')
  if (mode === 'masked' && out.faceStatus === 'unavailable') notes.push('Face tracking isn’t supported here, so only your avatar is shown.')

  const waitingText =
    call.status === 'waiting' ? `Waiting for ${them.name} to join…` : call.status === 'lost' ? 'Connection lost' : 'Connecting…'

  const remoteView = (big: boolean) =>
    connected && call.remoteStream ? (
      <div className="remote-frame">
        <StreamVideo stream={call.remoteStream} label={`${them.name}’s video`} className="remote-video" />
        {big && (
          <p className="stage-name">
            {them.name}
            {them.detail && (
              <span>
                <Icon name="shield" size={14} /> {them.detail}
              </span>
            )}
          </p>
        )}
      </div>
    ) : (
      <div className="person-view remote waiting">
        <LiveAvatar seed={them.seed} size={big ? 220 : 96} face={themFace} label={them.name} />
        {big && (
          <>
            <p className="remote-name">{them.name}</p>
            {them.detail && (
              <p className="remote-status">
                <Icon name="shield" size={14} /> {them.detail}
              </p>
            )}
            <p className="remote-status" role="status">
              {waitingText}
            </p>
            {role === 'worker' && inviteUrl && call.status === 'waiting' && (
              <div className="invite-wait">
                <code>{inviteUrl}</code>
                <button type="button" className="btn btn-exit" onClick={copy}>
                  <Icon name={copied ? 'check' : 'copy'} size={16} /> {copied ? 'Copied' : 'Copy link'}
                </button>
              </div>
            )}
            {call.status === 'lost' && (
              <button type="button" className="btn btn-exit" onClick={call.retry}>
                Try again
              </button>
            )}
          </>
        )}
      </div>
    )

  const selfView = <StreamVideo stream={out.stream} muted mirrored label="Your video, as they see it" className="self-video" />

  const problem = STATUS_PROBLEMS[call.status]

  return (
    <div className="call">
      <header className="call-top">
        <span className="call-badge">
          <Icon name="lock" size={16} /> End-to-end encrypted · Not recorded
        </span>
        <span className="call-timer">{connected ? formatElapsed(elapsed) : 'Not connected'}</span>
        <button type="button" className="btn btn-exit" onClick={quickExit}>
          <Icon name="exit" size={16} /> Quick exit
        </button>
      </header>

      <div className="stage">
        <div className="stage-main">{spotlightSelf ? selfView : remoteView(true)}</div>

        <button
          type="button"
          className={`pip${mode === 'masked' ? ' is-incognito' : ''}`}
          onClick={() => setSpotlightSelf(!spotlightSelf)}
          aria-label={spotlightSelf ? `Show ${them.name} large` : 'Show yourself large'}
        >
          {spotlightSelf ? remoteView(false) : selfView}
          <span className="pip-label">
            {spotlightSelf ? (
              them.name
            ) : (
              <>
                {mode !== 'video' && <Icon name="mask" size={14} />} {privateName ? `You (${privateName})` : 'You'} ·{' '}
                {selfStatus}
                {!micOn && <Icon name="micOff" size={14} />}
              </>
            )}
          </span>
        </button>

        {notes.length > 0 && (
          <div className="call-notes" role="status">
            {notes.map((n) => (
              <p key={n}>{n}</p>
            ))}
          </div>
        )}
      </div>

      <p className="call-hint">
        {privateName
          ? `Only you see your name. ${them.name} sees “${me.name}”.`
          : mode === 'masked'
            ? 'Your face is covered on this device before anything is sent.'
            : mode === 'avatar'
              ? 'Your camera is off. They see your avatar.'
              : 'They see your camera.'}
      </p>

      <nav className="controls" aria-label="Call controls">
        <Control icon={micOn ? 'mic' : 'micOff'} label={micOn ? 'Mute' : 'Unmute'} active={!micOn} onClick={() => setMicOn(!micOn)} />
        <Control icon={camOn ? 'cam' : 'camOff'} label={camOn ? 'Camera' : 'Camera off'} active={!camOn} onClick={() => setCamOn(!camOn)} />
        <Control icon="mask" label="Avatar face" active={asAvatar} onClick={() => setAsAvatar(!asAvatar)} />
        <Control icon="blur" label="Blur" active={blur} onClick={() => setBlur(!blur)} />
        <Control icon="phoneOff" label={role === 'client' ? 'Leave' : 'End call'} danger onClick={end} />
      </nav>

      {(done || problem) && (
        <div className="overlay" role="dialog" aria-modal="true" aria-labelledby="ended-title">
          <div className="panel ended-card">
            {problem && !done ? (
              <>
                <h2 id="ended-title" className="display">
                  {problem.title}
                </h2>
                <p className="muted">{problem.body}</p>
                <button type="button" className="btn btn-primary btn-block" onClick={onExit} autoFocus>
                  Close
                </button>
              </>
            ) : (
              <>
                <h2 id="ended-title" className="display">
                  {endedByThem ? `${them.name} ended the session` : role === 'client' ? 'You’ve left the session' : 'Session ended'}
                </h2>
                <p className="muted">{endedNote}</p>
                {role === 'client' && left && (
                  <button
                    type="button"
                    className="btn btn-outline btn-block"
                    onClick={() => {
                      setLeft(false)
                      call.retry()
                    }}
                  >
                    Rejoin
                  </button>
                )}
                <button type="button" className="btn btn-primary btn-block" onClick={onExit} autoFocus>
                  {role === 'client' ? 'Close' : 'Back to home'}
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
