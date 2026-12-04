import type { SkinId } from '../assets/manifest';
import { isPaintId, type PaintId } from './paint';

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
  /** Drawn width as a multiple of the face width. Hats, clips and the forehead bandage use it; unset uses the CONFIG default. */
  widthPerFace?: number;
}

export interface LensManifest {
  items: Record<string, LensItem>;
  skins: Record<string, string[]>;
  /** Costume id to the face paint it selects (costumes without an entry leave the paint alone). */
  paints: Record<string, PaintId>;
}

/** Costumes that exist only in Doodle Lens. The puppet has no art for them and shows the default skin. */
export const EXTRA_COSTUMES = [
  { id: 'witch', label: 'Witch' },
  { id: 'pumpkin', label: 'Pumpkin' },
  { id: 'skeleton', label: 'Skeleton' },
  { id: 'mummy', label: 'Mummy' },
  { id: 'devil', label: 'Devil' },
] as const;
export type ExtraCostumeId = (typeof EXTRA_COSTUMES)[number]['id'];
/** Everything the outfit bar can select. */
export type CostumeId = SkinId | ExtraCostumeId;

export function isExtraCostume(id: string): id is ExtraCostumeId {
  return EXTRA_COSTUMES.some((c) => c.id === id);
}

/** The puppet skin to show for a costume: itself, or the default skin for lens only costumes. */
export function puppetSkinFor(id: CostumeId): SkinId {
  return isExtraCostume(id) ? 'default' : id;
}

/** Face paint a costume auto-selects, or null. */
export function costumePaint(m: LensManifest, id: string): PaintId | null {
  return m.paints[id] ?? null;
}

/** Item ids used by the default, vampire and ghost skins: the only ones loaded while the extra costumes are off. */
export function coreItemIds(m: LensManifest): string[] {
  const ids = new Set<string>();
  for (const k of SKIN_KEYS) for (const id of m.skins[k]) ids.add(id);
  return [...ids];
}

/** Item ids used by the extra costumes. */
export function extraItemIds(m: LensManifest): string[] {
  const ids = new Set<string>();
  for (const c of EXTRA_COSTUMES) for (const id of m.skins[c.id] ?? []) ids.add(id);
  return [...ids];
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
      widthPerFace?: unknown;
    };
    if (typeof it.file !== 'string' || it.file === '') throw new Error(`lens.json: ${id} has no file`);
    if (it.file.startsWith('/') || it.file.includes('..')) throw new Error(`lens.json: ${id} file must be a relative path`);
    const size = it.size;
    if (!Array.isArray(size) || size.length !== 2 || !isNum(size[0]) || !isNum(size[1]) || size[0] <= 0 || size[1] <= 0) {
      throw new Error(`lens.json: ${id} needs size [w, h]`);
    }
    const item: LensItem = { id, file: it.file, width: size[0], height: size[1], anchor: [0, 0] };
    if (it.widthPerFace !== undefined) {
      if (!isNum(it.widthPerFace) || it.widthPerFace <= 0) throw new Error(`lens.json: ${id} has an invalid widthPerFace`);
      item.widthPerFace = it.widthPerFace;
    }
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
      if (a[0] < 0 || a[0] > size[0] || a[1] < 0 || a[1] > size[1]) throw new Error(`lens.json: ${id} anchor is outside the image`);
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
  const paints: Record<string, PaintId> = {};
  const rp = (r as { paints?: unknown }).paints;
  if (rp !== undefined) {
    if (typeof rp !== 'object' || rp === null) throw new Error('lens.json: paints must be an object');
    for (const [costume, paint] of Object.entries(rp as Record<string, unknown>)) {
      if (!(costume in skins)) throw new Error(`lens.json: paints names unknown costume ${costume}`);
      if (!isPaintId(paint)) throw new Error(`lens.json: costume ${costume} uses unknown paint ${String(paint)}`);
      paints[costume] = paint;
    }
  }
  for (const k of SKIN_KEYS) if (!(k in skins)) throw new Error(`lens.json: skin ${k} is missing`);
  if (items.ghost_hood && !items.ghost_hood.faceOval) throw new Error('lens.json: ghost_hood needs a faceOval');
  return { items, skins, paints };
}

/** Items for a skin, in the order lens.json lists them. */
export function itemsForSkin(m: LensManifest, skin: string): LensItem[] {
  return (m.skins[skin] ?? []).map((id) => m.items[id]);
}
