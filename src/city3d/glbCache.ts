import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js';

export type CityGlbKey = 'shop' | 'apartment' | 'office' | 'sedan' | 'auto' | 'walker';

export interface CityGlbEntry {
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
  size: THREE.Vector3;
  center: THREE.Vector3;
  minY: number;
}

export type CityGlbLibrary = Record<CityGlbKey, CityGlbEntry>;

const MODEL_URLS: Record<CityGlbKey, string> = {
  shop: '/models/building_shop.glb',
  apartment: '/models/building_apartment.glb',
  office: '/models/building_office.glb',
  sedan: '/models/sedan_car.glb',
  auto: '/models/auto_rickshaw.glb',
  walker: '/models/character-large.glb',
};

export type PlayerFbxClipKey =
  | 'idle'
  | 'walk'
  | 'run'
  | 'running'
  | 'aimIdle'
  | 'fireRifle'
  | 'reload'
  | 'jump'
  | 'death'
  | 'strafeLeft'
  | 'strafeRight'
  | 'crouch'
  | 'crouchEnter'
  | 'hitReaction'
  | 'jabCross'
  | 'enterCar'
  | 'exitCar'
  | 'rightTurn';

export interface MixamoCharacterBundle {
  scene: THREE.Group;
  clips: Partial<Record<PlayerFbxClipKey, THREE.AnimationClip>>;
  size: THREE.Vector3;
  center: THREE.Vector3;
  minY: number;
}

const FBX_BASE_URL = '/models/Crouching.fbx';

const FBX_ANIM_URLS: {
  key: Exclude<PlayerFbxClipKey, 'idle' | 'walk' | 'crouch' | 'crouchEnter'>;
  url: string;
}[] = [
  { key: 'enterCar', url: '/models/Entering%20Car.fbx' },
  { key: 'exitCar', url: '/models/Exiting%20Car.fbx' },
  { key: 'strafeLeft', url: '/models/Left%20Strafe.fbx' },
  { key: 'strafeRight', url: '/models/Strafe%20Right.fbx' },
  { key: 'death', url: '/models/X%20Bot@Death.fbx' },
  { key: 'fireRifle', url: '/models/X%20Bot@Firing%20Rifle.fbx' },
  { key: 'hitReaction', url: '/models/X%20Bot@Hit%20Reaction.fbx' },
  { key: 'jabCross', url: '/models/X%20Bot@Jab%20Cross.fbx' },
  { key: 'jump', url: '/models/X%20Bot@Jump.fbx' },
  { key: 'reload', url: '/models/X%20Bot@Reloading.fbx' },
  { key: 'aimIdle', url: '/models/X%20Bot@Rifle%20Aiming%20Idle.fbx' },
  { key: 'rightTurn', url: '/models/X%20Bot@Right%20Turn%20W_%20Briefcase.fbx' },
  { key: 'run', url: '/models/X%20Bot@Run.fbx' },
  { key: 'running', url: '/models/X%20Bot@Running.fbx' },
];

const FBX_START_WALKING_URL = '/models/X%20Bot@Start%20Walking.fbx';

let cachedPromise: Promise<Partial<CityGlbLibrary>> | null = null;
let cachedMixamoPromise: Promise<MixamoCharacterBundle | null> | null = null;
const loadedEntries: Partial<CityGlbLibrary> = {};

function measureRoot(root: THREE.Object3D): {
  size: THREE.Vector3;
  center: THREE.Vector3;
  minY: number;
} {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const size = new THREE.Vector3(1, 1, 1);
  const center = new THREE.Vector3(0, 0, 0);
  if (!box.isEmpty()) {
    box.getSize(size);
    box.getCenter(center);
  }
  return {
    size,
    center,
    minY: box.isEmpty() ? 0 : box.min.y,
  };
}

function pickValidFbxClip(obj: THREE.Object3D): THREE.AnimationClip | null {
  const anims = (obj as { animations?: THREE.AnimationClip[] }).animations ?? [];
  return anims.find((c) => c.tracks.length > 0 && c.duration > 0.05) ?? null;
}

/**
 * Disposes geometry & materials of animation-only FBX loads that happen to
 * include a duplicate skinned X Bot mesh, keeping RAM/VRAM lean on mobile.
 */
function disposeFbxObjectResources(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.geometry?.dispose();
      if (Array.isArray(mesh.material)) {
        for (const m of mesh.material) m.dispose();
      } else if (mesh.material) {
        mesh.material.dispose();
      }
    }
  });
}

/**
 * Strips horizontal X/Z root motion from Mixamo Hips position track so the
 * character stays locked onto the physics capsule while preserving vertical Y
 * bounce, crouch height drop, jump lift, and death collapse.
 */
function normalizeMixamoClip(
  source: THREE.AnimationClip,
  name: string,
  opts?: { stripY?: boolean }
): THREE.AnimationClip {
  const clip = source.clone();
  clip.name = name;
  for (let i = 0; i < clip.tracks.length; i++) {
    const track = clip.tracks[i];
    if (/Hips\.position$/i.test(track.name) && track instanceof THREE.VectorKeyframeTrack) {
      const vals = track.values;
      if (vals.length >= 3) {
        const baseY = vals[1];
        for (let k = 0; k < vals.length; k += 3) {
          vals[k] = 0;
          if (opts?.stripY) vals[k + 1] = baseY;
          vals[k + 2] = 0;
        }
      }
    }
  }
  clip.optimize();
  return clip;
}

