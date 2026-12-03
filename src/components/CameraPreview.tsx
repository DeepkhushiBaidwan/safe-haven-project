import { useRef } from 'react'
import { useOutgoingVideo, type VideoMode } from '../hooks/useOutgoingVideo'
import { useUserMedia } from '../hooks/useUserMedia'
import { neutralFace, type FaceState } from '../lib/face'
import { StreamVideo } from './StreamVideo'

type Props = { seed: string; camOn: boolean; asAvatar: boolean; blur: boolean }

/** Shows exactly the video the other person will receive, before joining. */
export function CameraPreview({ seed, camOn, asAvatar, blur }: Props) {
  const camera = useUserMedia('video', camOn)
  const face = useRef<FaceState>(neutralFace())
  const mode: VideoMode = !camera.stream ? 'avatar' : asAvatar ? 'masked' : 'video'
  const out = useOutgoingVideo({ camera: camera.stream, mode, blur, seed, face })

  let caption = 'This is what they’ll see.'
  if (camOn && camera.error) caption = camera.error === 'blocked' ? 'Camera access is blocked. They’ll see your avatar.' : 'No camera found. They’ll see your avatar.'
  else if (mode === 'masked' && out.faceStatus === 'loading') caption = 'Starting the avatar face…'
  else if (mode === 'masked' && out.faceStatus === 'searching') caption = 'Looking for your face. Until it’s found, only your avatar is shown.'
  else if (mode === 'masked' && out.faceStatus === 'unavailable') caption = 'Face tracking isn’t supported here, so they’ll see your avatar only.'

  return (
    <figure className="camera-preview">
      <StreamVideo stream={out.stream} muted mirrored label="Preview of your video" />
      <figcaption className="hint">{caption}</figcaption>
    </figure>
  )
}
