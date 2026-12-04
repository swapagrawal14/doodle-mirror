import {
  EYE_STATES,
  POSE_IDS,
  VISEMES,
  type EyeState,
  type Manifest,
  type PoseId,
  type SkinId,
  type Viseme,
} from '../assets/manifest';

export interface SkinAssets {
  id: SkinId;
  poses: Record<PoseId, ImageBitmap>;
  eyes: Record<EyeState, ImageBitmap>;
  mouths: Record<Viseme, ImageBitmap>;
}

const ASSET_ROOT = `${import.meta.env.BASE_URL}assets/`;

async function decode(file: string): Promise<ImageBitmap> {
  const res = await fetch(ASSET_ROOT + file);
  if (!res.ok) throw new Error(`Could not load ${ASSET_ROOT + file}: HTTP ${res.status}`);
  return createImageBitmap(await res.blob());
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
