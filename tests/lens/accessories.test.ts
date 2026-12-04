import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import {
  AccessoryTracker,
  computeFaceMetrics,
  createFaceMetrics,
  createPlacement,
  fangGate,
  kindOf,
  placeItem,
  shoulderWidth,
  LM,
  needsBodyAnchors,
} from '../../src/lens/accessories';
import { parseLensManifest, type LensItem } from '../../src/lens/costumes';
import { createTrackingResult, type Landmark } from '../../src/tracking/types';

const W = 1000;
const H = 500;
const manifest = parseLensManifest(JSON.parse(readFileSync(resolve(import.meta.dirname, '../../assets/lens/lens.json'), 'utf8')));
const item = (id: string): LensItem => manifest.items[id];

/** A mirrored face centred at (cx, cy) px with the given width and roll (radians), built from the landmark indices. */
function face(cx = 500, cy = 250, fw = 200, roll = 0): Landmark[] {
  const lm = createTrackingResult().face.landmarks;
  const u = { x: Math.cos(roll), y: Math.sin(roll) }; // across the face, to screen right
  const d = { x: -Math.sin(roll), y: Math.cos(roll) }; // down the face
  const put = (i: number, across: number, down: number): void => {
    lm[i].x = (cx + u.x * across * fw + d.x * down * fw) / W;
    lm[i].y = (cy + u.y * across * fw + d.y * down * fw) / H;
  };
  // 234 is the screen-right cheek once mirrored, 454 the screen-left one: the code must not depend on that.
  put(LM.cheekA, 0.5, 0);
  put(LM.cheekB, -0.5, 0);
  put(LM.eyeA, 0.3, -0.15); // 33 sits to the screen-right here
  put(LM.eyeB, -0.3, -0.15);
  put(LM.top, 0, -0.7);
  put(LM.chin, 0, 0.7);
  put(LM.mouthA, -0.2, 0.3);
  put(LM.mouthB, 0.2, 0.3);
  put(LM.upperLip, 0, 0.27);
  // Nose tip centred and at the neutral height (0.45 of the way from the eye line to the chin): a level head.
  put(1, 0, -0.15 + CONFIG.HEAD_PITCH_NEUTRAL_T * 0.85);
  // Fang anchor landmarks: inner upper lip (82, 13, 312) and outer upper lip (37, 0, 267).
  put(82, -0.05, 0.27);
  put(312, 0.05, 0.27);
  put(37, -0.05, 0.24);
  put(0, 0, 0.24);
  put(267, 0.05, 0.24);
  return lm;
}

const metrics = (lm: Landmark[]) => {
  const m = createFaceMetrics();
  expect(computeFaceMetrics(lm, W, H, m)).toBe(true);
  return m;
};

describe('face metrics', () => {
  it('measures face width in lens pixels, not normalised units', () => {
    expect(metrics(face(500, 250, 200)).faceWidth).toBeCloseTo(200, 6);
    expect(metrics(face(500, 250, 300)).mouthWidth).toBeCloseTo(120, 6);
  });

  it('reads roll from the eye line, positive clockwise on screen', () => {
    expect(metrics(face()).roll).toBeCloseTo(0, 9);
    expect(metrics(face(500, 250, 200, 0.3)).roll).toBeCloseTo(0.3, 6);
    expect(metrics(face(500, 250, 200, -0.5)).roll).toBeCloseTo(-0.5, 6);
  });

  it('puts the oval centre at the face centre and rejects a zero-width face', () => {
    const m = metrics(face(420, 310, 160));
    expect(m.ovalX).toBeCloseTo(420, 6);
    expect(m.ovalY).toBeCloseTo(310, 6);
    expect(m.ovalH).toBeGreaterThan(m.faceWidth * 0.8);
    const flat = face();
    flat[LM.cheekB] = { ...flat[LM.cheekA] };
    expect(computeFaceMetrics(flat, W, H, createFaceMetrics())).toBe(false);
  });
});

