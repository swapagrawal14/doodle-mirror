import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { contrastRatio } from '../../src/util/contrast';
import { STATUS_COLORS } from '../../src/ui/status-colors';
import { DOCK_MAX_FRACTION, coverRect, fitAspectAboveDock, reservedDockHeight } from '../../src/ui/layout';

describe('dock layout', () => {
  it('caps the reserved height at 22% of the viewport', () => {
    expect(DOCK_MAX_FRACTION).toBeLessThanOrEqual(0.22);
    expect(reservedDockHeight(500, 800)).toBe(176);
    expect(reservedDockHeight(90, 800)).toBe(90);
    expect(reservedDockHeight(Number.NaN, 800)).toBe(0);
  });
  it('fits the lens above the dock', () => {
    const { w, h } = fitAspectAboveDock(16 / 9, 400, 800, 100);
    expect(h).toBeLessThanOrEqual(700);
    expect(w).toBeLessThanOrEqual(400);
    const none = fitAspectAboveDock(9 / 16, 400, 800, 0);
    expect(none.h).toBe(711);
    const reserved = fitAspectAboveDock(9 / 16, 400, 800, 176);
    expect(reserved.h).toBeLessThanOrEqual(800 - 176);
  });
});

describe('status colours', () => {
  it('have a contrast ratio of at least 7:1', () => {
    expect(contrastRatio(STATUS_COLORS.statusFg, STATUS_COLORS.statusBg)).toBeGreaterThanOrEqual(7);
    expect(contrastRatio(STATUS_COLORS.errorFg, STATUS_COLORS.errorBg)).toBeGreaterThanOrEqual(7);
  });
  it('are mirrored in styles.css', () => {
    const css = readFileSync('src/ui/styles.css', 'utf8');
    expect(css).toContain(`--status-fg: ${STATUS_COLORS.statusFg}`);
    expect(css).toContain(`--status-bg: ${STATUS_COLORS.statusBg}`);
    expect(css).toContain(`--error-fg: ${STATUS_COLORS.errorFg}`);
    expect(css).toContain(`--error-bg: ${STATUS_COLORS.errorBg}`);
  });
});

describe('onboarding sheet', () => {
  it('is not modal and has no full screen scrim', () => {
    const src = readFileSync('src/ui/onboarding.ts', 'utf8');
    expect(src).toContain("'role', 'dialog'");
    expect(src).toContain("'aria-modal', 'false'");
    expect(src).not.toContain("'aria-modal', 'true'");
    const css = readFileSync('src/ui/styles.css', 'utf8');
    const rule = /\n\.onboarding \{([^}]*)\}/.exec(css)?.[1] ?? '';
    expect(rule).not.toMatch(/inset:\s*0/);
    expect(rule).not.toMatch(/background:\s*rgba/);
    expect(rule).toMatch(/pointer-events:\s*none/);
  });
});

describe('coverRect (full screen)', () => {
  const fills = (r: ReturnType<typeof coverRect>, w: number, h: number): void => {
    expect(r.w).toBeGreaterThanOrEqual(w - 1e-9);
    expect(r.h).toBeGreaterThanOrEqual(h - 1e-9);
    expect(r.x).toBeLessThanOrEqual(1e-9);
    expect(r.y).toBeLessThanOrEqual(1e-9);
    // no letterbox: the scaled source covers the destination edge to edge
    expect(r.x + r.w).toBeGreaterThanOrEqual(w - 1e-9);
    expect(r.y + r.h).toBeGreaterThanOrEqual(h - 1e-9);
  };
  it('fills a portrait phone from a 16:9 landscape source by cropping the sides', () => {
    const r = coverRect(1280, 720, 390, 844);
    fills(r, 390, 844);
    expect(r.h).toBeCloseTo(844);
    expect(r.sh).toBeCloseTo(720);
    expect(r.sw).toBeCloseTo((720 * 390) / 844);
    expect(r.sx).toBeGreaterThan(0);
  });
  it('fills a portrait phone from a portrait source with a small crop', () => {
    const r = coverRect(720, 1280, 390, 844);
    fills(r, 390, 844);
    expect(r.sw).toBeLessThanOrEqual(720);
  });
  it('fills a landscape window from a portrait source by cropping top and bottom', () => {
    const r = coverRect(720, 1280, 1280, 720);
    fills(r, 1280, 720);
    expect(r.w).toBeCloseTo(1280);
    expect(r.sy).toBeGreaterThan(0);
    expect(r.sx).toBeCloseTo(0);
  });
  it('is the identity for a matching aspect and safe for bad sizes', () => {
    const r = coverRect(1600, 900, 800, 450);
    expect(r).toMatchObject({ w: 800, h: 450, x: 0, y: 0, sw: 1600, sh: 900 });
    expect(coverRect(0, 10, 10, 10).w).toBe(0);
  });
});

describe('slim dock and More sheet', () => {
  const src = readFileSync('src/ui/controls.ts', 'utf8');
  const css = readFileSync('src/ui/styles.css', 'utf8');
  const main = readFileSync('src/main.ts', 'utf8');
  it('starts closed with aria-expanded false, an aria-label, and closes on Escape and backdrop', () => {
    expect(src).toContain('sheet.hidden = true');
    expect(src).toContain("'aria-expanded', 'false'");
    expect(src).toContain("'More controls'");
    expect(src).toContain("e.key === 'Escape'");
    expect(src).toContain("backdrop.addEventListener('click'");
  });
  it('the dock row holds only the carousel, record and More', () => {
    expect(src).toContain('row.append(group, record, more)');
  });
  it('every other control is created inside the sheet', () => {
    expect(main).not.toMatch(/create\w+\(\s*controls\.element/);
    expect(main).toContain('controls.sheet');
  });
  it('the lens canvas is full bleed with object-fit: cover and the sheet wraps its chips', () => {
    const lens = /\.stage\.lens-stage \{([^}]*)\}/.exec(css)?.[1] ?? '';
    expect(lens).toMatch(/object-fit:\s*cover/);
    expect(lens).toMatch(/inset:\s*0/);
    expect(/\.more-sheet \{([^}]*)\}/.exec(css)?.[1] ?? '').toMatch(/flex-wrap:\s*wrap/);
    expect(/\.chip-group\.costumes \{([^}]*)\}/.exec(css)?.[1] ?? '').toMatch(/scroll-snap-type:\s*x/);
  });
});
