import { classifyCameraError, type CameraErrorKind } from '../camera/errors';
import { cameraAttempts, nextDeviceId, resolveFacing, type CameraRequest, type Facing } from '../camera/facing';

export class CameraFailure extends Error {
  constructor(readonly kind: CameraErrorKind) {
    super(kind);
  }
}

export interface CameraInfo {
  /** The camera that is running, from the track settings (or the request when the browser does not say). */
  facing: Facing;
  deviceId: string | null;
}

function stopStream(video: HTMLVideoElement): void {
  const old = video.srcObject;
  if (old instanceof MediaStream) for (const t of old.getTracks()) t.stop();
  video.srcObject = null;
  video.removeAttribute('src'); // a video file may have been playing
  video.loop = false;
}

/** Errors that more resolution rungs cannot fix: the user said no, or there is no camera. */
const FATAL_CAMERA_ERRORS = new Set(['NotAllowedError', 'SecurityError', 'NotFoundError', 'PermissionDeniedError']);

/** Tries 1280x720, 960x540 and 640x480 in turn. Permission and missing camera errors stop at once. */
async function openStream(req: CameraRequest): Promise<MediaStream> {
  let name = '';
  for (const video of cameraAttempts(req)) {
    try {
      return await navigator.mediaDevices.getUserMedia({ video, audio: false });
    } catch (err) {
      name = err instanceof DOMException ? err.name : '';
      if (FATAL_CAMERA_ERRORS.has(name)) break;
    }
  }
  throw new CameraFailure(classifyCameraError(name, window.isSecureContext));
}

/** Ids of the cameras the browser lists (labels and ids are only filled in after permission was given). */
export async function listCameraIds(): Promise<string[]> {
  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    return devices.filter((d) => d.kind === 'videoinput' && d.deviceId).map((d) => d.deviceId);
  } catch {
    return [];
  }
}

/**
 * Starts a camera (1280x720 ideal, falling back to 960x540 then 640x480, 30 fps) on a hidden video element, stopping any stream already on it. `req.facing` asks for the
 * front or back camera; `req.deviceId` picks an exact one. When the other facing mode comes back as the same device
 * (browsers that ignore facingMode), `avoidDeviceId` makes it cycle to the next camera instead.
 */
export async function startCamera(
  video: HTMLVideoElement,
  req: CameraRequest = { facing: 'user' },
  avoidDeviceId: string | null = null,
): Promise<CameraInfo> {
  if (!navigator.mediaDevices?.getUserMedia) throw new CameraFailure(window.isSecureContext ? 'unavailable' : 'insecure');
  stopStream(video);
  let stream = await openStream(req);
  let track = stream.getVideoTracks()[0];
  if (avoidDeviceId && track?.getSettings().deviceId === avoidDeviceId) {
    const next = nextDeviceId(await listCameraIds(), avoidDeviceId);
    if (next && next !== avoidDeviceId) {
      for (const t of stream.getTracks()) t.stop();
      stream = await openStream({ facing: req.facing, deviceId: next });
      track = stream.getVideoTracks()[0];
    }
  }
  video.srcObject = stream;
  video.muted = true;
  video.playsInline = true;
  await video.play();
  const settings = track?.getSettings() ?? {};
  return { facing: resolveFacing(settings.facingMode, req.facing), deviceId: settings.deviceId ?? null };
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
