import type { BoothLayout } from '../booth/layout';

const PURPLE = '#1b1024';
const ORANGE = '#ff8a1f';
const PINK = '#ff2e93';
const CREAM = '#fff3d6';

/** A little bat silhouette centred on (x, y), `s` px wide. */
function bat(ctx: CanvasRenderingContext2D, x: number, y: number, s: number): void {
  ctx.beginPath();
  ctx.moveTo(x, y - s * 0.12);
  ctx.quadraticCurveTo(x - s * 0.25, y - s * 0.4, x - s * 0.5, y - s * 0.1);
  ctx.quadraticCurveTo(x - s * 0.35, y, x - s * 0.3, y + s * 0.18);
  ctx.quadraticCurveTo(x - s * 0.15, y + s * 0.02, x, y + s * 0.2);
  ctx.quadraticCurveTo(x + s * 0.15, y + s * 0.02, x + s * 0.3, y + s * 0.18);
  ctx.quadraticCurveTo(x + s * 0.35, y, x + s * 0.5, y - s * 0.1);
  ctx.quadraticCurveTo(x + s * 0.25, y - s * 0.4, x, y - s * 0.12);
  ctx.closePath();
  ctx.fill();
}

/** Draws the spooky frame: dark card, orange doodle border, bats in the corners, photos, caption and costume name. Code only, no assets. */
export function composeBooth(
  layout: BoothLayout,
  shots: readonly CanvasImageSource[],
  caption: string,
  costumeName: string,
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = layout.width;
  canvas.height = layout.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D is not available in this browser');
  const { width: W, height: H, border } = layout;
  ctx.fillStyle = PURPLE;
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = ORANGE;
  ctx.lineWidth = Math.max(2, border * 0.18);
  ctx.lineJoin = 'round';
  ctx.strokeRect(border * 0.35, border * 0.35, W - border * 0.7, H - border * 0.7);
  layout.photos.forEach((p, i) => {
    const src = shots[i];
    if (src) ctx.drawImage(src, p.x, p.y, p.w, p.h);
    ctx.strokeStyle = PINK;
    ctx.lineWidth = Math.max(2, border * 0.1);
    ctx.strokeRect(p.x, p.y, p.w, p.h);
  });
  ctx.fillStyle = ORANGE;
  const bs = border * 2.2;
  bat(ctx, border, border, bs);
  bat(ctx, W - border, border, bs);
  bat(ctx, border, H - border, bs);
  bat(ctx, W - border, H - border, bs);
  const c = layout.caption;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = CREAM;
  const font = (px: number): string => `700 ${Math.round(px)}px "Comic Sans MS", "Chalkboard SE", system-ui, sans-serif`;
  let px = c.h * 0.3;
  ctx.font = font(px);
  const maxW = c.w - border;
  const wide = ctx.measureText(caption).width;
  if (wide > maxW) {
    px *= maxW / wide;
    ctx.font = font(px);
  }
  ctx.fillText(caption, c.x + c.w / 2, c.y + c.h * 0.38, maxW);
  ctx.fillStyle = ORANGE;
  ctx.font = font(px * 0.8);
  ctx.fillText(costumeName, c.x + c.w / 2, c.y + c.h * 0.72, maxW);
  return canvas;
}

export function canvasToPng(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG encoding failed'))), 'image/png');
  });
}
