export const POSE_IDS = [
  'idle',
  'wave',
  'point',
  'thumbs_up',
  'hands_up',
  'open_arms',
  'facepalm',
  'dab',
] as const;
export const SKIN_IDS = ['default', 'vampire', 'ghost'] as const;
export const EYE_STATES = ['open', 'half', 'closed'] as const;
export const VISEMES = ['A', 'E', 'O', 'M', 'smile', 'laugh'] as const;
export const FACE_MODES = ['full', 'eyes-only', 'mouth-only', 'none'] as const;

export type PoseId = (typeof POSE_IDS)[number];
export type SkinId = (typeof SKIN_IDS)[number];
export type EyeState = (typeof EYE_STATES)[number];
export type Viseme = (typeof VISEMES)[number];
export type FaceMode = (typeof FACE_MODES)[number];

/** Relative to the face centre, in ref-face px. */
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface PatchEntry {
  file: string;
  rect: Rect;
}
export interface PoseEntry {
  file: string;
  head: { x: number; y: number; size: number };
  face: FaceMode;
}
export interface SkinEntry {
  label: string;
  poses: Record<PoseId, PoseEntry>;
  face: {
    refSize: number;
    eyes: Record<EyeState, PatchEntry>;
    mouths: Record<Viseme, PatchEntry>;
  };
}
/** Glow position in background-plate px; r is the glow radius. */
export interface GlowSpot {
  x: number;
  y: number;
  r: number;
}
export interface BackgroundEntry {
  file: string;
  w: number;
  h: number;
  moon?: GlowSpot;
  candles?: GlowSpot[];
}
export interface Manifest {
  version: 1;
  canvas: { w: number; h: number; floorY: number };
  poseIds: PoseId[];
  skins: Record<SkinId, SkinEntry>;
  background: BackgroundEntry;
  notes?: string;
}

export type ValidationResult = { ok: true; manifest: Manifest } | { ok: false; errors: string[] };

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

function checkRect(r: unknown, path: string, errors: string[]): void {
  if (!isObj(r)) {
    errors.push(`${path}.rect is missing`);
    return;
  }
  for (const k of ['x', 'y', 'w', 'h']) {
    if (!isNum(r[k])) errors.push(`${path}.rect.${k} must be a number`);
  }
  if (isNum(r.w) && r.w <= 0) errors.push(`${path}.rect.w must be > 0`);
  if (isNum(r.h) && r.h <= 0) errors.push(`${path}.rect.h must be > 0`);
}

function checkPatch(p: unknown, path: string, errors: string[]): void {
  if (!isObj(p)) {
    errors.push(`${path} is missing`);
    return;
  }
  if (typeof p.file !== 'string' || p.file === '') errors.push(`${path}.file is missing`);
  checkRect(p.rect, path, errors);
}

