/** Photo booth file names. Pure, no DOM. */

const pad = (n: number): string => String(n).padStart(2, '0');

/** Lower case, a to z and 0 to 9 only, other runs become one dash. Empty becomes "doodle". */
export function slug(text: string): string {
  const s = text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return s === '' ? 'doodle' : s;
}

/** For example doodle-mirror-booth-witch-20261031-203015.png, or doodle-mirror-strip-... for a burst. Uses local time. */
export function boothFilename(kind: 'photo' | 'strip', costume: string, when: Date): string {
  const day = `${when.getFullYear()}${pad(when.getMonth() + 1)}${pad(when.getDate())}`;
  const time = `${pad(when.getHours())}${pad(when.getMinutes())}${pad(when.getSeconds())}`;
  return `doodle-mirror-${kind === 'strip' ? 'strip' : 'booth'}-${slug(costume)}-${day}-${time}.png`;
}
