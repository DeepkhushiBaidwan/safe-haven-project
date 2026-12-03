import { useEffect, type RefObject } from 'react'
import { clamp, type FaceState } from '../lib/face'

/** Writes the microphone's loudness (0..1) into face.current.volume every frame. */
export function useVoiceLevel(stream: MediaStream | null, face: RefObject<FaceState>) {
  useEffect(() => {
    const f = face.current
    if (!stream) {
      f.volume = 0
      return
    }
    const ctx = new AudioContext()
    const source = ctx.createMediaStreamSource(stream)
    const analyser = ctx.createAnalyser()
    analyser.fftSize = 512
    source.connect(analyser)
    const buf = new Uint8Array(analyser.fftSize)
    let raf = 0

    // Browsers may start audio suspended until a user gesture; retry on the next click.
    const resume = () => void ctx.resume().catch(() => {})
    resume()
    window.addEventListener('pointerdown', resume)

    const loop = () => {
      analyser.getByteTimeDomainData(buf)
      let sum = 0
      for (let i = 0; i < buf.length; i++) {
        const v = (buf[i] - 128) / 128
        sum += v * v
      }
      const rms = Math.sqrt(sum / buf.length)
      f.volume = clamp((rms - 0.015) * 7, 0, 1)
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)

    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('pointerdown', resume)
      source.disconnect()
      void ctx.close()
      f.volume = 0
    }
  }, [stream, face])
}
