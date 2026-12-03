import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { ApiError, api, getToken, setToken } from './api'
import {
  DEFAULT_SETTINGS,
  type Me,
  type NewSession,
  type Session,
  type Settings,
  type VerificationInput,
} from './types'

const ONBOARDED_KEY = 'safehaven:onboarded'

function readOnboarded(): boolean {
  try {
    return sessionStorage.getItem(ONBOARDED_KEY) === '1'
  } catch {
    return false
  }
}

type SignUpInput = { name: string; email: string; password: string; hideEmail: boolean }
type AuthResponse = { token: string; me: Me }

type StoreValue = {
  /** False until we know whether a saved sign-in is still valid. */
  ready: boolean
  onboarded: boolean
  user: Me | null
  settings: Settings
  sessions: Session[]
  completeOnboarding: () => void
  signUp: (input: SignUpInput) => Promise<void>
  signIn: (email: string, password: string) => Promise<void>
  signOut: () => Promise<void>
  refresh: () => Promise<void>
  addSession: (input: NewSession) => Promise<Session>
  endSession: (id: string) => Promise<void>
  updateSettings: (patch: Partial<Settings>) => Promise<void>
  updateUser: (patch: { name?: string; hideEmail?: boolean }) => Promise<void>
  submitVerification: (input: VerificationInput) => Promise<void>
  wipeEverything: () => Promise<void>
}

const StoreContext = createContext<StoreValue | null>(null)

export function StoreProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(() => !getToken())
  const [onboarded, setOnboarded] = useState(readOnboarded)
  const [user, setUser] = useState<Me | null>(null)
  const [sessions, setSessions] = useState<Session[]>([])

  const clear = useCallback(() => {
    setToken(null)
    setUser(null)
    setSessions([])
  }, [])

  const load = useCallback(async () => {
    try {
      const [me, list] = await Promise.all([api<Me>('/me'), api<Session[]>('/sessions')])
      setUser(me)
      setSessions(list)
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) clear()
      else throw e
    }
  }, [clear])

  // Restore a sign-in from earlier in this tab.
  useEffect(() => {
    if (!getToken()) return
    load()
      .catch(() => {})
      .finally(() => setReady(true))
  }, [load])

  const completeOnboarding = useCallback(() => {
    setOnboarded(true)
    try {
      sessionStorage.setItem(ONBOARDED_KEY, '1')
    } catch {
      /* ignore */
    }
  }, [])

  const afterAuth = useCallback(
    async ({ token, me }: AuthResponse) => {
      setToken(token)
      setUser(me)
      completeOnboarding()
      setSessions(await api<Session[]>('/sessions'))
    },
    [completeOnboarding],
  )

  const value = useMemo<StoreValue>(
    () => ({
      ready,
      onboarded,
      user,
      settings: user?.settings ?? DEFAULT_SETTINGS,
      sessions,
      completeOnboarding,
      signUp: async (input) => afterAuth(await api<AuthResponse>('/auth/signup', { method: 'POST', body: input })),
      signIn: async (email, password) =>
        afterAuth(await api<AuthResponse>('/auth/login', { method: 'POST', body: { email, password } })),
      signOut: async () => {
        await api('/auth/logout', { method: 'POST' }).catch(() => {})
        clear()
      },
      refresh: load,
      addSession: async (input) => {
        const session = await api<Session>('/sessions', { method: 'POST', body: input })
        setSessions((s) => [...s, session])
        return session
      },
      endSession: async (id) => {
        await api(`/sessions/${id}/end`, { method: 'POST' })
        setSessions(await api<Session[]>('/sessions'))
      },
      updateSettings: async (patch) => {
        if (user) setUser({ ...user, settings: { ...user.settings, ...patch } })
        setUser(await api<Me>('/me', { method: 'PATCH', body: { settings: patch } }))
        setSessions(await api<Session[]>('/sessions'))
      },
      updateUser: async (patch) => {
        setUser(await api<Me>('/me', { method: 'PATCH', body: patch }))
      },
      submitVerification: async (input) => {
        setUser(await api<Me>('/me/verification', { method: 'POST', body: input }))
      },
      wipeEverything: async () => {
        await api('/me', { method: 'DELETE' })
        clear()
      },
    }),
    [ready, onboarded, user, sessions, completeOnboarding, afterAuth, clear, load],
  )

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
}

export function useStore(): StoreValue {
  const ctx = useContext(StoreContext)
  if (!ctx) throw new Error('useStore must be used inside <StoreProvider>')
  return ctx
}
