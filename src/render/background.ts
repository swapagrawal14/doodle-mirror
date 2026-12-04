import { CONFIG } from '../config';
import type { BackgroundEntry } from '../assets/manifest';
import { createPrng } from '../util/math';
import { motionPolicy, poofLook } from '../util/motion';

const TWO_PI = Math.PI * 2;
const SPRITE = 128;

interface Bat {
  cx: number;
  cy: number;
  ax: number;
  ay: number;
  fx: number;
  fy: number;
  phase: number;
  size: number;
}
interface FogBlob {
  x: number;
  y: number;
  r: number;
  alpha: number;
  speed: number;
}
interface PoofPuff {
  angle: number;
  dist: number;
  r: number;
}

/** Radial falloff sprite, drawn once so the frame loop never builds gradients. */
function makeSprite(rgb: string): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = SPRITE;
  const g = c.getContext('2d');
  if (!g) throw new Error('Canvas 2D is not available');
  const grad = g.createRadialGradient(SPRITE / 2, SPRITE / 2, 0, SPRITE / 2, SPRITE / 2, SPRITE / 2);
  grad.addColorStop(0, `rgba(${rgb}, 1)`);
  grad.addColorStop(0.5, `rgba(${rgb}, 0.45)`);
  grad.addColorStop(1, `rgba(${rgb}, 0)`);
  g.fillStyle = grad;
  g.fillRect(0, 0, SPRITE, SPRITE);
  return c;
}

/** Two frames of a bat as vector shapes (wings up, wings down). Unit size, centred at the origin. */
function makeBatPaths(): [Path2D, Path2D] {
  const up = new Path2D('M0 -2 L2 -6 L3 -2 Q9 -9 16 -4 Q12 -2 11 2 Q8 -1 5 2 Q3 0 0 4 Q-3 0 -5 2 Q-8 -1 -11 2 Q-12 -2 -16 -4 Q-9 -9 -3 -2 L-2 -6 Z');
  const down = new Path2D('M0 -2 L2 -6 L3 -2 Q9 2 15 9 Q10 6 9 8 Q7 4 5 6 Q3 3 0 4 Q-3 3 -5 6 Q-7 4 -9 8 Q-10 6 -15 9 Q-9 2 -3 -2 L-2 -6 Z');
  return [up, down];
}

/**
 * Plate plus animated layers: parallax fog, bats, candle flicker, moon glow, and the skin-swap poof.
 * Everything is a pure function of (seed, time), so it is deterministic. Positions of the moon and
 * candles come from the manifest.
 */
export class Background {
  /** Slows and reduces motion when set (prefers-reduced-motion). */
  reduced = false;

  private readonly bats: Bat[] = [];
  private readonly fog: FogBlob[][] = [];
  private readonly puffs: PoofPuff[] = [];
  private readonly candlePhase: number[] = [];
  private readonly fogSprite = makeSprite('226, 205, 245');
  private readonly glowSprite = makeSprite('255, 214, 120');
  private readonly bat = makeBatPaths();
  private poofStart = -Infinity;
  private poofX = 0;
  private poofY = 0;

  constructor(
    private readonly plate: ImageBitmap | null,
    private readonly info: BackgroundEntry,
    seed: number = CONFIG.BG_SEED,
  ) {
    const rand = createPrng(seed);
    for (let i = 0; i < CONFIG.BAT_COUNT; i++) {
      this.bats.push({
        cx: CONFIG.STAGE_W * (0.15 + rand() * 0.7),
        cy: CONFIG.STAGE_H * (0.08 + rand() * 0.35),
        ax: 120 + rand() * 300,
        ay: 40 + rand() * 120,
        fx: 0.15 + rand() * 0.25,
        fy: 0.3 + rand() * 0.4,
        phase: rand() * TWO_PI,
        size: 2.2 + rand() * 1.8,
      });
    }
    for (let b = 0; b < CONFIG.FOG_BANDS; b++) {
      const blobs: FogBlob[] = [];
      const y = CONFIG.STAGE_H * (0.38 + b * 0.17);
      for (let i = 0; i < 6; i++) {
        blobs.push({
          x: rand() * CONFIG.STAGE_W,
          y: y + (rand() - 0.5) * 120,
          r: 260 + rand() * 220,
          alpha: 0.16 + b * 0.05,
          speed: (b % 2 === 0 ? 1 : -1) * (6 + b * 7) * (0.7 + rand() * 0.6),
        });
      }
      this.fog.push(blobs);
    }
    for (let i = 0; i < 10; i++) {
      this.puffs.push({ angle: rand() * TWO_PI, dist: 120 + rand() * 260, r: 160 + rand() * 120 });
    }
    for (let i = 0; i < (info.candles?.length ?? 0); i++) this.candlePhase.push(rand() * TWO_PI);
  }

