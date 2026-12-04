import type { Point2 } from '../../src/air/pinch';

/** Open hand, wrist at (0.5, 0.8), fingers pointing up, hand size (wrist to landmark 9) = 0.2. */
export function openHand(): Point2[] {
  const lm: Point2[] = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.8 }));
  lm[9] = { x: 0.5, y: 0.6 };
  lm[4] = { x: 0.4, y: 0.55 }; // thumb tip, far from the index tip
  const cols: Array<[number, number, number, number]> = [
    [5, 6, 7, 8],
    [9, 10, 11, 12],
    [13, 14, 15, 16],
    [17, 18, 19, 20],
  ];
  cols.forEach((c, k) => {
    const x = 0.46 + k * 0.04;
    c.forEach((idx, j) => (lm[idx] = { x, y: 0.6 - j * 0.07 }));
  });
  return lm;
}

export function withPinch(lm: Point2[], ratio: number): Point2[] {
  const out = lm.map((p) => ({ ...p }));
  // hand size is 0.2 and aspect 1 in the tests: put the thumb tip `ratio * 0.2` left of the index tip
  out[4] = { x: out[8].x - ratio * 0.2, y: out[8].y };
  return out;
}

export function fistHand(): Point2[] {
  const lm = openHand();
  for (const [pip, tip] of [[6, 8], [10, 12], [14, 16], [18, 20]]) {
    lm[tip] = { x: lm[pip].x, y: 0.75 }; // tip folded back near the wrist
    lm[pip] = { x: lm[pip].x, y: 0.62 };
  }
  return lm;
}
