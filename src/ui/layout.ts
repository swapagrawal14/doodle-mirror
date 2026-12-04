import { fitAspect } from '../render/stage';

/** The bottom dock never takes more than this share of the viewport height. */
export const DOCK_MAX_FRACTION = 0.22;
/** Dock height assumed before the dock has been measured (one row of chips plus the safe area). */
export const DOCK_DEFAULT_PX = 72;

/** Height to reserve for the dock: the measured height, capped at DOCK_MAX_FRACTION of the viewport. */
export function reservedDockHeight(measuredPx: number, viewportH: number): number {
  const cap = Math.floor(Math.max(0, viewportH) * DOCK_MAX_FRACTION);
  const m = Number.isFinite(measuredPx) && measuredPx > 0 ? Math.ceil(measuredPx) : 0;
  return Math.min(m, cap);
}

/** Like fitAspect, but into the area above the dock, so the picture is never under it. */
export function fitAspectAboveDock(aspect: number, boxW: number, boxH: number, dockPx: number): { w: number; h: number } {
  return fitAspect(aspect, boxW, Math.max(0, boxH - Math.max(0, dockPx)));
}
