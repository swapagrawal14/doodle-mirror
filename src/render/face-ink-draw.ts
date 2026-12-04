import { CONFIG } from '../config';
import { FACE_STROKES, strokeWidthMul, type FaceInk } from '../lens/face-ink';

const INK = `rgb(${CONFIG.LENS_INK_COLOR.map((c) => Math.round(c * 255)).join(',')})`;

/**
 * Draws the face ink strokes onto a 2D context: smooth quadratic curves through the point midpoints, round caps and joins.
 * `inkWidthPx` is the lens ink width in canvas pixels. Allocation free.
 */
export function drawFaceInk(ctx: CanvasRenderingContext2D, ink: FaceInk, inkWidthPx: number, alpha: number): void {
  if (!(alpha > 0.01)) return;
  const p = ink.points;
  ctx.save();
  ctx.globalAlpha = Math.min(1, alpha) * CONFIG.FACE_INK_ALPHA;
  ctx.strokeStyle = INK;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  let k = 0;
  for (const s of FACE_STROKES) {
    const n = s.indices.length;
    ctx.lineWidth = Math.max(1, inkWidthPx * strokeWidthMul(s.kind));
    ctx.beginPath();
    ctx.moveTo(p[2 * k], p[2 * k + 1]);
    for (let i = 1; i < n - 1; i++) {
      const cx = p[2 * (k + i)];
      const cy = p[2 * (k + i) + 1];
      const nx = (cx + p[2 * (k + i + 1)]) / 2;
      const ny = (cy + p[2 * (k + i + 1) + 1]) / 2;
      ctx.quadraticCurveTo(cx, cy, nx, ny);
    }
    ctx.lineTo(p[2 * (k + n - 1)], p[2 * (k + n - 1) + 1]);
    ctx.stroke();
    k += n;
  }
  ctx.restore();
}
