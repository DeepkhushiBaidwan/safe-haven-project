// Safe Haven API + signalling server.
// Run with Node 24+ (TypeScript types are stripped natively): node server/index.ts

import { appendFileSync, existsSync, readFileSync } from 'node:fs'
import { createHmac, randomBytes, randomInt, scrypt as scryptCb, timingSafeEqual } from 'node:crypto'
import { createServer } from 'node:http'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import express, { type NextFunction, type Request, type Response } from 'express'
import { WebSocket, WebSocketServer } from 'ws'
import {
  DEFAULT_SETTINGS,
  ROLES,
  type ClientToServer,
  type Invite,
  type Me,
  type ServerToClient,
  type Session,
  type Settings,
  type VerificationRequest,
} from '../shared/types.ts'
import { openDb, type SessionRecord, type WorkerRecord } from './db.ts'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const ENV_FILE = path.join(ROOT, '.env.local')

// ── Config & secrets ────────────────────────────────────────────────────────
// Secrets live in .env.local (gitignored). If one is missing we generate it
// locally and save it there, so nothing secret is ever typed into a chat or committed.
try {
  process.loadEnvFile(ENV_FILE)
} catch {
  /* no .env.local yet */
}

function ensureSecret(name: string): string {
  const existing = process.env[name]
  if (existing) return existing
  const value = randomBytes(32).toString('base64url')
  const prefix = existsSync(ENV_FILE) && !readFileSync(ENV_FILE, 'utf8').endsWith('\n') ? '\n' : ''
  appendFileSync(ENV_FILE, `${prefix}${name}=${value}\n`, { mode: 0o600 })
  process.env[name] = value
  console.log(`Generated ${name} and saved it to .env.local`)
  return value
}

const PORT = Number(process.env.PORT ?? 8787)
const SERVER_SECRET = ensureSecret('SERVER_SECRET')
const ADMIN_TOKEN = ensureSecret('ADMIN_TOKEN')
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS ?? '').split(',').map((s) => s.trim()).filter(Boolean)
const TOKEN_TTL_MS = 12 * 3_600_000

const db = openDb(path.join(ROOT, 'server', 'data'))
const { data } = db

// ── Helpers ─────────────────────────────────────────────────────────────────
class HttpError extends Error {
  status: number
  code: string
  constructor(status: number, code: string, message: string) {
    super(message)
    this.status = status
    this.code = code
  }
}

const scrypt = promisify(scryptCb) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>

async function hashPassword(password: string, salt = randomBytes(16)) {
  const hash = await scrypt(password, salt, 64)
  return { hash: hash.toString('base64'), salt: salt.toString('base64') }
}

function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a)
  const bb = Buffer.from(b)
  return ab.length === bb.length && timingSafeEqual(ab, bb)
}

const emailHash = (email: string) => createHmac('sha256', SERVER_SECRET).update(email.trim().toLowerCase()).digest('hex')
const newId = () => randomBytes(9).toString('base64url')

