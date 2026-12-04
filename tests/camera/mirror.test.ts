import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { mirrorX, shouldMirror } from '../../src/camera/facing';
import { BASE_FRAG, COMPOSE_FRAG } from '../../src/render/lens';
import { GLSL_VIDEO_U, backgroundSampleU, videoSampleU } from '../../src/render/lens-math';
import { copyMirrored, type Landmark, type RawLandmark } from '../../src/tracking/types';

describe('selfie mirror', () => {
  it('puts the right hand raised at raw x=0.2 on the right of the screen (x=0.8) for the front camera', () => {
    const mirror = shouldMirror('user');
    expect(mirrorX(0.2, mirror)).toBeCloseTo(0.8);
  });

  it('leaves the back camera unchanged', () => {
    expect(mirrorX(0.2, shouldMirror('environment'))).toBe(0.2);
  });

  it('flips the video sample u with mirror and not without', () => {
    expect(videoSampleU(0.25, true)).toBeCloseTo(0.75);
    expect(videoSampleU(0.25, false)).toBe(0.25);
  });

  it('never flips the background', () => {
    for (const u of [0, 0.2, 0.5, 0.9, 1]) expect(backgroundSampleU(u)).toBe(u);
  });

  it('the GLSL helper videoU computes the same u as videoSampleU', () => {
    const m = /float videoU\(float x, float mirror\) \{ return (.+); \}/.exec(GLSL_VIDEO_U);
    expect(m).not.toBeNull();
    // Evaluate the helper's GLSL ternary as JS: same operators, only the float literals differ.
    const fn = new Function('x', 'mirror', `return ${m![1].replace(/(\d)\.0\b/g, '$1')};`) as (x: number, mirror: number) => number;
    for (const mirror of [true, false]) for (const u of [0, 0.1, 0.5, 0.8, 1]) expect(fn(u, mirror ? 1 : 0)).toBeCloseTo(videoSampleU(u, mirror));
  });

  it('the camera lookup and the mask lookup both go through videoU, with no inline flip left', () => {
    expect(BASE_FRAG).toContain(GLSL_VIDEO_U);
    expect(COMPOSE_FRAG).toContain(GLSL_VIDEO_U);
    expect(BASE_FRAG).toMatch(/texture\(u_video, vec2\(videoU\(uv\.x, u_mirror\), uv\.y\)\)/);
    expect(COMPOSE_FRAG).toMatch(/texture\(u_mask, vec2\(videoU\(uv\.x, u_mirror\), uv\.y\)\)/);
    for (const src of [BASE_FRAG, COMPOSE_FRAG]) expect(src.replace(GLSL_VIDEO_U, '')).not.toMatch(/1\.0 - (?:v_)?uv\.x/);
  });

  it('copyMirrored equals mirrorX', () => {
    const raw: RawLandmark[] = [{ x: 0.2, y: 0.4, z: 0 }, { x: 0.9, y: 0.1, z: 0 }];
    const mk = (): Landmark[] => raw.map(() => ({ x: 0, y: 0, z: 0, visibility: 0 }));
    const a = mk();
    copyMirrored(raw, a, true);
    const b = mk();
    copyMirrored(raw, b, false);
    raw.forEach((r, i) => {
      expect(a[i].x).toBe(mirrorX(r.x, true));
      expect(b[i].x).toBe(mirrorX(r.x, false));
    });
  });

  it('styles.css only flips the hidden .camera-feed', () => {
    const css = readFileSync('src/ui/styles.css', 'utf8');
    const rules = css.split('}');
    const flipped = rules.filter((r) => r.includes('scaleX(-1)'));
    expect(flipped).toHaveLength(1);
    expect(flipped[0]).toContain('.camera-feed');
    expect(readFileSync('index.html', 'utf8')).not.toContain('scaleX(-1)');
  });
});
