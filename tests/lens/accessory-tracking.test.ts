import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { AccessoryTracker, computeFaceMetrics, createFaceMetrics, createPlacement, LM, placeItem } from '../../src/lens/accessories';
import { parseLensManifest, type LensItem } from '../../src/lens/costumes';
import { OneEuroFilter } from '../../src/util/oneEuro';
import { createTrackingResult, type Landmark } from '../../src/tracking/types';

const W = 1000;
const H = 500;
const manifest = parseLensManifest(JSON.parse(readFileSync(resolve(import.meta.dirname, '../../assets/lens/lens.json'), 'utf8')));
const item = (id: string): LensItem => manifest.items[id];

/** Deterministic noise with unit standard deviation (uniform, so no outliers). */
function noise(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return ((s / 4294967296) * 2 - 1) * Math.sqrt(3);
  };
}
const std = (a: number[]): number => {
  const m = a.reduce((x, y) => x + y, 0) / a.length;
  return Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / a.length);
};

const FRAME_MS = 1000 / 30; // tracking runs at about the camera rate

/** Mirrored face with the cheeks, eyes, top, chin, mouth and lip landmarks the placement reads. */
function face(cx: number, cy = 250, fw = 200, mouthScale = 1): Landmark[] {
  const lm = createTrackingResult().face.landmarks;
  const put = (i: number, across: number, down: number): void => {
    lm[i].x = (cx + across * fw) / W;
    lm[i].y = (cy + down * fw) / H;
  };
  put(LM.cheekA, 0.5, 0);
  put(LM.cheekB, -0.5, 0);
  put(LM.eyeA, 0.3, -0.15);
  put(LM.eyeB, -0.3, -0.15);
  put(LM.top, 0, -0.7);
  put(LM.chin, 0, 0.7);
  put(1, 0, -0.15 + CONFIG.HEAD_PITCH_NEUTRAL_T * 0.85);
  put(LM.mouthA, -0.2 * mouthScale, 0.3);
  put(LM.mouthB, 0.2 * mouthScale, 0.3);
  put(LM.upperLip, 0, 0.27);
  put(82, -0.05 * mouthScale, 0.27);
  put(312, 0.05 * mouthScale, 0.27);
  put(37, -0.05 * mouthScale, 0.24);
  put(0, 0, 0.24);
  put(267, 0.05 * mouthScale, 0.24);
  return lm;
}

describe('accessory filter tuning (simulated)', () => {
  it('cuts the jitter of 1 px landmark noise at rest to under 40%', () => {
    const f = new OneEuroFilter(CONFIG.ACCESSORY_MIN_CUTOFF, CONFIG.ACCESSORY_BETA, CONFIG.ACCESSORY_D_CUTOFF);
    const rnd = noise(7);
    const input: number[] = [];
    const output: number[] = [];
    for (let i = 0; i < 600; i++) {
      const v = 300 + rnd();
      const o = f.filter(v, i * FRAME_MS);
      if (i >= 60) {
        input.push(v);
        output.push(o);
      }
    }
    expect(std(output) / std(input)).toBeLessThan(0.4);
  });

  it('lags under 40 ms behind a constant 600 px/s pan', () => {
    const f = new OneEuroFilter(CONFIG.ACCESSORY_MIN_CUTOFF, CONFIG.ACCESSORY_BETA, CONFIG.ACCESSORY_D_CUTOFF);
    let lag = 0;
    for (let i = 0; i < 120; i++) {
      const t = i * FRAME_MS;
      const x = (600 * t) / 1000;
      const o = f.filter(x, t);
      lag = ((x - o) / 600) * 1000;
    }
    expect(lag).toBeGreaterThanOrEqual(0);
    expect(lag).toBeLessThan(40);
  });

  it('shows the same behaviour through the tracker (hat position, face moving 600 px/s)', () => {
    const t = new AccessoryTracker();
    t.setItems([item('witch_hat')]);
    const m = createFaceMetrics();
    const raw = createPlacement();
    let lag = 0;
    for (let i = 0; i < 40; i++) {
      const now = i * FRAME_MS;
      const cx = 100 + (600 * now) / 1000;
      const lm = face(cx);
      t.update(lm, 0, null, W, H, now);
      computeFaceMetrics(lm, W, H, m);
      placeItem(item('witch_hat'), m, null, raw);
      lag = ((raw.x - t.states[0].place.x) / 600) * 1000;
    }
    expect(lag).toBeLessThan(40);
    expect(lag).toBeGreaterThanOrEqual(0);
  });
});

