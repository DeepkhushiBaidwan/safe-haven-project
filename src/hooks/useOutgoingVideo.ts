import { useEffect, useRef, useState, type RefObject } from 'react'
import { avatarShape, createAvatarAnimator, drawAvatar } from '../lib/avatarAnimator'
import type { FaceState } from '../lib/face'
import { getLandmarker, readFace, type FaceBox } from '../lib/landmarker'

/**
 * masked: your camera (body, hands, room) with a live avatar face drawn over your face
 * video:  your camera as is (optionally blurred)
 * avatar: no camera, just the avatar, moved by your voice
 */
export type VideoMode = 'masked' | 'video' | 'avatar'
export type FaceStatus = 'off' | 'loading' | 'tracking' | 'searching' | 'unavailable'

const WIDTH = 640
const HEIGHT = 480
const BACKDROP = '#2a201b'
/** How long to keep the mask in place after losing the face before hiding the video. */
const GRACE_MS = 350

type Options = {
  camera: MediaStream | null
  mode: VideoMode
  blur: boolean
  seed: string
  face: RefObject<FaceState>
}

/**
 * Builds the video the other person receives, on a canvas, on this device.
 * In masked mode the raw camera is only drawn on frames where a face was found
 * and covered. If the face is lost, the frame shows the avatar on its own instead,
 * so your real face is never sent.
 */
export function useOutgoingVideo({ camera, mode, blur, seed, face }: Options) {
  const [out] = useState(() => {
    const canvas = document.createElement('canvas')
    canvas.width = WIDTH
    canvas.height = HEIGHT
    const stream = canvas.captureStream(30)
    return { canvas, stream, track: stream.getVideoTracks()[0] ?? null }
  })
  const [faceStatus, setFaceStatus] = useState<FaceStatus>('off')

  const opts = useRef({ mode, blur, seed })
  useEffect(() => {
    opts.current = { mode, blur, seed }
  }, [mode, blur, seed])

  useEffect(() => {
    const { canvas } = out
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const f = face.current
    let cancelled = false
    let raf = 0
    let status: FaceStatus = 'off'
    const report = (s: FaceStatus) => {
      if (s !== status) {
        status = s
        setFaceStatus(s)
      }
    }

    let video: HTMLVideoElement | null = null
    if (camera) {
      video = document.createElement('video')
      video.muted = true
      video.playsInline = true
      video.srcObject = camera
      void video.play().catch(() => {})
    }

    let landmarker: Awaited<ReturnType<typeof getLandmarker>> | null = null
    let landmarkerFailed = false
    if (camera) {
      getLandmarker()
        .then((l) => {
          if (!cancelled) landmarker = l
        })
        .catch(() => {
          landmarkerFailed = true
        })
    }

    let shapeSeed = ''
    let shape = avatarShape(opts.current.seed)
    let animate = createAvatarAnimator(shape)
    let box: FaceBox | null = null
    let lastSeen = -Infinity
    let lastVideoTime = -1

    const drawAvatarOnly = (now: number) => {
      ctx.fillStyle = BACKDROP
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      drawAvatar(ctx, shape, animate(f, now), canvas.width / 2, canvas.height / 2, canvas.height * 0.5)
    }

    const loop = (now: number) => {
      if (cancelled) return
      const { mode: m, blur: b, seed: s } = opts.current
      if (s !== shapeSeed) {
        shapeSeed = s
        shape = avatarShape(s)
        animate = createAvatarAnimator(shape)
      }

      const ready = !!video && video.readyState >= 2 && video.videoWidth > 0
      if (ready && video && (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight)) {
        canvas.width = video.videoWidth
        canvas.height = video.videoHeight
      }

      if (m === 'avatar' || !ready || !video) {
        f.tracked = false
        drawAvatarOnly(now)
        report(m === 'masked' && camera ? 'loading' : 'off')
      } else if (m === 'video') {
        f.tracked = false
        ctx.filter = b ? 'blur(14px)' : 'none'
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
        ctx.filter = 'none'
        report('off')
      } else {
        // masked
        if (landmarker && video.currentTime !== lastVideoTime) {
          lastVideoTime = video.currentTime
          const found = readFace(landmarker.detectForVideo(video, now), f, canvas.width, canvas.height)
          if (found) {
            lastSeen = now
            // Smooth position to avoid jitter; snap if the face jumped far.
            box =
              box && Math.hypot(found.cx - box.cx, found.cy - box.cy) < found.size
                ? {
                    cx: box.cx + (found.cx - box.cx) * 0.6,
                    cy: box.cy + (found.cy - box.cy) * 0.6,
                    size: box.size + (found.size - box.size) * 0.4,
                    angle: box.angle + (found.angle - box.angle) * 0.5,
                  }
                : found
          }
        }
        f.tracked = now - lastSeen < GRACE_MS
        if (box && f.tracked) {
          ctx.filter = b ? 'blur(14px)' : 'none'
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
          ctx.filter = 'none'
          drawAvatar(ctx, shape, animate(f, now), box.cx, box.cy, box.size * 1.3, box.angle)
          report('tracking')
        } else {
          drawAvatarOnly(now)
          report(landmarkerFailed ? 'unavailable' : landmarker ? 'searching' : 'loading')
        }
      }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)

    return () => {
      cancelled = true
      cancelAnimationFrame(raf)
      if (video) {
        video.pause()
        video.srcObject = null
      }
      f.tracked = false
    }
  }, [camera, face, out])

  return { stream: out.stream, track: out.track, faceStatus }
}
