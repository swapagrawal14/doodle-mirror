import { CONFIG } from '../config';

export const KIND_BAT = 0;
export const KIND_PUFF = 1;
export const KIND_CANDY = 2;
export const KIND_SPARK = 3;
export type ParticleKind = 0 | 1 | 2 | 3;

/** Pool size cap for the current load: the fps governor interval 2 means the loop is struggling. */
export function particleCap(governorInterval: 1 | 2): number {
  return governorInterval === 2 ? CONFIG.FX_MAX_PARTICLES_LOW : CONFIG.FX_MAX_PARTICLES;
}

/**
 * Fixed size particle pool in typed arrays: nothing is allocated after construction, so it adds no garbage per frame.
 * `cap` (at most the pool size) limits how many may be alive; lowering it lets the live ones age out and refuses new
 * spawns until fewer than `cap` remain. Coordinates are lens pixels. Pure and DOM-free.
 */
export class ParticlePool {
  readonly size: number;
  cap: number;
  alive = 0;
  readonly active: Uint8Array;
  readonly kind: Uint8Array;
  readonly x: Float32Array;
  readonly y: Float32Array;
  readonly vx: Float32Array;
  readonly vy: Float32Array;
  readonly rot: Float32Array;
  readonly vrot: Float32Array;
  /** Drawn size in px at birth, then grown by `grow` per second. */
  readonly sizePx: Float32Array;
  readonly grow: Float32Array;
  readonly age: Float32Array;
  readonly life: Float32Array;

  constructor(size: number = CONFIG.FX_MAX_PARTICLES) {
    this.size = size;
    this.cap = size;
    this.active = new Uint8Array(size);
    this.kind = new Uint8Array(size);
    this.x = new Float32Array(size);
    this.y = new Float32Array(size);
    this.vx = new Float32Array(size);
    this.vy = new Float32Array(size);
    this.rot = new Float32Array(size);
    this.vrot = new Float32Array(size);
    this.sizePx = new Float32Array(size);
    this.grow = new Float32Array(size);
    this.age = new Float32Array(size);
    this.life = new Float32Array(size);
  }

  setCap(cap: number): void {
    this.cap = Math.max(0, Math.min(this.size, Math.floor(cap)));
  }

  /** Starts a particle. Velocities are px per second. Returns false when the cap is reached. */
  spawn(kind: ParticleKind, x: number, y: number, vx: number, vy: number, sizePx: number, lifeMs: number, rot = 0, vrot = 0, grow = 0): boolean {
    if (this.alive >= this.cap) return false;
    for (let i = 0; i < this.size; i++) {
      if (this.active[i] === 1) continue;
      this.active[i] = 1;
      this.kind[i] = kind;
      this.x[i] = x;
      this.y[i] = y;
      this.vx[i] = vx;
      this.vy[i] = vy;
      this.rot[i] = rot;
      this.vrot[i] = vrot;
      this.sizePx[i] = sizePx;
      this.grow[i] = grow;
      this.age[i] = 0;
      this.life[i] = lifeMs;
      this.alive++;
      return true;
    }
    return false;
  }

  /** Advances every live particle by `dtMs` (clamped to 100 ms) and frees the ones past their life. */
  update(dtMs: number): void {
    const dt = Math.min(Math.max(dtMs, 0), 100);
    const s = dt / 1000;
    for (let i = 0; i < this.size; i++) {
      if (this.active[i] === 0) continue;
      this.age[i] += dt;
      if (this.age[i] >= this.life[i]) {
        this.active[i] = 0;
        this.alive--;
        continue;
      }
      this.x[i] += this.vx[i] * s;
      this.y[i] += this.vy[i] * s;
      this.rot[i] += this.vrot[i] * s;
      this.sizePx[i] += this.grow[i] * s;
    }
  }

  /** 0..1 opacity: quick fade in, fade out over the last 40 percent of life. */
  alpha(i: number): number {
    const t = this.age[i] / this.life[i];
    return Math.max(0, Math.min(1, t * 10, (1 - t) / 0.4));
  }

  clear(): void {
    this.active.fill(0);
    this.alive = 0;
  }
}