describe('face lost', () => {
  const run = (t: AccessoryTracker, lm: Landmark[] | null, from: number, frames: number, step = 10): number => {
    let now = from;
    for (let i = 0; i < frames; i++) {
      t.update(lm, 0, null, W, H, now);
      now += step;
    }
    return now;
  };

  it('holds the last placement for 150 ms, fades over 250 ms, then draws nothing', () => {
    const t = new AccessoryTracker();
    t.setItems([item('clip_bat')]);
    let now = run(t, face(500), 0, 20); // alpha reaches 1
    const s = t.states[0];
    expect(s.alpha).toBe(1);
    const lastX = s.place.x;
    // Face lost at `now`: first lost frame starts the clock.
    t.update(null, 0, null, W, H, now);
    now += 10;
    // During the hold (up to 150 ms) alpha stays at 1 and the placement does not move.
    for (let ms = 10; ms <= CONFIG.ACCESSORY_LOST_HOLD_MS; ms += 10) {
      t.update(null, 0, null, W, H, now);
      now += 10;
      expect(s.alpha).toBe(1);
      expect(s.primed).toBe(true);
      expect(s.place.x).toBe(lastX);
    }
    // Then a fade: strictly decreasing, primed stays true while alpha > 0.
    t.update(null, 0, null, W, H, now);
    now += 10;
    let prev = s.alpha;
    expect(prev).toBeLessThan(1);
    let guard = 0;
    while (s.alpha > 0 && guard++ < 100) {
      expect(s.primed).toBe(true);
      expect(s.place.x).toBe(lastX);
      t.update(null, 0, null, W, H, now);
      now += 10;
      expect(s.alpha).toBeLessThanOrEqual(prev);
      prev = s.alpha;
    }
    // Total time from loss to gone is hold + fade, within one frame step.
    const total = now - 10 - 20 * 10 - 10;
    expect(total).toBeGreaterThanOrEqual(CONFIG.ACCESSORY_LOST_HOLD_MS + CONFIG.ACCESSORY_LOST_FADE_MS - 30);
    expect(total).toBeLessThanOrEqual(CONFIG.ACCESSORY_LOST_HOLD_MS + CONFIG.ACCESSORY_LOST_FADE_MS + 30);
    expect(s.alpha).toBe(0);
    expect(s.primed).toBe(false);
  });

  it('snaps to the new place when the face returns during the fade, no glide', () => {
    const t = new AccessoryTracker();
    t.setItems([item('clip_bat')]);
    let now = run(t, face(200), 0, 20);
    now = run(t, null, now, 25); // 250 ms: past the hold, mid fade
    const s = t.states[0];
    expect(s.alpha).toBeGreaterThan(0);
    expect(s.alpha).toBeLessThan(1);
    t.update(face(800), 0, null, W, H, now);
    expect(s.place.x).toBeGreaterThan(700);
  });
});