// No 0/O, 1/I/L, so codes are easy to read aloud.
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
function newCode(): string {
  let code: string
  do code = Array.from({ length: 8 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('')
  while (data.sessions.some((s) => s.code === code))
  return code
}

function relayEmail(name: string): string {
  const local = name.toLowerCase().replace(/[^a-z0-9]+/g, '.').replace(/^\.|\.$/g, '') || 'worker'
  return `${local}.${randomBytes(2).toString('hex')}@relay.safehaven.app`
}

function text(value: unknown, field: string, max: number, { optional = false } = {}): string {
  if (value === undefined && optional) return ''
  if (typeof value !== 'string') throw new HttpError(400, 'bad_request', `${field} is missing.`)
  const v = value.trim()
  if (!v && !optional) throw new HttpError(400, 'bad_request', `${field} is missing.`)
  if (v.length > max) throw new HttpError(400, 'bad_request', `${field} is too long.`)
  return v
}

const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)

/** Simple fixed-window rate limiter, keyed by e.g. IP. */
function rateLimit(max: number, windowMs: number) {
  const hits = new Map<string, { n: number; reset: number }>()
  return (key: string) => {
    const now = Date.now()
    const entry = hits.get(key)
    if (!entry || entry.reset < now) {
      hits.set(key, { n: 1, reset: now + windowMs })
      return
    }
    entry.n += 1
    if (entry.n > max) throw new HttpError(429, 'rate_limited', 'Too many attempts. Wait a few minutes and try again.')
  }
}
const authLimit = rateLimit(10, 15 * 60_000)
const inviteLimit = rateLimit(60, 60_000)

// ── Sessions: pruning (auto-delete) ─────────────────────────────────────────
function prune(now = Date.now()) {
  const before = data.sessions.length
  data.sessions = data.sessions.filter((s) => {
    const owner = data.workers.find((w) => w.id === s.workerId)
    if (!owner) return false
    if (s.status === 'ended' && s.endedAt) {
      return now - Date.parse(s.endedAt) < owner.settings.autoDeleteHours * 3_600_000
    }
    // Upcoming sessions nobody used are erased a week after their slot.
    return now - Date.parse(s.start) < 7 * 24 * 3_600_000
  })
  if (data.sessions.length !== before) db.save()
}
setInterval(prune, 60_000).unref()

// ── Auth tokens (memory only: a restart signs everyone out) ────────────────
const tokens = new Map<string, { workerId: string; expires: number }>()

function issueToken(workerId: string): string {
  const token = randomBytes(32).toString('base64url')
  tokens.set(token, { workerId, expires: Date.now() + TOKEN_TTL_MS })
  return token
}

function workerForToken(token: string | undefined): WorkerRecord | null {
  if (!token) return null
  const entry = tokens.get(token)
  if (!entry || entry.expires < Date.now()) {
    tokens.delete(token)
    return null
  }
  return data.workers.find((w) => w.id === entry.workerId) ?? null
}

const bearer = (req: Request) => req.get('authorization')?.replace(/^Bearer\s+/i, '')

type Authed = Request & { worker: WorkerRecord }

function requireWorker(req: Request, _res: Response, next: NextFunction) {
  const worker = workerForToken(bearer(req))
  if (!worker) throw new HttpError(401, 'unauthorized', 'Please sign in again.')
  ;(req as Authed).worker = worker
  next()
}

function requireAdmin(req: Request, _res: Response, next: NextFunction) {
  if (!safeEqual(req.get('x-admin-token') ?? '', ADMIN_TOKEN)) {
    throw new HttpError(401, 'unauthorized', 'That reviewer token isn’t right.')
  }
  next()
}

// ── Views ───────────────────────────────────────────────────────────────────
function toMe(w: WorkerRecord): Me {
  const { status, role, organisation, submittedAt, reviewedAt, note } = w.verification
  return {
    id: w.id,
    name: w.name,
    avatarSeed: w.avatarSeed,
    hideEmail: w.hideEmail,
    relayEmail: w.relayEmail,
    settings: w.settings,
    verification: { status, role, organisation, submittedAt, reviewedAt, note },
  }
}

const toSession = ({ workerId: _omit, ...s }: SessionRecord): Session => s

function toInvite(s: SessionRecord, w: WorkerRecord): Invite {
  return {
    code: s.code,
    clientAlias: s.clientAlias,
    start: s.start,
    durationMin: s.durationMin,
    status: s.status,
    worker: { name: w.name, seed: w.avatarSeed, role: w.verification.role, organisation: w.verification.organisation },
  }
}

// ── HTTP API ────────────────────────────────────────────────────────────────
const app = express()
app.disable('x-powered-by')
app.set('trust proxy', 'loopback')
app.use(express.json({ limit: '20kb' }))

app.use((req, res, next) => {
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'X-Frame-Options': 'DENY',
    'Permissions-Policy': 'camera=(self), microphone=(self), geolocation=()',
  })
  if (req.path.startsWith('/api')) res.set('Cache-Control', 'no-store')
  const origin = req.get('origin')
  if (origin && ALLOWED_ORIGINS.includes(origin)) {
    res.set({
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Headers': 'authorization, content-type, x-admin-token',
      'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE',
      Vary: 'Origin',
    })
    if (req.method === 'OPTIONS') return void res.sendStatus(204)
  }
  next()
})

const api = express.Router()

api.get('/health', (_req, res) => {
  res.json({ ok: true })
})

