/** Live expression values that drive a LiveAvatar. All 0..1 unless noted. */
export type FaceState = {
  jaw: number
  smile: number
  blinkL: number
  blinkR: number
  /** Head turn, roughly -1 (left) .. 1 (right). */
  yaw: number
  /** Head nod, roughly -1 (down) .. 1 (up). */
  pitch: number
  /** Head tilt in degrees. */
  roll: number
  /** Voice loudness. */
  volume: number
  /** True while a real face is being tracked (disables idle auto-blink). */
  tracked: boolean
}

export function neutralFace(): FaceState {
  return { jaw: 0, smile: 0.25, blinkL: 0, blinkR: 0, yaw: 0, pitch: 0, roll: 0, volume: 0, tracked: false }
}

export const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))
