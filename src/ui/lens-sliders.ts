import type { LensParams } from '../render/lens-math';
import type { DebugOverlay } from './debug';

/** Doodle shader strength sliders. They live in the debug panel only; the Look control sets them from a preset. */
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
    s('bands', 'bands', 3, 4, 1),
    s('saturation', 'saturation', 0.5, 2, 0.05),
    s('ink px', 'inkPx', 2, 4, 0.25),
    s('ink strength', 'inkStrength', 0, 1, 0.05),
    s('wobble px', 'wobbleAmpPx', 0, 3, 0.1),
    s('grain', 'grain', 0, 0.4, 0.01),
    s('vignette', 'vignette', 0, 0.8, 0.05),
    s('skin warmth', 'skinWarm', 0, 0.2, 0.01),
    s('edge feather px', 'featherPx', 2, 4, 0.5),
    s('smoothing radius', 'smoothRadius', 0.5, 2, 0.25),
  ]);
}
