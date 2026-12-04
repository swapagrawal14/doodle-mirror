import type { SkinId } from '../assets/manifest';

/** One costume piece from assets/lens/lens.json. Coordinates are in the image's own pixels. */
export interface LensItem {
  id: string;
  file: string;
  width: number;
  height: number;
  /** Image point that is pinned to the face landmark. Hood: the face oval centre. */
  anchor: [number, number];
  /** Ghost hood only: the face oval inside the art. */
  faceOval?: { cx: number; cy: number; w: number; h: number };
}

export interface LensManifest {
  items: Record<string, LensItem>;
  skins: Record<string, string[]>;
}

const SKIN_KEYS: readonly SkinId[] = ['default', 'vampire', 'ghost'];

function isNum(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

/** Validates the parsed lens.json. Throws an Error naming the first problem. */
export function parseLensManifest(raw: unknown): LensManifest {
  if (typeof raw !== 'object' || raw === null) throw new Error('lens.json must be an object');
  const r = raw as { items?: unknown; skins?: unknown };
  if (typeof r.items !== 'object' || r.items === null) throw new Error('lens.json: items is missing');
  if (typeof r.skins !== 'object' || r.skins === null) throw new Error('lens.json: skins is missing');
  const items: Record<string, LensItem> = {};
  for (const [id, v] of Object.entries(r.items as Record<string, unknown>)) {
    const it = v as {
      file?: unknown;
      size?: unknown;
      anchor?: unknown;
      faceOval?: { cx?: unknown; cy?: unknown; w?: unknown; h?: unknown };
    };
    if (typeof it.file !== 'string' || it.file === '') throw new Error(`lens.json: ${id} has no file`);
    if (it.file.startsWith('/') || it.file.includes('..')) throw new Error(`lens.json: ${id} file must be a relative path`);
    const size = it.size;
    if (!Array.isArray(size) || size.length !== 2 || !isNum(size[0]) || !isNum(size[1]) || size[0] <= 0 || size[1] <= 0) {
      throw new Error(`lens.json: ${id} needs size [w, h]`);
    }
    const item: LensItem = { id, file: it.file, width: size[0], height: size[1], anchor: [0, 0] };
    const o = it.faceOval;
    if (o !== undefined) {
      if (!isNum(o.cx) || !isNum(o.cy) || !isNum(o.w) || !isNum(o.h) || o.w <= 0 || o.h <= 0) {
        throw new Error(`lens.json: ${id} has an invalid faceOval`);
      }
      item.faceOval = { cx: o.cx, cy: o.cy, w: o.w, h: o.h };
      item.anchor = [o.cx, o.cy];
    } else {
      const a = it.anchor;
      if (!Array.isArray(a) || a.length !== 2 || !isNum(a[0]) || !isNum(a[1])) throw new Error(`lens.json: ${id} needs an anchor [x, y]`);
      item.anchor = [a[0], a[1]];
    }
    items[id] = item;
  }
  const skins: Record<string, string[]> = {};
  for (const [skin, list] of Object.entries(r.skins as Record<string, unknown>)) {
    if (!Array.isArray(list)) throw new Error(`lens.json: skin ${skin} must be a list`);
    for (const id of list) {
      if (typeof id !== 'string' || !(id in items)) throw new Error(`lens.json: skin ${skin} lists unknown item ${String(id)}`);
    }
    skins[skin] = list as string[];
  }
  for (const k of SKIN_KEYS) if (!(k in skins)) throw new Error(`lens.json: skin ${k} is missing`);
  if (items.ghost_hood && !items.ghost_hood.faceOval) throw new Error('lens.json: ghost_hood needs a faceOval');
  return { items, skins };
}

/** Items for a skin, in the order lens.json lists them. */
export function itemsForSkin(m: LensManifest, skin: SkinId): LensItem[] {
  return (m.skins[skin] ?? []).map((id) => m.items[id]);
}
