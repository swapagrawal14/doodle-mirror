import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { contrastRatio } from '../../src/util/contrast';
import { STATUS_COLORS } from '../../src/ui/status-colors';
import { DOCK_MAX_FRACTION, fitAspectAboveDock, reservedDockHeight } from '../../src/ui/layout';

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
