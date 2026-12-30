import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import {
  createAsphaltPbrSet,
  createGroundDustPbrSet,
  createNaturalSkyTexture,
  createSidewalkPbrSet,
  createWeatheredWallTexture,
} from './realisticTextures';

export type StreetShadowQuality = 'auto' | 'high' | 'light';

export interface StreetDemoStatus {
  loading: boolean;
  loadedCount: number;
  totalCount: number;
  activeShadowMode: 'high' | 'light';
  isWeakDevice: boolean;
  qualityPref: StreetShadowQuality;
  error: string | null;
}

const MODEL_PATHS = {
  car: '/models/sedan_car.glb',
  auto: '/models/auto_rickshaw.glb',
  walker: '/models/character_walk.glb',
  shop: '/models/building_shop.glb',
  apartment: '/models/building_apartment.glb',
  office: '/models/building_office.glb',
} as const;

function detectSoftwareGl(gl: WebGLRenderingContext | WebGL2RenderingContext): boolean {
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    if (!ext) return false;
    const renderer = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '');
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(renderer);
  } catch {
    return false;
  }
}

function detectWeakPhone(isSoftwareGl: boolean): boolean {
  if (isSoftwareGl) return true;
  const nav = navigator as Navigator & { deviceMemory?: number };
  if (typeof nav.deviceMemory === 'number' && nav.deviceMemory <= 4) return true;
  if (typeof nav.hardwareConcurrency === 'number' && nav.hardwareConcurrency <= 4) return true;
  return false;
}

export class RealisticStreetEngine {
  private container: HTMLElement;
  private onStatus: (status: StreetDemoStatus) => void;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private sunLight: THREE.DirectionalLight;
  private pmremTarget: THREE.WebGLRenderTarget;

  private mixer: THREE.AnimationMixer | null = null;
  private walkerRoot: THREE.Object3D | null = null;
  private walkerZ = -10;
  private walkerDir = 1;

  private isSoftwareGl = false;
  private isWeakDevice = false;
  private qualityPref: StreetShadowQuality = 'auto';
  private activeShadowMode: 'high' | 'light' = 'high';

  private loadedCount = 0;
  private readonly totalCount = 6;
  private rafId: number | null = null;
  private timerId: number | null = null;
  private lastTime = 0;
  private running = false;
  private disposed = false;
  private cleanupResize: (() => void) | null = null;
  private error: string | null = null;

  private disposableTextures: THREE.Texture[] = [];

