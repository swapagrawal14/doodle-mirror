/** Pure table generators for the voice graph. No DOM. */

/** Waveshaper curve over x in [-1, 1]: tanh soft clip, normalised so the curve ends at +-1. drive 0 is linear. */
export function distortionCurve(drive: number, n: number): Float32Array {
  const out = new Float32Array(n);
  const k = Math.max(0, drive);
  const norm = k > 0 ? Math.tanh(k) : 1;
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    out[i] = k > 0 ? Math.tanh(k * x) / norm : x;
  }
  return out;
}

/** Reverb impulse response: noise with an exponential-ish fade. rand returns [0, 1). */
export function impulseResponse(sampleRate: number, seconds: number, decay: number, rand: () => number): Float32Array {
  const n = Math.max(1, Math.round(sampleRate * seconds));
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = (rand() * 2 - 1) * Math.pow(1 - i / n, decay);
  return out;
}

/** One cycle of the delay ramp, 0 to 1 (rising) or 1 to 0 (falling). */
export function sawtoothRamp(n: number, rising: boolean): Float32Array {
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / n;
    out[i] = rising ? t : 1 - t;
  }
  return out;
}

/** One cycle of the crossfade gain: 0 at the ends, 1 in the middle (sine). Two taps half a cycle apart have squared gains that sum to 1 (equal power). */
export function crossfadeWindow(n: number): Float32Array {
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = Math.sin((Math.PI * i) / n);
  return out;
}
