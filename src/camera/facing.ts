/** Front/back camera state. Pure and DOM-free so it can be unit tested. */
import { CONFIG } from '../config';

export type Facing = 'user' | 'environment';

/** The other camera. */
export function toggleFacing(f: Facing): Facing {
  return f === 'user' ? 'environment' : 'user';
}

/**
 * Whether the picture and the landmarks are flipped like a selfie mirror. Only the front camera is mirrored: a back
 * camera shows the world as it is, so mirroring it would make text read backwards. A video file keeps the mirrored look
 * it always had, so the same code path serves it.
 */
export function shouldMirror(facing: Facing, source: 'camera' | 'file' = 'camera'): boolean {
  return source === 'file' || facing === 'user';
}

/** What the browser reports for the running track, falling back to what was requested (laptop cameras report none). */
export function resolveFacing(reported: string | undefined, requested: Facing): Facing {
  return reported === 'user' || reported === 'environment' ? reported : requested;
}

export interface CameraRequest {
  facing: Facing;
  /** When set, this exact camera is used and `facing` is only a label. */
  deviceId?: string | null;
}

function sizeConstraints(rung: { width: number; height: number }): MediaTrackConstraints {
  return {
    width: { ideal: rung.width },
    height: { ideal: rung.height },
    frameRate: { ideal: CONFIG.CAMERA_FPS, max: CONFIG.CAMERA_FPS },
  };
}

function withTarget(req: CameraRequest, size: MediaTrackConstraints): MediaTrackConstraints {
  if (req.deviceId) return { deviceId: { exact: req.deviceId }, ...size };
  return { facingMode: { ideal: req.facing }, ...size };
}

/**
 * getUserMedia video constraints for the best rung (1280x720 ideal, 30 fps). `deviceId` wins over `facingMode`;
 * `facingMode` is `ideal` so a laptop still opens.
 */
export function videoConstraints(req: CameraRequest): MediaTrackConstraints {
  return withTarget(req, sizeConstraints(CONFIG.CAMERA_RESOLUTIONS[0]));
}

/** Constraints to try in order: 1280x720 (ideal, with the same as minimum), then 960x540, then 640x480. The deviceId or facingMode is kept on every rung. */
export function cameraAttempts(req: CameraRequest): MediaTrackConstraints[] {
  return CONFIG.CAMERA_RESOLUTIONS.map((rung, i) => {
    const size = sizeConstraints(rung);
    // The first rung also sets a minimum, so a browser that can give 1280x720 never hands back a smaller frame.
    if (i === 0) {
      size.width = { min: rung.width, ideal: rung.width };
      size.height = { min: rung.height, ideal: rung.height };
    }
    return withTarget(req, size);
  });
}

/** Selfie mirror for a normalised x: 1 - x when `mirror`, else unchanged. */
export function mirrorX(x: number, mirror: boolean): number {
  return mirror ? 1 - x : x;
}

/**
 * Next camera id to try when asking for the other facing mode gave the same device (a phone or laptop that ignores
 * facingMode). Cycles through the list. Returns null with fewer than two cameras.
 */
export function nextDeviceId(ids: readonly string[], currentId: string | null | undefined): string | null {
  if (ids.length < 2) return null;
  const i = currentId ? ids.indexOf(currentId) : -1;
  return ids[(i + 1) % ids.length];
}

/** The switch button is worth showing when the device has more than one camera. */
export function canSwitchCamera(videoInputCount: number, usingFile: boolean): boolean {
  return !usingFile && videoInputCount > 1;
}
