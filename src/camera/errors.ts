/** Maps getUserMedia failures to a kind and a friendly message. Pure and DOM-free. */

export type CameraErrorKind = 'denied' | 'unavailable' | 'busy' | 'insecure';

/** `name` is the DOMException name from getUserMedia. `secure` is window.isSecureContext. */
export function classifyCameraError(name: string, secure = true): CameraErrorKind {
  if (!secure) return 'insecure';
  if (name === 'NotAllowedError' || name === 'SecurityError' || name === 'PermissionDeniedError') return 'denied';
  if (name === 'NotReadableError' || name === 'TrackStartError' || name === 'AbortError') return 'busy';
  return 'unavailable';
}

const MESSAGES: Record<CameraErrorKind, string> = {
  denied:
    'The camera is blocked. Click the camera icon in your address bar, choose Allow, then press Try again. Or use a video file instead.',
  busy: 'The camera is in use by another app or tab. Close it, then press Try again. Or use a video file instead.',
  insecure: 'The camera needs a secure (https) page. Open the https address, or use a video file instead.',
  unavailable: 'No camera found. Plug one in and press Try again, or use a video file instead.',
};

export const VIDEO_FAILED_MESSAGE = 'That video could not be played. Try another file, or use the camera.';

/** Friendly text for the start screen. A failed video file gets its own message. */
export function cameraMessage(kind: CameraErrorKind, fromFile = false): string {
  return fromFile ? VIDEO_FAILED_MESSAGE : MESSAGES[kind];
}

/** The retry button is useful for every camera failure, and for a bad video file too (pick another). */
export function canRetry(kind: CameraErrorKind): boolean {
  return kind !== 'insecure';
}
