import type { SkinId } from '../assets/manifest';

export type Vec2 = readonly [number, number];

export interface RigArm {
  file: string;
  /** Top-left of the arm texture on the rig canvas in the rest pose. */
  origin: Vec2;
  size: Vec2;
  /** Joint positions in arm texture pixels. */
  shoulder: Vec2;
  elbow: Vec2;
  wrist: Vec2;
  handTip: Vec2;
  sleeve: { file: string; origin: Vec2 };
}

export interface RigSkin {
  body: string;
  arms: { L: RigArm; R: RigArm };
}

export interface RigManifest {
  version: number;
  canvas: { w: number; h: number };
  drawOrder: string[];
  skins: Record<SkinId, RigSkin>;
}

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isVec = (v: unknown): v is Vec2 => Array.isArray(v) && v.length === 2 && isNum(v[0]) && isNum(v[1]);

/** Returns a list of problems, empty when rig.json is usable. */
export function validateRigManifest(m: unknown, skinIds: readonly SkinId[]): string[] {
  const errors: string[] = [];
  const o = m as Record<string, any> | null; // eslint-disable-line @typescript-eslint/no-explicit-any
  if (typeof o !== 'object' || o === null) return ['rig.json must be an object'];
  if (!isNum(o.canvas?.w) || !isNum(o.canvas?.h)) errors.push('canvas must have numeric w and h');
  for (const id of skinIds) {
    const skin = o.skins?.[id];
    if (!skin || typeof skin.body !== 'string') {
      errors.push(`skins.${id}.body is missing`);
      continue;
    }
    for (const side of ['L', 'R']) {
      const a = skin.arms?.[side];
      const path = `skins.${id}.arms.${side}`;
      if (!a || typeof a.file !== 'string') {
        errors.push(`${path}.file is missing`);
        continue;
      }
      for (const k of ['origin', 'size', 'shoulder', 'elbow', 'wrist', 'handTip']) {
        if (!isVec(a[k])) errors.push(`${path}.${k} must be [x, y]`);
      }
      if (typeof a.sleeve?.file !== 'string' || !isVec(a.sleeve?.origin)) errors.push(`${path}.sleeve needs file and origin`);
    }
  }
  return errors;
}

export async function loadRigManifest(url: string, skinIds: readonly SkinId[]): Promise<RigManifest> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Could not load ${url}: HTTP ${res.status}`);
  const json: unknown = await res.json();
  const errors = validateRigManifest(json, skinIds);
  if (errors.length > 0) throw new Error(`Invalid rig manifest ${url}:\n- ${errors.join('\n- ')}`);
  return json as RigManifest;
}