/** Validates manifest structure. Does not touch the file system. */
export function validateManifest(m: unknown): ValidationResult {
  const errors: string[] = [];
  if (!isObj(m)) return { ok: false, errors: ['manifest must be an object'] };
  if (m.version !== 1) errors.push('manifest.version must be 1');

  const canvas = m.canvas;
  let cw = 0;
  let ch = 0;
  if (!isObj(canvas) || !isNum(canvas.w) || !isNum(canvas.h) || !isNum(canvas.floorY)) {
    errors.push('canvas must have numeric w, h and floorY');
  } else {
    cw = canvas.w;
    ch = canvas.h;
    if (canvas.floorY <= 0 || canvas.floorY > ch) errors.push('canvas.floorY must be inside the canvas height');
  }

  if (!Array.isArray(m.poseIds)) {
    errors.push('poseIds must be an array');
  } else {
    for (const id of POSE_IDS) {
      if (!m.poseIds.includes(id)) errors.push(`poseIds is missing "${id}"`);
    }
  }

  const skins = m.skins;
  if (!isObj(skins)) {
    errors.push('skins is missing');
  } else {
    for (const skinId of SKIN_IDS) {
      const skin = skins[skinId];
      if (!isObj(skin)) {
        errors.push(`skins.${skinId} is missing`);
        continue;
      }
      if (typeof skin.label !== 'string' || skin.label === '') errors.push(`skins.${skinId}.label is missing`);

      const poses = skin.poses;
      if (!isObj(poses)) {
        errors.push(`skins.${skinId}.poses is missing`);
      } else {
        for (const poseId of POSE_IDS) {
          const path = `skins.${skinId}.poses.${poseId}`;
          const pose = poses[poseId];
          if (!isObj(pose)) {
            errors.push(`${path} is missing`);
            continue;
          }
          if (typeof pose.file !== 'string' || pose.file === '') errors.push(`${path}.file is missing`);
          if (!(FACE_MODES as readonly unknown[]).includes(pose.face)) {
            errors.push(`${path}.face must be one of ${FACE_MODES.join(', ')}`);
          }
          const head = pose.head;
          if (!isObj(head) || !isNum(head.x) || !isNum(head.y) || !isNum(head.size)) {
            errors.push(`${path}.head must have numeric x, y and size`);
          } else if (head.size <= 0) {
            errors.push(`${path}.head.size must be > 0`);
          } else if (
            cw > 0 &&
            (head.x - head.size / 2 < 0 ||
              head.x + head.size / 2 > cw ||
              head.y - head.size / 2 < 0 ||
              head.y + head.size / 2 > ch)
          ) {
            errors.push(`${path}.head anchor is outside the ${cw}x${ch} image`);
          }
        }
      }

      const face = skin.face;
      if (!isObj(face)) {
        errors.push(`skins.${skinId}.face is missing`);
        continue;
      }
      if (!isNum(face.refSize) || face.refSize <= 0) errors.push(`skins.${skinId}.face.refSize must be > 0`);
      const eyes = isObj(face.eyes) ? face.eyes : {};
      for (const state of EYE_STATES) checkPatch(eyes[state], `skins.${skinId}.face.eyes.${state}`, errors);
      const mouths = isObj(face.mouths) ? face.mouths : {};
      for (const v of VISEMES) checkPatch(mouths[v], `skins.${skinId}.face.mouths.${v}`, errors);
    }
  }

  const bg = m.background;
  if (!isObj(bg) || typeof bg.file !== 'string' || !isNum(bg.w) || !isNum(bg.h)) {
    errors.push('background must have file, w and h');
  } else {
    const checkSpot = (v: unknown, path: string): void => {
      if (!isObj(v) || !isNum(v.x) || !isNum(v.y) || !isNum(v.r) || v.r <= 0) {
        errors.push(`${path} must have numeric x, y and r > 0`);
      }
    };
    if (bg.moon !== undefined) checkSpot(bg.moon, 'background.moon');
    if (bg.candles !== undefined) {
      if (!Array.isArray(bg.candles)) errors.push('background.candles must be an array');
      else bg.candles.forEach((c, i) => checkSpot(c, `background.candles[${i}]`));
    }
  }

  if (errors.length > 0) return { ok: false, errors };
  return { ok: true, manifest: m as unknown as Manifest };
}

/** Fetches and validates the manifest. Throws with every error listed. */
export async function loadManifest(url: string): Promise<Manifest> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Could not load ${url}: HTTP ${res.status}`);
  const result = validateManifest(await res.json());
  if (!result.ok) {
    throw new Error(`Invalid manifest ${url}:\n- ${result.errors.join('\n- ')}`);
  }
  return result.manifest;
}

/** Every file referenced by the manifest, relative to assets/. */
export function manifestFiles(m: Manifest): string[] {
  const files = [m.background.file];
  for (const skin of Object.values(m.skins)) {
    for (const p of Object.values(skin.poses)) files.push(p.file);
    for (const e of Object.values(skin.face.eyes)) files.push(e.file);
    for (const o of Object.values(skin.face.mouths)) files.push(o.file);
  }
  return files;
}
