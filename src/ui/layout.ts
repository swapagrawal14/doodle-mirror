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

export interface CoverRect {
  /** Scaled source size in destination px (at least as large as the destination on both axes). */
  w: number;
  h: number;
  /** Offset of the scaled source from the destination's top left (0 or negative): what object-fit: cover crops. */
  x: number;
  y: number;
  /** The visible part of the source, in source px. */
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

/** Like CSS object-fit: cover. The source is scaled until it fills the destination, centred, and the overflow is cropped. */
export function coverRect(srcW: number, srcH: number, dstW: number, dstH: number): CoverRect {
  if (!(srcW > 0) || !(srcH > 0) || !(dstW > 0) || !(dstH > 0)) return { w: 0, h: 0, x: 0, y: 0, sx: 0, sy: 0, sw: 0, sh: 0 };
  const k = Math.max(dstW / srcW, dstH / srcH);
  const w = srcW * k;
  const h = srcH * k;
  return { w, h, x: (dstW - w) / 2, y: (dstH - h) / 2, sx: -((dstW - w) / 2) / k, sy: -((dstH - h) / 2) / k, sw: dstW / k, sh: dstH / k };
}