describe('placement', () => {
  it('sizes fangs 1.15 x mouth width on the upper lip with the face roll', () => {
    const m = metrics(face(500, 250, 200, 0.2));
    const p = createPlacement();
    expect(placeItem(item('fangs'), m, null, p)).toBe(true);
    expect(p.width).toBeCloseTo(CONFIG.FANG_WIDTH_PER_MOUTH * 0.4 * 200, 6);
    // Intentional change (FEAT-005): the anchor is the weighted mean of the upper lip landmarks (fangX, fangY).
    expect(p.x).toBeCloseTo(m.fangX, 9);
    expect(p.y).toBeCloseTo(m.fangY, 9);
    expect(p.rotation).toBeCloseTo(0.2, 6);
  });

  it('collar uses 2.4 x shoulder width when shoulders show, else 3.2 x face width', () => {
    const m = metrics(face());
    const p = createPlacement();
    placeItem(item('vampire_collar'), m, 350, p);
    expect(p.width).toBeCloseTo(2.4 * 350, 6);
    placeItem(item('vampire_collar'), m, null, p);
    expect(p.width).toBeCloseTo(3.2 * 200, 6);
    // Just under the chin, centred on it when level.
    expect(p.x).toBeCloseTo(500, 6);
    expect(p.y).toBeCloseTo(m.chinY + CONFIG.COLLAR_DROP_FACES * 200, 6);
  });

  it('drops the collar along the tilted face axis', () => {
    const m = metrics(face(500, 250, 200, Math.PI / 6));
    const p = createPlacement();
    placeItem(item('vampire_collar'), m, null, p);
    const dx = p.x - m.chinX;
    const dy = p.y - m.chinY;
    expect(Math.hypot(dx, dy)).toBeCloseTo(0.12 * 200, 6);
    expect(Math.atan2(dy, dx)).toBeCloseTo(Math.PI / 2 + Math.PI / 6, 6);
  });

  it('shoulder width needs both shoulders at RIG_VISIBILITY_MIN or more', () => {
    const pose = createTrackingResult().pose;
    pose[11] = { x: 0.3, y: 0.6, z: 0, visibility: 0.9 };
    pose[12] = { x: 0.7, y: 0.6, z: 0, visibility: 0.9 };
    expect(shoulderWidth(pose, W, H)).toBeCloseTo(400, 6);
    pose[12].visibility = CONFIG.RIG_VISIBILITY_MIN - 0.01;
    expect(shoulderWidth(pose, W, H)).toBeNull();
    pose[12].visibility = CONFIG.RIG_VISIBILITY_MIN;
    expect(shoulderWidth(pose, W, H)).not.toBeNull();
    expect(shoulderWidth(null, W, H)).toBeNull();
  });

  it('fits the hood face oval onto the face oval: width 1.15 x face width, centre on centre', () => {
    const hood = item('ghost_hood');
    const m = metrics(face(420, 310, 160, 0.1));
    const p = createPlacement();
    placeItem(hood, m, null, p);
    const k = p.width / hood.width; // drawn px per art px
    expect(hood.faceOval!.w * k).toBeCloseTo(1.15 * 160, 6);
    expect(p.x).toBeCloseTo(m.ovalX, 9);
    expect(p.y).toBeCloseTo(m.ovalY, 9);
    expect(p.rotation).toBeCloseTo(0.1, 6);
    // The art's oval centre is the anchor, so it lands on the face oval centre.
    expect(hood.anchor).toEqual([hood.faceOval!.cx, hood.faceOval!.cy]);
  });

  it('puts the clip above the screen-left temple, 0.35 face widths wide', () => {
    const m = metrics(face(500, 250, 200));
    const p = createPlacement();
    placeItem(item('clip_bat'), m, null, p);
    expect(p.width).toBeCloseTo(70, 6);
    expect(p.x).toBeLessThan(500); // screen left
    expect(p.x).toBeCloseTo(400 + 0.05 * 200, 6);
    expect(p.y).toBeCloseTo(250 - 0.5 * 200, 6); // above the temple
  });

  it('rotates the clip offset with the roll', () => {
    const level = metrics(face(500, 250, 200, 0));
    const tilted = metrics(face(500, 250, 200, 0.4));
    const a = createPlacement();
    const b = createPlacement();
    placeItem(item('clip_bat'), level, null, a);
    placeItem(item('clip_bat'), tilted, null, b);
    const offA = Math.hypot(a.x - level.templeX, a.y - level.templeY);
    const offB = Math.hypot(b.x - tilted.templeX, b.y - tilted.templeY);
    expect(offB).toBeCloseTo(offA, 6);
    expect(b.rotation).toBeCloseTo(0.4, 6);
  });

  it('ignores unknown items', () => {
    expect(kindOf('mystery')).toBeNull();
    expect(placeItem({ ...item('fangs'), id: 'mystery' }, metrics(face()), null, createPlacement())).toBe(false);
  });
});

describe('fang gate', () => {
  it('opens strictly above 0.15', () => {
    expect(fangGate(0.15, false)).toBe(false);
    expect(fangGate(0.1501, false)).toBe(true);
    expect(fangGate(0, false)).toBe(false);
  });
  it('stays open down to the hysteresis margin, then closes', () => {
    expect(fangGate(0.13, true)).toBe(true);
    expect(fangGate(0.12, true)).toBe(true);
    expect(fangGate(0.119, true)).toBe(false);
  });
});