function sliceSubclipNormalized(
  source: THREE.AnimationClip,
  name: string,
  startSec: number,
  endSec: number,
  fps = 30
): THREE.AnimationClip {
  const clampedStart = Math.max(0, startSec);
  const clampedEnd = Math.min(source.duration, Math.max(clampedStart + 0.1, endSec));
  const startFrame = Math.floor(clampedStart * fps);
  const endFrame = Math.ceil(clampedEnd * fps);
  const sub = THREE.AnimationUtils.subclip(source, name, startFrame, endFrame, fps);
  return normalizeMixamoClip(sub, name);
}

/**
 * Loads the Mixamo X Bot character (from Crouching.fbx) and all 16 FBX
 * animation files in parallel, returning normalized in-place AnimationClips
 * ready for a single AnimationMixer state machine.
 */
export function loadMixamoCharacterLibrary(): Promise<MixamoCharacterBundle | null> {
  if (cachedMixamoPromise) return cachedMixamoPromise;

  const loader = new FBXLoader();
  const loadFbx = (url: string): Promise<THREE.Group> =>
    new Promise((resolve, reject) => {
      loader.load(url, resolve, undefined, reject);
    });

  cachedMixamoPromise = (async () => {
    try {
      const baseSettled = await Promise.allSettled([
        loadFbx(FBX_BASE_URL),
        loadFbx(FBX_START_WALKING_URL),
        ...FBX_ANIM_URLS.map((item) => loadFbx(item.url)),
      ]);

      const baseRes = baseSettled[0];
      if (baseRes.status !== 'fulfilled') {
        console.warn('[City3D] Base Mixamo character Crouching.fbx failed to load.');
        return null;
      }

      const baseScene = baseRes.value;
      const { size, center, minY } = measureRoot(baseScene);
      const clips: Partial<Record<PlayerFbxClipKey, THREE.AnimationClip>> = {};

      // Base file provides both full crouch transition and crouched hold loop
      const crouchRaw = pickValidFbxClip(baseScene);
      if (crouchRaw) {
        clips.crouchEnter = sliceSubclipNormalized(crouchRaw, 'crouchEnter', 0.75, crouchRaw.duration);
        clips.crouch = sliceSubclipNormalized(crouchRaw, 'crouch', 2.3, crouchRaw.duration);
      }

      // Start Walking.fbx provides relaxed standing idle + looping walk cycle
      const startWalkRes = baseSettled[1];
      if (startWalkRes.status === 'fulfilled') {
        const swScene = startWalkRes.value;
        const swRaw = pickValidFbxClip(swScene);
        if (swRaw) {
          clips.idle = sliceSubclipNormalized(swRaw, 'idle', 0.0, 0.45);
          clips.walk = sliceSubclipNormalized(swRaw, 'walk', 1.15, swRaw.duration);
        }
        disposeFbxObjectResources(swScene);
      }

      // Remaining 14 FBX animation files
      for (let i = 0; i < FBX_ANIM_URLS.length; i++) {
        const item = FBX_ANIM_URLS[i];
        const res = baseSettled[i + 2];
        if (res.status !== 'fulfilled') continue;
        const animScene = res.value;
        const raw = pickValidFbxClip(animScene);
        if (raw) {
          clips[item.key] = normalizeMixamoClip(raw, item.key);
        }
        disposeFbxObjectResources(animScene);
      }

      // Ensure idle always has a fallback if Start Walking failed
      if (!clips.idle && clips.aimIdle) {
        clips.idle = clips.aimIdle.clone();
        clips.idle.name = 'idle';
      }

      return { scene: baseScene, clips, size, center, minY };
    } catch (err) {
      console.warn('[City3D] Failed to load Mixamo FBX bundle:', err);
      return null;
    }
  })();

  return cachedMixamoPromise;
}

/**
 * Loads all 6 local GLB models from public/models/ once and caches them for
 * reuse across the main 3D open-world city without repeated network/decode cost.
 */
export function loadCityGlbLibrary(): Promise<Partial<CityGlbLibrary>> {
  if (cachedPromise) return cachedPromise;

  const loader = new GLTFLoader();
  const keys = Object.keys(MODEL_URLS) as CityGlbKey[];

  cachedPromise = Promise.allSettled(
    keys.map(
      (key) =>
        new Promise<{ key: CityGlbKey; entry: CityGlbEntry }>((resolve, reject) => {
          loader.load(
            MODEL_URLS[key],
            (gltf) => {
              const { size, center, minY } = measureRoot(gltf.scene);
              const entry: CityGlbEntry = {
                scene: gltf.scene,
                animations: gltf.animations ?? [],
                size,
                center,
                minY,
              };
              loadedEntries[key] = entry;
              resolve({ key, entry });
            },
            undefined,
            (err) => reject(err)
          );
        })
    )
  ).then((results) => {
    const out: Partial<CityGlbLibrary> = {};
    for (const r of results) {
      if (r.status === 'fulfilled') {
        out[r.value.key] = r.value.entry;
      }
    }
    return out;
  });

  return cachedPromise;
}

export function getCachedGlbEntry(key: CityGlbKey): CityGlbEntry | undefined {
  return loadedEntries[key];
}

/**
 * Clones a cached GLB hierarchy safely (supports both rigid and skinned rigs).
 */
export function cloneGlbScene(entry: CityGlbEntry, isSkinned = false): THREE.Object3D {
  if (isSkinned) {
    return cloneSkeleton(entry.scene);
  }
  return entry.scene.clone(true);
}

/**
 * Clones the cached Mixamo X Bot skinned hierarchy safely for a fresh player rig.
 */
export function cloneMixamoScene(bundle: MixamoCharacterBundle): THREE.Object3D {
  return cloneSkeleton(bundle.scene);
}
