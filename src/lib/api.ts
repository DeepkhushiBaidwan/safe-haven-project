import type { ApiErrorBody } from './types'

// Same origin by default (dev proxy or the Node server hosting the build).
// Set VITE_API_URL when the app is hosted separately, e.g. on GitHub Pages.
const BASE = ((import.meta.env.VITE_API_URL as string | undefined) ?? '').replace(/\/$/, '')

const TOKEN_KEY = 'safehaven:token'

// sessionStorage on purpose: closing the tab signs you out and leaves nothing behind.
export function getToken(): string | null {
  try {
    return sessionStorage.getItem(TOKEN_KEY)
  } catch {
    return null
  }
}

export function setToken(token: string | null) {
  try {
    if (token) sessionStorage.setItem(TOKEN_KEY, token)
    else sessionStorage.removeItem(TOKEN_KEY)
  } catch {
    /* storage blocked: stays signed in for this page only */
  }
}

export class ApiError extends Error {
  status: number
  code: string
  constructor(status: number, code: string, message: string) {
    super(message)
    this.status = status
    this.code = code
  }
}

type Options = { method?: string; body?: unknown; headers?: Record<string, string> }

export async function api<T>(path: string, { method = 'GET', body, headers = {} }: Options = {}): Promise<T> {
  const token = getToken()
  let res: Response
  try {
    res = await fetch(`${BASE}/api${path}`, {
      method,
      headers: {
        ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        ...headers,
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      referrerPolicy: 'no-referrer',
    })
  } catch {
    throw new ApiError(0, 'offline', 'Can’t reach Safe Haven. Check your connection and try again.')
  }
  if (res.status === 204) return undefined as T
  const json = (await res.json().catch(() => null)) as unknown
  if (!res.ok) {
    const err = json as ApiErrorBody | null
    throw new ApiError(res.status, err?.error ?? 'error', err?.message ?? 'Something went wrong.')
  }
  return json as T
}

export function wsUrl(): string {
  const url = new URL(`${BASE}/ws`, window.location.href)
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
  url.hash = ''
  return url.href
}

/** ICE servers for WebRTC. Empty by default: no third party learns about calls. */
export function rtcConfig(): RTCConfiguration {
  let iceServers: RTCIceServer[] = []
  try {
    iceServers = JSON.parse((import.meta.env.VITE_ICE_SERVERS as string | undefined) ?? '[]') as RTCIceServer[]
  } catch {
    /* invalid JSON: fall back to none */
  }
  // Relay-only hides each person's IP address from the other (needs a TURN server).
  const relayOnly = import.meta.env.VITE_ICE_RELAY_ONLY === 'true'
  return { iceServers, iceTransportPolicy: relayOnly ? 'relay' : 'all' }
}

export const inviteLink = (code: string) => `${window.location.origin}${window.location.pathname}#/j/${code}`
