// A client's real name is kept only in their own browser tab, keyed by invite code.
// It is never written to the shared session, so the worker never receives it.
const key = (code: string) => `safehaven:private-name:${code}`

export function loadPrivateName(code: string): string {
  try {
    return sessionStorage.getItem(key(code)) ?? ''
  } catch {
    return ''
  }
}

export function savePrivateName(code: string, name: string): void {
  try {
    if (name.trim()) sessionStorage.setItem(key(code), name.trim())
    else sessionStorage.removeItem(key(code))
  } catch {
    /* storage blocked: the name simply isn't remembered */
  }
}
