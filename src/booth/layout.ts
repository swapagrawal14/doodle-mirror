/** Photo booth frame and strip layout math. Pure, no DOM. All numbers are output pixels. */

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface BoothLayout {
  width: number;
  height: number;
  /** Where each photo goes, top to bottom. */
  photos: Rect[];
  /** The band under the photos that holds the caption and the costume name. */
  caption: Rect;
  /** Frame border thickness. */
  border: number;
}

export interface FrameOptions {
  borderFraction: number;
  captionFraction: number;
}

export interface StripOptions {
  photoWidth: number;
  borderFraction: number;
  gapFraction: number;
  captionFraction: number;
}

const even = (n: number): number => Math.max(2, Math.round(n));

/** One photo with a border all round and a caption band at the bottom. The photo keeps its aspect ratio. */
export function frameLayout(srcW: number, srcH: number, o: FrameOptions): BoothLayout {
  const w = even(srcW);
  const h = even(srcH);
  const border = even(w * o.borderFraction);
  const captionH = even(w * o.captionFraction);
  return {
    width: w + border * 2,
    height: border + h + captionH + border,
    photos: [{ x: border, y: border, w, h }],
    caption: { x: border, y: border + h, w, h: captionH },
    border,
  };
}

/** `count` photos stacked in a vertical strip, each `photoWidth` wide at the source aspect ratio, caption band at the bottom. */
export function stripLayout(srcW: number, srcH: number, count: number, o: StripOptions): BoothLayout {
  const n = Math.max(1, Math.floor(count));
  const pw = even(o.photoWidth);
  const ph = even((pw * srcH) / Math.max(1, srcW));
  const border = even(pw * o.borderFraction);
  const gap = even(pw * o.gapFraction);
  const captionH = even(pw * o.captionFraction);
  const photos: Rect[] = [];
  for (let i = 0; i < n; i++) photos.push({ x: border, y: border + i * (ph + gap), w: pw, h: ph });
  const bottom = border + n * ph + (n - 1) * gap;
  return {
    width: pw + border * 2,
    height: bottom + captionH + border,
    photos,
    caption: { x: border, y: bottom, w: pw, h: captionH },
    border,
  };
}
