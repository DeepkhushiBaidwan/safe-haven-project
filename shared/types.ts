// Types shared by the React app (src/) and the API server (server/).

export type WorkerRole = 'social_worker' | 'peer_support' | 'counsellor'

export const ROLE_LABELS: Record<WorkerRole, string> = {
  social_worker: 'Registered social worker',
  peer_support: 'Peer support worker',
  counsellor: 'Counsellor or therapist',
}

export const ROLES = Object.keys(ROLE_LABELS) as WorkerRole[]

export type VerificationStatus = 'unsubmitted' | 'pending' | 'verified' | 'rejected'

/** What a worker sees about their own verification. Credential numbers are never sent back. */
export type VerificationSummary = {
  status: VerificationStatus
  role: WorkerRole | null
  organisation: string | null
  submittedAt: string | null
  reviewedAt: string | null
  /** Reviewer's note, e.g. why a request was declined. */
  note: string | null
}

export type VerificationInput = {
  role: WorkerRole
  organisation: string
  /** Who issued the registration or certificate, e.g. a provincial college. */
  credentialIssuer: string
  credentialNumber: string
  workEmail: string
}

/** A request as the reviewer sees it. Sensitive fields are deleted once reviewed. */
export type VerificationRequest = VerificationSummary & {
  workerId: string
  name: string
  credentialIssuer: string | null
  credentialNumber: string | null
  workEmail: string | null
}

export type Settings = {
  /** Hours until ended-session details are erased. 0 = right away. */
  autoDeleteHours: number
  /** Start calls with the avatar face over your video. */
  incognitoByDefault: boolean
  blurByDefault: boolean
}

export const DEFAULT_SETTINGS: Settings = {
  autoDeleteHours: 24,
  incognitoByDefault: false,
  blurByDefault: true,
}

/** The signed-in worker. */
export type Me = {
  id: string
  /** Real or professional name, shown to the people they support. */
  name: string
  avatarSeed: string
  hideEmail: boolean
  relayEmail: string | null
  settings: Settings
  verification: VerificationSummary
}

export type Session = {
  id: string
  /** One-time join code in the invite link. */
  code: string
  clientAlias: string
  /** ISO timestamp */
  start: string
  durationMin: number
  status: 'upcoming' | 'ended'
  endedAt: string | null
}

export type NewSession = Pick<Session, 'clientAlias' | 'start' | 'durationMin'>

/** What the person being supported sees when they open an invite link. */
export type Invite = Pick<Session, 'code' | 'clientAlias' | 'start' | 'durationMin' | 'status'> & {
  worker: { name: string; seed: string; role: WorkerRole | null; organisation: string | null }
}

export type ApiErrorBody = { error: string; message: string }

/** Messages on the /ws signalling socket. Media goes peer to peer, never through the server. */
export type ClientToServer =
  | { type: 'join'; code: string; role: 'worker' | 'client'; token?: string }
  | { type: 'signal'; data: SignalData }

export type ServerToClient =
  | { type: 'joined'; peerPresent: boolean }
  | { type: 'peer-joined' }
  | { type: 'peer-left' }
  | { type: 'signal'; data: SignalData }
  | { type: 'ended' }
  | { type: 'error'; code: 'not_found' | 'ended' | 'unauthorized' | 'full' | 'bad_request' }

export type SignalData = {
  description?: { type: 'offer' | 'answer' | 'pranswer' | 'rollback'; sdp?: string }
  candidate?: { candidate?: string; sdpMid?: string | null; sdpMLineIndex?: number | null; usernameFragment?: string | null }
}
