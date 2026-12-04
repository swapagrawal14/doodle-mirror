import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { PoseId } from '../../src/assets/manifest';
import { createTrackingResult, type TrackingResult } from '../../src/tracking/types';

/** Synthetic landmark fixtures. Coordinates are in shoulder widths from the shoulder midpoint, y down, x already mirrored. */
export interface PoseFixture {
  pose: PoseId;
  /** Overrides: ls rs le re lw rw nose, as [x, y]. */
  landmarks: Partial<Record<string, [number, number]>>;
  hands?: { side: 'left' | 'right'; shape: HandShape }[];
  /** Wrist keys that oscillate horizontally by this amplitude (shoulder widths). */
  oscillate?: Partial<Record<'lw' | 'rw', number>>;
  /** Pose-landmark thumb heights above the wrist, for fixtures without hand data. */
  thumbAbove?: number;
}

export type HandShape = 'open' | 'index' | 'fist' | 'thumbup';

const SHOULDER_PX = 0.25; // shoulder width as a fraction of image height
const DEFAULT_POINTS: Record<string, [number, number]> = {
  nose: [0, -0.9],
  ls: [-0.5, 0],
  rs: [0.5, 0],
  le: [-0.55, 0.8],
  re: [0.55, 0.8],
  lw: [-0.55, 1.6],
  rw: [0.55, 1.6],
};

export function loadFixtures(): PoseFixture[] {
  const dir = resolve(import.meta.dirname, 'poses');
  return readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .map((f) => JSON.parse(readFileSync(resolve(dir, f), 'utf8')) as PoseFixture);
}

function put(lm: { x: number; y: number; visibility: number }, u: [number, number], aspect: number): void {
  lm.x = 0.5 + (u[0] * SHOULDER_PX) / aspect;
  lm.y = 0.5 + u[1] * SHOULDER_PX;
  lm.visibility = 1;
}

type Pt = [number, number];
const MCP: Pt[] = [
  [0.08, -0.3],
  [0.02, -0.31],
  [-0.04, -0.3],
  [-0.09, -0.27],
];

export function handPoints(shape: HandShape): Pt[] {
  const pts: Pt[] = Array.from({ length: 21 }, () => [0, 0] as Pt);
  const extendedFinger = [shape === 'open' || shape === 'index', shape === 'open', shape === 'open', shape === 'open'];
  for (let f = 0; f < 4; f++) {
    const [mx, my] = MCP[f];
    const base = 5 + f * 4;
    pts[base] = [mx, my];
    if (extendedFinger[f]) {
      pts[base + 1] = [mx, my - 0.1];
      pts[base + 2] = [mx, my - 0.2];
      pts[base + 3] = [mx, my - 0.3];
    } else {
      pts[base + 1] = [mx, my - 0.08];
      pts[base + 2] = [mx, my - 0.01];
      pts[base + 3] = [mx, my + 0.06];
    }
  }
  if (shape === 'thumbup') {
    pts[1] = [0.05, -0.05];
    pts[2] = [0.1, -0.12];
    pts[3] = [0.12, -0.38];
    pts[4] = [0.12, -0.5];
  } else if (shape === 'open') {
    pts[1] = [0.05, -0.05];
    pts[2] = [0.1, -0.1];
    pts[3] = [0.2, -0.16];
    pts[4] = [0.3, -0.2];
  } else {
    pts[1] = [0.05, -0.05];
    pts[2] = [0.1, -0.1];
    pts[3] = [0.06, -0.2];
    pts[4] = [0.03, -0.28];
  }
  return pts;
}

/** Builds a TrackingResult for one frame. `frame` drives oscillation. */
export function buildFrame(fx: PoseFixture, aspect = 1, frame = 0, out = createTrackingResult()): TrackingResult {
  const pts: Record<string, Pt> = { ...DEFAULT_POINTS };
  for (const [k, v] of Object.entries(fx.landmarks)) if (v) pts[k] = [v[0], v[1]];
  for (const [k, amp] of Object.entries(fx.oscillate ?? {})) {
    pts[k] = [pts[k][0] + amp * Math.sin(frame * 1.2), pts[k][1]];
  }

  for (const lm of out.pose) {
    lm.x = 0.5;
    lm.y = 0.5;
    lm.visibility = 0;
  }
  const idx: Record<string, number> = { nose: 0, ls: 11, rs: 12, le: 13, re: 14, lw: 15, rw: 16 };
  for (const [k, i] of Object.entries(idx)) put(out.pose[i], pts[k], aspect);
  put(out.pose[7], [pts.nose[0] - 0.3, pts.nose[1]], aspect);
  put(out.pose[8], [pts.nose[0] + 0.3, pts.nose[1]], aspect);
  const above = fx.thumbAbove ?? -0.05;
  put(out.pose[21], [pts.lw[0], pts.lw[1] - above], aspect);
  put(out.pose[22], [pts.rw[0], pts.rw[1] - above], aspect);
  out.hasPose = true;

  out.handCount = 0;
  for (const h of fx.hands ?? []) {
    const wrist = h.side === 'left' ? pts.lw : pts.rw;
    const rel = handPoints(h.shape);
    const lms = out.hands[out.handCount].landmarks;
    for (let i = 0; i < 21; i++) put(lms[i], [wrist[0] + rel[i][0], wrist[1] + rel[i][1]], aspect);
    out.handCount++;
  }
  return out;
}
