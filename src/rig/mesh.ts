import { smoothstep } from '../util/math';
import type { RigArm } from './manifest';

export interface ArmMesh {
  cols: number;
  rows: number;
  vertexCount: number;
  /** Rest position per vertex on the rig canvas (x, y interleaved). */
  rest: Float32Array;
  /** Texture coordinates 0..1 (u, v interleaved). */
  uv: Float32Array;
  /** Skin weight per vertex: 0 follows the upper arm bone, 1 the forearm bone. */
  weight: Float32Array;
  indices: Uint16Array;
  /** Rig canvas position of the shoulder and elbow pivots. */
  shoulder: readonly [number, number];
  elbow: readonly [number, number];
  /** Angle from straight down (positive toward screen right) of the upper arm and forearm bones in the art. */
  restUpper: number;
  restFore: number;
}

/**
 * Grid of (cols+1) x (rows+1) vertices over the arm texture. The skin weight is a smoothstep of the
 * vertex y across `blendPx` centred on the elbow, so the bend is one smooth curve. Everything below the
 * band (forearm, wrist, hand) follows the forearm bone.
 */
export function buildArmMesh(arm: RigArm, cols: number, rows: number, blendPx: number): ArmMesh {
  const [w, h] = arm.size;
  const [ox, oy] = arm.origin;
  const vertexCount = (cols + 1) * (rows + 1);
  const rest = new Float32Array(vertexCount * 2);
  const uv = new Float32Array(vertexCount * 2);
  const weight = new Float32Array(vertexCount);
  const ey = arm.elbow[1];
  let i = 0;
  for (let r = 0; r <= rows; r++) {
    const v = r / rows;
    for (let c = 0; c <= cols; c++) {
      const u = c / cols;
      rest[i * 2] = ox + u * w;
      rest[i * 2 + 1] = oy + v * h;
      uv[i * 2] = u;
      uv[i * 2 + 1] = v;
      weight[i] = smoothstep(ey - blendPx / 2, ey + blendPx / 2, v * h);
      i++;
    }
  }
  const indices = new Uint16Array(cols * rows * 6);
  let k = 0;
  const stride = cols + 1;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const a = r * stride + c;
      indices[k++] = a;
      indices[k++] = a + 1;
      indices[k++] = a + stride;
      indices[k++] = a + 1;
      indices[k++] = a + stride + 1;
      indices[k++] = a + stride;
    }
  }
  return {
    cols,
    rows,
    vertexCount,
    rest,
    uv,
    weight,
    indices,
    shoulder: [ox + arm.shoulder[0], oy + arm.shoulder[1]],
    elbow: [ox + arm.elbow[0], oy + arm.elbow[1]],
    restUpper: Math.atan2(arm.elbow[0] - arm.shoulder[0], arm.elbow[1] - arm.shoulder[1]),
    restFore: Math.atan2(arm.wrist[0] - arm.elbow[0], arm.wrist[1] - arm.elbow[1]),
  };
}

/**
 * Writes deformed vertex positions into `out`. `upper` and `fore` are absolute angles from straight down
 * (positive toward screen right). The art's bones are slightly tilted at rest, so each bone is rotated by
 * its angle minus its rest angle, which makes the drawn bone point exactly along the tracked angle. Bone 1 rotates about the shoulder; bone 2 is bone 1 applied to the
 * elbow, then rotated about the elbow. Each vertex blends the two results by its weight.
 */
export function deformArm(mesh: ArmMesh, upper: number, fore: number, out: Float32Array): void {
  const [sx, sy] = mesh.shoulder;
  const [ex, ey] = mesh.elbow;
  const du = upper - mesh.restUpper;
  const df = fore - mesh.restFore;
  const c1 = Math.cos(du);
  const s1 = Math.sin(du);
  const c2 = Math.cos(df);
  const s2 = Math.sin(df);
  // Elbow after bone 1 (rotation about the shoulder, positive toward screen right).
  const dx = ex - sx;
  const dy = ey - sy;
  const nex = sx + dx * c1 + dy * s1;
  const ney = sy - dx * s1 + dy * c1;
  const { rest, weight, vertexCount } = mesh;
  for (let i = 0; i < vertexCount; i++) {
    const px = rest[i * 2];
    const py = rest[i * 2 + 1];
    const ax = px - sx;
    const ay = py - sy;
    const x1 = sx + ax * c1 + ay * s1;
    const y1 = sy - ax * s1 + ay * c1;
    const bx = px - ex;
    const by = py - ey;
    const x2 = nex + bx * c2 + by * s2;
    const y2 = ney - bx * s2 + by * c2;
    const w = weight[i];
    out[i * 2] = x1 + (x2 - x1) * w;
    out[i * 2 + 1] = y1 + (y2 - y1) * w;
  }
}
