/**
 * Pure checks for assets/lens/lens.json. No file system access here: the caller passes `io`.
 * io.pngSize(file) returns [w, h] or null when the file is missing or not a PNG.
 */

const inside = (x, y, w, h) => x >= 0 && y >= 0 && x <= w && y <= h;

export function checkLens(lens, io) {
  const problems = [];
  const items = lens && typeof lens.items === 'object' && lens.items ? lens.items : {};
  if (Object.keys(items).length === 0) problems.push('lens.json has no items');

  for (const [id, item] of Object.entries(items)) {
    const at = `item "${id}"`;
    const size = io.pngSize(item.file);
    if (!item.file) {
      problems.push(`${at}: no file`);
      continue;
    }
    if (!size) {
      problems.push(`${at}: file "${item.file}" is missing or not a PNG`);
      continue;
    }
    const [w, h] = size;
    if (!Array.isArray(item.size) || item.size[0] !== w || item.size[1] !== h) {
      problems.push(`${at}: size ${JSON.stringify(item.size)} does not match the PNG header ${w}x${h}`);
    }
    if (item.anchor) {
      const [ax, ay] = item.anchor;
      if (!inside(ax, ay, w, h)) problems.push(`${at}: anchor (${ax}, ${ay}) is outside the ${w}x${h} image`);
    }
    if (item.faceOval) {
      const { cx, cy, w: ow, h: oh } = item.faceOval;
      if (!inside(cx - ow / 2, cy - oh / 2, w, h) || !inside(cx + ow / 2, cy + oh / 2, w, h)) {
        problems.push(`${at}: faceOval is outside the ${w}x${h} image`);
      }
    }
    if (!item.anchor && !item.faceOval) problems.push(`${at}: needs an anchor or a faceOval`);
  }

  const skins = lens && lens.skins ? lens.skins : {};
  for (const [skin, ids] of Object.entries(skins)) {
    for (const id of ids) {
      if (!items[id]) problems.push(`skin "${skin}" references undefined item "${id}"`);
    }
  }

  const paints = lens && lens.paints ? lens.paints : {};
  for (const [costume, paint] of Object.entries(paints)) {
    if (!skins[costume]) problems.push(`paints: costume "${costume}" has no skin entry`);
    const file = io.paintFile ? io.paintFile(paint) : null;
    if (io.paintFile && (!file || !io.pngSize(file))) {
      problems.push(`paints: paint "${paint}" for "${costume}" has no PNG file`);
    }
  }
  return problems;
}

/** Reads width and height from a PNG buffer (IHDR chunk), or null. */
export function pngSizeFromBuffer(buf) {
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (!buf || buf.length < 24 || sig.some((b, i) => buf[i] !== b)) return null;
  return [buf.readUInt32BE(16), buf.readUInt32BE(20)];
}
