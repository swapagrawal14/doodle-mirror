import { CONFIG } from '../config';

export interface Stage {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  /** Logical size, always 1080x1920 (also the recording size). */
  width: number;
  height: number;
}

/** CSS size that fits the 9:16 stage inside a box, in CSS px. */
export function fitStage(boxW: number, boxH: number): { w: number; h: number } {
  const k = Math.min(boxW / CONFIG.STAGE_W, boxH / CONFIG.STAGE_H);
  return { w: Math.floor(CONFIG.STAGE_W * k), h: Math.floor(CONFIG.STAGE_H * k) };
}

/** CSS size that fits a canvas of the given aspect ratio (width / height) inside a box, in CSS px. */
export function fitAspect(aspect: number, boxW: number, boxH: number): { w: number; h: number } {
  if (!(aspect > 0)) return { w: 0, h: 0 };
  const w = Math.min(boxW, boxH * aspect);
  return { w: Math.floor(w), h: Math.floor(w / aspect) };
}

/**
 * A single 1080x1920 canvas scaled to fit with CSS. The backing store stays 1080x1920 so recordings are
 * exactly that size; the browser resamples to device pixels when it is shown (so devicePixelRatio changes
 * only re-fit the CSS size).
 */
export function createStage(parent: HTMLElement): Stage {
  const canvas = document.createElement('canvas');
  canvas.className = 'stage';
  canvas.width = CONFIG.STAGE_W;
  canvas.height = CONFIG.STAGE_H;
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', 'Your doodle twin');
  parent.appendChild(canvas);
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) throw new Error('Canvas 2D is not available in this browser');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const fit = (): void => {
    const { w, h } = fitStage(window.innerWidth, window.innerHeight);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
  };
  fit();
  window.addEventListener('resize', fit);
  window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`).addEventListener('change', fit, { once: true });
  return { canvas, ctx, width: CONFIG.STAGE_W, height: CONFIG.STAGE_H };
}