describe('accessory tracker', () => {
  const vampire = ['vampire_collar', 'fangs', 'clip_bat'].map(item);
  const run = (t: AccessoryTracker, lm: Landmark[] | null, jaw: number, from: number, frames: number, pose: Landmark[] | null = null): number => {
    let now = from;
    for (let i = 0; i < frames; i++) {
      t.update(lm, jaw, pose, W, H, now);
      now += 33;
    }
    return now;
  };
  const state = (t: AccessoryTracker, id: string) => t.states.find((s) => s.item.id === id)!;

  it('shows fangs only while the jaw is open, and fades them', () => {
    const t = new AccessoryTracker();
    t.setItems(vampire);
    const lm = face();
    let now = run(t, lm, 0.05, 0, 20);
    expect(state(t, 'fangs').shown).toBe(false);
    expect(state(t, 'fangs').alpha).toBe(0);
    expect(state(t, 'clip_bat').alpha).toBe(1);
    now = run(t, lm, 0.4, now, 10);
    expect(state(t, 'fangs').shown).toBe(true);
    expect(state(t, 'fangs').alpha).toBe(1);
    run(t, lm, 0.0, now, 10);
    expect(state(t, 'fangs').shown).toBe(false);
    expect(state(t, 'fangs').alpha).toBe(0);
  });

  it('smooths a jittering face but follows a real move', () => {
    const t = new AccessoryTracker();
    t.setItems(vampire);
    let now = 0;
    const xs: number[] = [];
    for (let i = 0; i < 60; i++) {
      t.update(face(500 + (i % 2 ? 2 : -2), 250, 200), 0, null, W, H, now);
      xs.push(state(t, 'clip_bat').place.x);
      now += 33;
    }
    const spread = Math.max(...xs.slice(30)) - Math.min(...xs.slice(30));
    expect(spread).toBeLessThan(2); // raw jitter is 4 px peak to peak
    for (let i = 0; i < 90; i++) {
      t.update(face(700, 250, 200), 0, null, W, H, now);
      now += 33;
    }
    expect(state(t, 'clip_bat').place.x).toBeCloseTo(600 + 0.05 * 200, 0);
  });

  it('uses shoulders for the collar when visible, and the face width otherwise', () => {
    const t = new AccessoryTracker();
    t.setItems(vampire);
    const pose = createTrackingResult().pose;
    pose[11] = { x: 0.2, y: 0.8, z: 0, visibility: 1 };
    pose[12] = { x: 0.8, y: 0.8, z: 0, visibility: 1 };
    run(t, face(), 0, 0, 120, pose);
    expect(state(t, 'vampire_collar').place.width).toBeCloseTo(2.4 * 600, 0);
    run(t, face(), 0, 5000, 200, null);
    expect(state(t, 'vampire_collar').place.width).toBeCloseTo(3.2 * 200, 0);
  });

  it('fades out when the face is lost and snaps to the new spot when it returns', () => {
    const t = new AccessoryTracker();
    t.setItems(vampire);
    let now = run(t, face(300, 250, 200), 0, 0, 20);
    expect(t.update(null, 0, null, W, H, now)).toBe(false);
    // Intentional change (FEAT-005): hold 150 ms then fade over 250 ms, so the sprite is gone after about 400 ms.
    now = run(t, null, 0, now, 20);
    expect(state(t, 'clip_bat').alpha).toBe(0);
    const before = state(t, 'clip_bat').place.x;
    t.update(face(800, 250, 200), 0, null, W, H, now + 1000);
    // No glide from the old position: the first sample after the loss passes straight through.
    expect(state(t, 'clip_bat').place.x).toBeCloseTo(700 + 0.05 * 200, 6);
    expect(state(t, 'clip_bat').place.x).not.toBeCloseTo(before, 0);
  });

  it('does not draw unknown items and resets on skin change', () => {
    const t = new AccessoryTracker();
    t.setItems([{ ...item('fangs'), id: 'mystery' }, item('clip_tulip')]);
    expect(t.states.map((s) => s.item.id)).toEqual(['clip_tulip']);
    t.setItems([item('ghost_hood')]);
    expect(t.states).toHaveLength(1);
    expect(t.states[0].alpha).toBe(0);
  });
});

