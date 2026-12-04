import { CONFIG } from '../config';
import type { AirPen } from '../air/pen';
import { strokeAlpha, type Stroke } from '../air/strokes';
import { wobbleOffset } from '../air/wobble';

const off = { dx: 0, dy: 0 };

/** Traces a stroke with wobble as smooth quadratic segments through the point midpoints. */
function tracePath(ctx: CanvasRenderingContext2D, st: Stroke, w: number, h: number): void {
  const pts = st.points;
  ctx.beginPath();
  const at = (i: number): [number, number] => {
    const p = pts[i];
    wobbleOffset(st.seed, p.s, off);
    return [(p.x + off.dx / (w / h)) * w, (p.y + off.dy) * h];
  };
  let [x0, y0] = at(0);
  if (pts.length === 1) {
    ctx.moveTo(x0, y0);
    ctx.lineTo(x0 + 0.01, y0);
    return;
  }
  ctx.moveTo(x0, y0);
  for (let i = 1; i < pts.length; i++) {
    const [x1, y1] = at(i);
    const mx = (x0 + x1) / 2;
    const my = (y0 + y1) / 2;
    ctx.quadraticCurveTo(x0, y0, mx, my);
    x0 = x1;
    y0 = y1;
  }
  ctx.lineTo(x0, y0);
}

/**
 * Draws the strokes, the pen cursor and the clear-hold ring onto the lens output canvas, so the recorder captures
 * them. Ink brush: dark outline (same colour as the XDoG lines) under a coloured core. Glow brush: a bright core
 * with a blurred halo.
 */
export function drawAirDoodle(ctx: CanvasRenderingContext2D, pen: AirPen, w: number, h: number, nowMs: number): void {
  const base = CONFIG.AIR_LINE_WIDTH * h;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const st of pen.store.strokes) {
    if (st.points.length === 0) continue;
    const a = strokeAlpha(st.endMs, nowMs, pen.keep);
    if (a <= 0) continue;
    ctx.globalAlpha = a;
    tracePath(ctx, st, w, h);
    if (st.brush === 'glow') {
      ctx.shadowColor = st.color;
      ctx.shadowBlur = base * 3;
      ctx.strokeStyle = st.color;
      ctx.lineWidth = base * CONFIG.AIR_GLOW_WIDTH_MULT;
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = base * 0.6;
      ctx.stroke();
    } else {
      ctx.strokeStyle = CONFIG.AIR_INK_COLOR;
      ctx.lineWidth = base * 1.7;
      ctx.stroke();
      ctx.strokeStyle = st.color;
      ctx.lineWidth = base;
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
  if (pen.hasCursor) {
    const x = pen.cursorX * w;
    const y = pen.cursorY * h;
    ctx.lineWidth = base * 0.5;
    ctx.strokeStyle = pen.store.drawing ? pen.color : CONFIG.AIR_INK_COLOR;
    ctx.beginPath();
    ctx.arc(x, y, base * 1.4, 0, Math.PI * 2);
    ctx.stroke();
    const p = pen.clearProgress(nowMs);
    if (p > 0) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = base * 0.8;
      ctx.beginPath();
      ctx.arc(x, y, base * 3, -Math.PI / 2, -Math.PI / 2 + p * Math.PI * 2);
      ctx.stroke();
    }
  }
  ctx.restore();
}
