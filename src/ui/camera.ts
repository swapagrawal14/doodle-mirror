export type CameraError = 'denied' | 'unavailable';

export class CameraFailure extends Error {
  constructor(readonly kind: CameraError) {
    super(kind);
  }
}

/** Requests the front camera (640x480 ideal) and attaches it to a hidden video element. */
export async function startCamera(video: HTMLVideoElement): Promise<void> {
  if (!navigator.mediaDevices?.getUserMedia) throw new CameraFailure('unavailable');
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
      audio: false,
    });
  } catch (err) {
    const name = err instanceof DOMException ? err.name : '';
    throw new CameraFailure(name === 'NotAllowedError' || name === 'SecurityError' ? 'denied' : 'unavailable');
  }
  video.srcObject = stream;
  video.muted = true;
  video.playsInline = true;
  await video.play();
}

type FrameCallback = (nowMs: number) => void;

/** Calls cb for every new video frame (requestVideoFrameCallback, else requestAnimationFrame). */
export function onVideoFrames(video: HTMLVideoElement, cb: FrameCallback): void {
  if ('requestVideoFrameCallback' in video) {
    const tick = (now: number): void => {
      cb(now);
      video.requestVideoFrameCallback(tick);
    };
    video.requestVideoFrameCallback(tick);
  } else {
    const tick = (now: number): void => {
      cb(now);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
}
