import { useEffect, useState } from 'react'

export type MediaError = 'blocked' | 'unavailable'

/**
 * Holds a camera or microphone stream only while `enabled` is true.
 * Turning it off stops the tracks, so the device's camera light goes off.
 */
export function useUserMedia(kind: 'video' | 'audio', enabled: boolean) {
  const [state, setState] = useState<{ stream: MediaStream | null; error: MediaError | null }>({
    stream: null,
    error: null,
  })
  const supported = typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia

  useEffect(() => {
    if (!enabled || !supported) return
    let cancelled = false
    let stream: MediaStream | null = null
    const constraints: MediaStreamConstraints =
      kind === 'video'
        ? { video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } } }
        : { audio: { echoCancellation: true, noiseSuppression: true } }

    navigator.mediaDevices
      .getUserMedia(constraints)
      .then((s) => {
        if (cancelled) {
          s.getTracks().forEach((t) => t.stop())
          return
        }
        stream = s
        setState({ stream: s, error: null })
      })
      .catch((e: unknown) => {
        if (cancelled) return
        const blocked = e instanceof DOMException && e.name === 'NotAllowedError'
        setState({ stream: null, error: blocked ? 'blocked' : 'unavailable' })
      })

    return () => {
      cancelled = true
      stream?.getTracks().forEach((t) => t.stop())
    }
  }, [kind, enabled, supported])

  return {
    stream: enabled && state.stream?.active ? state.stream : null,
    error: !supported ? ('unavailable' as const) : enabled ? state.error : null,
  }
}