api.post('/auth/signup', async (req, res) => {
  authLimit(`signup:${req.ip}`)
  const name = text(req.body?.name, 'Your name', 80)
  const email = text(req.body?.email, 'Email', 200)
  const password = typeof req.body?.password === 'string' ? req.body.password : ''
  if (!isEmail(email)) throw new HttpError(400, 'bad_request', 'That email doesn’t look quite right.')
  if (password.length < 10) throw new HttpError(400, 'bad_request', 'Use at least 10 characters for your password.')
  const hash = emailHash(email)
  if (data.workers.some((w) => w.emailHash === hash)) {
    throw new HttpError(409, 'exists', 'There’s already an account with that email. Try signing in.')
  }
  const pw = await hashPassword(password)
  const hideEmail = req.body?.hideEmail !== false
  const worker: WorkerRecord = {
    id: newId(),
    name,
    emailHash: hash,
    passwordHash: pw.hash,
    passwordSalt: pw.salt,
    avatarSeed: `${name}-${randomBytes(3).toString('hex')}`,
    hideEmail,
    relayEmail: hideEmail ? relayEmail(name) : null,
    settings: { ...DEFAULT_SETTINGS },
    verification: {
      status: 'unsubmitted',
      role: null,
      organisation: null,
      submittedAt: null,
      reviewedAt: null,
      note: null,
      credentialIssuer: null,
      credentialNumber: null,
      workEmail: null,
    },
    createdAt: new Date().toISOString(),
  }
  data.workers.push(worker)
  db.save()
  res.status(201).json({ token: issueToken(worker.id), me: toMe(worker) })
})

api.post('/auth/login', async (req, res) => {
  const email = text(req.body?.email, 'Email', 200)
  authLimit(`login:${req.ip}:${email.toLowerCase()}`)
  const password = typeof req.body?.password === 'string' ? req.body.password : ''
  const worker = data.workers.find((w) => w.emailHash === emailHash(email))
  // Hash even when there's no account, so response time doesn't reveal which emails exist.
  const { hash } = await hashPassword(password, worker ? Buffer.from(worker.passwordSalt, 'base64') : randomBytes(16))
  if (!worker || !safeEqual(hash, worker.passwordHash)) {
    throw new HttpError(401, 'bad_credentials', 'That email and password don’t match.')
  }
  res.json({ token: issueToken(worker.id), me: toMe(worker) })
})

api.post('/auth/logout', (req, res) => {
  const token = bearer(req)
  if (token) tokens.delete(token)
  res.sendStatus(204)
})

api.get('/me', requireWorker, (req, res) => {
  res.json(toMe((req as Authed).worker))
})

api.patch('/me', requireWorker, (req, res) => {
  const w = (req as Authed).worker
  const body = req.body ?? {}
  if (body.name !== undefined) w.name = text(body.name, 'Your name', 80)
  if (typeof body.hideEmail === 'boolean') {
    w.hideEmail = body.hideEmail
    w.relayEmail = body.hideEmail ? (w.relayEmail ?? relayEmail(w.name)) : null
  }
  if (body.settings && typeof body.settings === 'object') {
    const s = body.settings as Partial<Settings>
    if (typeof s.autoDeleteHours === 'number' && [0, 24, 72, 168].includes(s.autoDeleteHours)) {
      w.settings.autoDeleteHours = s.autoDeleteHours
    }
    if (typeof s.incognitoByDefault === 'boolean') w.settings.incognitoByDefault = s.incognitoByDefault
    if (typeof s.blurByDefault === 'boolean') w.settings.blurByDefault = s.blurByDefault
  }
  db.save()
  prune()
  res.json(toMe(w))
})

/** "Wipe everything": deletes the account, all its sessions, and signs out everywhere. */
api.delete('/me', requireWorker, (req, res) => {
  const w = (req as Authed).worker
  for (const s of data.sessions.filter((x) => x.workerId === w.id)) closeRoom(s.code)
  data.sessions = data.sessions.filter((s) => s.workerId !== w.id)
  data.workers = data.workers.filter((x) => x.id !== w.id)
  for (const [t, entry] of tokens) if (entry.workerId === w.id) tokens.delete(t)
  db.flush()
  res.sendStatus(204)
})