describe('extra costume placement', () => {
  it('maps the new ids to their placement rules', () => {
    expect(kindOf('witch_hat')).toBe('hat');
    expect(kindOf('pumpkin_stem')).toBe('hat');
    expect(kindOf('devil_horns')).toBe('hat');
    expect(kindOf('skeleton_ribcage')).toBe('torso');
    expect(kindOf('pumpkin_face')).toBe('hood');
    expect(kindOf('mummy_wrap')).toBe('hood');
    expect(kindOf('mummy_bandage')).toBe('forehead');
    expect(kindOf('clip_tail')).toBe('clipRight');
    expect(kindOf('clip_broom')).toBe('clip');
  });

  it('sits the witch hat on the forehead top, at its own width per face width', () => {
    const m = metrics(face(500, 250, 200));
    const p = createPlacement();
    expect(placeItem(item('witch_hat'), m, null, p)).toBe(true);
    expect(p.width).toBeCloseTo(item('witch_hat').widthPerFace! * 200, 6);
    expect(p.x).toBeCloseTo(500, 6);
    expect(p.y).toBeCloseTo(250 - 0.7 * 200 - CONFIG.HAT_RISE_FACES * 200, 6);
  });

  it('falls back to the config width when an item has no widthPerFace', () => {
    const m = metrics(face(500, 250, 200));
    const p = createPlacement();
    placeItem({ ...item('witch_hat'), widthPerFace: undefined }, m, null, p);
    expect(p.width).toBeCloseTo(CONFIG.HAT_WIDTH_PER_FACE * 200, 6);
  });

  it('moves a hat with the roll about the forehead top', () => {
    const m = metrics(face(500, 250, 200, 0.4));
    const p = createPlacement();
    placeItem(item('devil_horns'), m, null, p);
    expect(Math.hypot(p.x - m.topX, p.y - m.topY)).toBeCloseTo(CONFIG.HAT_RISE_FACES * 200, 6);
    expect(p.rotation).toBeCloseTo(0.4, 6);
  });

  it('puts the bandage below the forehead top, between the hat and the eyes', () => {
    const m = metrics(face(500, 250, 200));
    const p = createPlacement();
    placeItem(item('mummy_bandage'), m, null, p);
    expect(p.x).toBeCloseTo(500, 6);
    expect(p.y).toBeCloseTo(250 - 0.7 * 200 + CONFIG.FOREHEAD_DROP_FACES * 200, 6);
    expect(p.y).toBeLessThan(250 - 0.15 * 200); // above the eye line
  });

  it('fits the mummy wrap to the face oval like the hood', () => {
    const m = metrics(face(420, 310, 160, 0.1));
    const wrap = item('mummy_wrap');
    const p = createPlacement();
    placeItem(wrap, m, null, p);
    expect(p.x).toBeCloseTo(m.ovalX, 9);
    expect(p.y).toBeCloseTo(m.ovalY, 9);
    expect((p.width * wrap.faceOval!.w) / wrap.width).toBeCloseTo(CONFIG.HOOD_OVAL_PER_FACE * 160, 6);
    expect(p.rotation).toBeCloseTo(0.1, 6);
  });

  it('puts the tail clip on the screen-right side, mirroring the left clip', () => {
    const m = metrics(face(500, 250, 200));
    const left = createPlacement();
    const right = createPlacement();
    placeItem(item('clip_broom'), m, null, left);
    placeItem(item('clip_tail'), m, null, right);
    expect(right.x).toBeGreaterThan(500);
    expect(right.x - 500).toBeCloseTo(500 - left.x, 6);
    expect(right.y).toBeCloseTo(left.y, 6);
  });

  it('tracks the new pieces through AccessoryTracker', () => {
    const t = new AccessoryTracker();
    t.setItems(['witch_hat', 'clip_tail', 'skeleton_ribcage'].map(item));
    expect(t.states.map((s) => s.kind)).toEqual(['hat', 'clipRight', 'torso']);
    t.update(face(), 0, null, W, H, 0);
    t.update(face(), 0, null, W, H, 400);
    for (const s of t.states) {
      expect(s.primed).toBe(true);
      expect(s.alpha).toBe(1);
    }
  });
});

describe('needsBodyAnchors', () => {
  it('only the collar and the ribcage need pose landmarks', () => {
    const kinds = ['fangs', 'collar', 'hood', 'clip', 'clipRight', 'hat', 'forehead', 'torso'] as const;
    expect(kinds.filter((k) => needsBodyAnchors(k))).toEqual(['collar', 'torso']);
    expect(needsBodyAnchors(kindOf('skeleton_ribcage')!)).toBe(true);
    expect(needsBodyAnchors(kindOf('pumpkin_face')!)).toBe(false);
  });
});
