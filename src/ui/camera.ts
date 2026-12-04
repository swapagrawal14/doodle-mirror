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

/**
 * Plays a local video (an object URL from the file picker, or a same-origin URL already checked by resolveSrcParam) in
 * place of the camera. It feeds the same tracker, segmenter and lens, and is mirrored by exactly the same code as the
 * camera (the lens and the tracker do the mirroring, not the element), so there is no separate flip decision.
 */
export async function startVideoFile(video: HTMLVideoElement, url: string): Promise<void> {
  video.srcObject = null;
  video.muted = true;
  video.loop = true;
  video.playsInline = true;
  video.src = url;
  try {
    await video.play();
  } catch {
    throw new CameraFailure('unavailable');
  }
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