api.post('/me/verification', requireWorker, (req, res) => {
  const w = (req as Authed).worker
  if (w.verification.status === 'pending' || w.verification.status === 'verified') {
    throw new HttpError(409, 'already_submitted', 'Your details are already with a reviewer.')
  }
  const body = req.body ?? {}
  if (!ROLES.includes(body.role)) throw new HttpError(400, 'bad_request', 'Choose your role.')
  const workEmail = text(body.workEmail, 'Work email', 200)
  if (!isEmail(workEmail)) throw new HttpError(400, 'bad_request', 'That work email doesn’t look quite right.')
  w.verification = {
    status: 'pending',
    role: body.role,
    organisation: text(body.organisation, 'Organisation', 120),
    credentialIssuer: text(body.credentialIssuer, 'Who issued it', 120),
    credentialNumber: text(body.credentialNumber, 'Registration or certificate number', 60),
    workEmail,
    submittedAt: new Date().toISOString(),
    reviewedAt: null,
    note: null,
  }
  db.save()
  res.json(toMe(w))
})

api.get('/sessions', requireWorker, (req, res) => {
  prune()
  const w = (req as Authed).worker
  res.json(data.sessions.filter((s) => s.workerId === w.id).map(toSession))
})

api.post('/sessions', requireWorker, (req, res) => {
  const w = (req as Authed).worker
  if (w.verification.status !== 'verified') {
    throw new HttpError(403, 'verification_required', 'You can host sessions once your account is verified.')
  }
  const start = text(req.body?.start, 'Start time', 40)
  const durationMin = Number(req.body?.durationMin)
  if (Number.isNaN(Date.parse(start))) throw new HttpError(400, 'bad_request', 'That start time isn’t valid.')
  if (![30, 50, 60].includes(durationMin)) throw new HttpError(400, 'bad_request', 'Choose 30, 50 or 60 minutes.')
  const session: SessionRecord = {
    id: newId(),
    code: newCode(),
    clientAlias: text(req.body?.clientAlias, 'Alias', 40),
    start: new Date(start).toISOString(),
    durationMin,
    status: 'upcoming',
    endedAt: null,
    workerId: w.id,
  }
  data.sessions.push(session)
  db.save()
  res.status(201).json(toSession(session))
})

api.post('/sessions/:id/end', requireWorker, (req, res) => {
  const w = (req as Authed).worker
  const s = data.sessions.find((x) => x.id === req.params.id && x.workerId === w.id)
  if (!s) throw new HttpError(404, 'not_found', 'That session doesn’t exist.')
  if (s.status !== 'ended') {
    s.status = 'ended'
    s.endedAt = new Date().toISOString()
    closeRoom(s.code, { type: 'ended' })
    db.save()
    prune()
  }
  res.sendStatus(204)
})

/** Public: the invite page for the person being supported. No account. */
api.get('/invites/:code', (req, res) => {
  inviteLimit(`invite:${req.ip}`)
  prune()
  const s = data.sessions.find((x) => x.code === String(req.params.code).toUpperCase())
  const w = s && data.workers.find((x) => x.id === s.workerId)
  if (!s || !w) throw new HttpError(404, 'not_found', 'This link isn’t active.')
  res.json(toInvite(s, w))
})

// Reviewer endpoints (header: x-admin-token).
api.get('/admin/verifications', requireAdmin, (_req, res) => {
  const list: VerificationRequest[] = data.workers
    .filter((w) => w.verification.status !== 'unsubmitted')
    .map((w) => ({ workerId: w.id, name: w.name, ...w.verification }))
    .sort((a, b) => (b.submittedAt ?? '').localeCompare(a.submittedAt ?? ''))
  res.json(list)
})

api.post('/admin/verifications/:workerId', requireAdmin, (req, res) => {
  const w = data.workers.find((x) => x.id === req.params.workerId)
  if (!w || w.verification.status !== 'pending') throw new HttpError(404, 'not_found', 'No pending request for that worker.')
  const decision = req.body?.decision
  if (decision !== 'approve' && decision !== 'reject') throw new HttpError(400, 'bad_request', 'Approve or reject.')
  const note = text(req.body?.note, 'Note', 300, { optional: true }) || null
  // Data minimisation: once decided, keep only the outcome, never the credential details.
  w.verification = {
    ...w.verification,
    status: decision === 'approve' ? 'verified' : 'rejected',
    reviewedAt: new Date().toISOString(),
    note,
    credentialIssuer: null,
    credentialNumber: null,
    workEmail: null,
  }
  db.save()
  res.json({ workerId: w.id, name: w.name, ...w.verification })
})

