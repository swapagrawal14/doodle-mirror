import type { LensParams } from '../render/lens-math';
import type { DebugOverlay } from './debug';

/** Doodle shader strength sliders. They live in the debug panel only. */
export function addLensSliders(debug: DebugOverlay, params: LensParams): void {
  const s = (label: string, key: keyof LensParams, min: number, max: number, step: number) => ({
    label,
    min,
    max,
    step,
    get: () => params[key],
    set: (v: number) => {
      params[key] = v;
    },
  });
  debug.addSliders('Doodle lens', [
    s('smoothing', 'smoothRadius', 0, 4, 1),
    s('levels', 'levels', 2, 12, 1),
    s('saturation', 'saturation', 0.5, 2, 0.05),
    s('ink strength', 'inkStrength', 0, 1, 0.05),
    s('ink threshold', 'inkThreshold', 0, 1, 0.02),
    s('grain', 'grain', 0, 0.2, 0.005),
    s('edge feather px', 'featherPx', 0, 8, 0.5),
  ]);
}
