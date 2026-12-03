import { useEffect, useRef } from 'react'

type Props = {
  stream: MediaStream | null
  muted?: boolean
  mirrored?: boolean
  className?: string
  label: string
}

/** A <video> showing a MediaStream. */
export function StreamVideo({ stream, muted = false, mirrored = false, className = '', label }: Props) {
  const ref = useRef<HTMLVideoElement>(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    el.srcObject = stream
    if (stream) void el.play().catch(() => {})
  }, [stream])

  return (
    <video
      ref={ref}
      className={`stream-video${mirrored ? ' is-mirrored' : ''} ${className}`.trim()}
      autoPlay
      playsInline
      muted={muted}
      aria-label={label}
    />
  )
}
