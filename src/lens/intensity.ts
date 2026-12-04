// Look intensity (clean, low, medium, strong). Pure: the URL param, the stored choice and the presets. No DOM.
import { CONFIG } from '../config';
import type { FlagStorage } from '../util/flags';
import type { LensParams } from '../render/lens-math';

export type LensIntensity = 'clean' | 'low' | 'medium' | 'strong';

export const INTENSITIES: readonly LensIntensity[] = ['clean', 'low', 'medium', 'strong'];
/** The optional cartoon looks (Kuwahara free cel bands plus ink). Clean is the default and has none of that. */
export const CARTOON_INTENSITIES: readonly LensIntensity[] = ['low', 'medium', 'strong'];
export const DEFAULT_INTENSITY: LensIntensity = CONFIG.LENS_DEFAULT_LOOK;
export const INTENSITY_KEY = 'doodle-mirror.lens.look';

/** Parses "clean", "low", "medium" or "strong" (any case). Anything else is null. */
export function parseIntensity(raw: string | null | undefined): LensIntensity | null {
  if (raw === null || raw === undefined) return null;
  const v = raw.trim().toLowerCase();
  return v === 'clean' || v === 'low' || v === 'medium' || v === 'strong' ? v : null;
}

/** `?look=` wins, then the stored choice, then clean. */
export function resolveIntensity(search: string, storage: FlagStorage | null): LensIntensity {
  const fromUrl = parseIntensity(new URLSearchParams(search).get('look'));
  if (fromUrl) return fromUrl;
  try {
    return parseIntensity(storage?.getItem(INTENSITY_KEY)) ?? DEFAULT_INTENSITY;
  } catch {
    return DEFAULT_INTENSITY;
  }
}

/** Persists the choice. Storage failures are ignored. */
export function persistIntensity(intensity: LensIntensity, storage: FlagStorage | null): void {
  try {
    storage?.setItem(INTENSITY_KEY, intensity);
  } catch {
    // Not persisting is fine.
  }
}

/** The look settings of an intensity (a fresh object, without featherPx). */
export function presetFor(intensity: LensIntensity): Omit<LensParams, 'featherPx'> {
  return { ...CONFIG.LENS_INTENSITY_PRESETS[intensity] };
}