app.use('/api', api)

// In production the same server also hosts the built React app.
const DIST = path.join(ROOT, 'dist')
if (existsSync(DIST)) app.use(express.static(DIST))

app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof HttpError) return void res.status(err.status).json({ error: err.code, message: err.message })
  if (err instanceof SyntaxError) return void res.status(400).json({ error: 'bad_request', message: 'Invalid JSON.' })
  console.error(err)
  res.status(500).json({ error: 'server_error', message: 'Something went wrong on our side.' })
})

// ── WebRTC signalling ───────────────────────────────────────────────────────
// The server only passes connection details between the two browsers.
// Audio and video travel directly between them, encrypted, and never touch the server.
type Room = { worker?: WebSocket; client?: WebSocket }
const rooms = new Map<string, Room>()

const send = (ws: WebSocket | undefined, msg: ServerToClient) => {
  if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg))
}

function closeRoom(code: string, msg?: ServerToClient) {
  const room = rooms.get(code)
  if (!room) return
  for (const ws of [room.worker, room.client]) {
    if (msg) send(ws, msg)
    ws?.close(1000)
  }
  rooms.delete(code)
}

const server = createServer(app)
const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 64 * 1024 })
const alive = new WeakMap<WebSocket, boolean>()

wss.on('connection', (ws) => {
  alive.set(ws, true)
  ws.on('pong', () => alive.set(ws, true))
  let seat: { code: string; role: 'worker' | 'client' } | null = null
  const joinTimeout = setTimeout(() => seat || ws.close(4000, 'join timeout'), 10_000)

  const fail = (code: Extract<ServerToClient, { type: 'error' }>['code']) => {
    send(ws, { type: 'error', code })
    ws.close(4001)
  }

  ws.on('message', (raw) => {
    let msg: ClientToServer
    try {
      msg = JSON.parse(String(raw)) as ClientToServer
    } catch {
      return fail('bad_request')
    }

    if (!seat) {
      if (msg.type !== 'join' || typeof msg.code !== 'string') return fail('bad_request')
      const session = data.sessions.find((s) => s.code === msg.code.toUpperCase())
      if (!session) return fail('not_found')
      if (session.status === 'ended') return fail('ended')
      const role = msg.role === 'worker' ? 'worker' : 'client'
      if (role === 'worker' && workerForToken(msg.token)?.id !== session.workerId) return fail('unauthorized')

      const room = rooms.get(session.code) ?? {}
      const existing = room[role]
      if (existing && existing.readyState === WebSocket.OPEN) {
        // The worker may reconnect (e.g. after a refresh). A second person with the link may not.
        if (role === 'client') return fail('full')
        existing.close(4002, 'replaced')
      }
      room[role] = ws
      rooms.set(session.code, room)
      seat = { code: session.code, role }
      clearTimeout(joinTimeout)

      const other = role === 'worker' ? room.client : room.worker
      const peerPresent = other?.readyState === WebSocket.OPEN
      send(ws, { type: 'joined', peerPresent })
      // The person already waiting starts the WebRTC offer.
      if (peerPresent) send(other, { type: 'peer-joined' })
      return
    }

    if (msg.type === 'signal') {
      const room = rooms.get(seat.code)
      send(seat.role === 'worker' ? room?.client : room?.worker, { type: 'signal', data: msg.data })
    }
  })

  ws.on('close', () => {
    clearTimeout(joinTimeout)
    if (!seat) return
    const room = rooms.get(seat.code)
    if (!room || room[seat.role] !== ws) return
    delete room[seat.role]
    send(seat.role === 'worker' ? room.client : room.worker, { type: 'peer-left' })
    if (!room.worker && !room.client) rooms.delete(seat.code)
  })
})

// Drop sockets that stopped answering (closed laptop, lost network).
setInterval(() => {
  for (const ws of wss.clients) {
    if (!alive.get(ws)) {
      ws.terminate()
      continue
    }
    alive.set(ws, false)
    ws.ping()
  }
}, 30_000).unref()

server.listen(PORT, () => {
  console.log(`Safe Haven API on http://localhost:${PORT}`)
  console.log('Reviewer page: /#/admin (token: ADMIN_TOKEN in .env.local)')
})

const shutdown = () => {
  db.flush()
  process.exit(0)
}
process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)
