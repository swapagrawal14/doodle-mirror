import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { BounceSpring, bounceShift, bounces } from '../../src/triggers/bounce';
import { emitBats, emitPuff, emitSparkles, type EmitFace } from '../../src/triggers/emitters';
import { KIND_BAT, KIND_CANDY, KIND_PUFF, KIND_SPARK, ParticlePool, particleCap } from '../../src/triggers/particles';

const FACE: EmitFace = { faceWidth: 200, ovalX: 500, ovalY: 400, ovalH: 260, topX: 500, topY: 270, lipX: 500, lipY: 480, roll: 0 };
const rand = (): number => 0.5;

describe('ParticlePool', () => {
  it('never holds more than the pool size and refuses extra spawns', () => {
    const p = new ParticlePool();
    for (let i = 0; i < 100; i++) p.spawn(KIND_SPARK, 0, 0, 0, 0, 10, 1000);
    expect(p.alive).toBe(CONFIG.FX_MAX_PARTICLES);
    expect(p.spawn(KIND_SPARK, 0, 0, 0, 0, 10, 1000)).toBe(false);
  });
  it('the cap lowers spawning but lets live ones age out', () => {
    const p = new ParticlePool();
    for (let i = 0; i < 30; i++) p.spawn(KIND_SPARK, 0, 0, 0, 0, 10, 500);
    p.setCap(CONFIG.FX_MAX_PARTICLES_LOW);
    expect(p.alive).toBe(30);
    expect(p.spawn(KIND_SPARK, 0, 0, 0, 0, 10, 500)).toBe(false);
    for (let i = 0; i < 10; i++) p.update(100);
    expect(p.alive).toBe(0);
    for (let i = 0; i < 100; i++) p.spawn(KIND_SPARK, 0, 0, 0, 0, 10, 500);
    expect(p.alive).toBe(CONFIG.FX_MAX_PARTICLES_LOW);
  });
  it('reuses freed slots without growing its arrays', () => {
    const p = new ParticlePool();
    const buffers = [p.x.buffer, p.age.buffer];
    for (let round = 0; round < 50; round++) {
      for (let i = 0; i < 10; i++) p.spawn(KIND_BAT, 1, 1, 0, 0, 10, 100);
      p.update(100);
    }
    expect(p.alive).toBe(0);
    expect([p.x.buffer, p.age.buffer]).toEqual(buffers);
    expect(p.x.length).toBe(CONFIG.FX_MAX_PARTICLES);
  });
  it('moves, rotates and grows particles', () => {
    const p = new ParticlePool();
    p.spawn(KIND_PUFF, 10, 20, 100, -50, 30, 1000, 0, 2, 40);
    for (let i = 0; i < 5; i++) p.update(100);
    expect(p.x[0]).toBeCloseTo(60);
    expect(p.y[0]).toBeCloseTo(-5);
    expect(p.rot[0]).toBeCloseTo(1);
    expect(p.sizePx[0]).toBeCloseTo(50);
  });
  it('clamps a stalled frame', () => {
    const p = new ParticlePool();
    p.spawn(KIND_PUFF, 0, 0, 100, 0, 30, 5000);
    p.update(10000);
    expect(p.x[0]).toBeCloseTo(10);
  });
  it('fades in and out', () => {
    const p = new ParticlePool();
    p.spawn(KIND_PUFF, 0, 0, 0, 0, 30, 1000);
    p.age[0] = 0;
    expect(p.alpha(0)).toBe(0);
    p.age[0] = 400;
    expect(p.alpha(0)).toBe(1);
    p.age[0] = 900;
    expect(p.alpha(0)).toBeCloseTo(0.25);
  });
  it('picks the low cap when the governor is at every 2nd frame', () => {
    expect(particleCap(1)).toBe(CONFIG.FX_MAX_PARTICLES);
    expect(particleCap(2)).toBe(CONFIG.FX_MAX_PARTICLES_LOW);
    expect(CONFIG.FX_MAX_PARTICLES).toBeLessThanOrEqual(40);
  });
  it('clear frees everything', () => {
    const p = new ParticlePool();
    p.spawn(KIND_BAT, 0, 0, 0, 0, 1, 100);
    p.clear();
    expect(p.alive).toBe(0);
  });
});

describe('emitters', () => {
  it('spawn bats above the head, flying up and apart', () => {
    const p = new ParticlePool();
    emitBats(p, FACE, rand);
    expect(p.alive).toBe(CONFIG.FX_BAT_COUNT);
    for (let i = 0; i < p.size; i++) {
      if (!p.active[i]) continue;
      expect(p.kind[i]).toBe(KIND_BAT);
      expect(p.vy[i]).toBeLessThan(0);
    }
  });
  it('spawn a puff at the mouth that grows', () => {
    const p = new ParticlePool();
    emitPuff(p, FACE, rand);
    expect(p.alive).toBe(CONFIG.FX_PUFF_COUNT);
    expect(p.kind[0]).toBe(KIND_PUFF);
    expect(p.grow[0]).toBeGreaterThan(0);
    expect(p.y[0]).toBeGreaterThan(FACE.lipY);
  });
  it('spawn candy corn and sparks', () => {
    const p = new ParticlePool();
    emitSparkles(p, FACE, rand);
    const kinds = new Set(Array.from(p.kind.subarray(0, p.alive)));
    expect(kinds).toEqual(new Set([KIND_CANDY, KIND_SPARK]));
  });
  it('are trimmed by the cap', () => {
    const p = new ParticlePool();
    p.setCap(3);
    emitSparkles(p, FACE, rand);
    emitBats(p, FACE, rand);
    expect(p.alive).toBe(3);
  });
});

describe('BounceSpring', () => {
  it('rises after a kick, then settles back to zero', () => {
    const s = new BounceSpring();
    s.kick();
    let peak = 0;
    for (let i = 0; i < 20; i++) {
      s.step(16);
      peak = Math.max(peak, s.offset);
    }
    expect(peak).toBeGreaterThan(0.05);
    for (let i = 0; i < 200; i++) s.step(16);
    expect(s.offset).toBeCloseTo(0, 3);
    expect(s.active).toBe(false);
  });
  it('stays inside its clamp and survives a stalled frame', () => {
    const s = new BounceSpring();
    s.kick();
    s.step(5000);
    expect(Math.abs(s.offset)).toBeLessThanOrEqual(CONFIG.FX_BOUNCE_MAX);
    expect(Number.isFinite(s.velocity)).toBe(true);
  });
  it('does nothing without a kick', () => {
    const s = new BounceSpring();
    s.step(16);
    expect(s.active).toBe(false);
  });
  it('shifts up along the face axis and only hats and hoods bounce', () => {
    const out = { x: 0, y: 0 };
    bounceShift(0.1, 200, 0, out);
    expect(out.y).toBeCloseTo(-20);
    expect(out.x).toBeCloseTo(0);
    bounceShift(0.1, 200, Math.PI / 2, out);
    expect(out.x).toBeCloseTo(20);
    expect(bounces('hat')).toBe(true);
    expect(bounces('hood')).toBe(true);
    expect(bounces('fangs')).toBe(false);
    expect(bounces('collar')).toBe(false);
  });
});
