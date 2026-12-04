import { CONFIG } from '../config';
import { KIND_BAT, KIND_CANDY, KIND_PUFF, KIND_SPARK, type ParticlePool } from './particles';

/** Where the face is, in lens pixels. A subset of FaceMetrics. */
export interface EmitFace {
  faceWidth: number;
  ovalX: number;
  ovalY: number;
  ovalH: number;
  topX: number;
  topY: number;
  lipX: number;
  lipY: number;
  roll: number;
}

type Rand = () => number;

/** Bats leave from behind the head and fly up and out, left and right. */
export function emitBats(pool: ParticlePool, f: EmitFace, rand: Rand): void {
  const size = CONFIG.FX_SIZE_FACES[KIND_BAT] * f.faceWidth;
  for (let i = 0; i < CONFIG.FX_BAT_COUNT; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const speed = f.faceWidth * (1.2 + rand() * 0.8);
    pool.spawn(
      KIND_BAT,
      f.ovalX + side * f.faceWidth * 0.25 * rand(),
      f.ovalY - f.ovalH * 0.1,
      side * speed * (0.5 + rand() * 0.6),
      -speed * (0.8 + rand() * 0.7),
      size * (0.7 + rand() * 0.5),
      CONFIG.FX_LIFE_MS[KIND_BAT],
      0,
      0,
    );
  }
}

/** A ghostly breath from the mouth: slow, drifting up, growing as it fades. */
export function emitPuff(pool: ParticlePool, f: EmitFace, rand: Rand): void {
  const size = CONFIG.FX_SIZE_FACES[KIND_PUFF] * f.faceWidth;
  for (let i = 0; i < CONFIG.FX_PUFF_COUNT; i++) {
    pool.spawn(
      KIND_PUFF,
      f.lipX + (rand() - 0.5) * f.faceWidth * 0.2,
      f.lipY + f.faceWidth * 0.1,
      (rand() - 0.5) * f.faceWidth * 0.5,
      -f.faceWidth * (0.25 + rand() * 0.3),
      size * (0.5 + rand() * 0.3),
      CONFIG.FX_LIFE_MS[KIND_PUFF],
      (rand() - 0.5) * 0.6,
      (rand() - 0.5) * 0.8,
      size * 0.6,
    );
  }
}

/** Candy corn and sparks scattered around the face, drifting outward and up. */
export function emitSparkles(pool: ParticlePool, f: EmitFace, rand: Rand): void {
  for (let i = 0; i < CONFIG.FX_SPARKLE_COUNT; i++) {
    const kind = i % 2 === 0 ? KIND_CANDY : KIND_SPARK;
    const a = rand() * Math.PI * 2;
    const r = f.faceWidth * (0.45 + rand() * 0.35);
    const size = CONFIG.FX_SIZE_FACES[kind] * f.faceWidth;
    pool.spawn(
      kind,
      f.ovalX + Math.cos(a) * r,
      f.ovalY + Math.sin(a) * r * 1.1,
      Math.cos(a) * f.faceWidth * 0.3,
      Math.sin(a) * f.faceWidth * 0.3 - f.faceWidth * 0.25,
      size * (0.8 + rand() * 0.5),
      CONFIG.FX_LIFE_MS[kind],
      (rand() - 0.5) * 1.2,
      (rand() - 0.5) * 6,
    );
  }
}
