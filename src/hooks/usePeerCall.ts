import { useCallback, useEffect, useRef, useState } from 'react'
import { rtcConfig, wsUrl } from '../lib/api'
import type { ServerToClient, SignalData } from '../lib/types'

export type CallStatus =
  | 'connecting'
  | 'waiting'
  | 'connected'
  | 'ended'
  | 'lost'
  | 'full'
  | 'not_found'
  | 'unauthorized'
  | 'bad_request'

type Options = {
  code: string
  role: 'worker' | 'client'
  token?: string | null
  videoTrack: MediaStreamTrack | null
  audioTrack: MediaStreamTrack | null
  /** False once this person has left: closes everything. */
  active: boolean
}

type Kind = 'video' | 'audio'

/**
 * A two-person WebRTC call. The server only relays connection details;
 * audio and video go directly between the two browsers, encrypted (DTLS-SRTP).
 */
export function usePeerCall({ code, role, token, videoTrack, audioTrack, active }: Options) {
  const [status, setStatus] = useState<CallStatus>('connecting')
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null)
  const [attempt, setAttempt] = useState(0)

  const tracks = useRef<Record<Kind, MediaStreamTrack | null>>({ video: videoTrack, audio: audioTrack })
  const senders = useRef<Partial<Record<Kind, RTCRtpSender>>>({})

  // Swap tracks in place (mute, camera off, avatar on) without renegotiating.
  useEffect(() => {
    tracks.current = { video: videoTrack, audio: audioTrack }
    void senders.current.video?.replaceTrack(videoTrack).catch(() => {})
    void senders.current.audio?.replaceTrack(audioTrack).catch(() => {})
  }, [videoTrack, audioTrack])

  useEffect(() => {
    if (!active) return
    let closed = false
    let pc: RTCPeerConnection | null = null
    let pending: RTCIceCandidateInit[] = []
    let queue: Promise<void> = Promise.resolve()
    const ws = new WebSocket(wsUrl())

    const send = (msg: object) => {
      if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg))
    }
    const signal = (data: SignalData) => send({ type: 'signal', data })

    const teardown = () => {
      pc?.close()
      pc = null
      pending = []
      senders.current = {}
      setRemoteStream(null)
    }

    const newPeer = () => {
      teardown()
      const p = new RTCPeerConnection(rtcConfig())
      pc = p
      const remote = new MediaStream()
      p.ontrack = (e) => {
        remote.addTrack(e.track)
        setRemoteStream(new MediaStream(remote.getTracks()))
      }
      p.onicecandidate = (e) => {
        if (e.candidate) signal({ candidate: e.candidate.toJSON() })
      }
      p.onconnectionstatechange = () => {
        if (pc !== p) return
        if (p.connectionState === 'connected') setStatus('connected')
        else if (p.connectionState === 'failed') setStatus('lost')
      }
      return p
    }

    const attachLocal = (p: RTCPeerConnection) => {
      for (const t of p.getTransceivers()) {
        const kind = t.receiver.track.kind as Kind
        t.direction = 'sendrecv'
        senders.current[kind] = t.sender
        void t.sender.replaceTrack(tracks.current[kind]).catch(() => {})
      }
    }

    const flushCandidates = async (p: RTCPeerConnection) => {
      for (const c of pending) await p.addIceCandidate(c).catch(() => {})
      pending = []
    }

    // Whoever was already waiting makes the offer, so the two never collide.
    const makeOffer = async () => {
      const p = newPeer()
      p.addTransceiver('video', { direction: 'sendrecv' })
      p.addTransceiver('audio', { direction: 'sendrecv' })
      attachLocal(p)
      await p.setLocalDescription()
      signal({ description: p.localDescription!.toJSON() })
    }

    const onSignal = async (data: SignalData) => {
      if (data.description?.type === 'offer') {
        const p = newPeer()
        await p.setRemoteDescription(data.description)
        attachLocal(p)
        await p.setLocalDescription()
        signal({ description: p.localDescription!.toJSON() })
        await flushCandidates(p)
      } else if (data.description?.type === 'answer' && pc) {
        await pc.setRemoteDescription(data.description)
        await flushCandidates(pc)
      } else if (data.candidate) {
        if (pc?.remoteDescription) await pc.addIceCandidate(data.candidate).catch(() => {})
        else pending.push(data.candidate)
      }
    }

    const enqueue = (task: () => Promise<void>) => {
      queue = queue.then(task).catch(() => {
        if (!closed) setStatus('lost')
      })
    }

    ws.onopen = () => send({ type: 'join', code, role, token: token ?? undefined })
    ws.onmessage = (ev) => {
      let msg: ServerToClient
      try {
        msg = JSON.parse(String(ev.data)) as ServerToClient
      } catch {
        return
      }
      switch (msg.type) {
        case 'joined':
          setStatus(msg.peerPresent ? 'connecting' : 'waiting')
          break
        case 'peer-joined':
          setStatus('connecting')
          enqueue(makeOffer)
          break
        case 'peer-left':
          teardown()
          setStatus('waiting')
          break
        case 'signal':
          enqueue(() => onSignal(msg.data))
          break
        case 'ended':
          closed = true
          teardown()
          setStatus('ended')
          ws.close()
          break
        case 'error':
          closed = true
          setStatus(msg.code)
          ws.close()
          break
      }
    }
    ws.onclose = () => {
      if (closed) return
      teardown()
      setStatus('lost')
    }

    return () => {
      closed = true
      teardown()
      ws.close()
    }
  }, [active, code, role, token, attempt])

  const retry = useCallback(() => {
    setStatus('connecting')
    setAttempt((a) => a + 1)
  }, [])

  return { status, remoteStream, retry }
}
