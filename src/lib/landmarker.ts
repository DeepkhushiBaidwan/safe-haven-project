import type { FaceLandmarker, FaceLandmarkerResult } from '@mediapipe/tasks-vision'
import { clamp, type FaceState } from './face'

let landmarkerPromise: Promise<FaceLandmarker> | null = null

/**
 * Loads MediaPipe's face model once. Everything (runtime + model) is served from
 * our own site, and video frames are processed on this device only.
 */
export function getLandmarker(): Promise<FaceLandmarker> {
  if (!landmarkerPromise) {
    landmarkerPromise = (async () => {
      const { FaceLandmarker, FilesetResolver } = await import('@mediapipe/tasks-vision')
      const base = new URL(import.meta.env.BASE_URL, document.baseURI)
      const fileset = await FilesetResolver.forVisionTasks(new URL('mediapipe/wasm', base).href)
      return FaceLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: new URL('models/face_landmarker.task', base).href, delegate: 'GPU' },
        runningMode: 'VIDEO',
        numFaces: 1,
        outputFaceBlendshapes: true,
      })
    })()
    landmarkerPromise.catch(() => {
      landmarkerPromise = null
    })
  }
  return landmarkerPromise
}

/** Where the face is in the frame, in pixels. */
export type FaceBox = { cx: number; cy: number; size: number; angle: number }

/**
 * Reads one detection result into `face` (expressions) and returns the face's
 * position in the (un-mirrored) frame, or null if no face was found.
 */
export function readFace(result: FaceLandmarkerResult, face: FaceState, width: number, height: number): FaceBox | null {
  const lm = result.faceLandmarks?.[0]
  const shapes = result.faceBlendshapes?.[0]?.categories
  if (!lm || !shapes) return null

  const score = (name: string) => shapes.find((c) => c.categoryName === name)?.score ?? 0
  face.jaw = score('jawOpen')
  face.smile = (score('mouthSmileLeft') + score('mouthSmileRight')) / 2
  // Not mirrored: the person's right eye is on the left of the image.
  face.blinkL = score('eyeBlinkRight')
  face.blinkR = score('eyeBlinkLeft')

  let minX = 1, maxX = 0, minY = 1, maxY = 0
  for (const p of lm) {
    if (p.x < minX) minX = p.x
    if (p.x > maxX) maxX = p.x
    if (p.y < minY) minY = p.y
    if (p.y > maxY) maxY = p.y
  }
  // Head tilt from the outer eye corners; head turn from the nose vs. the cheeks.
  const eyeA = lm[33], eyeB = lm[263], nose = lm[1], cheekA = lm[234], cheekB = lm[454]
  const angle = Math.atan2((eyeB.y - eyeA.y) * height, (eyeB.x - eyeA.x) * width)
  const half = (cheekB.x - cheekA.x) / 2 || 1
  face.yaw = clamp(((nose.x - (cheekA.x + cheekB.x) / 2) / half) * 1.6, -1, 1)
  face.pitch = 0
  face.roll = 0

  const w = (maxX - minX) * width
  const h = (maxY - minY) * height
  return { cx: ((minX + maxX) / 2) * width, cy: ((minY + maxY) / 2) * height - h * 0.04, size: Math.max(w, h), angle }
}