describe('fang anchor', () => {
  it('is as wide as FANG_WIDTH_PER_MOUTH times the mouth width and follows the mouth', () => {
    for (const scale of [1, 1.5]) {
      const lm = face(500, 250, 200, scale);
      const m = createFaceMetrics();
      computeFaceMetrics(lm, W, H, m);
      const p = createPlacement();
      placeItem(item('fangs'), m, null, p);
      const mouth = Math.hypot((lm[LM.mouthA].x - lm[LM.mouthB].x) * W, (lm[LM.mouthA].y - lm[LM.mouthB].y) * H);
      expect(p.width).toBeCloseTo(CONFIG.FANG_WIDTH_PER_MOUTH * mouth, 6);
      expect(p.x).toBeCloseTo(500, 6); // centred between the mouth corners
    }
  });

  it('sits at the weighted mean height of the upper lip landmarks', () => {
    const lm = face(500, 250, 200);
    const m = createFaceMetrics();
    computeFaceMetrics(lm, W, H, m);
    const inner = (lm[82].y + lm[13].y + lm[312].y) / 3;
    const outer = (lm[37].y + lm[0].y + lm[267].y) / 3;
    const want = (inner * CONFIG.FANG_LIP_INNER + outer * CONFIG.FANG_LIP_OUTER) / (CONFIG.FANG_LIP_INNER + CONFIG.FANG_LIP_OUTER) * H;
    expect(m.fangY).toBeCloseTo(want, 6);
  });

  it('moves with the mouth when the head moves sideways and when the lip landmarks move', () => {
    const a = createFaceMetrics();
    const b = createFaceMetrics();
    computeFaceMetrics(face(400), W, H, a);
    computeFaceMetrics(face(600), W, H, b);
    expect(b.fangX - a.fangX).toBeCloseTo(200, 6);
    const lm = face(500);
    const base = createFaceMetrics();
    computeFaceMetrics(lm, W, H, base);
    for (const i of [82, 13, 312, 37, 0, 267]) lm[i].y += 0.02;
    const moved = createFaceMetrics();
    computeFaceMetrics(lm, W, H, moved);
    expect(moved.fangY - base.fangY).toBeCloseTo(0.02 * H, 6);
  });

  it('follows the mouth corner roll', () => {
    const lm = face(500);
    lm[LM.mouthA].y += 0.04;
    lm[LM.mouthB].y -= 0.04;
    const m = createFaceMetrics();
    computeFaceMetrics(lm, W, H, m);
    expect(Math.abs(m.fangRoll)).toBeGreaterThan(0.2);
  });
});

describe('head orientation reaches the placement', () => {
  const matrix = (yaw: number): Float32Array => {
    const m = new Float32Array(16);
    m[0] = Math.cos(yaw);
    m[2] = -Math.sin(yaw);
    m[5] = 1;
    m[8] = Math.sin(yaw);
    m[10] = Math.cos(yaw);
    m[15] = 1;
    return m;
  };
  it('mirrors the matrix yaw when the tracker mirrors, and not otherwise', () => {
    const feed = (mirror: boolean): number => {
      const t = new AccessoryTracker();
      t.setItems([item('witch_hat')]);
      t.update(face(500), 0, null, W, H, 0, matrix(0.3), mirror);
      return t.states[0].place.yaw;
    };
    expect(feed(true)).toBeCloseTo(-0.3 * CONFIG.YAW_WEIGHT.hat, 6);
    expect(feed(false)).toBeCloseTo(0.3 * CONFIG.YAW_WEIGHT.hat, 6);
  });
  it('weights the collar yaw lower than the hat', () => {
    const t = new AccessoryTracker();
    t.setItems([item('vampire_collar'), item('witch_hat')]);
    t.update(face(500), 0, null, W, H, 0, matrix(0.4), false);
    expect(Math.abs(t.states[0].place.yaw)).toBeLessThan(Math.abs(t.states[1].place.yaw));
  });
  it('falls back to the landmark estimate without a matrix', () => {
    const t = new AccessoryTracker();
    t.setItems([item('witch_hat')]);
    const lm = face(500);
    lm[1].x += 0.03;
    t.update(lm, 0, null, W, H, 0);
    expect(t.states[0].place.yaw).toBeGreaterThan(0);
  });
});

describe('accessory tracker with the filtered face matrix', () => {
  it('uses the filtered matrix for yaw, resets after a face loss, and falls back to landmarks without one', () => {
    const t = new AccessoryTracker();
    t.setItems([item('witch_hat')]);
    const yawM = (yaw: number): number[] => {
      const c = Math.cos(yaw), s = Math.sin(yaw);
      return [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, -40, 1];
    };
    const rnd = noise(11);
    const yaws: number[] = [];
    for (let i = 0; i < 120; i++) {
      t.update(face(500), 0, null, W, H, i * FRAME_MS, yawM(0.3 + rnd() * 0.05), false);
      if (i > 30) yaws.push(t.faceMetrics.yaw);
    }
    expect(t.hasMatrix).toBe(true);
    expect(t.headMatrix[12]).toBeCloseTo(0, 3);
    expect(std(yaws)).toBeLessThan(0.05 / 2);
    expect(t.faceMetrics.yaw).toBeCloseTo(0.3, 1);
    t.update(face(500), 0, null, W, H, 200 * FRAME_MS, null, false);
    expect(t.hasMatrix).toBe(false);
  });
});
