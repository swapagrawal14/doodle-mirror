/** Front/back camera state. Pure and DOM-free so it can be unit tested. */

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

/** getUserMedia video constraints. `deviceId` wins over `facingMode`; `facingMode` is `ideal` so a laptop still opens. */
export function videoConstraints(req: CameraRequest): MediaTrackConstraints {
  const size = { width: { ideal: 640 }, height: { ideal: 480 } };
  if (req.deviceId) return { deviceId: { exact: req.deviceId }, ...size };
  return { facingMode: { ideal: req.facing }, ...size };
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
