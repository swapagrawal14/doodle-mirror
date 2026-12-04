// One Euro filter for the 4x4 face transformation matrix (column major). Pure and DOM-free, allocation free per frame.
// The matrix is split into translation, scale (column lengths) and rotation. The rotation is a quaternion whose sign
// follows the previous output (q and -q are the same rotation, so a flip would make the filter swing through the
// opposite pole), the four components are filtered, and the result is renormalised before it is rebuilt.
import { CONFIG } from '../config';
import { OneEuroFilter } from '../util/oneEuro';

export class MatrixFilter {
  private readonly pos = [0, 1, 2].map(() => new OneEuroFilter(CONFIG.MATRIX_POS_MIN_CUTOFF, CONFIG.MATRIX_POS_BETA, CONFIG.ACCESSORY_D_CUTOFF));
  private readonly scl = [0, 1, 2].map(() => new OneEuroFilter(CONFIG.MATRIX_SCALE_MIN_CUTOFF, CONFIG.MATRIX_SCALE_BETA, CONFIG.ACCESSORY_D_CUTOFF));
  private readonly rot = [0, 1, 2, 3].map(() => new OneEuroFilter(CONFIG.MATRIX_ROT_MIN_CUTOFF, CONFIG.MATRIX_ROT_BETA, CONFIG.ACCESSORY_D_CUTOFF));
  /** Last output quaternion (x, y, z, w), the sign reference. */
  private readonly prev = [0, 0, 0, 1];
  private primed = false;

  reset(): void {
    this.primed = false;
    for (const f of this.pos) f.reset();
    for (const f of this.scl) f.reset();
    for (const f of this.rot) f.reset();
  }

  /** The last output quaternion (x, y, z, w). */
  get quaternion(): readonly number[] {
    return this.prev;
  }

  /**
   * Filters `m` sampled at `nowMs` into `out` (16 floats). Returns false, leaving `out` untouched, when the rotation
   * part is degenerate (a zero length column).
   */
  filter(m: ArrayLike<number>, nowMs: number, out: Float32Array | number[]): boolean {
    const sx = Math.hypot(m[0], m[1], m[2]);
    const sy = Math.hypot(m[4], m[5], m[6]);
    const sz = Math.hypot(m[8], m[9], m[10]);
    if (!(sx > 1e-9 && sy > 1e-9 && sz > 1e-9)) return false;
    const r00 = m[0] / sx, r10 = m[1] / sx, r20 = m[2] / sx;
    const r01 = m[4] / sy, r11 = m[5] / sy, r21 = m[6] / sy;
    const r02 = m[8] / sz, r12 = m[9] / sz, r22 = m[10] / sz;
    // Rotation matrix to quaternion (Shepperd): pick the largest of the four for stability.
    let qx: number, qy: number, qz: number, qw: number;
    const tr = r00 + r11 + r22;
    if (tr > 0) {
      const s = Math.sqrt(tr + 1) * 2;
      qw = 0.25 * s;
      qx = (r21 - r12) / s;
      qy = (r02 - r20) / s;
      qz = (r10 - r01) / s;
    } else if (r00 > r11 && r00 > r22) {
      const s = Math.sqrt(1 + r00 - r11 - r22) * 2;
      qw = (r21 - r12) / s;
      qx = 0.25 * s;
      qy = (r01 + r10) / s;
      qz = (r02 + r20) / s;
    } else if (r11 > r22) {
      const s = Math.sqrt(1 + r11 - r00 - r22) * 2;
      qw = (r02 - r20) / s;
      qx = (r01 + r10) / s;
      qy = 0.25 * s;
      qz = (r12 + r21) / s;
    } else {
      const s = Math.sqrt(1 + r22 - r00 - r11) * 2;
      qw = (r10 - r01) / s;
      qx = (r02 + r20) / s;
      qy = (r12 + r21) / s;
      qz = 0.25 * s;
    }
    const p = this.prev;
    if (this.primed && qx * p[0] + qy * p[1] + qz * p[2] + qw * p[3] < 0) {
      qx = -qx;
      qy = -qy;
      qz = -qz;
      qw = -qw;
    }
    const fx = this.rot[0].filter(qx, nowMs);
    const fy = this.rot[1].filter(qy, nowMs);
    const fz = this.rot[2].filter(qz, nowMs);
    const fw = this.rot[3].filter(qw, nowMs);
    const n = Math.hypot(fx, fy, fz, fw) || 1;
    const x = fx / n, y = fy / n, z = fz / n, w = fw / n;
    p[0] = x;
    p[1] = y;
    p[2] = z;
    p[3] = w;
    this.primed = true;
    const kx = this.scl[0].filter(sx, nowMs);
    const ky = this.scl[1].filter(sy, nowMs);
    const kz = this.scl[2].filter(sz, nowMs);
    out[0] = (1 - 2 * (y * y + z * z)) * kx;
    out[1] = 2 * (x * y + z * w) * kx;
    out[2] = 2 * (x * z - y * w) * kx;
    out[3] = 0;
    out[4] = 2 * (x * y - z * w) * ky;
    out[5] = (1 - 2 * (x * x + z * z)) * ky;
    out[6] = 2 * (y * z + x * w) * ky;
    out[7] = 0;
    out[8] = 2 * (x * z + y * w) * kz;
    out[9] = 2 * (y * z - x * w) * kz;
    out[10] = (1 - 2 * (x * x + y * y)) * kz;
    out[11] = 0;
    out[12] = this.pos[0].filter(m[12], nowMs);
    out[13] = this.pos[1].filter(m[13], nowMs);
    out[14] = this.pos[2].filter(m[14], nowMs);
    out[15] = 1;
    return true;
  }
}
