import {
  EYE_STATES,
  SKIN_IDS,
  POSE_IDS,
  VISEMES,
  type EyeState,
  type Manifest,
  type PoseId,
  type SkinId,
  type Viseme,
} from '../assets/manifest';
import { loadRigManifest, type RigManifest } from '../rig/manifest';
import type { ArmSide } from '../rig/solver';

export interface SkinAssets {
  id: SkinId;
  poses: Record<PoseId, ImageBitmap>;
  eyes: Record<EyeState, ImageBitmap>;
  mouths: Record<Viseme, ImageBitmap>;
}

/** The face patches of a skin, all that rig mode needs from the legacy art. */
export type FaceAssets = Pick<SkinAssets, 'id' | 'eyes' | 'mouths'>;

/** Decoded cut-out layers of one skin for rig mode. */
export interface RigSkinAssets {
  body: ImageBitmap;
  arms: Record<ArmSide, { arm: ImageBitmap; sleeve: ImageBitmap }>;
}

export const ASSET_ROOT = `${import.meta.env.BASE_URL}assets/`;
export const RIG_URL = `${ASSET_ROOT}rig/rig.json`;

async function decode(file: string, options?: ImageBitmapOptions): Promise<ImageBitmap> {
  const res = await fetch(ASSET_ROOT + file);
  if (!res.ok) throw new Error(`Could not load ${ASSET_ROOT + file}: HTTP ${res.status}`);
  return createImageBitmap(await res.blob(), options);
}

/** Decodes skins and the background to ImageBitmaps, only through the manifest. */
export class AssetStore {
  private readonly skins = new Map<SkinId, Promise<SkinAssets>>();

  constructor(private readonly manifest: Manifest) {}

  loadSkin(id: SkinId): Promise<SkinAssets> {
    let p = this.skins.get(id);
    if (!p) {
      p = this.decodeSkin(id);
      // A failed load must not be cached, so a retry can succeed.
      p.catch(() => this.skins.delete(id));
      this.skins.set(id, p);
    }
    return p;
  }

  private readonly faces = new Map<SkinId, Promise<FaceAssets>>();

  /** Eye and mouth patches only, without decoding the eight legacy poses. Used by rig mode. */
  loadFace(id: SkinId): Promise<FaceAssets> {
    const full = this.skins.get(id);
    if (full) return full;
    let p = this.faces.get(id);
    if (!p) {
      p = this.decodeFace(id);
      p.catch(() => this.faces.delete(id));
      this.faces.set(id, p);
    }
    return p;
  }

  private async decodeFace(id: SkinId): Promise<FaceAssets> {
    const skin = this.manifest.skins[id];
    const eyes = {} as Record<EyeState, ImageBitmap>;
    const mouths = {} as Record<Viseme, ImageBitmap>;
    await Promise.all([
      ...EYE_STATES.map(async (e) => void (eyes[e] = await decode(skin.face.eyes[e].file))),
      ...VISEMES.map(async (v) => void (mouths[v] = await decode(skin.face.mouths[v].file))),
    ]);
    return { id, eyes, mouths };
  }

  private rigManifest: Promise<RigManifest> | null = null;
  private readonly rigSkins = new Map<SkinId, Promise<RigSkinAssets>>();

  /** rig.json, fetched once. */
  loadRigManifest(): Promise<RigManifest> {
    this.rigManifest ??= loadRigManifest(RIG_URL, SKIN_IDS);
    this.rigManifest.catch(() => (this.rigManifest = null));
    return this.rigManifest;
  }

  loadRigSkin(id: SkinId): Promise<RigSkinAssets> {
    let p = this.rigSkins.get(id);
    if (!p) {
      p = this.decodeRigSkin(id);
      p.catch(() => this.rigSkins.delete(id));
      this.rigSkins.set(id, p);
    }
    return p;
  }

  private async decodeRigSkin(id: SkinId): Promise<RigSkinAssets> {
    const rig = (await this.loadRigManifest()).skins[id];
    // Premultiplied so the WebGL arm layers blend without dark fringes.
    const pm: ImageBitmapOptions = { premultiplyAlpha: 'premultiply' };
    const [body, armL, sleeveL, armR, sleeveR] = await Promise.all([
      decode(rig.body),
      decode(rig.arms.L.file, pm),
      decode(rig.arms.L.sleeve.file, pm),
      decode(rig.arms.R.file, pm),
      decode(rig.arms.R.sleeve.file, pm),
    ]);
    return { body, arms: { L: { arm: armL, sleeve: sleeveL }, R: { arm: armR, sleeve: sleeveR } } };
  }

  loadBackground(): Promise<ImageBitmap> {
    return decode(this.manifest.background.file);
  }

  private async decodeSkin(id: SkinId): Promise<SkinAssets> {
    const skin = this.manifest.skins[id];
    const poses = {} as Record<PoseId, ImageBitmap>;
    const eyes = {} as Record<EyeState, ImageBitmap>;
    const mouths = {} as Record<Viseme, ImageBitmap>;
    await Promise.all([
      ...POSE_IDS.map(async (p) => void (poses[p] = await decode(skin.poses[p].file))),
      ...EYE_STATES.map(async (e) => void (eyes[e] = await decode(skin.face.eyes[e].file))),
      ...VISEMES.map(async (v) => void (mouths[v] = await decode(skin.face.mouths[v].file))),
    ]);
    return { id, poses, eyes, mouths };
  }
}