  constructor(container: HTMLElement, onStatus: (status: StreetDemoStatus) => void) {
    this.container = container;
    this.onStatus = onStatus;

    // Probe software WebGL renderer before creating main renderer
    const probeCanvas = document.createElement('canvas');
    const probeGl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    this.isSoftwareGl = probeGl ? detectSoftwareGl(probeGl) : true;
    probeGl?.getExtension('WEBGL_lose_context')?.loseContext();
    this.isWeakDevice = detectWeakPhone(this.isSoftwareGl);

    this.activeShadowMode = this.isWeakDevice ? 'light' : 'high';

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isWeakDevice,
      powerPreference: this.isWeakDevice ? 'low-power' : 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.98; // restrained natural exposure
    this.renderer.setPixelRatio(
      this.isWeakDevice ? 1 : Math.min(window.devicePixelRatio || 1, 2)
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type =
      this.activeShadowMode === 'high' ? THREE.PCFSoftShadowMap : THREE.BasicShadowMap;

    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    this.renderer.setSize(w, h);
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    const hazeColor = new THREE.Color('#c2bbb0');
    this.scene.background = hazeColor;
    // Light warm-dust atmospheric haze
    this.scene.fog = new THREE.FogExp2(hazeColor.getHex(), 0.011);

    // Studio IBL environment for realistic metal/glass reflections
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.pmremTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.pmremTarget.texture;
    pmrem.dispose();

    // Camera framed down the realistic street block
    this.camera = new THREE.PerspectiveCamera(46, w / h, 0.2, 260);
    this.camera.position.set(10.5, 4.4, 15.5);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.07;
    this.controls.target.set(-1.5, 1.9, -4.5);
    this.controls.maxPolarAngle = Math.PI * 0.485;
    this.controls.minDistance = 4.5;
    this.controls.maxDistance = 42;
    this.controls.update();

    // Natural Hemisphere sky/ground bounce + low warm afternoon sun
    const hemi = new THREE.HemisphereLight('#a7b6c4', '#7a6c5a', 0.85);
    this.scene.add(hemi);

    this.sunLight = new THREE.DirectionalLight('#f2dec2', 2.05);
    this.sunLight.position.set(24, 28, 16);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 95;
    const d = 28;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.03;
    this.applyShadowQuality('auto');
    this.scene.add(this.sunLight);

    this.buildSkyAndStreetEnvironment();
    this.emitStatus();
    void this.loadAllLocalGlbs();

    const onResize = () => {
      if (this.disposed) return;
      const rw = Math.max(1, container.clientWidth);
      const rh = Math.max(1, container.clientHeight);
      this.camera.aspect = rw / rh;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(rw, rh);
    };
    window.addEventListener('resize', onResize);
    this.cleanupResize = () => window.removeEventListener('resize', onResize);

    this.startLoop();
  }

  public applyShadowQuality(pref: StreetShadowQuality): void {
    this.qualityPref = pref;
    const nextMode: 'high' | 'light' =
      pref === 'auto' ? (this.isWeakDevice ? 'light' : 'high') : pref;
    this.activeShadowMode = nextMode;

    if (this.isSoftwareGl) {
      this.renderer.shadowMap.enabled = false;
      this.sunLight.castShadow = false;
    } else {
      this.renderer.shadowMap.enabled = true;
      this.sunLight.castShadow = true;
      const mapSize = nextMode === 'high' ? 2048 : 512;
      this.sunLight.shadow.mapSize.set(mapSize, mapSize);
      this.sunLight.shadow.radius = nextMode === 'high' ? 3 : 1;
      if (this.sunLight.shadow.map) {
        this.sunLight.shadow.map.dispose();
        this.sunLight.shadow.map = null;
      }
      this.renderer.shadowMap.type =
        nextMode === 'high' ? THREE.PCFSoftShadowMap : THREE.BasicShadowMap;
      this.renderer.setPixelRatio(
        nextMode === 'high' ? Math.min(window.devicePixelRatio || 1, 2) : 1
      );
      this.renderer.shadowMap.needsUpdate = true;
    }
    this.emitStatus();
  }

  private buildSkyAndStreetEnvironment(): void {
    // Sky dome fading softly into dust horizon
    const skyTex = createNaturalSkyTexture();
    this.disposableTextures.push(skyTex);
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(180, 24, 16),
      new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false })
    );
    this.scene.add(sky);

    // Wide dusty ground extending cleanly to horizon fog (no floating box in void)
    const dustSet = createGroundDustPbrSet();
    this.disposableTextures.push(dustSet.map, dustSet.roughnessMap, dustSet.bumpMap);
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(240, 240),
      new THREE.MeshStandardMaterial({
        map: dustSet.map,
        roughnessMap: dustSet.roughnessMap,
        bumpMap: dustSet.bumpMap,
        bumpScale: 0.08,
        roughness: 0.96,
        metalness: 0.02,
      })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.04;
    ground.receiveShadow = true;
    this.scene.add(ground);

    // Single weathered asphalt street strip (8.6m wide, 110m long)
    const roadSet = createAsphaltPbrSet();
    this.disposableTextures.push(roadSet.map, roadSet.roughnessMap, roadSet.bumpMap);
    const road = new THREE.Mesh(
      new THREE.PlaneGeometry(8.6, 110),
      new THREE.MeshStandardMaterial({
        map: roadSet.map,
        roughnessMap: roadSet.roughnessMap,
        bumpMap: roadSet.bumpMap,
        bumpScale: 0.045,
        roughness: 0.9,
        metalness: 0.04,
      })
    );
    road.rotation.x = -Math.PI / 2;
    road.position.y = 0;
    road.receiveShadow = true;
    this.scene.add(road);

    // Both sidewalks with raised dusty curbs
    const swSet = createSidewalkPbrSet();
    this.disposableTextures.push(swSet.map, swSet.roughnessMap, swSet.bumpMap);
    const swMat = new THREE.MeshStandardMaterial({
      map: swSet.map,
      roughnessMap: swSet.roughnessMap,
      bumpMap: swSet.bumpMap,
      bumpScale: 0.04,
      roughness: 0.92,
      metalness: 0.02,
    });
    const curbMat = new THREE.MeshStandardMaterial({
      color: 0x777064,
      roughness: 0.95,
      metalness: 0.02,
    });

    for (const side of [-1, 1]) {
      const sw = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.14, 110), swMat);
      sw.position.set(side * 6.2, 0.07, 0);
      sw.receiveShadow = true;
      this.scene.add(sw);

      const curb = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 110), curbMat);
      curb.position.set(side * 4.3, 0.09, 0);
      curb.receiveShadow = true;
      curb.castShadow = true;
      this.scene.add(curb);
    }

    // Subtle street furniture (muted steel utility poles & bollards along curb)
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x4b4e50, roughness: 0.65, metalness: 0.65 });
    const lampMat = new THREE.MeshStandardMaterial({ color: 0xc2b9a5, roughness: 0.4, metalness: 0.15 });
    for (const z of [-24, -4, 16]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 6.2, 10), poleMat);
      pole.position.set(-4.65, 3.1, z);
      pole.castShadow = true;
      this.scene.add(pole);

      const arm = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.08, 0.08), poleMat);
      arm.position.set(-3.95, 6.1, z);
      arm.castShadow = true;
      this.scene.add(arm);

      const head = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.12, 0.22), lampMat);
      head.position.set(-3.3, 6.02, z);
      this.scene.add(head);
    }

    // Muted dusty trees along roadside edge so street feels grounded outdoors
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x564638, roughness: 0.96, metalness: 0.02 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x4e5e44, roughness: 0.94, metalness: 0.02 });
    for (const [tx, tz, sc] of [
      [-6.8, -21, 1.05],
      [6.9, -15, 0.95],
      [6.9, 13, 1.15],
    ]) {
      const tg = new THREE.Group();
      tg.position.set(tx, 0.14, tz);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 3.2 * sc, 9), trunkMat);
      trunk.position.y = 1.6 * sc;
      trunk.castShadow = true;
      tg.add(trunk);
      const crown1 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.7 * sc, 1), leafMat);
      crown1.position.set(0, 3.8 * sc, 0);
      crown1.scale.set(1.15, 0.85, 1.1);
      crown1.castShadow = true;
      crown1.receiveShadow = true;
      tg.add(crown1);
      const crown2 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.25 * sc, 1), leafMat);
      crown2.position.set(0.6 * sc, 3.4 * sc, 0.45 * sc);
      crown2.castShadow = true;
      tg.add(crown2);
      this.scene.add(tg);
    }
  }

  private enhanceGlbMaterials(root: THREE.Object3D, wallSeed?: number, wallHex?: string): void {
    const wallTex =
      wallSeed && wallHex ? createWeatheredWallTexture(wallHex, wallSeed) : null;
    if (wallTex) this.disposableTextures.push(wallTex);

    root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        const applyMat = (m: THREE.Material) => {
          if (m instanceof THREE.MeshStandardMaterial) {
            if (wallTex && /MainWall|Core|Wall/i.test(mesh.name) && !m.map) {
              m.map = wallTex;
              m.roughness = Math.max(0.86, m.roughness);
              m.needsUpdate = true;
            }
          }
        };
        if (Array.isArray(mesh.material)) mesh.material.forEach(applyMat);
        else if (mesh.material) applyMat(mesh.material);
      }
    });
  }

  private async loadAllLocalGlbs(): Promise<void> {
    const loader = new GLTFLoader();
    const loadOne = (url: string) =>
      new Promise<{ scene: THREE.Group; animations: THREE.AnimationClip[] }>((resolve, reject) => {
        loader.load(
          url,
          (gltf) => {
            this.loadedCount += 1;
            this.emitStatus();
            resolve({ scene: gltf.scene, animations: gltf.animations });
          },
          undefined,
          (err) => reject(err)
        );
      });

    try {
      const [car, auto, walker, shop, apartment, office] = await Promise.all([
        loadOne(MODEL_PATHS.car),
        loadOne(MODEL_PATHS.auto),
        loadOne(MODEL_PATHS.walker),
        loadOne(MODEL_PATHS.shop),
        loadOne(MODEL_PATHS.apartment),
        loadOne(MODEL_PATHS.office),
      ]);

      if (this.disposed) return;

      // 1) Realistic Sedan parked along the street edge
      this.enhanceGlbMaterials(car.scene);
      car.scene.position.set(-1.95, 0, 2.2);
      car.scene.rotation.y = Math.PI;
      this.scene.add(car.scene);

      // 2) Weathered Auto Rickshaw parked slightly ahead on opposite lane
      this.enhanceGlbMaterials(auto.scene);
      auto.scene.position.set(1.85, 0, -3.5);
      auto.scene.rotation.y = -0.14;
      this.scene.add(auto.scene);

      // 3) Walking Character on sidewalk with real GLB AnimationClip playback
      this.enhanceGlbMaterials(walker.scene);
      walker.scene.position.set(-5.7, 0.14, this.walkerZ);
      this.walkerRoot = walker.scene;
      this.scene.add(walker.scene);
      if (walker.animations.length > 0) {
        this.mixer = new THREE.AnimationMixer(walker.scene);
        const clip = walker.animations.find((c) => /walk/i.test(c.name)) ?? walker.animations[0];
        this.mixer.clipAction(clip).play();
      }

      // 4) Building 1: Bazaar Shop (west sidewalk facing +X toward road)
      this.enhanceGlbMaterials(shop.scene, 4011, '#b5a38b');
      shop.scene.position.set(-12.3, 0.14, 1.5);
      shop.scene.rotation.y = Math.PI / 2;
      this.scene.add(shop.scene);

      // 5) Building 2: 4-Storey Apartment Block (west sidewalk further back)
      this.enhanceGlbMaterials(apartment.scene, 5507, '#9b7e6b');
      apartment.scene.position.set(-12.7, 0.14, -12.0);
      apartment.scene.rotation.y = Math.PI / 2;
      this.scene.add(apartment.scene);

      // 6) Building 3: Concrete & Brick Commercial Office (east sidewalk facing -X)
      this.enhanceGlbMaterials(office.scene, 7719, '#9ea29e');
      office.scene.position.set(12.5, 0.14, -3.0);
      office.scene.rotation.y = -Math.PI / 2;
      this.scene.add(office.scene);

      this.emitStatus();
    } catch (err) {
      this.error = err instanceof Error ? err.message : 'Unable to load local GLB models.';
      this.emitStatus();
    }
  }

  private emitStatus(): void {
    this.onStatus({
      loading: this.loadedCount < this.totalCount && !this.error,
      loadedCount: this.loadedCount,
      totalCount: this.totalCount,
      activeShadowMode: this.activeShadowMode,
      isWeakDevice: this.isWeakDevice,
      qualityPref: this.qualityPref,
      error: this.error,
    });
  }

  private step(dt: number): void {
    if (this.mixer) {
      this.mixer.update(dt);
    }
    if (this.walkerRoot) {
      this.walkerZ += this.walkerDir * 1.45 * dt;
      if (this.walkerZ > 9.5) {
        this.walkerZ = 9.5;
        this.walkerDir = -1;
      } else if (this.walkerZ < -11.5) {
        this.walkerZ = -11.5;
        this.walkerDir = 1;
      }
      this.walkerRoot.position.z = this.walkerZ;
      this.walkerRoot.rotation.y = this.walkerDir > 0 ? 0 : Math.PI;
    }
    this.controls.update();
  }

  private startLoop(): void {
    this.running = true;
    this.lastTime = performance.now();
    const tick = () => {
      if (!this.running || this.disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
      this.lastTime = now;
      this.step(dt);
      this.renderer.render(this.scene, this.camera);
      if (this.isSoftwareGl) this.scheduleAfterDraw(tick);
      else this.rafId = window.requestAnimationFrame(tick);
    };
    this.rafId = window.requestAnimationFrame(tick);
  }

  private scheduleAfterDraw(tick: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      if (sync) {
        const poll = () => {
          if (!this.running || this.disposed) {
            gl.deleteSync(sync);
            return;
          }
          const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.SIGNALED) {
            gl.deleteSync(sync);
            this.timerId = window.setTimeout(tick, 80);
          } else {
            this.timerId = window.setTimeout(poll, 16);
          }
        };
        this.timerId = window.setTimeout(poll, 16);
        return;
      }
    }
    this.timerId = window.setTimeout(tick, 80);
  }

  public dispose(): void {
    this.running = false;
    this.disposed = true;
    if (this.rafId !== null) window.cancelAnimationFrame(this.rafId);
    if (this.timerId !== null) window.clearTimeout(this.timerId);
    this.cleanupResize?.();
    this.controls.dispose();
    this.mixer?.stopAllAction();

    this.scene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.geometry?.dispose();
        const mat = mesh.material;
        if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
        else mat?.dispose();
      }
    });
    for (const tex of this.disposableTextures) tex.dispose();
    this.pmremTarget.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
