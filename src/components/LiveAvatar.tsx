import { useEffect, useMemo, useRef, type RefObject } from 'react'
import { AVATAR_INK, avatarShape, createAvatarAnimator } from '../lib/avatarAnimator'
import type { FaceState } from '../lib/face'

type Props = {
  seed: string
  size: number
  face: RefObject<FaceState>
  label?: string
}

/**
 * The avatar face on its own (SVG), e.g. on the join page or while waiting.
 * Uses the same animator as the face drawn over video in calls.
 */
export function LiveAvatar({ seed, size, face, label }: Props) {
  const shape = useMemo(() => avatarShape(seed), [seed])

  const rootRef = useRef<SVGGElement>(null)
  const bodyRef = useRef<SVGPathElement>(null)
  const featuresRef = useRef<SVGGElement>(null)
  const eyeLRef = useRef<SVGEllipseElement>(null)
  const eyeRRef = useRef<SVGEllipseElement>(null)
  const mouthRef = useRef<SVGPathElement>(null)
  const cheeksRef = useRef<SVGGElement>(null)

  useEffect(() => {
    const animate = createAvatarAnimator(shape)
    let raf = 0
    const loop = (now: number) => {
      const fr = animate(face.current, now)
      bodyRef.current?.setAttribute('d', fr.bodyPath)
      rootRef.current?.setAttribute('transform', `rotate(${fr.roll.toFixed(2)} 50 55)`)
      featuresRef.current?.setAttribute('transform', `translate(${fr.featureX.toFixed(2)} ${fr.featureY.toFixed(2)})`)
      eyeLRef.current?.setAttribute('ry', fr.eyeL.toFixed(2))
      eyeRRef.current?.setAttribute('ry', fr.eyeR.toFixed(2))
      mouthRef.current?.setAttribute('d', fr.mouthPath)
      cheeksRef.current?.setAttribute('opacity', fr.cheekOpacity.toFixed(2))
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [face, shape])

  return (
    <svg
      className="live-avatar"
      viewBox="-4 -4 108 108"
      width={size}
      height={size}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <g ref={rootRef}>
        <path ref={bodyRef} fill={shape.body} />
        <g ref={featuresRef}>
          <g ref={cheeksRef} fill={shape.cheek}>
            <ellipse cx="33" cy="58" rx="5" ry="3.2" />
            <ellipse cx="67" cy="58" rx="5" ry="3.2" />
          </g>
          <ellipse ref={eyeLRef} cx="40" cy="46" rx="3.8" ry="4.6" fill={AVATAR_INK} />
          <ellipse ref={eyeRRef} cx="60" cy="46" rx="3.8" ry="4.6" fill={AVATAR_INK} />
          <path ref={mouthRef} fill={AVATAR_INK} stroke={AVATAR_INK} strokeWidth="2.2" strokeLinejoin="round" />
        </g>
      </g>
    </svg>
  )
}
