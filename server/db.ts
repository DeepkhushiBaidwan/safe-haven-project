import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import type { Session, Settings, VerificationInput, VerificationSummary } from '../shared/types.ts'

/** Full verification record. Credential details are deleted once a reviewer decides. */
export type Verification = VerificationSummary & {
  credentialIssuer: string | null
  credentialNumber: string | null
  workEmail: string | null
}

export type { VerificationInput }

export type WorkerRecord = {
  id: string
  name: string
  /** HMAC of the lower-cased sign-in email. The address itself is never stored. */
  emailHash: string
  passwordHash: string
  passwordSalt: string
  avatarSeed: string
  hideEmail: boolean
  relayEmail: string | null
  settings: Settings
  verification: Verification
  createdAt: string
}

export type SessionRecord = Session & { workerId: string }

type Data = { workers: WorkerRecord[]; sessions: SessionRecord[] }

/**
 * A tiny JSON-file database. Everything lives in memory and is written to
 * disk atomically (write a temp file, then rename) after each change.
 */
export function openDb(dir: string) {
  const file = path.join(dir, 'db.json')
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  const data: Data = existsSync(file)
    ? (JSON.parse(readFileSync(file, 'utf8')) as Data)
    : { workers: [], sessions: [] }

  let timer: NodeJS.Timeout | null = null
  const flush = () => {
    timer = null
    const tmp = `${file}.tmp`
    writeFileSync(tmp, JSON.stringify(data, null, 2), { mode: 0o600 })
    renameSync(tmp, file)
  }

  return {
    data,
    /** Persist soon (batched so a burst of changes is one write). */
    save() {
      timer ??= setTimeout(flush, 50)
    },
    flush() {
      if (timer) clearTimeout(timer)
      flush()
    },
  }
}

export type Db = ReturnType<typeof openDb>