  /** Starts the fog burst at a stage position. */
  poof(x: number, y: number, nowMs: number): void {
    this.poofX = x;
    this.poofY = y;
    this.poofStart = nowMs;
  }

  /** Plate and animated layers behind the character. */
  draw(ctx: CanvasRenderingContext2D, nowMs: number): void {
    const W = CONFIG.STAGE_W;
    const H = CONFIG.STAGE_H;
    const t = (nowMs / 1000) * (this.reduced ? CONFIG.REDUCED_MOTION_FACTOR : 1);
    ctx.fillStyle = '#2a1238';
    ctx.fillRect(0, 0, W, H);

    // Plate scaled to cover; glow spots use the same transform.
    const k = Math.max(W / this.info.w, H / this.info.h);
    const ox = (W - this.info.w * k) / 2;
    const oy = (H - this.info.h * k) / 2;
    if (this.plate) ctx.drawImage(this.plate, ox, oy, this.info.w * k, this.info.h * k);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const moon = this.info.moon;
    if (moon) {
      const pulse = motionPolicy(this.reduced).pulse ? 0.5 + 0.5 * Math.sin((TWO_PI * t) / 6) : 0.5;
      const r = moon.r * k * (2.2 + 0.15 * pulse);
      ctx.globalAlpha = 0.28 + 0.1 * pulse;
      ctx.drawImage(this.glowSprite, ox + moon.x * k - r, oy + moon.y * k - r, r * 2, r * 2);
    }
    const candles = this.info.candles ?? [];
    for (let i = 0; i < candles.length; i++) {
      const c = candles[i];
      const ph = this.candlePhase[i];
      // Layered sines stand in for noise: irregular but deterministic.
      const n = 0.5 + 0.25 * Math.sin(t * 9.1 + ph) + 0.15 * Math.sin(t * 17.3 + ph * 2) + 0.1 * Math.sin(t * 3.7 + ph * 3);
      const flicker = this.reduced ? 0.8 : n;
      const r = c.r * k * (0.9 + 0.35 * flicker);
      ctx.globalAlpha = 0.35 + 0.35 * flicker;
      ctx.drawImage(this.glowSprite, ox + c.x * k - r, oy + c.y * k - r, r * 2, r * 2);
    }
    ctx.restore();

    this.drawFog(ctx, t);
    this.drawBats(ctx, t);
  }

  private drawFog(ctx: CanvasRenderingContext2D, t: number): void {
    const W = CONFIG.STAGE_W;
    ctx.save();
    for (const band of this.fog) {
      for (const f of band) {
        // Wrap horizontally with a margin so blobs drift across and re-enter.
        const span = W + f.r * 2;
        let x = (f.x + f.speed * t) % span;
        if (x < 0) x += span;
        x -= f.r;
        ctx.globalAlpha = f.alpha;
        ctx.drawImage(this.fogSprite, x - f.r, f.y - f.r * 0.6, f.r * 2, f.r * 1.2);
      }
    }
    ctx.restore();
  }

  private drawBats(ctx: CanvasRenderingContext2D, t: number): void {
    const count = this.reduced ? Math.ceil(this.bats.length / 2) : this.bats.length;
    ctx.save();
    ctx.fillStyle = '#12081a';
    for (let i = 0; i < count; i++) {
      const b = this.bats[i];
      const x = b.cx + b.ax * Math.sin(b.fx * t + b.phase);
      const y = b.cy + b.ay * Math.sin(b.fy * t + b.phase * 1.7);
      const dir = Math.cos(b.fx * t + b.phase) >= 0 ? 1 : -1;
      const flap = Math.floor(t * (this.reduced ? 3 : 7) + b.phase) & 1;
      ctx.setTransform(b.size * dir, 0, 0, b.size, x, y);
      ctx.fill(this.bat[flap]);
    }
    ctx.restore();
  }

  /** Fog burst over the character (drawn after it). No-op when no poof is active. */
  drawPoof(ctx: CanvasRenderingContext2D, nowMs: number): void {
    const burst = !this.reduced;
    const u = (nowMs - this.poofStart) / (burst ? CONFIG.POOF_MS : CONFIG.POOF_REDUCED_MS);
    const look = poofLook(u, burst, CONFIG.POOF_REDUCED_ALPHA);
    if (look.alpha <= 0) return;
    const grow = look.grow;
    ctx.save();
    ctx.globalAlpha = burst ? 0.85 * look.alpha : look.alpha;
    for (const p of this.puffs) {
      const r = p.r * (0.5 + grow);
      const d = p.dist * grow;
      const x = this.poofX + Math.cos(p.angle) * d;
      const y = this.poofY + Math.sin(p.angle) * d * 0.8;
      ctx.drawImage(this.fogSprite, x - r, y - r, r * 2, r * 2);
    }
    ctx.restore();
  }
}
