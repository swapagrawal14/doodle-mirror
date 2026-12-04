import type { Landmark } from '../tracking/types';
import { CANONICAL_UV, TESSELATION_TRIANGLES } from './face-mesh-data';

/*
 * Face mesh geometry for face paint. Pure and DOM-free. The triangles come from MediaPipe's face mesh
 * tesselation and the UVs from its canonical face model (see face-mesh-data.ts). The tesselation is already open
 * at the eyes and the mouth, and `removeHoles` enforces it so a future data change cannot paint over a blink or
 * over speech: the eyelids and inner lips keep showing the real camera frame.
 */

/** Landmarks in the face mesh (the iris points 468 to 477 are not part of it). */
export const FACE_VERTEX_COUNT = 468;

/** Eye contours (FaceLandmarker.FACE_LANDMARKS_LEFT_EYE and RIGHT_EYE vertex sets). A triangle inside one is an eye. */
export const LEFT_EYE_HOLE: readonly number[] = [249, 263, 362, 373, 374, 380, 381, 382, 384, 385, 386, 387, 388, 390, 398, 466];
export const RIGHT_EYE_HOLE: readonly number[] = [7, 33, 133, 144, 145, 153, 154, 155, 157, 158, 159, 160, 161, 163, 173, 246];
/** Inner lip ring (the mouth opening), the inner part of FaceLandmarker.FACE_LANDMARKS_LIPS. */
export const INNER_LIPS_HOLE: readonly number[] = [
  13, 14, 78, 80, 81, 82, 87, 88, 95, 178, 191, 308, 310, 311, 312, 317, 318, 324, 402, 415,
];

/** Drops every triangle whose three vertices all lie in the same hole set. Input is flat index triples. */
export function removeHoles(tris: readonly number[], holes: ReadonlyArray<readonly number[]>): Uint16Array {
  const sets = holes.map((h) => new Set(h));
  const out: number[] = [];
  for (let i = 0; i + 2 < tris.length; i += 3) {
    const a = tris[i];
    const b = tris[i + 1];
    const c = tris[i + 2];
    if (sets.some((s) => s.has(a) && s.has(b) && s.has(c))) continue;
    out.push(a, b, c);
  }
  return Uint16Array.from(out);
}

/** The triangle index buffer used to draw the paint: tesselation minus the eye and mouth holes. */
export function paintTriangles(): Uint16Array {
  return removeHoles(TESSELATION_TRIANGLES, [LEFT_EYE_HOLE, RIGHT_EYE_HOLE, INNER_LIPS_HOLE]);
}

/**
 * Texture coordinates as u0, v0, u1, v1, ... for the 468 vertices. The canonical UVs are for the unmirrored
 * camera image. The lens shows a mirrored image, so with `mirrored` the u axis flips and an asymmetric paint
 * still reads the right way round on screen.
 */
export function meshUvs(mirrored: boolean): Float32Array {
  const out = new Float32Array(FACE_VERTEX_COUNT * 2);
  for (let i = 0; i < FACE_VERTEX_COUNT; i++) {
    const u = CANONICAL_UV[i * 2];
    out[i * 2] = mirrored ? 1 - u : u;
    out[i * 2 + 1] = CANONICAL_UV[i * 2 + 1];
  }
  return out;
}

/**
 * Writes clip space positions (x, y per vertex, y up) for normalised landmarks (already mirrored, y down).
 * Returns false and leaves `out` untouched when the face has too few landmarks.
 */
export function landmarksToClip(landmarks: readonly Landmark[], out: Float32Array): boolean {
  if (landmarks.length < FACE_VERTEX_COUNT || out.length < FACE_VERTEX_COUNT * 2) return false;
  for (let i = 0; i < FACE_VERTEX_COUNT; i++) {
    out[i * 2] = landmarks[i].x * 2 - 1;
    out[i * 2 + 1] = 1 - landmarks[i].y * 2;
  }
  return true;
}
