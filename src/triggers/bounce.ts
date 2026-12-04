import { CONFIG } from '../config';
import type { AccessoryKind } from '../lens/accessories';

/**
 * Damped spring for the hat or hood bounce. `offset` is how far the piece is lifted, in face widths (positive is up).
 * `kick` gives it an upward velocity, the spring pulls it back and the damping settles it. Semi implicit Euler with
 * a clamped time step so a stalled frame cannot explode it. Pure and DOM-free.
 */
export class BounceSpring {
  offset = 0;
  velocity = 0;

  kick(): void {
    this.velocity = CONFIG.FX_BOUNCE_KICK;
  }

  step(dtMs: number): void {
    const dt = Math.min(Math.max(dtMs, 0), 50) / 1000;
    this.velocity += (-CONFIG.FX_BOUNCE_STIFFNESS * this.offset - CONFIG.FX_BOUNCE_DAMPING * this.velocity) * dt;
    this.offset += this.velocity * dt;
    const max = CONFIG.FX_BOUNCE_MAX;
    if (this.offset > max) { this.offset = max; this.velocity = Math.min(this.velocity, 0); }
    if (this.offset < -max) { this.offset = -max; this.velocity = Math.max(this.velocity, 0); }
  }

  /** True while it is visibly moving. */
  get active(): boolean {
    return Math.abs(this.offset) > 1e-3 || Math.abs(this.velocity) > 1e-2;
  }

  reset(): void {
    this.offset = 0;
    this.velocity = 0;
  }
}

/** Kinds that sit on the head and bounce. */
export function bounces(kind: AccessoryKind): boolean {
  return kind === 'hat' || kind === 'hood';
}

/** Pixel offset along the face's up axis (sin, -cos) for a spring offset in face widths. Writes into `out`. */
export function bounceShift(offset: number, faceWidth: number, roll: number, out: { x: number; y: number }): void {
  const d = offset * faceWidth;
  out.x = Math.sin(roll) * d;
  out.y = -Math.cos(roll) * d;
}
