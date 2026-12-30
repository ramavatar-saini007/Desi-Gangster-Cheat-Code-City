import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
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

let cachedPromise: Promise<Partial<CityGlbLibrary>> | null = null;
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
