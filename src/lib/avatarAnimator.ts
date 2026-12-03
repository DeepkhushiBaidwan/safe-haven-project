import { smoothClosedPath, type Point } from './blob'
import type { FaceState } from './face'
import { seededRandom } from './random'

// Flat face colour + cheek colour. Orange-led, with lilac accents.
const PALETTES: [string, string][] = [
  ['#FFB27A', '#B8A2EC'],
  ['#FFD3B0', '#FF8F55'],
  ['#C9B6F2', '#FF9A62'],
  ['#FFC596', '#A48FE0'],
  ['#B8A2EC', '#FFB27A'],
]
export const AVATAR_INK = '#1E1A2B'
const POINTS = 8

export type AvatarShape = {
  body: string
  cheek: string
  radii: number[]
  phases: number[]
  speeds: number[]
}

export function avatarShape(seed: string): AvatarShape {
  const rand = seededRandom(seed)
  const [body, cheek] = PALETTES[Math.floor(rand() * PALETTES.length)]
  return {
    body,
    cheek,
    radii: Array.from({ length: POINTS }, () => 35 + rand() * 7),
    phases: Array.from({ length: POINTS }, () => rand() * Math.PI * 2),
    speeds: Array.from({ length: POINTS }, () => 0.6 + rand() * 0.7),
  }
}

/** One frame of the avatar, in a 100×100 design space centred on (50, 53). */
export type AvatarFrame = {
  bodyPath: string
  /** Head tilt in degrees. */
  roll: number
  featureX: number
  featureY: number
  eyeL: number
  eyeR: number
  mouthPath: string
  cheekOpacity: number
}

/**
 * Turns live face values into smooth avatar frames. Eases toward targets so
 * motion looks organic, and blinks on its own when no face is being tracked.
 */
export function createAvatarAnimator(shape: AvatarShape) {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const s = { jaw: 0, smile: 0.25, blinkL: 0, blinkR: 0, yaw: 0, pitch: 0, roll: 0, volume: 0 }
  let nextBlink = performance.now() + 1800
  let blinkUntil = 0

  return (f: FaceState, now: number): AvatarFrame => {
    s.jaw += (f.jaw - s.jaw) * 0.5
    s.smile += (f.smile - s.smile) * 0.25
    s.blinkL += (f.blinkL - s.blinkL) * 0.6
    s.blinkR += (f.blinkR - s.blinkR) * 0.6
    s.yaw += (f.yaw - s.yaw) * 0.3
    s.pitch += (f.pitch - s.pitch) * 0.2
    s.roll += (f.roll - s.roll) * 0.2
    s.volume += (f.volume - s.volume) * 0.5

    let blinkL = s.blinkL
    let blinkR = s.blinkR
    if (!f.tracked) {
      if (now > nextBlink) {
        blinkUntil = now + 140
        nextBlink = now + 2200 + Math.random() * 3500
      }
      blinkL = blinkR = now < blinkUntil ? 1 : 0
    }

    const t = now / 1000
    const wobble = reduceMotion ? 0 : 1
    const cx = 50 + s.yaw * 4
    const cy = 53 + s.pitch * 3
    const pts: Point[] = shape.radii.map((base, i) => {
      const angle = (i / POINTS) * Math.PI * 2
      const r =
        base +
        wobble * (1.6 * Math.sin(t * shape.speeds[i] + shape.phases[i]) + s.volume * 4 * Math.sin(t * 11 + i * 1.7))
      return [cx + r * Math.cos(angle) * (1 - s.jaw * 0.03), cy + r * Math.sin(angle) * (1 + s.jaw * 0.06)]
    })

    // Lip sync: the tracked jaw leads; voice loudness fills in when the face is hard to see.
    const open = Math.min(1, s.jaw * 1.6 + (f.tracked ? s.volume * 0.4 : s.volume * 1.1))
    const w = 6 + s.smile * 5 + open * 1.5
    const my = 62
    const curve = 1 + s.smile * 4
    const lower = my + curve + open * 11

    return {
      bodyPath: smoothClosedPath(pts),
      roll: s.roll,
      featureX: s.yaw * 12,
      featureY: s.pitch * -9,
      eyeL: Math.max(0.5, 4.6 * (1 - blinkL)),
      eyeR: Math.max(0.5, 4.6 * (1 - blinkR)),
      mouthPath: `M${50 - w} ${my} Q50 ${(my + curve).toFixed(2)} ${50 + w} ${my} Q50 ${lower.toFixed(2)} ${50 - w} ${my}Z`,
      cheekOpacity: 0.35 + s.smile * 0.45,
    }
  }
}

/**
 * Draws a frame on a canvas. `size` is the smallest the face blob gets, so a
 * face box of that size is always fully covered.
 */
export function drawAvatar(
  ctx: CanvasRenderingContext2D,
  shape: AvatarShape,
  frame: AvatarFrame,
  cx: number,
  cy: number,
  size: number,
  angle = 0,
) {
  const k = size / 66 // smallest blob diameter in design units (radius 35, minus wobble)
  ctx.save()
  ctx.translate(cx, cy)
  ctx.rotate(angle + (frame.roll * Math.PI) / 180)
  ctx.scale(k, k)
  ctx.translate(-50, -53)

  ctx.fillStyle = shape.body
  ctx.fill(new Path2D(frame.bodyPath))

  ctx.translate(frame.featureX, frame.featureY)
  ctx.globalAlpha = frame.cheekOpacity
  ctx.fillStyle = shape.cheek
  ctx.beginPath()
  ctx.ellipse(33, 58, 5, 3.2, 0, 0, Math.PI * 2)
  ctx.ellipse(67, 58, 5, 3.2, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.globalAlpha = 1

  ctx.fillStyle = AVATAR_INK
  ctx.beginPath()
  ctx.ellipse(40, 46, 3.8, frame.eyeL, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.beginPath()
  ctx.ellipse(60, 46, 3.8, frame.eyeR, 0, 0, Math.PI * 2)
  ctx.fill()

  const mouth = new Path2D(frame.mouthPath)
  ctx.fill(mouth)
  ctx.strokeStyle = AVATAR_INK
  ctx.lineWidth = 2.2
  ctx.lineJoin = 'round'
  ctx.stroke(mouth)
  ctx.restore()
}
