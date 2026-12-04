/** Decides how a finished photo leaves the app. Pure: the navigator is passed in. No DOM. */

export interface ShareNavigator {
  canShare?: (data: { files?: File[] }) => boolean;
  share?: (data: { files?: File[]; title?: string }) => Promise<void>;
}

export type ShareMethod = 'share' | 'download';

/** 'share' only when the browser can share files (Web Share level 2), else save by download. */
export function shareMethod(nav: ShareNavigator | null | undefined, file: File): ShareMethod {
  if (!nav || typeof nav.share !== 'function' || typeof nav.canShare !== 'function') return 'download';
  try {
    return nav.canShare({ files: [file] }) ? 'share' : 'download';
  } catch {
    return 'download';
  }
}

/** A user cancelling the share sheet is not an error and must not trigger a download. */
export function isShareAbort(err: unknown): boolean {
  return typeof err === 'object' && err !== null && (err as { name?: unknown }).name === 'AbortError';
}
