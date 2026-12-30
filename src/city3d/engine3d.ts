import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { AudioManager, FootstepSurface } from '../audio';
import {
  applyBoneModelDelta,
  attachGlbVehicleModel,
  attachGlbWalkerToPlayerRig,
  attachMixamoCharacterToPlayerRig,
  attachWeaponToRightHand,
  buildArmyJeepModel,
  buildArmyTankModel,
  buildAttackHeliModel,
  buildBikeModel,
  buildFighterJetModel,
  buildGlbBuilding,
  buildHeadlightCone,
  buildIndianBuilding,
  buildMegaRampModel,
  buildParkedPlaneModel,
  buildPlayerModel,
  buildSoldierModel,
  buildSportsCarModel,
  buildTrafficCarModel,
  buildTrafficSignalModel,
  buildWatchtowerModel,
  PlayerRig,
  TrafficSignalRig,
  VehicleRig,
} from './models';
import {
  CityGlbLibrary,
  cloneGlbScene,
  cloneMixamoScene,
  loadCityGlbLibrary,
  loadMixamoCharacterLibrary,
  PlayerFbxClipKey,
} from './glbCache';
import {
  createAwningTexture,
  createBuildingPbrSet,
  createConcretePbrSet,
  createContactShadowTexture,
  createDustMoteTexture,
  createIndustrialWallPbrSet,
  createLightShaftTexture,
  createOuterGroundPbrSet,
  createParkGrassPbrSet,
  createRoadPbrSet,
  createSidewalkPbrSet,
  createFlagBannerTexture,
  createNeonSignTexture,
  createSkyDomeTexture,
  createSmokePuffTexture,
  createVaporConeTexture,
  INDIAN_BUILDING_PALETTES,
} from './textures';
import { buildClipmapTerrainSystem, ClipmapTerrainSystem } from './terrain';
import { generateWfcCityGrid } from './wfcCity';
import { createInteriorMappingMaterial, InteriorMappingUniforms } from './interiorMapping';
import { createAnimatedWaterMaterial, WaterShaderUniforms } from './waterShader';
import { createWavingClothMaterial, ClothShaderUniforms } from './clothShader';
import { createWeatheredWallTexture } from '../streetDemo/realisticTextures';
import {
  addSharedCash,
  getWeapon3DSpec,
  GUN_SHOP_ITEMS,
  JEWELLERY_ITEMS,
  loadInventory3D,
  loadSharedCash,
  PlayerInventory3D,
  saveInventory3D,
  Weapon3DId,
} from '../story';

export type TimeMode = 'auto' | 'day' | 'sunset' | 'night';
export type GraphicsQuality = 'high' | 'medium' | 'low';

export type VehicleKind =
  | 'sports'
  | 'bike'
  | 'auto'
  | 'sedan'
  | 'hatch'
  | 'police'
  | 'tank'
  | 'jeep'
  | 'jet'
  | 'heli';

export type PoiKind = 'bank' | 'shop' | 'gunshop' | 'jewellery' | 'sidemission';

export interface WorldPoiSnapshot {
  id: string;
  kind: PoiKind;
  label: string;
  shortLabel: string;
  x: number;
  z: number;
  color: string;
  cooldownRemaining: number;
  missionKind?: 'delivery' | 'eliminate' | 'race';
}

export interface RobStateSnapshot {
  poiId: string;
  label: string;
  progress: number;
  durationSec: number;
  reward: number;
}

export interface SideMissionSnapshot {
  id: string;
  kind: 'delivery' | 'eliminate' | 'race';
  title: string;
  detail: string;
  reward: number;
  targetX: number;
  targetZ: number;
  progressText: string;
}

export interface City3DHudSnapshot {
  hp: number;
  wantedStars: number;
  inVehicle: boolean;
  vehicleKind: VehicleKind | null;
  vehicleLabel: string | null;
  nearVehicleLabel: string | null;
  speedKmh: number;
  altitudeM: number;
  zoneName: string;
  timeMode: TimeMode;
  isNight: boolean;
  atSafeHouseGarage: boolean;
  savedVehicles: VehicleKind[];
  toastText: string | null;
  toastColor: string;
  muted: boolean;
  contextLost: boolean;
  slowMoActive: boolean;
  glbLoaded: boolean;
  kills?: number;
  cash?: number;
  inWater?: boolean;
  rainEnabled: boolean;
  graphicsQuality: GraphicsQuality;
  nearPoi?: WorldPoiSnapshot | null;
  robState?: RobStateSnapshot | null;
  pendingJewelleryLoot?: number;
  equippedWeapon: Weapon3DId;
  ownedWeapons: Weapon3DId[];
  ammo: Record<Weapon3DId, number>;
  ownedJewellery: string[];
  sideMission?: SideMissionSnapshot | null;
  isFiring?: boolean;
  aimTargetHit?: boolean;
  crosshairRecoil?: number;
  adsActive?: boolean;
  crouching?: boolean;
  reloading?: boolean;
  isDead?: boolean;
  animState?: string;
}

export interface World3DWaypoint {
  missionId: number;
  x: number;
  z: number;
  label: string;
}

export interface World3DMapSnapshot {
  playerX: number;
  playerZ: number;
  playerYaw: number;
  worldLimit: number;
  wantedStars: number;
  vehicles: { x: number; z: number; kind: VehicleKind; isPolice: boolean }[];
  soldiers: { x: number; z: number }[];
  waypoint: { x: number; z: number; label: string } | null;
  pois?: WorldPoiSnapshot[];
  sideTarget?: { x: number; z: number; label: string } | null;
}

interface BuildingSlot {
  placeholder: THREE.Group;
  cx: number;
  cz: number;
  w: number;
  h: number;
  d: number;
  rotY: number;
  variant: 'shop' | 'apartment' | 'office';
  wallSeed: number;
  wallHex: string;
  replaced: boolean;
}

interface Aabb {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

interface CircleCollider {
  x: number;
  z: number;
  r: number;
}

interface RampZone {
  x: number;
  z: number;
  halfW: number;
  halfL: number;
  height: number;
  dirZ: 1 | -1; // Launch direction along Z (or yaw)
  yaw: number;
}

interface VehicleEntity {
  id: number;
  kind: VehicleKind;
  label: string;
  rig: VehicleRig;
  x: number;
  y: number;
  z: number;
  vy: number;
  yaw: number;
  quat: THREE.Quaternion;
  rollRate: number;
  speed: number;
  hp: number;
  maxHp: number;
  isNpc: boolean;
  isPolice: boolean;
  isMilitary: boolean;
  laneAxis: 'x' | 'z';
  laneDir: 1 | -1;
  laneCoord: number;
  laneRoadCenter: number;
  laneMin: number;
  laneMax: number;
  stuckTimer: number;
  turnCooldown: number;
  baseSpeed: number;
  wheelAngle: number;
  sirenPhase: number;
  fireTimer: number;
  hitFlash: number;
  destroyed: boolean;
  destroyTimer: number;
  paintHex?: number;
  doorAngle: number;
  doorTarget: number;
  materials: THREE.MeshStandardMaterial[];
  origColors: number[];
}

interface SoldierEntity {
  root: THREE.Group;
  hips: THREE.Group;
  spine: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftShin: THREE.Group;
  rightShin: THREE.Group;
  rightArm: THREE.Group;
  x: number;
  z: number;
  yaw: number;
  hp: number;
  phase: number;
  fireTimer: number;
  recoil: number;
  hitFlash: number;
  dead: boolean;
  deathTimer: number;
  materials: THREE.MeshStandardMaterial[];
}

interface BulletEntity {
  mesh: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  fromEnemy: boolean;
  isShell: boolean;
  damage: number;
  isRpg?: boolean;
}

interface SparkEntity {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
}

interface SmokePuff {
  sprite: THREE.Sprite;
  mat: THREE.SpriteMaterial;
  active: boolean;
  life: number;
  maxLife: number;
  vx: number;
  vy: number;
  vz: number;
  startScale: number;
  endScale: number;
  baseOpacity: number;
}

interface CullItem {
  obj: THREE.Object3D;
  x: number;
  z: number;
  maxDistSq: number;
}

const GARAGE_STORAGE_KEY = 'desi_gangster_3d_garage_v1';
const QUALITY_STORAGE_KEY = 'desi_gangster_3d_quality_v1';
const WORLD_LIMIT = 186; // Massive 372m x 372m open world (~4x previous size!)
const ROAD_CENTERS = [-72, -24, 24] as const;
const ROAD_WIDTH = 14;
const BLOCK_SPAN = 34;

// Elevated highway bridge geometry (single source of truth for visuals + physics + colliders)
const BRIDGE_Z_CENTERS = [-122, -24, 24] as const;
const BRIDGE_RAMP_WEST_START = 41;
const BRIDGE_DECK_MIN_X = 50;
const BRIDGE_DECK_MAX_X = 82;
const BRIDGE_RAMP_EAST_END = 91;
const BRIDGE_HALF_W = 8.0;
const BRIDGE_BASE_Y = 0.02;
const BRIDGE_DECK_Y = 1.0;

// Key expanded zone bounds exported for Map overlay
export const WORLD3D_ZONES = {
  city: { xMin: -102, xMax: 42, zMin: -102, zMax: 78 },
  river: { xMin: 50, xMax: 88, zMin: -192, zMax: 192 },
  military: { xMin: 96, xMax: 178, zMin: -172, zMax: -72, gateX: 96, gateZ: -122 },
  industrial: { xMin: 96, xMax: 178, zMin: -56, zMax: 26 },
  airport: { xMin: 96, xMax: 178, zMin: 42, zMax: 168 },
  safeHouse: { xMin: -96, xMax: -48, zMin: 96, zMax: 148, garageX: -62, garageZ: 122, healX: -82, healZ: 122 },
  rural: { xMin: -182, xMax: 44, zMin: 86, zMax: 180 },
};

// Module-scope reusable math temporaries (zero GC in render loop)
const _vecA = new THREE.Vector3();
const _vecB = new THREE.Vector3();
const _camDesired = new THREE.Vector3();
const _camLookTarget = new THREE.Vector3();
const _shakeOffset = new THREE.Vector3();
const _dummyMat = new THREE.Matrix4();
const _dummyPos = new THREE.Vector3();
const _dummyQuat = new THREE.Quaternion();
const _dummyScale = new THREE.Vector3();
const _upAxis = new THREE.Vector3(0, 1, 0);
const _localFwd = new THREE.Vector3(0, 0, 1);
const _localRight = new THREE.Vector3(1, 0, 0);
const _qDelta = new THREE.Quaternion();
const _qLevel = new THREE.Quaternion();
const _qLook = new THREE.Quaternion();
const _boneQ1 = new THREE.Quaternion();
const _boneQ2 = new THREE.Quaternion();
const _zAxis = new THREE.Vector3(0, 0, 1);
const _lookMat = new THREE.Matrix4();
const _craftFwd = new THREE.Vector3();
const _craftUp = new THREE.Vector3();
const _craftRight = new THREE.Vector3();
const _camUp = new THREE.Vector3();
const _skyDay = new THREE.Color(0xbfd4e6);
const _skySunset = new THREE.Color(0xd68c5e);
const _skyNight = new THREE.Color(0x0b1630);
const _fogDay = new THREE.Color(0xd8c3a8);
const _fogSunset = new THREE.Color(0xce8c64);
const _fogNight = new THREE.Color(0x101c36);
const _fogRain = new THREE.Color(0x6e7b88);
const _sunDay = new THREE.Color(0xffd29e);
const _sunSunset = new THREE.Color(0xf29f64);
const _sunNight = new THREE.Color(0x6b9eff);
const _tmpColor = new THREE.Color();
const _whiteColor = new THREE.Color(0xffffff);
const VALID_VEHICLE_KINDS = new Set<VehicleKind>([
  'sports',
  'bike',
  'auto',
  'sedan',
  'hatch',
  'police',
  'tank',
  'jeep',
  'jet',
  'heli',
]);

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

function normalizeAngle(a: number): number {
  let r = a;
  while (r > Math.PI) r -= Math.PI * 2;
  while (r < -Math.PI) r += Math.PI * 2;
  return r;
}

function lerpAngle(current: number, target: number, t: number): number {
  return current + normalizeAngle(target - current) * t;
}

function ensureUv1(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  if (geo.attributes.uv && !geo.attributes.uv1) {
    geo.setAttribute('uv1', geo.attributes.uv);
  }
  return geo;
}

// Lightweight combined cinematic color grading, soft vignette & ultra-light optional speed radial blur
const CinematicGradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uWarmth: { value: 0.04 },
    uSaturation: { value: 1.07 },
    uVignette: { value: 0.28 },
    uSpeedBlur: { value: 0.0 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uWarmth;
    uniform float uSaturation;
    uniform float uVignette;
    uniform float uSpeedBlur;
    varying vec2 vUv;

    void main() {
      vec2 centered = vUv - 0.5;
      float dist = length(centered);
      vec3 col = texture2D(tDiffuse, vUv).rgb;

      // Ultra-light radial speed blur (only active at high driving speed)
      if (uSpeedBlur > 0.002) {
        float amt = uSpeedBlur * dist * 0.018;
        col += texture2D(tDiffuse, vUv - centered * amt).rgb;
        col += texture2D(tDiffuse, vUv + centered * amt * 0.65).rgb;
        col *= 0.333333;
      }

      // Subtle golden-hour warmth vs cool shadows split grade
      float luma = dot(col, vec3(0.299, 0.587, 0.114));
      col.r += uWarmth * luma * 0.55;
      col.b += uWarmth * (0.28 - luma) * 0.42;

      // Gentle saturation & contrast polish
      col = mix(vec3(luma), col, uSaturation);
      col = clamp((col - 0.5) * 1.04 + 0.5, 0.0, 1.0);

      // Soft cinematic edge vignette
      float vig = smoothstep(0.42, 0.96, dist);
      col *= 1.0 - vig * uVignette;

      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

function loadSavedGarage(): VehicleKind[] {
  try {
    const raw = window.localStorage.getItem(GARAGE_STORAGE_KEY);
    if (!raw) return ['sports', 'bike'];
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed)) {
      const valid = parsed.filter(
        (x): x is VehicleKind => typeof x === 'string' && VALID_VEHICLE_KINDS.has(x as VehicleKind)
      );
      return valid.length > 0 ? valid.slice(0, 6) : ['sports', 'bike'];
    }
    return ['sports', 'bike'];
  } catch {
    return ['sports', 'bike'];
  }
}

function persistGarage(items: VehicleKind[]): void {
  try {
    window.localStorage.setItem(GARAGE_STORAGE_KEY, JSON.stringify(items.slice(0, 6)));
  } catch {
    // Ignore storage errors
  }
}

function loadSavedQuality(isSoftwareGl: boolean, isWeakDevice: boolean): GraphicsQuality {
  try {
    const raw = window.localStorage.getItem(QUALITY_STORAGE_KEY);
    if (raw === 'high' || raw === 'medium' || raw === 'low') return raw;
  } catch {
    // ignore storage errors
  }
  if (isSoftwareGl) return 'low';
  if (isWeakDevice) return 'medium';
  return 'high';
}

function persistQuality(q: GraphicsQuality): void {
  try {
    window.localStorage.setItem(QUALITY_STORAGE_KEY, q);
  } catch {
    // ignore storage errors
  }
}

export class City3DEngine {
  private container: HTMLElement;
  private audio: AudioManager;
  private onHud: (snapshot: City3DHudSnapshot) => void;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private pmremTarget: THREE.WebGLRenderTarget;
  private isSoftwareGl: boolean;
  private isWeakDevice: boolean;
  private glbAssets: Partial<CityGlbLibrary> | null = null;
  private glbLoaded = false;
  private buildingSlots: BuildingSlot[] = [];
  private wallTexCache = new Map<string, THREE.CanvasTexture>();
  private disposableTextures: THREE.Texture[] = [];
  private playerMixer: THREE.AnimationMixer | null = null;
  private playerWalkAction: THREE.AnimationAction | null = null;
  private mixamoActions: Partial<Record<PlayerFbxClipKey, THREE.AnimationAction>> | null = null;
  private currentMixamoClip: PlayerFbxClipKey | null = null;
  private mixamoReady = false;
  private playerCrouching = false;
  private crouchEntered = false;
  private crouchBlend = 0;
  private playerReloadTimer = 0;
  private playerHitTimer = 0;
  private playerMeleeTimer = 0;
  private playerJumpAnimTimer = 0;
  private playerDeadTimer = 0;
  private playerDeathReason = 'WASTED! Recovered at Safe House';
  private fireAnimHoldTimer = 0;
  private lastPlayerYaw = Math.PI;

  // Dynamic Day/Night references
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private skyDomeMat: THREE.MeshBasicMaterial;
  private streetLampMat: THREE.MeshStandardMaterial | null = null;
  private lampShaftsMesh: THREE.InstancedMesh | null = null;
  private lampShaftMat: THREE.MeshBasicMaterial | null = null;
  private sunShaftGroup: THREE.Group | null = null;
  private sunShaftMeshes: THREE.Mesh[] = [];
  private sunShaftMat: THREE.MeshBasicMaterial | null = null;
  private terrainSystem: ClipmapTerrainSystem | null = null;
  private vaporConeTex: THREE.CanvasTexture;
  private vortexLeftLine: THREE.Line | null = null;
  private vortexRightLine: THREE.Line | null = null;
  private vortexLeftPts = new Float32Array(28 * 3);
  private vortexRightPts = new Float32Array(28 * 3);
  private vortexActive = false;
  private machTriggered = false;
  private vaporConeTimer = 0;
  private dustPoints: THREE.Points | null = null;
  private dustMat: THREE.PointsMaterial | null = null;
  private dustOffsets: Float32Array | null = null;
  private watchtowerBeams: THREE.Mesh[] = [];
  private trafficSignals: TrafficSignalRig[] = [];
  private timeMode: TimeMode = 'auto';
  private timeOfDay = 0.34; // Start in crisp bright morning daylight
  private signalTimer = 0;
  private signalPhase: 0 | 1 | 2 = 0; // 0: red, 1: green, 2: yellow
  private isNight = false;

  // Lightweight cinematic post-processing (controlled by High / Medium / Low quality)
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private gradePass: ShaderPass | null = null;
  private graphicsQuality: GraphicsQuality = 'high';

  // Rain weather, wet road PBR modulation & night-time relighting
  private rainEnabled = false;
  private wetness = 0; // smoothly damped 0..1
  private rainLines: THREE.LineSegments | null = null;
  private rainMat: THREE.LineBasicMaterial | null = null;
  private rainOffsets: Float32Array | null = null;
  private rainStreakCount = 320;
  private wetSurfaceMats: {
    mat: THREE.MeshStandardMaterial;
    baseRoughness: number;
    wetRoughness: number;
    baseEnv: number;
    wetEnv: number;
    baseColor: THREE.Color;
  }[] = [];
  private nightWindowMats: THREE.MeshStandardMaterial[] = [];
  private neonSignMats: THREE.MeshStandardMaterial[] = [];
  private wetReflector: Reflector | null = null;
  private wetReflectorMat: THREE.ShaderMaterial | null = null;
  private horizonWindowMat: THREE.ShaderMaterial | null = null;
  private horizonInteriorUniforms: InteriorMappingUniforms | null = null;
  private cityInteriorMat: THREE.ShaderMaterial | null = null;
  private cityInteriorUniforms: InteriorMappingUniforms | null = null;
  private waterMat: THREE.ShaderMaterial | null = null;
  private waterUniforms: WaterShaderUniforms | null = null;
  private clothMats: THREE.ShaderMaterial[] = [];
  private clothUniforms: ClothShaderUniforms[] = [];
  private smokeTex: THREE.CanvasTexture | null = null;
  private smokePool: SmokePuff[] = [];
  private smokeCursor = 0;
  private smokeMaxActive = 48;
  private trafficCap = 12;
  private burnoutSmokeTimer = 0;
  private jetSmokeTimer = 0;
  private nightPlayerLight: THREE.PointLight | null = null;
  private flashLight: THREE.PointLight | null = null;
  private flashLightTimer = 0;
  private tireSprayTimer = 0;

  // World & entities
  private contactShadowTex: THREE.CanvasTexture;
  private playerRig: PlayerRig;
  private colliders: Aabb[] = [];
  private circleColliders: CircleCollider[] = [];
  private ramps: RampZone[] = [];
  private cullables: CullItem[] = [];
  private cullTimer = 0;
  private vehicles: VehicleEntity[] = [];
  private soldiers: SoldierEntity[] = [];
  private bullets: BulletEntity[] = [];
  private sparks: SparkEntity[] = [];
  private bulletGeo: THREE.BoxGeometry;
  private bulletMat: THREE.MeshBasicMaterial;
  private enemyBulletMat: THREE.MeshBasicMaterial;
  private sparkGeo: THREE.BoxGeometry;
  private sparkMat: THREE.MeshBasicMaterial;
  private splashGeo: THREE.BoxGeometry;
  private splashMat: THREE.MeshBasicMaterial;
  private muzzleFlash: THREE.Mesh;
  private muzzleTimer = 0;

  // Player state
  private px = 0;
  private py = 0;
  private pz = 24;
  private pyaw = 0;
  private pvy = 0;
  private pGrounded = true;
  private pHp = 100;
  private walkPhase = 0;
  private kills = 0;
  private cash = loadSharedCash();
  private inventory: PlayerInventory3D = loadInventory3D();
  private inWater = false;
  private splashTimer = 0;
  private waterWarnCooldown = 0;
  private activeVehicle: VehicleEntity | null = null;
  private nearVehicle: VehicleEntity | null = null;
  private vehicleAnim: {
    vehicle: VehicleEntity;
    phase: 'entering_walk' | 'entering_door' | 'entering_sit' | 'exiting_door' | 'exiting_step';
    t: number;
    dur: number;
    startX: number;
    startZ: number;
    startYaw: number;
    targetX: number;
    targetZ: number;
    bailout: boolean;
    bailVx: number;
    bailVz: number;
    hasDoor: boolean;
  } | null = null;
  private nextVehicleId = 1;
  private insideMilitaryAlerted = false;
  private savedVehicles: VehicleKind[] = loadSavedGarage();
  private atSafeHouseGarage = false;

  // World POIs (Bank Heist, Shop Robbery, Gun Shop, Jewellery Shop, Side Missions)
  private pois: {
    id: string;
    kind: PoiKind;
    label: string;
    shortLabel: string;
    x: number;
    z: number;
    colorHex: number;
    colorStr: string;
    rewardMin: number;
    rewardMax: number;
    wantedLevel: number;
    robDurationSec: number;
    cooldownSec: number;
    cooldownRemaining: number;
    missionKind?: 'delivery' | 'eliminate' | 'race';
    markerGroup?: THREE.Group;
    ringMesh?: THREE.Mesh;
    pillarMesh?: THREE.Mesh;
    diamondMesh?: THREE.Mesh;
    dotSprite?: THREE.Sprite;
    labelSprite?: THREE.Sprite;
  }[] = [];
  private nearPoiId: string | null = null;
  private activeRob: {
    poiId: string;
    label: string;
    elapsed: number;
    durationSec: number;
    reward: number;
  } | null = null;
  private pendingJewelleryLoot = 0;
  private onOpenShopCallback: ((shopType: 'gun' | 'jewellery') => void) | null = null;
  private activeSideMission: {
    id: string;
    kind: 'delivery' | 'eliminate' | 'race';
    title: string;
    detail: string;
    reward: number;
    targets: { x: number; z: number }[];
    targetIdx: number;
    spawnedSoldiers: SoldierEntity[];
    spawnedCar?: VehicleEntity | null;
  } | null = null;
  private sideBeaconGroup: THREE.Group | null = null;
  private sideBeaconRing: THREE.Mesh | null = null;
  private sideBeaconDiamond: THREE.Mesh | null = null;
  private poiPulse = 0;

  // Wanted & Police
  private wantedStars = 0;
  private wantedHeat = 0;
  private policeSpawnCooldown = 0;
  private fireCooldown = 0;
  private recoilTimer = 0;
  private aimBlend = 0;
  private adsActive = false;
  private adsBlend = 0;
  private glbArmPoseX = 0;
  private glbForePoseX = 0;
  private crosshairRecoil = 0;
  private aimTargetHit = false;

  // Input state
  private joyX = 0;
  private joyY = 0;
  private rollInput = 0;
  private keys = new Set<string>();
  private fireHeld = false;

  // Camera orbit & shake state (360° touch-drag around player/vehicle)
  private camYaw = Math.PI;
  private camPitch = 0.2;
  private camTimeSinceDrag = 0;
  private camTargetPos = new THREE.Vector3(0, 1.45, 24);
  private camPos = new THREE.Vector3(0, 3.3, 18.5);
  private shakeIntensity = 0;
  private fovPunch = 0;
  private camRoll = 0;
  private lastSteerInput = 0;
  private footstepTimer = 0;
  private runBobPhase = 0;

  // Bullet-time slow-mo
  private slowMoActive = false;
  private timeScale = 1;

  // Story 3D Waypoint Beacon
  private storyWaypoint: World3DWaypoint | null = null;
  private waypointReachedId: number | null = null;
  private waypointGroup: THREE.Group | null = null;
  private waypointDiamond: THREE.Mesh | null = null;
  private waypointRing: THREE.Mesh | null = null;
  private waypointPulse = 0;
  private onStoryWaypointReached: ((missionId: number) => void) | null = null;

  // Toast feedback
  private toastText: string | null = null;
  private toastColor = '#facc15';
  private toastTimer = 0;

  // Loop & lifecycle
  private running = false;
  private paused = false;
  private disposed = false;
  private rafId: number | null = null;
  private timerId: number | null = null;
  private lastTime = 0;
  private hudEmitTimer = 0;
  private contextLost = false;
  private cleanupResize: (() => void) | null = null;
  private cleanupKeys: (() => void) | null = null;
  private cleanupCtx: (() => void) | null = null;

  constructor(
    container: HTMLElement,
    audio: AudioManager,
    onHud: (snapshot: City3DHudSnapshot) => void
  ) {
    this.container = container;
    this.audio = audio;
    this.onHud = onHud;

    const width = Math.max(1, container.clientWidth || window.innerWidth);
    const height = Math.max(1, container.clientHeight || window.innerHeight);

    const probeCanvas = document.createElement('canvas');
    const probeGl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    this.isSoftwareGl = probeGl ? detectSoftwareGl(probeGl) : false;
    this.isWeakDevice = detectWeakPhone(this.isSoftwareGl);
    probeGl?.getExtension('WEBGL_lose_context')?.loseContext();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isWeakDevice,
      powerPreference: this.isWeakDevice ? 'low-power' : 'high-performance',
      alpha: false,
    });
    this.renderer.setPixelRatio(this.isWeakDevice ? 1 : Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.setSize(width, height);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = _skyDay.clone();
    this.scene.fog = new THREE.FogExp2(_fogDay.getHex(), 0.003);

    const maxAniso = this.isSoftwareGl ? 1 : Math.min(4, this.renderer.capabilities.getMaxAnisotropy());
    // Realistic golden-hour gradient sky dome fading into dusty horizon
    const skyTex = createSkyDomeTexture(maxAniso);
    this.disposableTextures.push(skyTex);

    // Full 360° Rayleigh-blue sky + golden-hour sun + horizon glow PMREM IBL environment map
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    pmrem.compileEquirectangularShader();
    const envScene = new THREE.Scene();
    const envSkyGeo = new THREE.SphereGeometry(20, 24, 14);
    const envSkyMat = new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide });
    envScene.add(new THREE.Mesh(envSkyGeo, envSkyMat));
    const envSunGeo = new THREE.CircleGeometry(3.5, 18);
    const envSunMat = new THREE.MeshBasicMaterial({ color: 0xfff0cc, side: THREE.DoubleSide });
    const envSun = new THREE.Mesh(envSunGeo, envSunMat);
    envSun.position.set(10.5, 6.0, 7.2);
    envSun.lookAt(0, 0, 0);
    envScene.add(envSun);
    const envZenithGeo = new THREE.CircleGeometry(12, 18);
    const envZenithMat = new THREE.MeshBasicMaterial({ color: 0x5f9ce0, side: THREE.DoubleSide });
    const envZenith = new THREE.Mesh(envZenithGeo, envZenithMat);
    envZenith.rotation.x = Math.PI / 2;
    envZenith.position.y = 12.2;
    envScene.add(envZenith);
    // Rayleigh atmospheric horizon band for natural metallic sky reflections on jets, cars & glass
    const envHorizonGeo = new THREE.CylinderGeometry(18.5, 18.5, 4.4, 24, 1, true);
    const envHorizonMat = new THREE.MeshBasicMaterial({
      color: 0x9ec4e8,
      transparent: true,
      opacity: 0.36,
      side: THREE.BackSide,
    });
    const envHorizon = new THREE.Mesh(envHorizonGeo, envHorizonMat);
    envHorizon.position.y = 2.4;
    envScene.add(envHorizon);
    // Warm urban skyline rim glow strips for crisp car paint/glass horizon reflections
    const rimStripGeo = new THREE.PlaneGeometry(4.5, 1.4);
    const rimStripMat = new THREE.MeshBasicMaterial({ color: 0xffd7a0, side: THREE.DoubleSide });
    const envDisposables: (THREE.BufferGeometry | THREE.Material)[] = [
      envSkyGeo, envSkyMat, envSunGeo, envSunMat, envZenithGeo, envZenithMat,
      envHorizonGeo, envHorizonMat, rimStripGeo, rimStripMat,
    ];
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2;
      const strip = new THREE.Mesh(rimStripGeo, rimStripMat);
      strip.position.set(Math.cos(ang) * 14, -0.4 + (i % 2) * 0.7, Math.sin(ang) * 14);
      strip.lookAt(0, 0, 0);
      envScene.add(strip);
    }
    const envBounceGeo = new THREE.CircleGeometry(15, 16);
    const envBounceMat = new THREE.MeshBasicMaterial({ color: 0x3b3833, side: THREE.DoubleSide });
    const envBounce = new THREE.Mesh(envBounceGeo, envBounceMat);
    envBounce.rotation.x = -Math.PI / 2;
    envBounce.position.y = -4;
    envScene.add(envBounce);
    envDisposables.push(envBounceGeo, envBounceMat);
    this.pmremTarget = pmrem.fromScene(envScene, 0.028);
    this.scene.environment = this.pmremTarget.texture;
    for (const d of envDisposables) d.dispose();
    pmrem.dispose();

    // Extended far plane (950m) so the outer clipmap mountain rings (188–665m) never clip
    this.camera = new THREE.PerspectiveCamera(55, width / height, 0.25, 950);
    this.camera.position.copy(this.camPos);

    // Lightweight EffectComposer pipeline on capable GPUs (skipped on software WebGL & weak phones)
    if (!this.isSoftwareGl && !this.isWeakDevice) {
      this.composer = new EffectComposer(this.renderer);
      this.composer.setSize(width, height);
      this.composer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      this.composer.addPass(new RenderPass(this.scene, this.camera));

      // Half-resolution subtle bloom for sunlit glints, lamps, sirens & muzzle flash
      this.bloomPass = new UnrealBloomPass(
        new THREE.Vector2(Math.max(1, Math.floor(width * 0.5)), Math.max(1, Math.floor(height * 0.5))),
        0.24,
        0.36,
        0.92
      );
      this.composer.addPass(this.bloomPass);

      // OutputPass applies ACESFilmicToneMapping & SRGBColorSpace before final subtle grade/vignette
      this.composer.addPass(new OutputPass());

      this.gradePass = new ShaderPass(CinematicGradeShader);
      this.composer.addPass(this.gradePass);
    }

    this.contactShadowTex = createContactShadowTexture();
    this.vaporConeTex = createVaporConeTexture();
    this.disposableTextures.push(this.vaporConeTex);

    this.bulletGeo = new THREE.BoxGeometry(0.13, 0.13, 1.05);
    this.bulletMat = new THREE.MeshBasicMaterial({ color: 0xffe46b });
    this.enemyBulletMat = new THREE.MeshBasicMaterial({ color: 0xff4444 });
    this.sparkGeo = new THREE.BoxGeometry(0.18, 0.18, 0.18);
    this.sparkMat = new THREE.MeshBasicMaterial({ color: 0xffa73b });
    this.splashGeo = new THREE.BoxGeometry(0.24, 0.24, 0.24);
    this.splashMat = new THREE.MeshBasicMaterial({
      color: 0xdff6ff,
      transparent: true,
      opacity: 0.78,
    });

    this.muzzleFlash = new THREE.Mesh(
      new THREE.SphereGeometry(0.28, 6, 6),
      new THREE.MeshBasicMaterial({ color: 0xfff3a8 })
    );
    this.muzzleFlash.visible = false;
    this.scene.add(this.muzzleFlash);

    // Soft blue hemisphere sky fill + warm golden-hour directional sunlight with PCFSoftShadowMap
    this.hemiLight = new THREE.HemisphereLight(0x9bc2ea, 0x705d49, 0.95);
    this.scene.add(this.hemiLight);
    this.sunLight = new THREE.DirectionalLight(0xffd29a, 2.25);
    this.sunLight.position.set(78, 72, 54);
    if (!this.isSoftwareGl) {
      this.sunLight.castShadow = true;
      const mapSz = this.isWeakDevice ? 1024 : 2048;
      this.sunLight.shadow.mapSize.set(mapSz, mapSz);
      this.sunLight.shadow.camera.near = 10;
      this.sunLight.shadow.camera.far = 260;
      const d = 96;
      this.sunLight.shadow.camera.left = -d;
      this.sunLight.shadow.camera.right = d;
      this.sunLight.shadow.camera.top = d;
      this.sunLight.shadow.camera.bottom = -d;
      this.sunLight.shadow.bias = -0.0004;
      this.sunLight.shadow.normalBias = 0.04;
      this.sunLight.shadow.radius = 2.8;
    }
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.skyDomeMat = new THREE.MeshBasicMaterial({
      map: skyTex,
      side: THREE.BackSide,
      fog: false,
      color: 0xffffff,
    });
    // Expanded sky dome radius (780m) enclosing full clipmap mountain horizon
    this.scene.add(new THREE.Mesh(new THREE.SphereGeometry(780, 28, 18), this.skyDomeMat));

    // Shared Interior Mapping shader for 3D parallax lit rooms behind city building windows
    const cityInterior = createInteriorMappingMaterial({
      cols: 4,
      rows: 3,
      lightCoverage: 0.52,
      opaqueFrame: false,
      glassAlpha: 0.9,
      frameColor: 0x26313d,
    });
    this.cityInteriorMat = cityInterior.material;
    this.cityInteriorUniforms = cityInterior.uniforms;

    // Build massive expanded open world
    this.buildExtendedGroundAndRiver(maxAniso);
    this.buildCityGrid(maxAniso);
    this.buildWfcExpansionDistrict(maxAniso);
    this.buildBridgesAndHighways(maxAniso);
    this.buildMilitaryBase(maxAniso);
    this.buildIndustrialZone(maxAniso);
    this.buildAirportAndStuntZone(maxAniso);
    this.buildSafeHouseVilla(maxAniso);
    this.buildRuralZone(maxAniso);
    this.buildInstancedGrassAndBarriers();
    this.buildHorizonExtension();
    this.buildAtmosphericDustAndSunShafts();
    this.buildRainSystem();
    this.buildJetVortexTrails();
    this.buildWavingFlagsAndBanners();
    this.buildIndianNeonSigns();
    this.buildWetRoadReflector();
    this.buildSmokeSystem();

    // Dynamic point lights for night ambiance (High only) & weapon/explosion flashes
    this.nightPlayerLight = new THREE.PointLight(0xffcf88, 0, 26, 1.5);
    this.nightPlayerLight.position.set(this.px, 4.5, this.pz);
    this.scene.add(this.nightPlayerLight);
    this.flashLight = new THREE.PointLight(0xffb555, 0, 22, 1.8);
    this.scene.add(this.flashLight);

    this.graphicsQuality = loadSavedQuality(this.isSoftwareGl, this.isWeakDevice);
    this.applyGraphicsQuality(this.graphicsQuality, false);

    // Player character
    this.playerRig = buildPlayerModel(this.contactShadowTex);
    this.playerRig.root.position.set(this.px, this.py, this.pz);
    this.scene.add(this.playerRig.root);
    this.syncPlayerWeaponModel();

    // Starter drivable vehicles parked cleanly inside road lane (never straddling sidewalk curb!)
    this.spawnVehicle('sports', 4.5, 22.8, Math.PI * 0.5, false, 0xe11d48);
    this.spawnVehicle('bike', -4.2, 22.8, Math.PI * 0.5, false, 0x0f172a);

    // Spawn vehicles inside Military Base (stealable!)
    this.spawnVehicle('tank', 124, -126, Math.PI * 0.5, true);
    this.spawnVehicle('jet', 152, -148, -Math.PI * 0.5, false);
    this.spawnVehicle('heli', 154, -96, 0, false);
    this.spawnVehicle('jeep', 112, -108, -Math.PI * 0.5, false);

    // Spawn Army Soldiers guarding the Military Base
    this.spawnSoldier(108, -118);
    this.spawnSoldier(108, -128);
    this.spawnSoldier(134, -112);
    this.spawnSoldier(138, -138);

    // Spawn parked personal car at Safe House Villa
    this.spawnVehicle('sports', -62, 122, Math.PI, false, 0x10b981);

    // Spawn NPC city & highway traffic
    this.spawnInitialTraffic();

    this.buildWaypointBeacon();
    this.buildWorldPois();

    this.updateDayNight(0);
    this.bindEvents();
    this.showToast('3D शहर तैयार! रियल GLB मॉडल लोड हो रहे हैं…', '#fde047');
    this.emitHud();
    this.startLoop();

    // Load real local GLB models asynchronously without blocking frame 1
    void this.upgradeSceneWithGlbs();
  }

  private buildWaypointBeacon(): void {
    const group = new THREE.Group();
    group.visible = false;

    const pillar = new THREE.Mesh(
      new THREE.CylinderGeometry(1.15, 1.45, 42, 12, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xfacc15,
        transparent: true,
        opacity: 0.24,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    pillar.position.y = 21;
    group.add(pillar);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(2.6, 3.6, 24),
      new THREE.MeshBasicMaterial({
        color: 0xfde047,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.24;
    group.add(ring);

    const diamond = new THREE.Mesh(
      new THREE.OctahedronGeometry(1.5, 0),
      new THREE.MeshStandardMaterial({
        color: 0xfacc15,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.9,
        roughness: 0.25,
        metalness: 0.4,
      })
    );
    diamond.position.y = 5.4;
    group.add(diamond);

    this.waypointGroup = group;
    this.waypointDiamond = diamond;
    this.waypointRing = ring;
    this.scene.add(group);
  }

  private getCachedWallTexture(hex: string, seed: number): THREE.CanvasTexture {
    const key = `${hex}_${seed}`;
    let tex = this.wallTexCache.get(key);
    if (!tex) {
      tex = createWeatheredWallTexture(hex, seed);
      this.wallTexCache.set(key, tex);
      this.disposableTextures.push(tex);
    }
    return tex;
  }

  private tryUpgradeVehicleRig(v: VehicleEntity): void {
    const assets = this.glbAssets;
    if (!assets) return;
    const isAuto = v.kind === 'auto';
    const isSedanLike = v.kind === 'sedan' || v.kind === 'hatch' || v.kind === 'police';
    if (!isAuto && !isSedanLike) return;

    const entry = isAuto ? assets.auto : assets.sedan;
    if (!entry) return;

    const targetLen = v.kind === 'auto' ? 3.15 : v.kind === 'hatch' ? 3.7 : 4.45;
    const clone = cloneGlbScene(entry, false);
    attachGlbVehicleModel(
      v.rig,
      clone,
      entry.size,
      entry.center,
      entry.minY,
      targetLen,
      v.kind === 'police',
      v.paintHex,
      !this.isWeakDevice
    );
    // Refresh materials list using only per-vehicle cloned materials (never mutate shared GLB cache!)
    const mats: THREE.MeshStandardMaterial[] = [];
    const cols: number[] = [];
    v.rig.body.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        if (!mesh.visible) return;
        const arr = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const m of arr) {
          if (m instanceof THREE.MeshStandardMaterial && (!mesh.userData.isSharedGlb || m.userData.isSharedGlbClone)) {
            mats.push(m);
            cols.push(m.color.getHex());
          }
        }
      }
    });
    v.materials = mats;
    v.origColors = cols;
  }

  private async upgradeSceneWithGlbs(): Promise<void> {
    // Load Mixamo FBX character + 16 animations in parallel with city GLBs
    const mixamoPromise = loadMixamoCharacterLibrary();
    const assets = await loadCityGlbLibrary();
    if (this.disposed) return;
    this.glbAssets = assets;
    this.glbLoaded = true;
    if (!assets.sedan) console.warn('[City3D] sedan_car.glb failed to load; using curved procedural fallback.');
    if (!assets.auto) console.warn('[City3D] auto_rickshaw.glb failed to load; using curved procedural fallback.');
    const castShadow = !this.isWeakDevice && !this.isSoftwareGl;

    // 1. Upgrade city buildings (clone/reuse cached GLB templates inside exact colliders)
    for (let i = 0; i < this.buildingSlots.length; i++) {
      const slot = this.buildingSlots[i];
      if (slot.replaced) continue;
      const entry = assets[slot.variant];
      if (!entry) continue;
      const clone = cloneGlbScene(entry, false);
      const wallTex = this.getCachedWallTexture(slot.wallHex, slot.wallSeed);
      const glbBld = buildGlbBuilding(
        clone,
        entry.size,
        entry.center,
        entry.minY,
        slot.w,
        slot.h,
        slot.d,
        slot.rotY,
        wallTex,
        castShadow,
        slot.variant !== 'shop' ? this.cityInteriorMat ?? undefined : undefined
      );
      glbBld.position.set(slot.cx, 0.2, slot.cz);
      const wasVisible = slot.placeholder.visible;
      slot.placeholder.visible = false;
      this.scene.add(glbBld);
      // Point cullable entry to the new GLB mesh
      const cullIdx = this.cullables.findIndex((c) => c.obj === slot.placeholder);
      if (cullIdx !== -1) {
        this.cullables[cullIdx].obj = glbBld;
      }
      glbBld.visible = wasVisible;
      slot.replaced = true;
    }

    // 2. Upgrade already-spawned autos, sedans, hatchbacks & police cars
    for (let i = 0; i < this.vehicles.length; i++) {
      this.tryUpgradeVehicleRig(this.vehicles[i]);
    }

    // 3. Temporarily attach fallback GLB walker if Mixamo isn't ready yet
    if (assets.walker && !this.mixamoReady) {
      const walkerClone = cloneGlbScene(assets.walker, true);
      const { mixer, walkAction } = attachGlbWalkerToPlayerRig(
        this.playerRig,
        walkerClone,
        assets.walker.animations,
        assets.walker.size,
        assets.walker.center,
        assets.walker.minY,
        castShadow
      );
      this.playerMixer = mixer;
      this.playerWalkAction = walkAction;
      this.syncPlayerWeaponModel();
    }

    this.showToast('रियल 3D मॉडल लोड हुए!', '#4ade80');
    this.emitHud();

    // 4. Mount Mixamo X Bot FBX character & full 16-clip AnimationMixer state machine
    const mixamoBundle = await mixamoPromise;
    if (this.disposed || !mixamoBundle) return;
    const mixamoClone = cloneMixamoScene(mixamoBundle);
    const setup = attachMixamoCharacterToPlayerRig(
      this.playerRig,
      mixamoClone,
      mixamoBundle.clips,
      mixamoBundle.size,
      mixamoBundle.center,
      mixamoBundle.minY,
      castShadow
    );
    this.playerMixer?.stopAllAction();
    this.playerMixer = setup.mixer;
    this.playerWalkAction = null;
    this.mixamoActions = setup.actions;
    this.currentMixamoClip = setup.actions.idle ? 'idle' : setup.actions.aimIdle ? 'aimIdle' : null;
    this.mixamoReady = true;
    this.syncPlayerWeaponModel();
    this.emitHud();
  }

  private registerCullable(obj: THREE.Object3D, x: number, z: number, maxDist = 175): void {
    this.cullables.push({ obj, x, z, maxDistSq: maxDist * maxDist });
  }

  private buildExtendedGroundAndRiver(maxAniso: number): void {
    const dustSet = createOuterGroundPbrSet(maxAniso, 32, 32);
    this.disposableTextures.push(dustSet.map, dustSet.roughnessMap, dustSet.bumpMap, dustSet.normalMap, dustSet.aoMap);
    const outerGeo = ensureUv1(new THREE.PlaneGeometry(780, 780));
    const outerGround = new THREE.Mesh(
      outerGeo,
      new THREE.MeshStandardMaterial({
        map: dustSet.map,
        roughnessMap: dustSet.roughnessMap,
        bumpMap: dustSet.bumpMap,
        normalMap: dustSet.normalMap,
        aoMap: dustSet.aoMap,
        aoMapIntensity: 0.72,
        normalScale: new THREE.Vector2(0.75, 0.75),
        bumpScale: 0.07,
        roughness: 1.0,
        metalness: 0.02,
      })
    );
    outerGround.rotation.x = -Math.PI / 2;
    outerGround.position.y = -0.14;
    outerGround.receiveShadow = true;
    this.scene.add(outerGround);

    // City weathered concrete/asphalt base pad (West/Center)
    const padSet = createConcretePbrSet(maxAniso, 12, 14);
    this.disposableTextures.push(padSet.map, padSet.roughnessMap, padSet.bumpMap, padSet.normalMap, padSet.aoMap);
    const padGeo = ensureUv1(new THREE.PlaneGeometry(156, 190));
    const cityBase = new THREE.Mesh(
      padGeo,
      new THREE.MeshStandardMaterial({
        map: padSet.map,
        roughnessMap: padSet.roughnessMap,
        bumpMap: padSet.bumpMap,
        normalMap: padSet.normalMap,
        aoMap: padSet.aoMap,
        aoMapIntensity: 0.78,
        normalScale: new THREE.Vector2(0.65, 0.65),
        bumpScale: 0.04,
        roughness: 1.0,
        metalness: 0.03,
      })
    );
    cityBase.rotation.x = -Math.PI / 2;
    cityBase.position.set(-28, -0.02, -12);
    cityBase.receiveShadow = true;
    this.scene.add(cityBase);

    // Animated scrolling coastal river water shader (Fresnel sky/mountain reflection + shore foam)
    const waterShader = createAnimatedWaterMaterial();
    this.waterMat = waterShader.material;
    this.waterUniforms = waterShader.uniforms;
    const riverGeo = new THREE.PlaneGeometry(38, 420, 12, 48);
    const river = new THREE.Mesh(riverGeo, this.waterMat);
    river.rotation.x = -Math.PI / 2;
    river.position.set(69, -0.06, 0);
    river.userData.isSharedWaterMat = true;
    this.scene.add(river);

    // Muted dusty river embankments
    const bankMat = new THREE.MeshStandardMaterial({ color: 0xa6967a, roughness: 0.95 });
    const bankL = new THREE.Mesh(new THREE.BoxGeometry(6, 0.35, 420), bankMat);
    bankL.position.set(49, 0.02, 0);
    bankL.receiveShadow = true;
    const bankR = bankL.clone();
    bankR.position.x = 89;
    this.scene.add(bankL, bankR);
  }

  private buildCityGrid(maxAniso: number): void {
    const asphaltV = createRoadPbrSet(maxAniso, 1, 1);
    const asphaltH = createRoadPbrSet(maxAniso, 1, 1);
    for (const tex of [asphaltH.map, asphaltH.roughnessMap, asphaltH.bumpMap, asphaltH.normalMap, asphaltH.aoMap]) {
      tex.center.set(0.5, 0.5);
      tex.rotation = Math.PI / 2;
    }
    this.disposableTextures.push(
      asphaltV.map,
      asphaltV.roughnessMap,
      asphaltV.bumpMap,
      asphaltV.normalMap,
      asphaltV.aoMap,
      asphaltH.map,
      asphaltH.roughnessMap,
      asphaltH.bumpMap,
      asphaltH.normalMap,
      asphaltH.aoMap
    );

    const roadMatV = new THREE.MeshStandardMaterial({
      map: asphaltV.map,
      roughnessMap: asphaltV.roughnessMap,
      bumpMap: asphaltV.bumpMap,
      normalMap: asphaltV.normalMap,
      aoMap: asphaltV.aoMap,
      aoMapIntensity: 0.72,
      normalScale: new THREE.Vector2(0.22, 0.22),
      bumpScale: 0.012,
      roughness: 0.92,
      metalness: 0.0,
      envMapIntensity: 0.42,
    });
    const roadMatH = new THREE.MeshStandardMaterial({
      map: asphaltH.map,
      roughnessMap: asphaltH.roughnessMap,
      bumpMap: asphaltH.bumpMap,
      normalMap: asphaltH.normalMap,
      aoMap: asphaltH.aoMap,
      aoMapIntensity: 0.72,
      normalScale: new THREE.Vector2(0.22, 0.22),
      bumpScale: 0.012,
      roughness: 0.92,
      metalness: 0.0,
      envMapIntensity: 0.42,
    });
    this.registerWetSurface(roadMatV, 0.92, 0.2, 0.42, 1.45);
    this.registerWetSurface(roadMatH, 0.92, 0.2, 0.42, 1.45);

    const swSet = createSidewalkPbrSet(maxAniso, 3, 3);
    this.disposableTextures.push(swSet.map, swSet.roughnessMap, swSet.bumpMap, swSet.normalMap, swSet.aoMap);
    const sidewalkMat = new THREE.MeshStandardMaterial({
      map: swSet.map,
      roughnessMap: swSet.roughnessMap,
      bumpMap: swSet.bumpMap,
      normalMap: swSet.normalMap,
      aoMap: swSet.aoMap,
      aoMapIntensity: 0.85,
      normalScale: new THREE.Vector2(0.45, 0.45),
      bumpScale: 0.025,
      roughness: 0.95,
      metalness: 0.0,
      envMapIntensity: 0.5,
    });
    this.registerWetSurface(sidewalkMat, 0.95, 0.34, 0.5, 1.12);

    const grassPbr = createParkGrassPbrSet(maxAniso);
    this.disposableTextures.push(grassPbr.map, grassPbr.roughnessMap, grassPbr.bumpMap, grassPbr.normalMap, grassPbr.aoMap);
    const grassMat = new THREE.MeshStandardMaterial({
      map: grassPbr.map,
      roughnessMap: grassPbr.roughnessMap,
      bumpMap: grassPbr.bumpMap,
      normalMap: grassPbr.normalMap,
      aoMap: grassPbr.aoMap,
      aoMapIntensity: 0.8,
      normalScale: new THREE.Vector2(0.65, 0.65),
      roughness: 0.96,
      metalness: 0.0,
      color: 0xc2c6ac,
    });

    const blockCenters = [-48, 0];
    const segGeoV = ensureUv1(new THREE.PlaneGeometry(ROAD_WIDTH, BLOCK_SPAN));
    const segGeoH = ensureUv1(new THREE.PlaneGeometry(BLOCK_SPAN, ROAD_WIDTH));

    for (const rc of ROAD_CENTERS) {
      for (const bc of blockCenters) {
        const vSeg = new THREE.Mesh(segGeoV, roadMatV);
        vSeg.rotation.x = -Math.PI / 2;
        vSeg.position.set(rc, 0.01, bc);
        vSeg.receiveShadow = true;
        this.scene.add(vSeg);

        const hSeg = new THREE.Mesh(segGeoH, roadMatH);
        hSeg.rotation.x = -Math.PI / 2;
        hSeg.position.set(bc - 24, 0.01, rc);
        hSeg.receiveShadow = true;
        this.scene.add(hSeg);
      }
    }

    const facadeTextures = INDIAN_BUILDING_PALETTES.map((pal, idx) => {
      const pbr = createBuildingPbrSet(pal, 2 + (idx % 3), maxAniso);
      const awning = createAwningTexture(pal.awningA, pal.awningB);
      this.disposableTextures.push(pbr.map, pbr.roughnessMap, pbr.bumpMap, pbr.normalMap, pbr.aoMap, awning);
      if (pbr.emissiveMap) this.disposableTextures.push(pbr.emissiveMap);
      return {
        facade: pbr.map,
        pbrMaps: {
          roughnessMap: pbr.roughnessMap,
          bumpMap: pbr.bumpMap,
          normalMap: pbr.normalMap,
          aoMap: pbr.aoMap,
          emissiveMap: pbr.emissiveMap,
        },
        awning,
        trim: pal.trim,
      };
    });

    const treeTransforms: THREE.Vector3[] = [];
    const poleTransforms: { x: number; z: number; rotY: number }[] = [];

    let bIndex = 0;
    const cityBlocks: [number, number][] = [
      [-48, -48],
      [0, -48],
      [-48, 0],
      [0, 0],
      [-48, 48],
      [0, 48],
      [-92, -48],
      [-92, 0],
      [-92, 48],
    ];

    const sidewalkGeo = ensureUv1(new THREE.BoxGeometry(BLOCK_SPAN, 0.22, BLOCK_SPAN));
    for (const [bx, bz] of cityBlocks) {
      const sidewalk = new THREE.Mesh(sidewalkGeo, sidewalkMat);
      sidewalk.position.set(bx, 0.09, bz);
      sidewalk.receiveShadow = true;
      this.scene.add(sidewalk);

      poleTransforms.push(
        { x: bx - 15.2, z: bz - 15.2, rotY: Math.PI * 0.25 },
        { x: bx + 15.2, z: bz + 15.2, rotY: -Math.PI * 0.75 }
      );

      if (bx === 0 && bz === 0) {
        // Central Park Plaza with tiered sandstone & marble fountain
        const lawn = new THREE.Mesh(ensureUv1(new THREE.BoxGeometry(BLOCK_SPAN - 4, 0.08, BLOCK_SPAN - 4)), grassMat);
        lawn.position.set(0, 0.22, 0);
        lawn.receiveShadow = true;
        this.scene.add(lawn);

        const stoneMat = new THREE.MeshStandardMaterial({ color: 0xdccbb0, roughness: 0.86, metalness: 0.02 });
        const trimStoneMat = new THREE.MeshStandardMaterial({ color: 0xbda788, roughness: 0.82, metalness: 0.04 });
        const waterMat = new THREE.MeshStandardMaterial({
          color: 0x2c9ab8,
          roughness: 0.14,
          metalness: 0.35,
          envMapIntensity: 1.15,
        });

        const baseRim = new THREE.Mesh(new THREE.CylinderGeometry(4.5, 4.9, 0.65, 24), stoneMat);
        baseRim.position.set(0, 0.48, 0);
        baseRim.castShadow = !this.isSoftwareGl;
        baseRim.receiveShadow = true;
        this.scene.add(baseRim);

        const waterPool = new THREE.Mesh(new THREE.CylinderGeometry(3.85, 3.85, 0.16, 24), waterMat);
        waterPool.position.set(0, 0.76, 0);
        this.scene.add(waterPool);

        const centerPedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.92, 2.1, 16), trimStoneMat);
        centerPedestal.position.set(0, 1.55, 0);
        centerPedestal.castShadow = !this.isSoftwareGl;
        this.scene.add(centerPedestal);

        const bowlLow = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 1.05, 0.48, 20), stoneMat);
        bowlLow.position.set(0, 2.25, 0);
        bowlLow.castShadow = !this.isSoftwareGl;
        this.scene.add(bowlLow);

        const upperColumn = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.48, 1.35, 14), trimStoneMat);
        upperColumn.position.set(0, 2.95, 0);
        this.scene.add(upperColumn);

        const bowlHigh = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 0.52, 0.36, 18), stoneMat);
        bowlHigh.position.set(0, 3.55, 0);
        bowlHigh.castShadow = !this.isSoftwareGl;
        this.scene.add(bowlHigh);

        const finial = new THREE.Mesh(
          new THREE.SphereGeometry(0.32, 12, 10),
          new THREE.MeshStandardMaterial({ color: 0xc99c4e, roughness: 0.32, metalness: 0.72 })
        );
        finial.position.set(0, 3.92, 0);
        this.scene.add(finial);

        // Subtle soft fountain mist spray
        const mistMat = new THREE.MeshBasicMaterial({
          color: 0xe6f6ff,
          transparent: true,
          opacity: 0.32,
          depthWrite: false,
        });
        const mistJet = new THREE.Mesh(new THREE.ConeGeometry(0.75, 1.4, 14, 1, true), mistMat);
        mistJet.rotation.x = Math.PI;
        mistJet.position.set(0, 4.45, 0);
        this.scene.add(mistJet);

        this.colliders.push({ minX: -4.6, maxX: 4.6, minZ: -4.6, maxZ: 4.6 });
        treeTransforms.push(
          new THREE.Vector3(-11.2, 0.22, -11.2),
          new THREE.Vector3(11.2, 0.22, -11.2),
          new THREE.Vector3(-11.2, 0.22, 11.2),
          new THREE.Vector3(11.2, 0.22, 11.2)
        );
        continue;
      }

      const subOffsets: [number, number][] = [
        [-7.8, -7.8],
        [7.8, -7.8],
        [-7.8, 7.8],
        [7.8, 7.8],
      ];
      const wallPalettes = [
        { seed: 4011, hex: '#b5a38b' },
        { seed: 5507, hex: '#9b7e6b' },
        { seed: 7719, hex: '#9ea29e' },
        { seed: 8821, hex: '#afa291' },
      ];
      const variants: ('shop' | 'apartment' | 'office')[] = ['shop', 'apartment', 'office'];

      for (const [ox, oz] of subOffsets) {
        const texSet = facadeTextures[bIndex % facadeTextures.length];
        const w = 10.6 + ((bIndex * 3) % 3) * 0.7;
        const d = 10.6 + ((bIndex * 5) % 3) * 0.7;
        const h = 10 + ((bIndex * 7) % 5) * 3.4;
        const bld = buildIndianBuilding(
          w,
          h,
          d,
          texSet.facade,
          texSet.awning,
          texSet.trim,
          bIndex % 2 === 0,
          texSet.pbrMaps,
          this.cityInteriorMat ?? undefined
        );
        const cx = bx + ox;
        const cz = bz + oz;
        bld.position.set(cx, 0.2, cz);
        bld.traverse((child) => {
          if ((child as THREE.Mesh).isMesh) {
            const mats = Array.isArray((child as THREE.Mesh).material)
              ? ((child as THREE.Mesh).material as THREE.Material[])
              : [(child as THREE.Mesh).material as THREE.Material];
            for (const m of mats) {
              if (m instanceof THREE.MeshStandardMaterial && m.userData?.isNightWindow && !this.nightWindowMats.includes(m)) {
                this.nightWindowMats.push(m);
              }
            }
          }
        });
        this.scene.add(bld);
        this.registerCullable(bld, cx, cz, 195);
        this.colliders.push({
          minX: cx - w * 0.5,
          maxX: cx + w * 0.5,
          minZ: cz - d * 0.5,
          maxZ: cz + d * 0.5,
        });

        const wp = wallPalettes[bIndex % wallPalettes.length];
        const rotY = oz > 0 ? Math.PI : 0;
        this.buildingSlots.push({
          placeholder: bld,
          cx,
          cz,
          w,
          h,
          d,
          rotY,
          variant: variants[bIndex % variants.length],
          wallSeed: wp.seed,
          wallHex: wp.hex,
          replaced: false,
        });
        bIndex++;
      }
      treeTransforms.push(new THREE.Vector3(bx, 0.2, bz));
    }

    // Live cycling Traffic Signals at major downtown intersections
    const signalCoords: [number, number, number][] = [
      [-16.5, 16.5, Math.PI],
      [16.5, -16.5, 0],
      [-16.5, -31.5, Math.PI * 0.5],
      [31.5, 16.5, -Math.PI * 0.5],
    ];
    for (const [sx, sz, sRot] of signalCoords) {
      const sig = buildTrafficSignalModel();
      sig.group.position.set(sx, 0, sz);
      sig.group.rotation.y = sRot;
      this.scene.add(sig.group);
      this.trafficSignals.push(sig);
      this.circleColliders.push({ x: sx, z: sz, r: 0.36 });
    }

    // Extra trees in Rural zone & along highway
    for (let tx = -168; tx <= 34; tx += 28) {
      treeTransforms.push(new THREE.Vector3(tx, 0, 162));
      treeTransforms.push(new THREE.Vector3(tx, 0, -142));
    }

    // Register solid colliders for all trees & street light poles
    for (const tPos of treeTransforms) {
      this.circleColliders.push({ x: tPos.x, z: tPos.z, r: 0.58 });
    }
    for (const p of poleTransforms) {
      this.circleColliders.push({ x: p.x, z: p.z, r: 0.34 });
    }

    // Organic multi-sphere foliage trees with tapered bark trunks (zero blocky dodecahedrons!)
    const treeCount = treeTransforms.length;
    const trunkGeo = new THREE.CylinderGeometry(0.24, 0.44, 3.1, 10);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c3f28, roughness: 0.94, metalness: 0.0 });
    const puffGeo = new THREE.SphereGeometry(1.45, 14, 12);
    const foliageColors = [0x3b6c32, 0x487c39, 0x548942, 0x335e2c];
    const foliageMats = foliageColors.map(
      (hex) => new THREE.MeshStandardMaterial({ color: hex, roughness: 0.88, metalness: 0.0, envMapIntensity: 0.45 })
    );
    const treeShadowGeo = new THREE.PlaneGeometry(4.8, 4.8);
    const treeShadowMat = new THREE.MeshBasicMaterial({
      map: this.contactShadowTex,
      transparent: true,
      depthWrite: false,
    });
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
    const puffs = foliageMats.map((m) => new THREE.InstancedMesh(puffGeo, m, treeCount));
    const treeShadows = new THREE.InstancedMesh(treeShadowGeo, treeShadowMat, treeCount);

    trunks.castShadow = !this.isWeakDevice;
    trunks.receiveShadow = true;
    for (const puff of puffs) {
      puff.castShadow = !this.isWeakDevice;
      puff.receiveShadow = true;
    }

    const lobeOffsets: [number, number, number, number, number, number][] = [
      [0, 3.85, 0, 1.25, 1.05, 1.25],     // Main rounded crown
      [-0.85, 3.35, 0.55, 0.92, 0.82, 0.92], // Left-front lobe
      [0.88, 3.45, -0.45, 0.96, 0.85, 0.96], // Right-back lobe
      [0.18, 4.55, -0.15, 0.84, 0.78, 0.84], // Upper sunlit tuft
    ];

    treeTransforms.forEach((pos, idx) => {
      const s = 0.88 + (idx % 4) * 0.11;
      const rot = (idx * 1.9) % (Math.PI * 2);
      const cosR = Math.cos(rot);
      const sinR = Math.sin(rot);

      _dummyQuat.setFromAxisAngle(_upAxis, rot);
      _dummyPos.set(pos.x, pos.y + 1.5 * s, pos.z);
      _dummyScale.set(s, s, s);
      _dummyMat.compose(_dummyPos, _dummyQuat, _dummyScale);
      trunks.setMatrixAt(idx, _dummyMat);

      for (let l = 0; l < lobeOffsets.length; l++) {
        const [ox, oy, oz, sx, sy, sz] = lobeOffsets[l];
        const rx = (ox * cosR - oz * sinR) * s;
        const rz = (ox * sinR + oz * cosR) * s;
        _dummyPos.set(pos.x + rx, pos.y + oy * s, pos.z + rz);
        _dummyScale.set(sx * s, sy * s, sz * s);
        _dummyMat.compose(_dummyPos, _dummyQuat, _dummyScale);
        puffs[l].setMatrixAt(idx, _dummyMat);
      }

      _dummyQuat.setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
      _dummyPos.set(pos.x, pos.y + 0.04, pos.z);
      _dummyScale.set(s, s, 1);
      _dummyMat.compose(_dummyPos, _dummyQuat, _dummyScale);
      treeShadows.setMatrixAt(idx, _dummyMat);
    });
    trunks.instanceMatrix.needsUpdate = true;
    treeShadows.instanceMatrix.needsUpdate = true;
    trunks.computeBoundingSphere();
    treeShadows.computeBoundingSphere();
    for (const puff of puffs) {
      puff.instanceMatrix.needsUpdate = true;
      puff.computeBoundingSphere();
    }
    this.scene.add(trunks, treeShadows, ...puffs);

    // InstancedMesh Street Lights (emissive glow auto-boosts at night!)
    const poleCount = poleTransforms.length;
    const poleGeo = new THREE.CylinderGeometry(0.11, 0.15, 6.2, 6);
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.72 });
    const lampGeo = new THREE.BoxGeometry(0.55, 0.24, 1.25);
    this.streetLampMat = new THREE.MeshStandardMaterial({
      color: 0xfff8d6,
      emissive: 0xffd573,
      emissiveIntensity: 0.45,
      roughness: 0.2,
    });

    const poles = new THREE.InstancedMesh(poleGeo, poleMat, poleCount);
    const lamps = new THREE.InstancedMesh(lampGeo, this.streetLampMat, poleCount);

    // Subtle soft volumetric light-shaft cones under street lamps (single InstancedMesh draw call!)
    const shaftTex = createLightShaftTexture();
    this.disposableTextures.push(shaftTex);
    const shaftGeo = new THREE.ConeGeometry(2.6, 5.8, 12, 1, true);
    this.lampShaftMat = new THREE.MeshBasicMaterial({
      map: shaftTex,
      color: 0xffd788,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.lampShaftsMesh = new THREE.InstancedMesh(shaftGeo, this.lampShaftMat, poleCount);
    this.lampShaftsMesh.visible = false;

    poleTransforms.forEach((p, idx) => {
      _dummyQuat.setFromAxisAngle(_upAxis, p.rotY);
      _dummyPos.set(p.x, 3.2, p.z);
      _dummyScale.set(1, 1, 1);
      _dummyMat.compose(_dummyPos, _dummyQuat, _dummyScale);
      poles.setMatrixAt(idx, _dummyMat);

      const lx = p.x + Math.sin(p.rotY) * 0.48;
      const lz = p.z + Math.cos(p.rotY) * 0.48;
      _dummyPos.set(lx, 6.3, lz);
      _dummyMat.compose(_dummyPos, _dummyQuat, _dummyScale);
      lamps.setMatrixAt(idx, _dummyMat);

      _dummyPos.set(lx, 3.3, lz);
      _dummyMat.compose(_dummyPos, _dummyQuat, _dummyScale);
      this.lampShaftsMesh!.setMatrixAt(idx, _dummyMat);
    });
    poles.instanceMatrix.needsUpdate = true;
    lamps.instanceMatrix.needsUpdate = true;
    this.lampShaftsMesh.instanceMatrix.needsUpdate = true;
    poles.computeBoundingSphere();
    lamps.computeBoundingSphere();
    this.lampShaftsMesh.computeBoundingSphere();
    this.scene.add(poles, lamps, this.lampShaftsMesh);
  }

  private buildBridgesAndHighways(maxAniso: number): void {
    const hwySet = createRoadPbrSet(maxAniso, 1, 6);
    for (const tex of [hwySet.map, hwySet.roughnessMap, hwySet.bumpMap, hwySet.normalMap, hwySet.aoMap]) {
      tex.center.set(0.5, 0.5);
      tex.rotation = Math.PI / 2;
    }
    this.disposableTextures.push(hwySet.map, hwySet.roughnessMap, hwySet.bumpMap, hwySet.normalMap, hwySet.aoMap);
    const roadMat = new THREE.MeshStandardMaterial({
      map: hwySet.map,
      roughnessMap: hwySet.roughnessMap,
      bumpMap: hwySet.bumpMap,
      normalMap: hwySet.normalMap,
      aoMap: hwySet.aoMap,
      aoMapIntensity: 0.72,
      normalScale: new THREE.Vector2(0.22, 0.22),
      bumpScale: 0.012,
      roughness: 0.92,
      metalness: 0.0,
      envMapIntensity: 0.42,
    });
    this.registerWetSurface(roadMat, 0.92, 0.2, 0.42, 1.45);
    const railMat = new THREE.MeshStandardMaterial({ color: 0xb7b5ad, roughness: 0.72, metalness: 0.22 });
    const pillarMat = new THREE.MeshStandardMaterial({ color: 0x5c6166, roughness: 0.88 });

    // Elevated Highway Bridges crossing the river with smooth ExtrudeGeometry sloped ramps & full-length guardrails
    const deckLen = BRIDGE_DECK_MAX_X - BRIDGE_DECK_MIN_X;
    const deckCenterX = (BRIDGE_DECK_MIN_X + BRIDGE_DECK_MAX_X) * 0.5;
    const westRampLen = BRIDGE_DECK_MIN_X - BRIDGE_RAMP_WEST_START;
    const eastRampLen = BRIDGE_RAMP_EAST_END - BRIDGE_DECK_MAX_X;
    const deckThick = 0.52;
    const railH = 1.15;
    const railW = 0.5;
    const curbMat = new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.78, metalness: 0.14 });

    // Helper to extrude a wedge ramp spanning [x0..x1] from top height y0 to y1 across width zSpan
    const makeRampGeo = (x0: number, y0: number, x1: number, y1: number, zSpan: number, thick: number): THREE.ExtrudeGeometry => {
      const s = new THREE.Shape();
      s.moveTo(x0, y0 - thick);
      s.lineTo(x1, y1 - thick);
      s.lineTo(x1, y1);
      s.lineTo(x0, y0);
      s.closePath();
      const g = new THREE.ExtrudeGeometry(s, { depth: zSpan, bevelEnabled: false });
      g.translate(0, 0, -zSpan * 0.5);
      return g;
    };

    const westRampGeo = ensureUv1(makeRampGeo(BRIDGE_RAMP_WEST_START, BRIDGE_BASE_Y, BRIDGE_DECK_MIN_X, BRIDGE_DECK_Y, BRIDGE_HALF_W * 2, deckThick));
    const eastRampGeo = ensureUv1(makeRampGeo(BRIDGE_DECK_MAX_X, BRIDGE_DECK_Y, BRIDGE_RAMP_EAST_END, BRIDGE_BASE_Y, BRIDGE_HALF_W * 2, deckThick));

    // Sloped guardrail walls matching ramp angle exactly (keeps vehicles & players from falling off ramps!)
    const makeRampRailGeo = (x0: number, y0: number, x1: number, y1: number): THREE.ExtrudeGeometry => {
      const s = new THREE.Shape();
      s.moveTo(x0, y0 - 0.18);
      s.lineTo(x1, y1 - 0.18);
      s.lineTo(x1, y1 + railH);
      s.lineTo(x0, y0 + railH);
      s.closePath();
      const g = new THREE.ExtrudeGeometry(s, { depth: railW, bevelEnabled: false });
      g.translate(0, 0, -railW * 0.5);
      return g;
    };
    const westRailGeo = makeRampRailGeo(BRIDGE_RAMP_WEST_START, BRIDGE_BASE_Y, BRIDGE_DECK_MIN_X, BRIDGE_DECK_Y);
    const eastRailGeo = makeRampRailGeo(BRIDGE_DECK_MAX_X, BRIDGE_DECK_Y, BRIDGE_RAMP_EAST_END, BRIDGE_BASE_Y);

    const westRampAngle = Math.atan2(BRIDGE_DECK_Y - BRIDGE_BASE_Y, westRampLen);
    const westRampSlopeLen = Math.hypot(westRampLen, BRIDGE_DECK_Y - BRIDGE_BASE_Y);
    const eastRampAngle = -Math.atan2(BRIDGE_DECK_Y - BRIDGE_BASE_Y, eastRampLen);
    const eastRampSlopeLen = Math.hypot(eastRampLen, BRIDGE_DECK_Y - BRIDGE_BASE_Y);
    const westSurfaceGeo = ensureUv1(new THREE.PlaneGeometry(westRampSlopeLen, BRIDGE_HALF_W * 2));
    const eastSurfaceGeo = ensureUv1(new THREE.PlaneGeometry(eastRampSlopeLen, BRIDGE_HALF_W * 2));

    for (const bz of BRIDGE_Z_CENTERS) {
      // Main flat elevated bridge deck (top surface strictly at BRIDGE_DECK_Y = 1.0)
      const deck = new THREE.Mesh(ensureUv1(new THREE.BoxGeometry(deckLen, deckThick, BRIDGE_HALF_W * 2)), roadMat);
      deck.position.set(deckCenterX, BRIDGE_DECK_Y - deckThick * 0.5, bz);
      deck.receiveShadow = true;
      deck.castShadow = true;
      this.scene.add(deck);

      // Solid concrete wedge ramps underneath (zero seam gap with ground or deck)
      const wRamp = new THREE.Mesh(westRampGeo, pillarMat);
      wRamp.position.set(0, 0, bz);
      wRamp.receiveShadow = true;
      const eRamp = new THREE.Mesh(eastRampGeo, pillarMat);
      eRamp.position.set(0, 0, bz);
      eRamp.receiveShadow = true;
      this.scene.add(wRamp, eRamp);

      // Crisp un-stretched asphalt driving surface strips flush on top of both sloped ramps
      const wSurf = new THREE.Mesh(westSurfaceGeo, roadMat);
      wSurf.rotation.order = 'ZYX';
      wSurf.rotation.x = -Math.PI / 2;
      wSurf.rotation.z = westRampAngle;
      wSurf.position.set((BRIDGE_RAMP_WEST_START + BRIDGE_DECK_MIN_X) * 0.5, (BRIDGE_BASE_Y + BRIDGE_DECK_Y) * 0.5 + 0.008, bz);
      wSurf.receiveShadow = true;

      const eSurf = new THREE.Mesh(eastSurfaceGeo, roadMat);
      eSurf.rotation.order = 'ZYX';
      eSurf.rotation.x = -Math.PI / 2;
      eSurf.rotation.z = eastRampAngle;
      eSurf.position.set((BRIDGE_DECK_MAX_X + BRIDGE_RAMP_EAST_END) * 0.5, (BRIDGE_BASE_Y + BRIDGE_DECK_Y) * 0.5 + 0.008, bz);
      eSurf.receiveShadow = true;
      this.scene.add(wSurf, eSurf);

      // Side concrete guardrails on flat deck + both sloped ramps
      for (const side of [-1, 1]) {
        const rz = bz + side * (BRIDGE_HALF_W - railW * 0.45);
        const flatRail = new THREE.Mesh(new THREE.BoxGeometry(deckLen, railH + 0.18, railW), railMat);
        flatRail.position.set(deckCenterX, BRIDGE_DECK_Y + railH * 0.5 - 0.09, rz);
        flatRail.castShadow = true;
        flatRail.receiveShadow = true;

        const cap = new THREE.Mesh(new THREE.BoxGeometry(deckLen, 0.14, railW + 0.12), curbMat);
        cap.position.set(deckCenterX, BRIDGE_DECK_Y + railH + 0.02, rz);

        const wRail = new THREE.Mesh(westRailGeo, railMat);
        wRail.position.set(0, 0, rz);
        const eRail = new THREE.Mesh(eastRailGeo, railMat);
        eRail.position.set(0, 0, rz);
        this.scene.add(flatRail, cap, wRail, eRail);

        // Full-span solid AABB guardrail collider covering west ramp + main deck + east ramp!
        this.colliders.push({
          minX: BRIDGE_RAMP_WEST_START,
          maxX: BRIDGE_RAMP_EAST_END,
          minZ: rz - railW * 0.72,
          maxZ: rz + railW * 0.72,
        });
      }

      // Cross-beam under-deck girders & support piers down into the river
      for (const px of [52, 66, 80]) {
        const beam = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.55, BRIDGE_HALF_W * 2 - 0.4), pillarMat);
        beam.position.set(px, BRIDGE_DECK_Y - deckThick - 0.25, bz);
        this.scene.add(beam);
        if (px === 52 || px === 80 || px === 66) {
          for (const sz of [-4.4, 4.4]) {
            const pier = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.15, 3.0, 10), pillarMat);
            pier.position.set(px, BRIDGE_DECK_Y - deckThick - 1.8, bz + sz);
            this.scene.add(pier);
          }
        }
      }

      // Keep west/east ramp approaches flush with downtown & coastal highway
      const approachW = new THREE.Mesh(ensureUv1(new THREE.PlaneGeometry(140, 14)), roadMat);
      approachW.rotation.x = -Math.PI / 2;
      approachW.position.set(-28, 0.016, bz);
      approachW.receiveShadow = true;
      this.scene.add(approachW);

      const apronE = new THREE.Mesh(ensureUv1(new THREE.PlaneGeometry(16, 14)), roadMat);
      apronE.rotation.x = -Math.PI / 2;
      apronE.position.set(96, 0.016, bz);
      apronE.receiveShadow = true;
      this.scene.add(apronE);
    }

    // Main East-Side coastal highway running N-S from Military Base → Industrial → Airport
    const eastSet = createRoadPbrSet(maxAniso, 1, 14);
    this.disposableTextures.push(eastSet.map, eastSet.roughnessMap, eastSet.bumpMap, eastSet.normalMap, eastSet.aoMap);
    const eastHwyMat = new THREE.MeshStandardMaterial({
      map: eastSet.map,
      roughnessMap: eastSet.roughnessMap,
      bumpMap: eastSet.bumpMap,
      normalMap: eastSet.normalMap,
      aoMap: eastSet.aoMap,
      aoMapIntensity: 0.72,
      normalScale: new THREE.Vector2(0.22, 0.22),
      bumpScale: 0.012,
      roughness: 0.92,
      metalness: 0.0,
      envMapIntensity: 0.42,
    });
    this.registerWetSurface(eastHwyMat, 0.92, 0.2, 0.42, 1.45);
    const eastHwy = new THREE.Mesh(ensureUv1(new THREE.PlaneGeometry(14, 340)), eastHwyMat);
    eastHwy.rotation.x = -Math.PI / 2;
    eastHwy.position.set(92, 0.02, -5);
    eastHwy.receiveShadow = true;
    this.scene.add(eastHwy);

    // Outer highway loop connecting Rural & Safe House
    const southHwy = new THREE.Mesh(ensureUv1(new THREE.PlaneGeometry(240, 14)), roadMat);
    southHwy.rotation.x = -Math.PI / 2;
    southHwy.position.set(-28, 0.015, 86);
    southHwy.receiveShadow = true;
    this.scene.add(southHwy);
  }

  private buildMilitaryBase(maxAniso: number): void {
    const mb = WORLD3D_ZONES.military;
    const w = mb.xMax - mb.xMin;
    const d = mb.zMax - mb.zMin;
    const cx = (mb.xMin + mb.xMax) * 0.5;
    const cz = (mb.zMin + mb.zMax) * 0.5;

    const wallPbr = createIndustrialWallPbrSet(maxAniso, 3, 1);
    this.disposableTextures.push(wallPbr.map, wallPbr.roughnessMap, wallPbr.bumpMap, wallPbr.normalMap, wallPbr.aoMap);

    // Concrete Army Base compound ground
    const baseFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(w, d),
      new THREE.MeshStandardMaterial({ color: 0x525c4e, roughness: 0.94 })
    );
    baseFloor.rotation.x = -Math.PI / 2;
    baseFloor.position.set(cx, 0.02, cz);
    this.scene.add(baseFloor);

    // Painted military runway & Helipad H
    const runway = new THREE.Mesh(
      new THREE.PlaneGeometry(58, 13),
      new THREE.MeshStandardMaterial({ color: 0x2c3238, roughness: 0.92 })
    );
    runway.rotation.x = -Math.PI / 2;
    runway.position.set(142, 0.05, -148);
    this.scene.add(runway);

    const pad = new THREE.Mesh(
      new THREE.CylinderGeometry(8.5, 8.5, 0.12, 18),
      new THREE.MeshStandardMaterial({ color: 0x374151, roughness: 0.9 })
    );
    pad.position.set(154, 0.06, -96);
    this.scene.add(pad);
    const padRing = new THREE.Mesh(
      new THREE.RingGeometry(6.8, 7.6, 18),
      new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide })
    );
    padRing.rotation.x = -Math.PI / 2;
    padRing.position.set(154, 0.14, -96);
    this.scene.add(padRing);

    // Perimeter Boundary Wall + Barbed Wire rails (open Main Gate on West side!)
    const wallMat = new THREE.MeshStandardMaterial({
      color: 0x737b70,
      map: wallPbr.map,
      roughnessMap: wallPbr.roughnessMap,
      normalMap: wallPbr.normalMap,
      aoMap: wallPbr.aoMap,
      aoMapIntensity: 0.8,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughness: 0.95,
    });
    const wireMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.4, metalness: 0.85 });

    const addWall = (x: number, z: number, lenX: number, lenZ: number) => {
      const wall = new THREE.Mesh(ensureUv1(new THREE.BoxGeometry(lenX, 4.4, lenZ)), wallMat);
      wall.position.set(x, 2.2, z);
      wall.receiveShadow = true;
      wall.castShadow = !this.isWeakDevice;
      this.scene.add(wall);
      const wire = new THREE.Mesh(new THREE.BoxGeometry(lenX, 0.55, lenZ * 0.65), wireMat);
      wire.position.set(x, 4.85, z);
      this.scene.add(wire);
      this.colliders.push({
        minX: x - lenX * 0.5,
        maxX: x + lenX * 0.5,
        minZ: z - lenZ * 0.5,
        maxZ: z + lenZ * 0.5,
      });
    };
    addWall(cx, mb.zMin, w, 1.4); // North wall
    addWall(cx, mb.zMax, w, 1.4); // South wall
    addWall(mb.xMax, cz, 1.4, d); // East wall
    addWall(mb.xMin, -153, 1.4, 38); // West wall north of gate
    addWall(mb.xMin, -91, 1.4, 38); // West wall south of gate

    // Main Gate Archway
    const gateBar = new THREE.Mesh(
      new THREE.BoxGeometry(2.2, 1.4, 26),
      new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.5 })
    );
    gateBar.position.set(mb.xMin, 6.2, mb.gateZ);
    this.scene.add(gateBar);

    // Hangar & Barracks inside base (weathered ribbed metal/concrete PBR)
    const hangarMat = new THREE.MeshStandardMaterial({
      color: 0x52614b,
      map: wallPbr.map,
      roughnessMap: wallPbr.roughnessMap,
      normalMap: wallPbr.normalMap,
      aoMap: wallPbr.aoMap,
      aoMapIntensity: 0.8,
      normalScale: new THREE.Vector2(0.65, 0.65),
      roughness: 0.88,
      metalness: 0.16,
    });
    const hangar = new THREE.Mesh(ensureUv1(new THREE.BoxGeometry(24, 9, 14)), hangarMat);
    hangar.position.set(148, 4.5, -162);
    hangar.castShadow = !this.isWeakDevice;
    hangar.receiveShadow = true;
    this.scene.add(hangar);
    this.colliders.push({ minX: 136, maxX: 160, minZ: -169, maxZ: -155 });

    const barracks = new THREE.Mesh(ensureUv1(new THREE.BoxGeometry(20, 6.5, 10)), hangarMat);
    barracks.position.set(122, 3.25, -86);
    barracks.castShadow = !this.isWeakDevice;
    barracks.receiveShadow = true;
    this.scene.add(barracks);
    this.colliders.push({ minX: 112, maxX: 132, minZ: -91, maxZ: -81 });

    // 4 Corner Watchtowers with rotating amber searchlights
    const towerCorners: [number, number][] = [
      [mb.xMin + 5, mb.zMin + 5],
      [mb.xMax - 5, mb.zMin + 5],
      [mb.xMin + 5, mb.zMax - 5],
      [mb.xMax - 5, mb.zMax - 5],
    ];
    for (const [tx, tz] of towerCorners) {
      const tw = buildWatchtowerModel();
      tw.group.position.set(tx, 0, tz);
      this.scene.add(tw.group);
      this.watchtowerBeams.push(tw.lightBeam);
      this.registerCullable(tw.group, tx, tz, 200);
      this.colliders.push({ minX: tx - 2.1, maxX: tx + 2.1, minZ: tz - 2.1, maxZ: tz + 2.1 });
    }
  }

  private buildIndustrialZone(maxAniso: number): void {
    const iz = WORLD3D_ZONES.industrial;
    const pad = new THREE.Mesh(
      new THREE.PlaneGeometry(iz.xMax - iz.xMin, iz.zMax - iz.zMin),
      new THREE.MeshStandardMaterial({ color: 0x494b50, roughness: 0.96 })
    );
    pad.rotation.x = -Math.PI / 2;
    pad.position.set((iz.xMin + iz.xMax) * 0.5, 0.02, (iz.zMin + iz.zMax) * 0.5);
    pad.receiveShadow = true;
    this.scene.add(pad);

    const indPbr = createIndustrialWallPbrSet(maxAniso, 2, 1);
    this.disposableTextures.push(indPbr.map, indPbr.roughnessMap, indPbr.bumpMap, indPbr.normalMap, indPbr.aoMap);

    const factoryMat = new THREE.MeshStandardMaterial({
      color: 0x62646e,
      map: indPbr.map,
      roughnessMap: indPbr.roughnessMap,
      normalMap: indPbr.normalMap,
      aoMap: indPbr.aoMap,
      aoMapIntensity: 0.82,
      normalScale: new THREE.Vector2(0.7, 0.7),
      roughness: 0.84,
      metalness: 0.25,
    });
    const stackMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.75 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.75 });

    // Big Steel Works Warehouse + Smokestacks
    const f1 = new THREE.Mesh(ensureUv1(new THREE.BoxGeometry(28, 12, 22)), factoryMat);
    f1.position.set(126, 6, -34);
    f1.castShadow = !this.isWeakDevice;
    f1.receiveShadow = true;
    this.scene.add(f1);
    this.registerCullable(f1, 126, -34, 185);
    this.colliders.push({ minX: 112, maxX: 140, minZ: -45, maxZ: -23 });

    for (const sx of [154, 162]) {
      const stack = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 2.2, 28, 10), stackMat);
      stack.position.set(sx, 14, -36);
      const band = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.65, 3, 10), whiteMat);
      band.position.set(sx, 22, -36);
      this.scene.add(stack, band);
      this.circleColliders.push({ x: sx, z: -36, r: 2.3 });
    }

    // Colorful stacked shipping containers with corrugated PBR texture set
    const containerColors = [0xdc2626, 0x2563eb, 0xea580c, 0x0d9488];
    const containerGeo = ensureUv1(new THREE.BoxGeometry(9.5, 3.6, 3.8));
    let ci = 0;
    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < 4; col++) {
        const cMat = new THREE.MeshStandardMaterial({
          color: containerColors[ci % containerColors.length],
          map: indPbr.map,
          roughnessMap: indPbr.roughnessMap,
          normalMap: indPbr.normalMap,
          aoMap: indPbr.aoMap,
          aoMapIntensity: 0.75,
          normalScale: new THREE.Vector2(0.55, 0.55),
          roughness: 0.65,
          metalness: 0.28,
        });
        const box = new THREE.Mesh(containerGeo, cMat);
        const cx = 114 + col * 14;
        const cz = 6 + row * 8.5;
        box.position.set(cx, 1.8, cz);
        box.receiveShadow = true;
        box.castShadow = !this.isWeakDevice;
        this.scene.add(box);
        this.registerCullable(box, cx, cz, 165);
        this.colliders.push({ minX: cx - 4.75, maxX: cx + 4.75, minZ: cz - 1.9, maxZ: cz + 1.9 });
        ci++;
      }
    }
  }

  private buildAirportAndStuntZone(maxAniso: number): void {
    const ap = WORLD3D_ZONES.airport;
    const tarmacPbr = createConcretePbrSet(maxAniso, 6, 9);
    const termPbr = createIndustrialWallPbrSet(maxAniso, 3, 1);
    this.disposableTextures.push(
      tarmacPbr.map, tarmacPbr.roughnessMap, tarmacPbr.bumpMap, tarmacPbr.normalMap, tarmacPbr.aoMap,
      termPbr.map, termPbr.roughnessMap, termPbr.bumpMap, termPbr.normalMap, termPbr.aoMap
    );
    const tarmacMat = new THREE.MeshStandardMaterial({
      color: 0x525760,
      map: tarmacPbr.map,
      roughnessMap: tarmacPbr.roughnessMap,
      normalMap: tarmacPbr.normalMap,
      aoMap: tarmacPbr.aoMap,
      aoMapIntensity: 0.72,
      roughness: 0.94,
      metalness: 0.04,
      envMapIntensity: 0.45,
    });
    this.registerWetSurface(tarmacMat, 0.94, 0.25, 0.45, 1.32);

    const tarmac = new THREE.Mesh(
      ensureUv1(new THREE.PlaneGeometry(ap.xMax - ap.xMin, ap.zMax - ap.zMin)),
      tarmacMat
    );
    tarmac.rotation.x = -Math.PI / 2;
    tarmac.position.set((ap.xMin + ap.xMax) * 0.5, 0.02, (ap.zMin + ap.zMax) * 0.5);
    tarmac.receiveShadow = true;
    this.scene.add(tarmac);

    // Long runway stripes
    const stripeMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
    for (let sz = 54; sz <= 156; sz += 14) {
      const s = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 7.5), stripeMat);
      s.rotation.x = -Math.PI / 2;
      s.position.set(152, 0.05, sz);
      this.scene.add(s);
    }

    // Airport Terminal & ATC Tower with PBR textures + glossy control tower glass
    const term = new THREE.Mesh(
      ensureUv1(new THREE.BoxGeometry(16, 8, 36)),
      new THREE.MeshStandardMaterial({
        color: 0x1e6b9c,
        map: termPbr.map,
        roughnessMap: termPbr.roughnessMap,
        normalMap: termPbr.normalMap,
        aoMap: termPbr.aoMap,
        aoMapIntensity: 0.75,
        roughness: 0.52,
        metalness: 0.35,
      })
    );
    term.position.set(108, 4, 72);
    term.receiveShadow = true;
    term.castShadow = !this.isWeakDevice;
    this.scene.add(term);
    this.colliders.push({ minX: 100, maxX: 116, minZ: 54, maxZ: 90 });

    const atc = new THREE.Mesh(
      ensureUv1(new THREE.CylinderGeometry(2.2, 3.2, 22, 12)),
      new THREE.MeshStandardMaterial({
        color: 0xe2e8f0,
        map: termPbr.map,
        roughnessMap: termPbr.roughnessMap,
        normalMap: termPbr.normalMap,
        aoMap: termPbr.aoMap,
        aoMapIntensity: 0.7,
        roughness: 0.58,
      })
    );
    atc.position.set(112, 11, 108);
    atc.castShadow = !this.isWeakDevice;
    this.scene.add(atc);
    const atcTop = new THREE.Mesh(
      new THREE.CylinderGeometry(4.2, 3.2, 3.4, 12),
      new THREE.MeshPhysicalMaterial({ color: 0x0e7fb0, roughness: 0.1, metalness: 0.88, clearcoat: 0.9 })
    );
    atcTop.position.set(112, 23, 108);
    this.scene.add(atcTop);
    this.circleColliders.push({ x: 112, z: 108, r: 3.2 });

    // 2 Parked Passenger Airplanes on apron (with solid fuselage colliders)
    const p1 = buildParkedPlaneModel(this.contactShadowTex);
    p1.position.set(126, 0, 68);
    p1.rotation.y = Math.PI * 0.5;
    this.scene.add(p1);
    this.registerCullable(p1, 126, 68, 210);
    this.colliders.push({ minX: 118, maxX: 134, minZ: 64.5, maxZ: 71.5 });

    const p2 = buildParkedPlaneModel(this.contactShadowTex);
    p2.position.set(128, 0, 124);
    p2.rotation.y = Math.PI * 0.5;
    this.scene.add(p2);
    this.registerCullable(p2, 128, 124, 210);
    this.colliders.push({ minX: 120, maxX: 136, minZ: 120.5, maxZ: 127.5 });

    // BIG MEGA STUNT RAMPS (Airport + Central City!)
    const rampConfigs: { x: number; z: number; yaw: number; dirZ: 1 | -1 }[] = [
      { x: 152, z: 86, yaw: 0, dirZ: 1 },
      { x: 152, z: 136, yaw: Math.PI, dirZ: -1 },
      { x: -24, z: 86, yaw: Math.PI * 0.5, dirZ: 1 },
    ];
    for (const rc of rampConfigs) {
      const ramp = buildMegaRampModel(7.6, 4.6, 16);
      ramp.position.set(rc.x, 0, rc.z);
      ramp.rotation.y = rc.yaw;
      this.scene.add(ramp);
      this.ramps.push({
        x: rc.x,
        z: rc.z,
        halfW: 4.0,
        halfL: 8.0,
        height: 4.6,
        dirZ: rc.dirZ,
        yaw: rc.yaw,
      });
    }
  }

  private buildSafeHouseVilla(maxAniso: number): void {
    const sh = WORLD3D_ZONES.safeHouse;
    const lawnPbr = createParkGrassPbrSet(maxAniso);
    const villaPbr = createIndustrialWallPbrSet(maxAniso, 2, 1);
    this.disposableTextures.push(
      lawnPbr.map, lawnPbr.roughnessMap, lawnPbr.bumpMap, lawnPbr.normalMap, lawnPbr.aoMap,
      villaPbr.map, villaPbr.roughnessMap, villaPbr.bumpMap, villaPbr.normalMap, villaPbr.aoMap
    );
    const lawn = new THREE.Mesh(
      ensureUv1(new THREE.PlaneGeometry(sh.xMax - sh.xMin, sh.zMax - sh.zMin)),
      new THREE.MeshStandardMaterial({
        map: lawnPbr.map,
        roughnessMap: lawnPbr.roughnessMap,
        normalMap: lawnPbr.normalMap,
        aoMap: lawnPbr.aoMap,
        aoMapIntensity: 0.78,
        roughness: 0.96,
      })
    );
    lawn.rotation.x = -Math.PI / 2;
    lawn.position.set((sh.xMin + sh.xMax) * 0.5, 0.02, (sh.zMin + sh.zMax) * 0.5);
    lawn.receiveShadow = true;
    this.scene.add(lawn);

    // White Modern Indian Villa with PBR stucco & warm night window lights
    const villa = new THREE.Mesh(
      ensureUv1(new THREE.BoxGeometry(20, 8.5, 13)),
      new THREE.MeshStandardMaterial({
        color: 0xf4f2ed,
        map: villaPbr.map,
        roughnessMap: villaPbr.roughnessMap,
        normalMap: villaPbr.normalMap,
        aoMap: villaPbr.aoMap,
        aoMapIntensity: 0.7,
        roughness: 0.72,
      })
    );
    villa.position.set(-76, 4.25, 136);
    villa.castShadow = !this.isWeakDevice;
    villa.receiveShadow = true;
    this.scene.add(villa);
    const trim = new THREE.Mesh(
      new THREE.BoxGeometry(21.2, 0.8, 14.2),
      new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.52 })
    );
    trim.position.set(-76, 8.7, 136);
    this.scene.add(trim);
    this.colliders.push({ minX: -86, maxX: -66, minZ: 129.5, maxZ: 142.5 });

    // Swimming pool
    const pool = new THREE.Mesh(
      new THREE.PlaneGeometry(11, 6.5),
      new THREE.MeshPhysicalMaterial({ color: 0x1ea8c4, roughness: 0.08, metalness: 0.45, clearcoat: 0.9 })
    );
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(-80, 0.06, 110);
    this.scene.add(pool);

    // Green glowing Garage Save/Park Pad
    const garagePad = new THREE.Mesh(
      new THREE.RingGeometry(3.8, 4.6, 20),
      new THREE.MeshBasicMaterial({ color: 0x22c55e, side: THREE.DoubleSide })
    );
    garagePad.rotation.x = -Math.PI / 2;
    garagePad.position.set(sh.garageX, 0.08, sh.garageZ);
    this.scene.add(garagePad);

    // Cyan Health Refill Pad
    const healPad = new THREE.Mesh(
      new THREE.RingGeometry(2.6, 3.2, 18),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide })
    );
    healPad.rotation.x = -Math.PI / 2;
    healPad.position.set(sh.healX, 0.08, sh.healZ);
    this.scene.add(healPad);
  }

  private buildRuralZone(maxAniso: number): void {
    const farmPbr = createParkGrassPbrSet(maxAniso);
    const hutPbr = createIndustrialWallPbrSet(maxAniso, 2, 1);
    this.disposableTextures.push(
      farmPbr.map, farmPbr.roughnessMap, farmPbr.bumpMap, farmPbr.normalMap, farmPbr.aoMap,
      hutPbr.map, hutPbr.roughnessMap, hutPbr.bumpMap, hutPbr.normalMap, hutPbr.aoMap
    );
    const farmMat = new THREE.MeshStandardMaterial({
      color: 0xb6b88e,
      map: farmPbr.map,
      roughnessMap: farmPbr.roughnessMap,
      normalMap: farmPbr.normalMap,
      aoMap: farmPbr.aoMap,
      aoMapIntensity: 0.72,
      roughness: 0.96,
    });
    const farm = new THREE.Mesh(ensureUv1(new THREE.PlaneGeometry(92, 62)), farmMat);
    farm.rotation.x = -Math.PI / 2;
    farm.position.set(-148, 0.01, 134);
    farm.receiveShadow = true;
    this.scene.add(farm);

    // Rural Dhaba hut along south highway with weathered wall PBR
    const hut = new THREE.Mesh(
      ensureUv1(new THREE.BoxGeometry(14, 5, 9)),
      new THREE.MeshStandardMaterial({
        color: 0xb8753e,
        map: hutPbr.map,
        roughnessMap: hutPbr.roughnessMap,
        normalMap: hutPbr.normalMap,
        aoMap: hutPbr.aoMap,
        aoMapIntensity: 0.75,
        roughness: 0.88,
      })
    );
    hut.position.set(-14, 2.5, 118);
    hut.castShadow = !this.isWeakDevice;
    hut.receiveShadow = true;
    this.scene.add(hut);
    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(9.5, 4, 4),
      new THREE.MeshStandardMaterial({ color: 0xa15a1c, roughness: 0.92 })
    );
    roof.position.set(-14, 7, 118);
    roof.rotation.y = Math.PI * 0.25;
    this.scene.add(roof);
    this.colliders.push({ minX: -21, maxX: -7, minZ: 113.5, maxZ: 122.5 });
  }

  /**
   * Instanced grass tufts (Central Park, Safe House lawn, Rural zone) and concrete
   * jersey road barriers (highway shoulders & military gate) — 2 total draw calls!
   */
  private buildInstancedGrassAndBarriers(): void {
    // 1. Instanced Grass Blade Tufts (subtle color/scale variation)
    const grassSpots: [number, number, number][] = [];
    let seed = 7331;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    // Central Park lawn
    for (let i = 0; i < 64; i++) {
      const gx = (rand() - 0.5) * 26;
      const gz = (rand() - 0.5) * 26;
      if (Math.hypot(gx, gz) < 5.6) continue;
      grassSpots.push([gx, 0.26, gz]);
    }
    // Safe House lawn
    for (let i = 0; i < 42; i++) {
      const gx = -94 + rand() * 44;
      const gz = 98 + rand() * 46;
      if (gx > -88 && gx < -64 && gz > 105 && gz < 144) continue;
      grassSpots.push([gx, 0.04, gz]);
    }
    // Rural farm fields
    for (let i = 0; i < 74; i++) {
      grassSpots.push([-188 + rand() * 82, 0.04, 106 + rand() * 54]);
    }

    const bladeGeo = new THREE.ConeGeometry(0.14, 0.62, 4);
    const bladeMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.92,
      metalness: 0.0,
    });
    const grassMesh = new THREE.InstancedMesh(bladeGeo, bladeMat, grassSpots.length);
    const grassTints = [0x4c7438, 0x5c8541, 0x6c9149, 0x3e632f];
    grassSpots.forEach(([x, y, z], idx) => {
      const s = 0.72 + rand() * 0.68;
      _dummyQuat.setFromAxisAngle(_upAxis, rand() * Math.PI * 2);
      _dummyPos.set(x, y + 0.22 * s, z);
      _dummyScale.set(s, s, s);
      _dummyMat.compose(_dummyPos, _dummyQuat, _dummyScale);
      grassMesh.setMatrixAt(idx, _dummyMat);
      _tmpColor.setHex(grassTints[idx % grassTints.length]);
      grassMesh.setColorAt(idx, _tmpColor);
    });
    grassMesh.instanceMatrix.needsUpdate = true;
    if (grassMesh.instanceColor) grassMesh.instanceColor.needsUpdate = true;
    grassMesh.computeBoundingSphere();
    this.scene.add(grassMesh);

    // 2. Instanced Concrete Roadside Barriers along East Hwy & Military Gate approach
    const barrierCoords: [number, number, number][] = [];
    for (let bz = -152; bz <= 148; bz += 16) {
      if (Math.abs(bz + 122) < 10 || Math.abs(bz + 24) < 10 || Math.abs(bz - 24) < 10) continue;
      barrierCoords.push([84.6, bz, Math.PI * 0.5]);
    }
    for (let bx = 94; bx >= 46; bx -= 8) {
      barrierCoords.push([bx, -130.6, 0]);
      barrierCoords.push([bx, -113.4, 0]);
    }
    const barGeo = new THREE.BoxGeometry(2.6, 0.88, 0.62);
    const barMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.9,
      metalness: 0.05,
    });
    const barMesh = new THREE.InstancedMesh(barGeo, barMat, barrierCoords.length);
    barMesh.receiveShadow = true;
    barMesh.castShadow = !this.isWeakDevice;
    barrierCoords.forEach(([x, z, rotY], idx) => {
      _dummyQuat.setFromAxisAngle(_upAxis, rotY);
      _dummyPos.set(x, 0.44, z);
      _dummyScale.set(1, 1, 1);
      _dummyMat.compose(_dummyPos, _dummyQuat, _dummyScale);
      barMesh.setMatrixAt(idx, _dummyMat);
      _tmpColor.setHex(idx % 2 === 0 ? 0xcfcac0 : 0xc29e4a);
      barMesh.setColorAt(idx, _tmpColor);
    });
    barMesh.instanceMatrix.needsUpdate = true;
    if (barMesh.instanceColor) barMesh.instanceColor.needsUpdate = true;
    barMesh.computeBoundingSphere();
    this.scene.add(barMesh);

    // 3. Instanced Bushes / Shrubs across parks, Safe House, river banks & rural zone
    const bushSpots: [number, number, number][] = [];
    for (let i = 0; i < 18; i++) {
      const ang = (i / 18) * Math.PI * 2;
      bushSpots.push([Math.cos(ang) * 13.8, 0.28, Math.sin(ang) * 13.8]);
    }
    for (let bz = -165; bz <= 165; bz += 14) {
      if (Math.abs(bz + 122) < 12 || Math.abs(bz + 24) < 12 || Math.abs(bz - 24) < 12) continue;
      bushSpots.push([46.8 + (rand() - 0.5) * 2.2, 0.16, bz]);
      bushSpots.push([90.8 + (rand() - 0.5) * 2.2, 0.16, bz]);
    }
    for (let i = 0; i < 32; i++) {
      bushSpots.push([-184 + rand() * 82, 0.05, 100 + rand() * 68]);
    }
    const bushGeo = new THREE.SphereGeometry(0.9, 10, 8);
    bushGeo.scale(1.18, 0.72, 1.12);
    const bushMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0.0 });
    const bushMesh = new THREE.InstancedMesh(bushGeo, bushMat, bushSpots.length);
    const bushTints = [0x3b6930, 0x4b7938, 0x2f5a29, 0x588242];
    bushSpots.forEach(([x, y, z], idx) => {
      const s = 0.78 + rand() * 0.58;
      _dummyQuat.setFromAxisAngle(_upAxis, rand() * Math.PI * 2);
      _dummyPos.set(x, y + 0.34 * s, z);
      _dummyScale.set(s, s * (0.85 + rand() * 0.3), s);
      _dummyMat.compose(_dummyPos, _dummyQuat, _dummyScale);
      bushMesh.setMatrixAt(idx, _dummyMat);
      _tmpColor.setHex(bushTints[idx % bushTints.length]);
      bushMesh.setColorAt(idx, _tmpColor);
    });
    bushMesh.instanceMatrix.needsUpdate = true;
    if (bushMesh.instanceColor) bushMesh.instanceColor.needsUpdate = true;
    bushMesh.computeBoundingSphere();
    this.scene.add(bushMesh);

    // 4. Instanced Rocks / Stones scattered along river banks, military perimeter & rural fields
    const rockSpots: [number, number, number][] = [];
    for (let bz = -170; bz <= 170; bz += 13) {
      if (Math.abs(bz + 122) < 12 || Math.abs(bz + 24) < 12 || Math.abs(bz - 24) < 12) continue;
      rockSpots.push([49.2 + (rand() - 0.5) * 3.0, 0.12, bz + (rand() - 0.5) * 5]);
      rockSpots.push([88.8 + (rand() - 0.5) * 3.0, 0.12, bz + (rand() - 0.5) * 5]);
    }
    for (let i = 0; i < 28; i++) {
      rockSpots.push([-180 + rand() * 90, 0.04, 102 + rand() * 72]);
    }
    const rockGeo = new THREE.DodecahedronGeometry(0.55, 1);
    const rockMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.94, metalness: 0.04 });
    const rockMesh = new THREE.InstancedMesh(rockGeo, rockMat, rockSpots.length);
    const rockTints = [0x827b70, 0x938c7e, 0x6f6a61, 0x7b7569];
    rockSpots.forEach(([x, y, z], idx) => {
      const s = 0.65 + rand() * 1.1;
      _dummyQuat.setFromEuler(new THREE.Euler(rand() * 0.6, rand() * Math.PI * 2, rand() * 0.6));
      _dummyPos.set(x, y + 0.16 * s, z);
      _dummyScale.set(s * 1.25, s * 0.68, s);
      _dummyMat.compose(_dummyPos, _dummyQuat, _dummyScale);
      rockMesh.setMatrixAt(idx, _dummyMat);
      _tmpColor.setHex(rockTints[idx % rockTints.length]);
      rockMesh.setColorAt(idx, _tmpColor);
    });
    rockMesh.instanceMatrix.needsUpdate = true;
    if (rockMesh.instanceColor) rockMesh.instanceColor.needsUpdate = true;
    rockMesh.computeBoundingSphere();
    this.scene.add(rockMesh);
  }

  private registerWetSurface(
    mat: THREE.MeshStandardMaterial,
    baseRoughness: number,
    wetRoughness: number,
    baseEnv: number,
    wetEnv: number
  ): void {
    this.wetSurfaceMats.push({
      mat,
      baseRoughness,
      wetRoughness,
      baseEnv,
      wetEnv,
      baseColor: mat.color.clone(),
    });
  }

  /**
   * Distant Digital Set Extension outside WORLD_LIMIT (r = 215-295m, zero collisions, no shadows):
   * high-rise skyline silhouettes with warm night window glow strips, mountain ridge ring,
   * distant suspension bridge pylons, and fort/tower silhouette.
   */
  private buildWfcExpansionDistrict(maxAniso: number): void {
    // 2x4 Wave Function Collapse western neighborhood cleanly outside downtown (-109) & north of rural zone (z>=86)
    const cols = 2;
    const rows = 4;
    const tileSpan = 32;
    const originX = -176;
    const originZ = -64;
    const roadW = 10;

    const cells = generateWfcCityGrid(cols, rows, 4077);

    const wfcRoadSet = createRoadPbrSet(maxAniso, 1, 2);
    const wfcSwSet = createSidewalkPbrSet(maxAniso, 2, 2);
    const wfcGrassSet = createParkGrassPbrSet(maxAniso);
    this.disposableTextures.push(
      wfcRoadSet.map, wfcRoadSet.roughnessMap, wfcRoadSet.bumpMap, wfcRoadSet.normalMap, wfcRoadSet.aoMap,
      wfcSwSet.map, wfcSwSet.roughnessMap, wfcSwSet.bumpMap, wfcSwSet.normalMap, wfcSwSet.aoMap,
      wfcGrassSet.map, wfcGrassSet.roughnessMap, wfcGrassSet.bumpMap, wfcGrassSet.normalMap, wfcGrassSet.aoMap
    );

    const roadMat = new THREE.MeshStandardMaterial({
      map: wfcRoadSet.map,
      roughnessMap: wfcRoadSet.roughnessMap,
      bumpMap: wfcRoadSet.bumpMap,
      normalMap: wfcRoadSet.normalMap,
      aoMap: wfcRoadSet.aoMap,
      aoMapIntensity: 0.78,
      normalScale: new THREE.Vector2(0.28, 0.28),
      roughness: 0.88,
      metalness: 0.04,
      envMapIntensity: 0.6,
    });
    this.registerWetSurface(roadMat, 0.88, 0.2, 0.6, 1.35);

    const sidewalkMat = new THREE.MeshStandardMaterial({
      map: wfcSwSet.map,
      roughnessMap: wfcSwSet.roughnessMap,
      bumpMap: wfcSwSet.bumpMap,
      normalMap: wfcSwSet.normalMap,
      aoMap: wfcSwSet.aoMap,
      aoMapIntensity: 0.85,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughness: 0.94,
      metalness: 0.0,
      envMapIntensity: 0.48,
    });
    this.registerWetSurface(sidewalkMat, 0.94, 0.34, 0.48, 1.1);

    const grassMat = new THREE.MeshStandardMaterial({
      map: wfcGrassSet.map,
      roughnessMap: wfcGrassSet.roughnessMap,
      bumpMap: wfcGrassSet.bumpMap,
      normalMap: wfcGrassSet.normalMap,
      aoMap: wfcGrassSet.aoMap,
      roughness: 0.96,
      metalness: 0.0,
      color: 0xc2c6ac,
    });

    const facadeSets = INDIAN_BUILDING_PALETTES.slice(0, 3).map((pal, idx) => {
      const pbr = createBuildingPbrSet(pal, 2 + (idx % 2), maxAniso);
      const awning = createAwningTexture(pal.awningA, pal.awningB);
      this.disposableTextures.push(pbr.map, pbr.roughnessMap, pbr.bumpMap, pbr.normalMap, pbr.aoMap, awning);
      if (pbr.emissiveMap) this.disposableTextures.push(pbr.emissiveMap);
      return { pbr, awning, trim: pal.trim };
    });

    const baseGeo = ensureUv1(new THREE.BoxGeometry(tileSpan, 0.2, tileSpan));
    const roadNSGeo = ensureUv1(new THREE.PlaneGeometry(roadW, tileSpan));
    const roadEWGeo = ensureUv1(new THREE.PlaneGeometry(tileSpan, roadW));
    const plazaGrassGeo = ensureUv1(new THREE.BoxGeometry(tileSpan - 6, 0.08, tileSpan - 6));
    const benchMat = new THREE.MeshStandardMaterial({ color: 0x6b4b32, roughness: 0.86, metalness: 0.05 });
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c402d, roughness: 0.94, metalness: 0.0 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x4b6e3c, roughness: 0.9, metalness: 0.0 });

    const group = new THREE.Group();

    const addRoadStrip = (cx: number, cz: number, ns: boolean) => {
      const r = new THREE.Mesh(ns ? roadNSGeo : roadEWGeo, roadMat);
      r.rotation.x = -Math.PI / 2;
      r.position.set(cx, 0.21, cz);
      r.receiveShadow = true;
      group.add(r);
    };

    const addHalfRoad = (cx: number, cz: number, dir: 'N' | 'E' | 'S' | 'W') => {
      const isNS = dir === 'N' || dir === 'S';
      const geo = isNS
        ? ensureUv1(new THREE.PlaneGeometry(roadW, tileSpan * 0.5 + roadW * 0.5))
        : ensureUv1(new THREE.PlaneGeometry(tileSpan * 0.5 + roadW * 0.5, roadW));
      const m = new THREE.Mesh(geo, roadMat);
      m.rotation.x = -Math.PI / 2;
      const off = (tileSpan * 0.5 - roadW * 0.5) * 0.5;
      m.position.set(
        cx + (dir === 'E' ? off : dir === 'W' ? -off : 0),
        0.21,
        cz + (dir === 'S' ? off : dir === 'N' ? -off : 0)
      );
      m.receiveShadow = true;
      group.add(m);
    };

    const addWfcBuilding = (cx: number, cz: number, w: number, h: number, d: number, seed: number) => {
      const fs = facadeSets[seed % facadeSets.length];
      const bld = buildIndianBuilding(
        w,
        h,
        d,
        fs.pbr.map,
        fs.awning,
        fs.trim,
        seed % 2 === 0,
        {
          roughnessMap: fs.pbr.roughnessMap,
          bumpMap: fs.pbr.bumpMap,
          normalMap: fs.pbr.normalMap,
          aoMap: fs.pbr.aoMap,
          emissiveMap: fs.pbr.emissiveMap,
        },
        this.cityInteriorMat ?? undefined
      );
      bld.position.set(cx, 0.2, cz);
      bld.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          const mats = Array.isArray((child as THREE.Mesh).material)
            ? ((child as THREE.Mesh).material as THREE.Material[])
            : [(child as THREE.Mesh).material as THREE.Material];
          for (const m of mats) {
            if (m instanceof THREE.MeshStandardMaterial && m.userData?.isNightWindow && !this.nightWindowMats.includes(m)) {
              this.nightWindowMats.push(m);
            }
          }
        }
      });
      this.scene.add(bld);
      this.registerCullable(bld, cx, cz, 235);
      this.colliders.push({
        minX: cx - w * 0.5,
        maxX: cx + w * 0.5,
        minZ: cz - d * 0.5,
        maxZ: cz + d * 0.5,
      });
    };

    for (const cell of cells) {
      const cx = originX + (cell.gx + 0.5) * tileSpan;
      const cz = originZ + (cell.gz + 0.5) * tileSpan;
      const seed = Math.floor(cell.variantSeed * 1000);

      const tileBase = new THREE.Mesh(baseGeo, sidewalkMat);
      tileBase.position.set(cx, 0.08, cz);
      tileBase.receiveShadow = true;
      group.add(tileBase);

      if (cell.kind === 'straight_ns') {
        addRoadStrip(cx, cz, true);
        addWfcBuilding(cx - 10.5, cz, 8.2, 9 + (seed % 4) * 2.6, 11.5, seed);
        addWfcBuilding(cx + 10.5, cz, 8.2, 8 + ((seed + 2) % 4) * 2.4, 11.5, seed + 1);
      } else if (cell.kind === 'straight_ew') {
        addRoadStrip(cx, cz, false);
        addWfcBuilding(cx, cz - 10.5, 11.5, 9 + (seed % 4) * 2.5, 8.2, seed);
        addWfcBuilding(cx, cz + 10.5, 11.5, 8 + ((seed + 1) % 4) * 2.2, 8.2, seed + 2);
      } else if (cell.kind === 'cross') {
        addRoadStrip(cx, cz, true);
        addRoadStrip(cx, cz, false);
      } else if (cell.kind === 'corner_ne') {
        addHalfRoad(cx, cz, 'N');
        addHalfRoad(cx, cz, 'E');
        addWfcBuilding(cx - 8.5, cz + 8.5, 9.5, 10 + (seed % 3) * 3, 9.5, seed);
      } else if (cell.kind === 'corner_nw') {
        addHalfRoad(cx, cz, 'N');
        addHalfRoad(cx, cz, 'W');
        addWfcBuilding(cx + 8.5, cz + 8.5, 9.5, 10 + (seed % 3) * 3, 9.5, seed);
      } else if (cell.kind === 'plaza') {
        const lawn = new THREE.Mesh(plazaGrassGeo, grassMat);
        lawn.position.set(cx, 0.22, cz);
        lawn.receiveShadow = true;
        group.add(lawn);
        for (const [tx, tz] of [[-7.5, -7.5], [7.5, -7.5], [-7.5, 7.5], [7.5, 7.5]]) {
          const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.34, 3.2, 7), trunkMat);
          trunk.position.set(cx + tx, 1.8, cz + tz);
          trunk.castShadow = true;
          group.add(trunk);
          const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(2.2, 1), leafMat);
          crown.position.set(cx + tx, 4.1, cz + tz);
          crown.castShadow = true;
          group.add(crown);
          this.colliders.push({
            minX: cx + tx - 0.5,
            maxX: cx + tx + 0.5,
            minZ: cz + tz - 0.5,
            maxZ: cz + tz + 0.5,
          });
        }
        const bench = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.55, 0.8), benchMat);
        bench.position.set(cx, 0.52, cz);
        group.add(bench);
      } else {
        // 'block' tile with varied dual or triple building footprints
        if (seed % 2 === 0) {
          addWfcBuilding(cx - 7.4, cz - 7.0, 10.8, 10 + (seed % 4) * 3.1, 10.8, seed);
          addWfcBuilding(cx + 7.4, cz + 6.8, 11.2, 8 + ((seed + 2) % 3) * 3.4, 11.2, seed + 1);
          addWfcBuilding(cx + 7.2, cz - 7.6, 8.6, 12 + (seed % 3) * 2.8, 8.6, seed + 2);
        } else {
          addWfcBuilding(cx, cz - 6.8, 18.5, 11 + (seed % 4) * 2.6, 9.6, seed);
          addWfcBuilding(cx - 6.2, cz + 7.4, 9.8, 9 + ((seed + 1) % 3) * 3.0, 9.8, seed + 1);
          addWfcBuilding(cx + 7.4, cz + 7.4, 9.2, 7 + (seed % 3) * 2.4, 9.2, seed + 2);
        }
      }

      // Link east border streets (rows 1 & 2) cleanly across the 3m gap to downtown edge (-109)
      if (cell.gx === cols - 1 && (cell.gz === 1 || cell.gz === 2)) {
        const apron = new THREE.Mesh(ensureUv1(new THREE.PlaneGeometry(5, roadW)), roadMat);
        apron.rotation.x = -Math.PI / 2;
        apron.position.set(-110, 0.21, cz);
        apron.receiveShadow = true;
        group.add(apron);
      }
    }

    this.scene.add(group);
  }

  private buildHorizonExtension(): void {
    const extGroup = new THREE.Group();
    // Distant skyscraper skyline with analytical ray-box Interior Mapping ShaderMaterial (1 InstancedMesh draw call!)
    const towerInterior = createInteriorMappingMaterial({
      cols: 4,
      rows: 9,
      lightCoverage: 0.48,
      opaqueFrame: true,
      frameColor: 0x3b4856,
    });
    this.horizonWindowMat = towerInterior.material;
    this.horizonInteriorUniforms = towerInterior.uniforms;

    const towerGeo = new THREE.BoxGeometry(1, 1, 1);
    const towerCount = 44;
    const towers = new THREE.InstancedMesh(towerGeo, this.horizonWindowMat, towerCount);
    towers.castShadow = false;
    towers.receiveShadow = false;

    for (let i = 0; i < towerCount; i++) {
      const ang = (i / towerCount) * Math.PI * 2 + (i % 3) * 0.04;
      const dist = 228 + (i % 5) * 11;
      const w = 14 + (i % 4) * 5;
      const d = 14 + ((i * 3) % 4) * 4;
      const h = 24 + ((i * 7) % 6) * 11;
      const tx = Math.cos(ang) * dist;
      const tz = Math.sin(ang) * dist;
      _dummyQuat.setFromAxisAngle(_upAxis, -ang);
      _dummyPos.set(tx, h * 0.5 - 1, tz);
      _dummyScale.set(w, h, d);
      _dummyMat.compose(_dummyPos, _dummyQuat, _dummyScale);
      towers.setMatrixAt(i, _dummyMat);
    }
    towers.instanceMatrix.needsUpdate = true;
    towers.computeBoundingSphere();
    towers.userData.isSharedInteriorMat = true;
    extGroup.add(towers);

    // Hydraulic-eroded 3-ring Geometry Clipmap mountain terrain with height/slope Texture Splatting & Rayleigh scattering
    this.terrainSystem = buildClipmapTerrainSystem();
    this.terrainSystem.group.traverse((obj) => {
      obj.userData.isTerrainClipmap = true;
    });
    this.scene.add(this.terrainSystem.group);

    // Distant suspension bridge pylons spanning the northern river mouth
    const pylonMat = new THREE.MeshStandardMaterial({ color: 0x7c858f, roughness: 0.82, metalness: 0.25 });
    for (const px of [52, 86]) {
      const pylon = new THREE.Mesh(new THREE.BoxGeometry(2.6, 44, 2.6), pylonMat);
      pylon.position.set(px, 21, -214);
      extGroup.add(pylon);
    }
    const crossBeam = new THREE.Mesh(new THREE.BoxGeometry(36, 2.2, 1.6), pylonMat);
    crossBeam.position.set(69, 34, -214);
    extGroup.add(crossBeam);

    // Distant fort/watch silhouette on far western ridge
    const fortMat = new THREE.MeshStandardMaterial({ color: 0x6f757c, roughness: 0.96, metalness: 0.0 });
    const fort = new THREE.Mesh(new THREE.CylinderGeometry(18, 22, 22, 8), fortMat);
    fort.position.set(-245, 10, -70);
    extGroup.add(fort);

    this.scene.add(extGroup);
  }

  /**
   * Lightweight rain streak FX using a single THREE.LineSegments draw call wrapping around camera.
   */
  private buildRainSystem(): void {
    const maxCount = 320;
    this.rainOffsets = new Float32Array(maxCount * 3);
    const positions = new Float32Array(maxCount * 6);
    for (let i = 0; i < maxCount; i++) {
      const i3 = i * 3;
      this.rainOffsets[i3] = (Math.random() - 0.5) * 32;
      this.rainOffsets[i3 + 1] = (Math.random() - 0.25) * 18;
      this.rainOffsets[i3 + 2] = (Math.random() - 0.5) * 32;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.rainMat = new THREE.LineBasicMaterial({
      color: 0xcbe4ff,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    this.rainLines = new THREE.LineSegments(geo, this.rainMat);
    this.rainLines.frustumCulled = false;
    this.rainLines.visible = false;
    this.scene.add(this.rainLines);
  }

  /**
   * GPU vertex-animated wind cloth flags & bazaar festival banners
   * (zero CPU vertex-loop overhead on Android WebView).
   */
  private buildWavingFlagsAndBanners(): void {
    const triTex = createFlagBannerTexture('tricolor');
    const milTex = createFlagBannerTexture('military');
    const bazTex = createFlagBannerTexture('bazaar');
    this.disposableTextures.push(triTex, milTex, bazTex);

    const triCloth = createWavingClothMaterial(triTex, 1.05);
    const milCloth = createWavingClothMaterial(milTex, 1.25);
    const bazCloth = createWavingClothMaterial(bazTex, 0.8);
    this.clothMats.push(triCloth.material, milCloth.material, bazCloth.material);
    this.clothUniforms.push(triCloth.uniforms, milCloth.uniforms, bazCloth.uniforms);

    const poleMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.35, metalness: 0.8 });

    const placeFlag = (x: number, y: number, z: number, poleH: number, fw: number, fh: number, mat: THREE.ShaderMaterial, rotY = 0) => {
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, poleH, 8), poleMat);
      mast.position.set(x, y + poleH * 0.5, z);
      mast.castShadow = true;
      this.scene.add(mast);

      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.8, roughness: 0.25 }));
      cap.position.set(x, y + poleH + 0.08, z);
      this.scene.add(cap);

      const geo = new THREE.PlaneGeometry(fw, fh, 10, 4);
      geo.translate(fw * 0.5, 0, 0); // pin uv.x == 0 right at the pole!
      const flag = new THREE.Mesh(geo, mat);
      flag.position.set(x, y + poleH - fh * 0.52, z);
      flag.rotation.y = rotY;
      flag.userData.isSharedClothMat = true;
      this.scene.add(flag);
    };

    // Iconic waving Tricolor & Military flags at key landmarks
    placeFlag(120, 0, -150, 12.5, 4.2, 2.3, triCloth.material, 0.25);
    placeFlag(136, 0, -118, 9.2, 3.2, 1.8, milCloth.material, -0.35);
    placeFlag(10, 0.24, 10, 8.8, 3.0, 1.7, triCloth.material, 0.1);
    placeFlag(-76, 0.2, 136, 7.6, 2.6, 1.45, triCloth.material, 0.45);

    // Overhead Bazaar festival cloth banners gently swaying across main market roads
    const bannerSpots: [number, number, number][] = [
      [-48, 6.2, 24],
      [-24, 6.4, -24],
      [-130, 6.0, -16],
    ];
    const bannerGeo = new THREE.PlaneGeometry(7.2, 1.15, 10, 2);
    for (const [bx, by, bz] of bannerSpots) {
      const m = new THREE.Mesh(bannerGeo, bazCloth.material);
      m.position.set(bx, by, bz);
      m.userData.isSharedClothMat = true;
      this.scene.add(m);
    }
  }

  /**
   * Glowing emissive Indian street signboards (HOTEL, CAFE, DOSA, CHAI, RADIO)
   * with metal support brackets (shiny steel) & emissiveMap synced to sunset/night.
   */
  private buildIndianNeonSigns(): void {
    const specs: {
      label: string;
      bg: string;
      glow: string;
      border: string;
      x: number;
      y: number;
      z: number;
      rotY: number;
      w?: number;
    }[] = [
      { label: 'HOTEL', bg: '#1e1024', glow: '#ff4d94', border: '#ff2e7a', x: -11.5, y: 6.2, z: 12.5, rotY: 0, w: 5.2 },
      { label: 'CHAI', bg: '#211409', glow: '#ffaa33', border: '#ff8800', x: 11.2, y: 5.4, z: 12.8, rotY: -Math.PI * 0.5, w: 4.4 },
      { label: 'DOSA', bg: '#0c1f1a', glow: '#34f5a8', border: '#10e08d', x: -11.4, y: 5.8, z: -12.6, rotY: Math.PI * 0.5, w: 4.6 },
      { label: 'CAFE', bg: '#0e192c', glow: '#4fd8ff', border: '#0ea5e9', x: 11.4, y: 6.4, z: -13.0, rotY: Math.PI, w: 4.6 },
      { label: 'RADIO', bg: '#1f0e29', glow: '#d96bff', border: '#c026d3', x: -36.5, y: 6.5, z: 12.5, rotY: 0, w: 5.0 },
      { label: 'HOTEL', bg: '#22101a', glow: '#ff5c72', border: '#f43f5e', x: -58.5, y: 6.2, z: -12.8, rotY: Math.PI * 0.5, w: 5.0 },
      { label: 'CHAI', bg: '#1f160a', glow: '#ffd166', border: '#f59e0b', x: -112.0, y: 5.8, z: 10.2, rotY: 0, w: 4.2 },
      { label: 'DOSA', bg: '#0d211d', glow: '#2dd4bf', border: '#14b8a6', x: -36.5, y: 5.6, z: -36.2, rotY: -Math.PI * 0.5, w: 4.4 },
      { label: 'CAFE', bg: '#111827', glow: '#60a5fa', border: '#3b82f6', x: 10.8, y: 5.8, z: 36.2, rotY: -Math.PI * 0.5, w: 4.4 },
      { label: 'RADIO', bg: '#220f24', glow: '#fb7185', border: '#ec4899', x: -58.5, y: 6.0, z: 36.2, rotY: Math.PI, w: 4.8 },
    ];

    const poleMat = new THREE.MeshStandardMaterial({
      color: 0x3b4454,
      roughness: 0.28,
      metalness: 0.88,
      envMapIntensity: 1.25,
    });
    const frameMat = new THREE.MeshStandardMaterial({
      color: 0x1e242e,
      roughness: 0.34,
      metalness: 0.84,
      envMapIntensity: 1.15,
    });

    const texCache = new Map<string, THREE.CanvasTexture>();
    const group = new THREE.Group();

    for (const s of specs) {
      const key = `${s.label}:${s.glow}`;
      let tex = texCache.get(key);
      if (!tex) {
        tex = createNeonSignTexture(s.label, s.bg, s.glow, s.border);
        this.disposableTextures.push(tex);
        texCache.set(key, tex);
      }
      const w = s.w ?? 4.6;
      const h = w * 0.38;

      const board = new THREE.Group();
      board.position.set(s.x, s.y, s.z);
      board.rotation.y = s.rotY;

      const signMat = new THREE.MeshStandardMaterial({
        map: tex,
        emissiveMap: tex,
        emissive: new THREE.Color(0xffffff),
        emissiveIntensity: 0.28,
        roughness: 0.32,
        metalness: 0.08,
      });
      this.neonSignMats.push(signMat);

      // Backing metal housing
      const housing = new THREE.Mesh(new THREE.BoxGeometry(w + 0.18, h + 0.18, 0.22), frameMat);
      board.add(housing);

      // Glowing front & back faces so signage reads cleanly down both street directions
      const faceGeo = new THREE.PlaneGeometry(w, h);
      const front = new THREE.Mesh(faceGeo, signMat);
      front.position.z = 0.12;
      const back = new THREE.Mesh(faceGeo, signMat);
      back.position.z = -0.12;
      back.rotation.y = Math.PI;
      board.add(front, back);

      // Metallic street post down to sidewalk edge
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, s.y, 6), poleMat);
      pole.position.set(0, -s.y * 0.5, 0);
      board.add(pole);

      group.add(board);
    }

    this.scene.add(group);
  }

  /**
   * Low-resolution rain-gated planar Reflector puddle overlay on downtown asphalt.
   * Hidden completely when dry or on Low graphics / software GL (zero runtime cost).
   */
  private buildWetRoadReflector(): void {
    const geo = new THREE.PlaneGeometry(118, 118);
    const puddleShader = {
      name: 'WetRoadPuddleReflectorShader',
      uniforms: {
        color: { value: new THREE.Color(0xd2e4ff) },
        tDiffuse: { value: null },
        textureMatrix: { value: new THREE.Matrix4() },
        uTime: { value: 0 },
        uOpacity: { value: 0 },
      },
      vertexShader: /* glsl */ `
        uniform mat4 textureMatrix;
        varying vec4 vUv;
        varying vec2 vWorldXZ;
        void main() {
          vec4 worldPos = modelMatrix * vec4(position, 1.0);
          vWorldXZ = worldPos.xz;
          vUv = textureMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 color;
        uniform sampler2D tDiffuse;
        uniform float uTime;
        uniform float uOpacity;
        varying vec4 vUv;
        varying vec2 vWorldXZ;

        float puddleNoise(vec2 p) {
          float n = sin(p.x * 0.18 + cos(p.y * 0.15)) * 0.45
                  + cos(p.y * 0.23 - sin(p.x * 0.21)) * 0.35
                  + sin((p.x + p.y) * 0.37) * 0.2;
          return n * 0.5 + 0.5;
        }

        void main() {
          // Organic puddle patches across the wet asphalt
          float patchMask = smoothstep(0.34, 0.72, puddleNoise(vWorldXZ));
          if (patchMask < 0.02) discard;

          // Subtle raindrop ripple distortion inside puddles
          vec2 rip = vec2(
            sin(vWorldXZ.x * 2.4 + uTime * 4.5) + cos(vWorldXZ.y * 3.1 - uTime * 3.8),
            cos(vWorldXZ.y * 2.6 + uTime * 4.1) - sin(vWorldXZ.x * 3.0 - uTime * 3.5)
          ) * 0.008;

          vec4 uv = vUv;
          uv.xy += rip * uv.w;
          vec4 base = texture2DProj(tDiffuse, uv);

          // Gentle edge fade so reflector blends seamlessly into surrounding roads
          float edge = smoothstep(58.0, 42.0, max(abs(vWorldXZ.x + 24.0), abs(vWorldXZ.y)));
          float alpha = uOpacity * patchMask * edge;
          gl_FragColor = vec4(base.rgb * color, alpha);
        }
      `,
    };

    const reflector = new Reflector(geo, {
      clipBias: 0.004,
      textureWidth: 256,
      textureHeight: 256,
      color: 0xcbe0ff,
      multisample: 0,
      shader: puddleShader,
    });
    reflector.rotation.x = -Math.PI / 2;
    reflector.position.set(-24, 0.026, 0);
    reflector.visible = false;
    reflector.userData.isPlanarReflector = true;

    const rMat = reflector.material as THREE.ShaderMaterial;
    rMat.transparent = true;
    rMat.depthWrite = false;
    rMat.polygonOffset = true;
    rMat.polygonOffsetFactor = -2;
    rMat.polygonOffsetUnits = -2;

    this.wetReflector = reflector;
    this.wetReflectorMat = rMat;
    this.scene.add(reflector);
  }

  /**
   * Pooled alpha-blended volumetric smoke puff sprites for explosions, crashes,
   * tire burnout drifts, and high-speed jet engine vapor exhaust trails.
   */
  private buildSmokeSystem(): void {
    this.smokeTex = createSmokePuffTexture();
    this.disposableTextures.push(this.smokeTex);
    const poolSize = 48;
    for (let i = 0; i < poolSize; i++) {
      const mat = new THREE.SpriteMaterial({
        map: this.smokeTex,
        color: 0xdad6ce,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      sprite.userData.isSmokeSprite = true;
      this.scene.add(sprite);
      this.smokePool.push({
        sprite,
        mat,
        active: false,
        life: 0,
        maxLife: 1,
        vx: 0,
        vy: 0,
        vz: 0,
        startScale: 1,
        endScale: 3,
        baseOpacity: 0.55,
      });
    }
  }

  private spawnSmokePuff(
    x: number,
    y: number,
    z: number,
    opts?: {
      count?: number;
      color?: number;
      startScale?: number;
      endScale?: number;
      life?: number;
      rise?: number;
      spread?: number;
      opacity?: number;
    }
  ): void {
    if (this.smokePool.length === 0) return;
    const rawCount = opts?.count ?? 1;
    const count = this.graphicsQuality === 'low' ? Math.min(1, rawCount) : this.graphicsQuality === 'medium' ? Math.ceil(rawCount * 0.65) : rawCount;
    const spread = opts?.spread ?? 0.6;
    const rise = opts?.rise ?? 2.4;
    const life = opts?.life ?? 1.1;
    const startScale = opts?.startScale ?? 0.85;
    const endScale = opts?.endScale ?? 3.1;
    const opacity = opts?.opacity ?? 0.52;
    const color = opts?.color ?? 0xd6d3cd;

    for (let i = 0; i < count; i++) {
      const idx = this.smokeCursor % this.smokeMaxActive;
      this.smokeCursor = (this.smokeCursor + 1) % this.smokeMaxActive;
      const p = this.smokePool[idx];
      if (!p) continue;
      p.active = true;
      p.maxLife = life * (0.8 + Math.random() * 0.45);
      p.life = p.maxLife;
      p.vx = (Math.random() - 0.5) * spread * 2.2;
      p.vy = rise * (0.7 + Math.random() * 0.6);
      p.vz = (Math.random() - 0.5) * spread * 2.2;
      p.startScale = startScale * (0.85 + Math.random() * 0.35);
      p.endScale = endScale * (0.85 + Math.random() * 0.35);
      p.baseOpacity = opacity;
      p.mat.color.setHex(color);
      p.mat.opacity = opacity;
      p.sprite.position.set(
        x + (Math.random() - 0.5) * spread,
        y + (Math.random() - 0.5) * spread * 0.4,
        z + (Math.random() - 0.5) * spread
      );
      p.sprite.scale.set(p.startScale, p.startScale, 1);
      p.sprite.visible = true;
    }
  }

  /**
   * Twin aerodynamic wingtip vortex ribbon lines updated when the Fighter Jet
   * flies fast or turns sharply.
   */
  private buildJetVortexTrails(): void {
    const mkLine = (pts: Float32Array) => {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pts, 3));
      const mat = new THREE.LineBasicMaterial({
        color: 0xeef6ff,
        transparent: true,
        opacity: 0.56,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const line = new THREE.Line(geo, mat);
      line.frustumCulled = false;
      line.visible = false;
      this.scene.add(line);
      return line;
    };
    this.vortexLeftLine = mkLine(this.vortexLeftPts);
    this.vortexRightLine = mkLine(this.vortexRightPts);
  }

  private hideJetVfx(v?: VehicleEntity | null): void {
    if (v) {
      if (v.rig.afterburnerGroup) v.rig.afterburnerGroup.visible = false;
      if (v.rig.vaporCone) v.rig.vaporCone.visible = false;
    }
    if (this.vortexLeftLine) this.vortexLeftLine.visible = false;
    if (this.vortexRightLine) this.vortexRightLine.visible = false;
    this.vortexActive = false;
    this.machTriggered = false;
    this.vaporConeTimer = 0;
  }

  /**
   * Subtle floating atmospheric dust motes around the camera + gentle golden-hour sun shafts
   * (zero harsh triangular cones — smooth radial/linear gradient additive alpha only).
   */
  private buildAtmosphericDustAndSunShafts(): void {
    const dustCount = this.isWeakDevice ? 90 : 180;
    const positions = new Float32Array(dustCount * 3);
    this.dustOffsets = new Float32Array(dustCount * 3);
    for (let i = 0; i < dustCount; i++) {
      const i3 = i * 3;
      const ox = (Math.random() - 0.5) * 64;
      const oy = 0.6 + Math.random() * 14;
      const oz = (Math.random() - 0.5) * 64;
      this.dustOffsets[i3] = ox;
      this.dustOffsets[i3 + 1] = oy;
      this.dustOffsets[i3 + 2] = oz;
      positions[i3] = ox;
      positions[i3 + 1] = oy;
      positions[i3 + 2] = oz;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const dustTex = createDustMoteTexture();
    this.disposableTextures.push(dustTex);
    this.dustMat = new THREE.PointsMaterial({
      map: dustTex,
      size: 0.42,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      color: 0xffebc2,
    });
    this.dustPoints = new THREE.Points(dustGeo, this.dustMat);
    this.dustPoints.frustumCulled = false;
    this.scene.add(this.dustPoints);

    // Crepuscular Rays / God Rays (6 wide soft beams: High=6, Medium=3, Low=0)
    const shaftTex = createLightShaftTexture();
    this.disposableTextures.push(shaftTex);
    this.sunShaftMat = new THREE.MeshBasicMaterial({
      map: shaftTex,
      color: 0xffe4aa,
      transparent: true,
      opacity: 0.08,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.sunShaftGroup = new THREE.Group();
    this.sunShaftMeshes = [];
    const shaftGeo = new THREE.PlaneGeometry(22, 84);
    const configs: [number, number, number, number][] = [
      [-24, 34, -30, 0.34],
      [4, 36, -22, 0.32],
      [30, 32, -34, 0.36],
      [-52, 40, -56, 0.38],
      [54, 38, -50, 0.31],
      [0, 42, -68, 0.35],
    ];
    for (const [sx, sy, sz, tilt] of configs) {
      const m = new THREE.Mesh(shaftGeo, this.sunShaftMat);
      m.position.set(sx, sy, sz);
      m.rotation.z = tilt;
      this.sunShaftGroup.add(m);
      this.sunShaftMeshes.push(m);
    }
    this.scene.add(this.sunShaftGroup);
  }

  private getGroundSurface(x: number, z: number): FootstepSurface {
    if (this.isInWater(x, z)) return 'water';
    // Central Park lawn
    if (Math.abs(x) <= 15 && Math.abs(z) <= 15) return 'grass';
    // Safe House lawn
    const sh = WORLD3D_ZONES.safeHouse;
    if (x >= sh.xMin && x <= sh.xMax && z >= sh.zMin && z <= sh.zMax) return 'grass';
    // Rural farm fields
    if (x <= -100 && z >= 94) return 'grass';
    // Check city roads & highways for asphalt vs sidewalk concrete
    if (
      Math.abs(x - 92) <= 7.5 ||
      Math.abs(z - 86) <= 7.5 ||
      Math.abs(z + 122) <= 8 ||
      Math.abs(z + 24) <= 8 ||
      Math.abs(z - 24) <= 8
    ) {
      return 'asphalt';
    }
    for (const rc of ROAD_CENTERS) {
      if (Math.abs(x - rc) <= ROAD_WIDTH * 0.52 || Math.abs(z - rc) <= ROAD_WIDTH * 0.52) {
        return 'asphalt';
      }
    }
    return 'concrete';
  }

  private getVehicleLabel(kind: VehicleKind): string {
    switch (kind) {
      case 'sports': return 'SUPERCAR';
      case 'bike': return 'DESI BIKE';
      case 'auto': return 'AUTO RICKSHAW';
      case 'police': return 'POLICE SUV';
      case 'tank': return 'ARMY TANK';
      case 'jeep': return 'ARMY JEEP';
      case 'jet': return 'FIGHTER JET';
      case 'heli': return 'ATTACK HELI';
      case 'hatch': return 'HATCHBACK';
      default: return 'SEDAN';
    }
  }

  private spawnVehicle(
    kind: VehicleKind,
    x: number,
    z: number,
    yaw: number,
    isNpc: boolean,
    colorHex?: number
  ): VehicleEntity {
    const palette = [0x2563eb, 0xf97316, 0xeab308, 0x10b981, 0x9333ea, 0xe11d48];
    const color = colorHex ?? palette[this.nextVehicleId % palette.length];
    let rig: VehicleRig;
    if (kind === 'sports') rig = buildSportsCarModel(this.contactShadowTex, color);
    else if (kind === 'bike') rig = buildBikeModel(this.contactShadowTex, color);
    else if (kind === 'tank') rig = buildArmyTankModel(this.contactShadowTex);
    else if (kind === 'jeep') rig = buildArmyJeepModel(this.contactShadowTex);
    else if (kind === 'jet') rig = buildFighterJetModel(this.contactShadowTex, this.vaporConeTex);
    else if (kind === 'heli') rig = buildAttackHeliModel(this.contactShadowTex);
    else rig = buildTrafficCarModel(this.contactShadowTex, kind, color);

    // Attach lightweight headlight cones to cars/bikes that don't already have one
    if (!rig.headlightCone && kind !== 'jet' && kind !== 'heli') {
      const cone = buildHeadlightCone(kind === 'bike' ? 0.6 : 1.5, rig.halfL - 0.15);
      cone.visible = this.isNight;
      rig.root.add(cone);
      rig.headlightCone = cone;
    }

    const spawnY = kind === 'jet' || kind === 'heli' ? 0 : this.getGroundHeight(x, z);
    rig.root.position.set(x, spawnY, z);
    rig.root.rotation.y = yaw;
    this.scene.add(rig.root);

    const maxHp = kind === 'tank' ? 280 : kind === 'police' ? 115 : kind === 'jeep' ? 130 : kind === 'jet' ? 160 : 80;
    const materials: THREE.MeshStandardMaterial[] = [];
    const origColors: number[] = [];
    rig.body.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = (obj as THREE.Mesh).material;
        if (m instanceof THREE.MeshStandardMaterial) {
          materials.push(m);
          origColors.push(m.color.getHex());
        }
      }
    });

    const entity: VehicleEntity = {
      id: this.nextVehicleId++,
      kind,
      label: this.getVehicleLabel(kind),
      rig,
      x,
      y: spawnY,
      z,
      vy: 0,
      yaw,
      quat: new THREE.Quaternion().setFromAxisAngle(_upAxis, yaw),
      rollRate: 0,
      speed: 0,
      hp: maxHp,
      maxHp,
      isNpc,
      isPolice: kind === 'police',
      isMilitary: kind === 'tank' || kind === 'jeep' || kind === 'jet' || kind === 'heli',
      laneAxis: Math.abs(Math.sin(yaw)) > 0.7 ? 'x' : 'z',
      laneDir: Math.sin(yaw) >= 0 && Math.cos(yaw) >= 0 ? 1 : -1,
      laneCoord: Math.abs(Math.sin(yaw)) > 0.7 ? z : x,
      laneRoadCenter: Math.abs(Math.sin(yaw)) > 0.7 ? z : x,
      laneMin: -92,
      laneMax: 92,
      stuckTimer: 0,
      turnCooldown: 0,
      baseSpeed: kind === 'auto' ? 7.5 : kind === 'police' ? 12.5 : kind === 'tank' ? 6.5 : 10,
      wheelAngle: 0,
      sirenPhase: Math.random() * Math.PI * 2,
      fireTimer: 1.5,
      hitFlash: 0,
      destroyed: false,
      destroyTimer: 0,
      paintHex: kind === 'police' || kind === 'auto' ? undefined : color,
      doorAngle: 0,
      doorTarget: 0,
      materials,
      origColors,
    };
    this.vehicles.push(entity);
    if (this.glbAssets) {
      this.tryUpgradeVehicleRig(entity);
    }
    return entity;
  }

  private spawnSoldier(x: number, z: number): void {
    const model = buildSoldierModel(this.contactShadowTex);
    // Cache cloned materials on each soldier so hit-flash only affects the struck soldier!
    const materials: THREE.MeshStandardMaterial[] = [];
    model.root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        if (mesh.material instanceof THREE.MeshStandardMaterial) {
          const cloned = mesh.material.clone();
          mesh.material = cloned;
          materials.push(cloned);
        }
      }
    });
    model.root.position.set(x, this.getGroundHeight(x, z), z);
    this.scene.add(model.root);
    this.soldiers.push({
      ...model,
      x,
      z,
      yaw: 0,
      hp: 60,
      phase: Math.random() * Math.PI * 2,
      fireTimer: 1.1 + Math.random() * 0.6,
      recoil: 0,
      hitFlash: 0,
      dead: false,
      deathTimer: 0,
      materials,
    });
  }

  private spawnInitialTraffic(): void {
    const configs: {
      axis: 'x' | 'z';
      road: number;
      offset: number;
      dir: 1 | -1;
      kind: VehicleKind;
      min: number;
      max: number;
    }[] = [
      // City E-W roads + bridge deck (-92..152)
      { axis: 'x', road: -24, offset: -40, dir: 1, kind: 'auto', min: -92, max: 150 },
      { axis: 'x', road: -24, offset: 30, dir: -1, kind: 'sedan', min: -92, max: 150 },
      { axis: 'x', road: 24, offset: -46, dir: 1, kind: 'hatch', min: -92, max: 150 },
      { axis: 'x', road: 24, offset: 58, dir: -1, kind: 'auto', min: -92, max: 150 },
      // South Highway (z = 86, strictly west of river)
      { axis: 'x', road: 86, offset: -64, dir: 1, kind: 'sedan', min: -112, max: 82 },
      { axis: 'x', road: 86, offset: 18, dir: -1, kind: 'hatch', min: -112, max: 82 },
      // City N-S roads (-82..78)
      { axis: 'z', road: -24, offset: -36, dir: 1, kind: 'auto', min: -82, max: 78 },
      { axis: 'z', road: -24, offset: 40, dir: -1, kind: 'sedan', min: -82, max: 78 },
      { axis: 'z', road: 24, offset: -14, dir: 1, kind: 'hatch', min: -82, max: 78 },
      { axis: 'z', road: 24, offset: 42, dir: -1, kind: 'auto', min: -82, max: 78 },
      // East Coastal Highway (x = 92, stops outside Military Gate at -108)
      { axis: 'z', road: 92, offset: -20, dir: 1, kind: 'sedan', min: -102, max: 132 },
      { axis: 'z', road: 92, offset: 72, dir: -1, kind: 'auto', min: -102, max: 132 },
    ];
    for (const c of configs) {
      const laneOffset = c.dir * 3.2;
      const x = c.axis === 'x' ? c.offset : c.road + laneOffset;
      const z = c.axis === 'x' ? c.road - laneOffset : c.offset;
      const yaw = c.axis === 'x' ? (c.dir === 1 ? Math.PI * 0.5 : -Math.PI * 0.5) : c.dir === 1 ? 0 : Math.PI;
      const v = this.spawnVehicle(c.kind, x, z, yaw, true);
      v.laneAxis = c.axis;
      v.laneDir = c.dir;
      v.laneRoadCenter = c.road;
      v.laneCoord = c.axis === 'x' ? z : x;
      v.laneMin = c.min;
      v.laneMax = c.max;
      // Ensure initial spawn is clear of any prop/pole
      const [rx, rz] = this.resolveBuildingCollision(v.x, v.z, Math.max(v.rig.halfW, v.rig.halfL * 0.65), false);
      v.x = rx;
      v.z = rz;
    }
    this.applyTrafficCap();
  }

  private applyTrafficCap(): void {
    let seenCivilian = 0;
    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      if (!v.isNpc || v.isPolice || v.isMilitary || v === this.activeVehicle || v.destroyed) {
        v.rig.root.visible = true;
        continue;
      }
      v.rig.root.visible = seenCivilian < this.trafficCap;
      seenCivilian++;
    }
  }

  private bindEvents(): void {
    const onResize = () => {
      if (this.disposed) return;
      const w = Math.max(1, this.container.clientWidth || window.innerWidth);
      const h = Math.max(1, this.container.clientHeight || window.innerHeight);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
      if (this.composer) {
        this.composer.setSize(w, h);
      }
      if (this.bloomPass) {
        this.bloomPass.resolution.set(Math.max(1, Math.floor(w * 0.5)), Math.max(1, Math.floor(h * 0.5)));
      }
    };
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    this.cleanupResize = () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      this.keys.add(e.code);
      if (e.code === 'Space' && !e.repeat) this.triggerJump();
      if (e.code === 'KeyE' && !e.repeat) this.triggerEnterExitVehicle();
      if (e.code === 'KeyR' && !e.repeat) {
        if (this.nearPoiId) this.triggerPoiAction();
        else this.triggerReload();
      }
      if ((e.code === 'KeyC' || e.code === 'ControlLeft') && !e.repeat && !this.activeVehicle) {
        this.toggleCrouch();
      }
      if (e.code === 'KeyQ' && !e.repeat && !this.activeVehicle) this.cycleWeapon();
      if (e.code === 'KeyF') this.fireHeld = true;
    };
    const onKeyUp = (e: KeyboardEvent) => {
      this.keys.delete(e.code);
      if (e.code === 'KeyF') this.fireHeld = false;
    };
    const onBlur = () => {
      this.keys.clear();
      this.fireHeld = false;
      this.joyX = 0;
      this.joyY = 0;
      this.rollInput = 0;
    };
    window.addEventListener('keydown', onKeyDown, { passive: false });
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    this.cleanupKeys = () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };

    const onLost = (e: Event) => {
      e.preventDefault();
      this.contextLost = true;
      this.emitHud();
    };
    const onRestored = () => {
      this.contextLost = false;
      this.emitHud();
    };
    const dom = this.renderer.domElement;
    dom.addEventListener('webglcontextlost', onLost);
    dom.addEventListener('webglcontextrestored', onRestored);
    this.cleanupCtx = () => {
      dom.removeEventListener('webglcontextlost', onLost);
      dom.removeEventListener('webglcontextrestored', onRestored);
    };
  }

  // Public API for React UI
  public setJoystick(x: number, y: number): void {
    this.joyX = x;
    this.joyY = y;
  }

  public setRollInput(dir: -1 | 0 | 1): void {
    this.rollInput = dir;
  }

  public rotateCamera(deltaX: number, deltaY: number): void {
    const sensScale = this.adsActive ? Math.max(0.24, this.camera.fov / 55) : 1;
    const minPitch = this.adsActive ? -0.26 : 0.14;
    const maxPitch = this.adsActive ? 0.96 : 0.92;
    this.camYaw -= deltaX * 0.0068 * sensScale;
    this.camPitch = THREE.MathUtils.clamp(this.camPitch + deltaY * 0.0046 * sensScale, minPitch, maxPitch);
    this.camTimeSinceDrag = 0;
  }

  public canUseScope(weaponId: Weapon3DId = this.inventory.equippedWeapon): boolean {
    return weaponId === 'sniper' || weaponId === 'ak47' || weaponId === 'rpg';
  }

  public setAdsActive(active: boolean): void {
    const allow = active && !this.activeVehicle && this.inventory.equippedWeapon !== 'unarmed';
    if (this.adsActive === allow) return;
    this.adsActive = allow;
    if (allow) {
      this.pyaw = this.camYaw;
      this.playerRig.root.rotation.y = this.pyaw;
      this.camPitch = THREE.MathUtils.clamp(this.camPitch, -0.2, 0.72);
    } else if (!this.activeVehicle) {
      this.playerRig.root.visible = true;
    }
    this.emitHud();
  }

  public toggleAds(): boolean {
    this.setAdsActive(!this.adsActive);
    return this.adsActive;
  }

  public setFireHeld(held: boolean): void {
    this.fireHeld = held;
    if (held) this.tryFire();
  }

  public setCrouching(active: boolean): void {
    const allow = active && !this.activeVehicle && !this.vehicleAnim && this.playerDeadTimer <= 0 && !this.inWater;
    if (this.playerCrouching === allow) return;
    this.playerCrouching = allow;
    this.crouchEntered = false;
    this.emitHud();
  }

  public toggleCrouch(): boolean {
    this.setCrouching(!this.playerCrouching);
    return this.playerCrouching;
  }

  public triggerReload(): void {
    if (this.activeVehicle || this.vehicleAnim || this.playerDeadTimer > 0) return;
    if (this.playerReloadTimer > 0) return;
    const eq = this.inventory.equippedWeapon;
    if (eq === 'unarmed') return;
    this.audio.unlock();
    this.playerReloadTimer = this.mixamoActions?.reload
      ? Math.min(2.0, this.mixamoActions.reload.getClip().duration * 0.72)
      : 1.25;
    this.fireCooldown = Math.max(this.fireCooldown, this.playerReloadTimer * 0.85);
    this.fireHeld = false;
    this.showToast('RELOADING...', '#38bdf8');
    if (this.mixamoReady) {
      this.transitionMixamoClip('reload', 0.1, 1.35, true);
    }
    this.emitHud();
  }

  private transitionMixamoClip(
    nextKey: PlayerFbxClipKey,
    fadeDuration = 0.16,
    timeScale = 1.0,
    forceRestart = false
  ): void {
    if (!this.mixamoActions || !this.playerMixer) return;
    const nextAction = this.mixamoActions[nextKey];
    if (!nextAction) return;

    if (this.currentMixamoClip === nextKey && !forceRestart) {
      nextAction.timeScale = timeScale;
      return;
    }

    const prevKey = this.currentMixamoClip;
    const prevAction = prevKey ? this.mixamoActions[prevKey] : undefined;

    nextAction.enabled = true;
    nextAction.timeScale = timeScale;
    nextAction.reset();

    if (prevAction && prevAction !== nextAction) {
      prevAction.crossFadeTo(nextAction, fadeDuration, false);
      nextAction.play();
    } else {
      nextAction.fadeIn(fadeDuration).play();
    }
    this.currentMixamoClip = nextKey;
  }

  private startPlayerDeath(reason: string): void {
    if (this.playerDeadTimer > 0) return;
    this.playerDeadTimer = this.mixamoActions?.death
      ? Math.min(3.1, this.mixamoActions.death.getClip().duration)
      : 1.4;
    this.playerDeathReason = reason;
    this.playerCrouching = false;
    this.playerReloadTimer = 0;
    this.fireHeld = false;
    this.adsActive = false;
    this.vehicleAnim = null;
    if (this.activeVehicle) {
      if (this.activeVehicle.rig.rider) this.activeVehicle.rig.rider.visible = false;
      this.activeVehicle = null;
      this.playerRig.root.visible = true;
    }
    this.showToast('WASTED!', '#f87171');
    if (this.mixamoReady) {
      this.transitionMixamoClip('death', 0.14, 1.0, true);
    }
    this.emitHud();
  }

  public setOnOpenShop(cb: ((shopType: 'gun' | 'jewellery') => void) | null): void {
    this.onOpenShopCallback = cb;
  }

  public triggerPoiAction(): void {
    if (!this.nearPoiId) return;
    const poi = this.pois.find((p) => p.id === this.nearPoiId);
    if (!poi) return;
    this.audio.unlock();

    if (poi.kind === 'gunshop') {
      this.onOpenShopCallback?.('gun');
      return;
    }
    if (poi.kind === 'jewellery') {
      this.onOpenShopCallback?.('jewellery');
      return;
    }
    if (poi.kind === 'bank' || poi.kind === 'shop') {
      if (this.activeRob) {
        this.showToast('Robbery already in progress!', '#fde047');
        return;
      }
      if (poi.cooldownRemaining > 0) {
        this.showToast(`Closed · Ready in ${Math.ceil(poi.cooldownRemaining)}s`, '#fbbf24');
        return;
      }
      const reward = Math.round((poi.rewardMin + Math.random() * (poi.rewardMax - poi.rewardMin)) / 500) * 500;
      this.activeRob = {
        poiId: poi.id,
        label: poi.label,
        elapsed: 0,
        durationSec: poi.robDurationSec,
        reward,
      };
      this.addWantedHeat(poi.wantedLevel);
      this.wantedStars = Math.max(this.wantedStars, poi.wantedLevel);
      this.ensurePolicePursuers();
      this.audio.playErrorBuzz();
      this.showToast(
        poi.kind === 'bank'
          ? `BANK ALARM! Hold inside vault ${poi.robDurationSec}s (${poi.wantedLevel}★)`
          : `ROBBERY! Hold near register ${poi.robDurationSec}s`,
        '#f87171'
      );
      this.emitHud();
      return;
    }
    if (poi.kind === 'sidemission' && poi.missionKind) {
      this.startSideMission(poi.missionKind);
    }
  }

  public startSideMission(kind: 'delivery' | 'eliminate' | 'race'): void {
    if (this.activeSideMission) {
      this.showToast('Finish active side mission first!', '#fbbf24');
      return;
    }
    if (kind === 'delivery') {
      // Spawn VIP yellow sports car cleanly in the nearest open road lane (never buried in sidewalk!)
      const carX = this.px;
      const carZ = Math.abs(this.pz - 24) < 16 ? 21.5 : this.pz + 4.5;
      const car = this.spawnVehicle('sports', carX, carZ, Math.PI * 0.5, false, 0xf59e0b);
      this.activeSideMission = {
        id: 'side_delivery',
        kind: 'delivery',
        title: 'VIP Car Delivery',
        detail: 'Drive gold sports car to Safe House Villa',
        reward: 15000,
        targets: [{ x: -62, z: 118 }],
        targetIdx: 0,
        spawnedSoldiers: [],
        spawnedCar: car,
      };
      this.showToast('MISSION: Deliver gold sports car to Villa (+₹15,000)', '#fde047');
    } else if (kind === 'eliminate') {
      const spawned: SoldierEntity[] = [];
      const spots: [number, number][] = [
        [36, 44],
        [42, 50],
        [34, 58],
        [44, 62],
      ];
      for (const [sx, sz] of spots) {
        this.spawnSoldier(sx, sz);
        spawned.push(this.soldiers[this.soldiers.length - 1]);
      }
      this.activeSideMission = {
        id: 'side_eliminate',
        kind: 'eliminate',
        title: 'Waterfront Gang Sweep',
        detail: 'Eliminate all 4 armed gang guards',
        reward: 18000,
        targets: [{ x: 38, z: 54 }],
        targetIdx: 0,
        spawnedSoldiers: spawned,
      };
      this.showToast('MISSION: Eliminate 4 enemies (+₹18,000)', '#fb7185');
    } else {
      const cps = [
        { x: 24, z: 24 },
        { x: 69, z: 24 },
        { x: 92, z: -24 },
        { x: -24, z: -24 },
      ];
      this.activeSideMission = {
        id: 'side_race',
        kind: 'race',
        title: 'City Checkpoint Run',
        detail: 'Hit all 4 glowing checkpoints fast',
        reward: 14000,
        targets: cps,
        targetIdx: 0,
        spawnedSoldiers: [],
      };
      this.showToast('RACE STARTED: Hit 4 checkpoints (+₹14,000)', '#38bdf8');
    }
    this.audio.playCheatSuccess();
    this.emitHud();
  }

  public cycleWeapon(): void {
    const owned = this.inventory.ownedWeapons;
    if (owned.length <= 1) return;
    const idx = owned.indexOf(this.inventory.equippedWeapon);
    const next = owned[(idx + 1) % owned.length];
    this.setWeapon(next);
  }

  public setWeapon(id: Weapon3DId): void {
    if (!this.inventory.ownedWeapons.includes(id)) return;
    this.inventory.equippedWeapon = id;
    saveInventory3D(this.inventory);
    this.syncPlayerWeaponModel();
    if (id === 'unarmed' || (this.adsActive && !this.canUseScope(id))) {
      this.adsActive = false;
      if (!this.activeVehicle) this.playerRig.root.visible = true;
    }
    const spec = getWeapon3DSpec(id);
    this.audio.playDialBeep('2');
    this.showToast(`EQUIPPED: ${spec.shortLabel}`, '#fde047');
    this.emitHud();
  }

  private syncPlayerWeaponModel(): void {
    attachWeaponToRightHand(this.playerRig, this.inventory.equippedWeapon);
  }

  private checkAimTarget(): boolean {
    const eq = this.inventory.equippedWeapon;
    if (eq === 'unarmed' || this.activeVehicle) return false;
    const spec = getWeapon3DSpec(eq);
    const maxRange = spec.range;
    const fwdX = Math.sin(this.camYaw);
    const fwdZ = Math.cos(this.camYaw);

    for (let i = 0; i < this.soldiers.length; i++) {
      const s = this.soldiers[i];
      if (s.dead) continue;
      const dx = s.x - this.px;
      const dz = s.z - this.pz;
      const ahead = dx * fwdX + dz * fwdZ;
      if (ahead <= 0.6 || ahead > maxRange) continue;
      const lateral = Math.abs(dx * fwdZ - dz * fwdX);
      if (lateral <= 1.35 + ahead * 0.032) return true;
    }

    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      if (v === this.activeVehicle || v.destroyed || !v.rig.root.visible) continue;
      const dx = v.x - this.px;
      const dz = v.z - this.pz;
      const ahead = dx * fwdX + dz * fwdZ;
      if (ahead <= 1.2 || ahead > maxRange) continue;
      const lateral = Math.abs(dx * fwdZ - dz * fwdX);
      const halfSpan = Math.max(v.rig.halfW, v.rig.halfL * 0.75) + 0.55;
      if (lateral <= halfSpan + ahead * 0.028) return true;
    }
    return false;
  }

  public buyWeaponItem(id: Weapon3DId): { ok: boolean; message: string } {
    const spec = GUN_SHOP_ITEMS.find((w) => w.id === id);
    if (!spec) return { ok: false, message: 'Weapon not found' };
    if (this.inventory.ownedWeapons.includes(id)) {
      this.setWeapon(id);
      return { ok: true, message: `${spec.shortLabel} equipped!` };
    }
    if (this.cash < spec.price) {
      this.audio.playErrorBuzz();
      return { ok: false, message: `Need ₹${spec.price.toLocaleString('en-IN')}` };
    }
    this.awardCash(-spec.price);
    this.inventory.ownedWeapons = [...this.inventory.ownedWeapons, id];
    this.inventory.ammo[id] = Math.max(this.inventory.ammo[id] ?? 0, spec.startAmmo);
    this.inventory.equippedWeapon = id;
    saveInventory3D(this.inventory);
    this.syncPlayerWeaponModel();
    this.audio.playCash();
    this.showToast(`BOUGHT ${spec.shortLabel}!`, '#4ade80');
    this.emitHud();
    return { ok: true, message: `Bought ${spec.label}! (+${spec.startAmmo} ammo)` };
  }

  public buyAmmoPack(id: Weapon3DId): { ok: boolean; message: string } {
    const spec = GUN_SHOP_ITEMS.find((w) => w.id === id);
    if (!spec) return { ok: false, message: 'Item not found' };
    if (!this.inventory.ownedWeapons.includes(id)) {
      return { ok: false, message: 'Buy the weapon first!' };
    }
    if (id === 'pistol') {
      this.inventory.ammo.pistol = 999;
      return { ok: true, message: 'Pistol has unlimited base ammo!' };
    }
    if (this.cash < spec.ammoPackPrice) {
      this.audio.playErrorBuzz();
      return { ok: false, message: `Need ₹${spec.ammoPackPrice.toLocaleString('en-IN')}` };
    }
    this.awardCash(-spec.ammoPackPrice);
    this.inventory.ammo[id] = (this.inventory.ammo[id] ?? 0) + spec.ammoPackSize;
    saveInventory3D(this.inventory);
    this.audio.playCash();
    this.emitHud();
    return { ok: true, message: `+${spec.ammoPackSize} ${spec.shortLabel} ammo added!` };
  }

  public buyJewelleryItem(itemId: string): { ok: boolean; message: string } {
    const item = JEWELLERY_ITEMS.find((j) => j.id === itemId);
    if (!item) return { ok: false, message: 'Item not found' };
    if (this.inventory.ownedJewellery.includes(itemId)) {
      return { ok: true, message: `You already own ${item.label}!` };
    }
    if (this.cash < item.price) {
      this.audio.playErrorBuzz();
      return { ok: false, message: `Need ₹${item.price.toLocaleString('en-IN')}` };
    }
    this.awardCash(-item.price);
    this.inventory.ownedJewellery = [...this.inventory.ownedJewellery, itemId];
    saveInventory3D(this.inventory);
    this.audio.playCash();
    this.showToast(`OWNED: ${item.label}`, item.accentHex);
    this.emitHud();
    return { ok: true, message: `Purchased ${item.label}! Saved to style.` };
  }

  public stealJewellery(): { ok: boolean; message: string } {
    const jPoi = this.pois.find((p) => p.kind === 'jewellery');
    if (jPoi && jPoi.cooldownRemaining > 0) {
      return { ok: false, message: `Alarm reset in ${Math.ceil(jPoi.cooldownRemaining)}s` };
    }
    if (this.pendingJewelleryLoot > 0) {
      return { ok: false, message: 'Escape police first to cash current loot!' };
    }
    const lootValue = 25000 + Math.round(Math.random() * 15000);
    this.pendingJewelleryLoot = lootValue;
    if (jPoi) jPoi.cooldownRemaining = jPoi.cooldownSec;
    this.addWantedHeat(3);
    this.wantedStars = Math.max(this.wantedStars, 3);
    this.ensurePolicePursuers();
    this.audio.playErrorBuzz();
    this.showToast(`JEWELLERY STOLEN! Escape 3★ for ₹${lootValue.toLocaleString('en-IN')}`, '#f87171');
    this.emitHud();
    return {
      ok: true,
      message: `ALARM! Lose the 3★ police to cash ₹${lootValue.toLocaleString('en-IN')}!`,
    };
  }

  private buildWorldPois(): void {
    const defs: {
      id: string;
      kind: PoiKind;
      label: string;
      shortLabel: string;
      x: number;
      z: number;
      colorHex: number;
      colorStr: string;
      rewardMin: number;
      rewardMax: number;
      wantedLevel: number;
      robDurationSec: number;
      cooldownSec: number;
      missionKind?: 'delivery' | 'eliminate' | 'race';
    }[] = [
      {
        id: 'bank_main',
        kind: 'bank',
        label: 'Desi National Bank',
        shortLabel: 'BANK',
        x: -8.5,
        z: -13.6,
        colorHex: 0xfacc15,
        colorStr: '#facc15',
        rewardMin: 55000,
        rewardMax: 95000,
        wantedLevel: 4,
        robDurationSec: 12,
        cooldownSec: 75,
      },
      {
        id: 'gun_shop',
        kind: 'gunshop',
        label: 'Gun Shop (Hathiyar)',
        shortLabel: 'GUNS',
        x: 8.5,
        z: 13.6,
        colorHex: 0xf97316,
        colorStr: '#fb923c',
        rewardMin: 0,
        rewardMax: 0,
        wantedLevel: 0,
        robDurationSec: 0,
        cooldownSec: 0,
      },
      {
        id: 'jewellery_shop',
        kind: 'jewellery',
        label: 'Royal Jewellers',
        shortLabel: 'JEWELS',
        x: -8.5,
        z: 13.6,
        colorHex: 0xe879f9,
        colorStr: '#e879f9',
        rewardMin: 25000,
        rewardMax: 40000,
        wantedLevel: 3,
        robDurationSec: 0,
        cooldownSec: 60,
      },
      {
        id: 'shop_plaza',
        kind: 'shop',
        label: 'Sharma Mart',
        shortLabel: 'SHOP',
        x: 8.5,
        z: -13.6,
        colorHex: 0x34d399,
        colorStr: '#34d399',
        rewardMin: 6000,
        rewardMax: 14000,
        wantedLevel: 2,
        robDurationSec: 5,
        cooldownSec: 45,
      },
      {
        id: 'shop_river',
        kind: 'shop',
        label: 'Riverview Store',
        shortLabel: 'SHOP',
        x: 38,
        z: 0,
        colorHex: 0x34d399,
        colorStr: '#34d399',
        rewardMin: 7000,
        rewardMax: 15000,
        wantedLevel: 2,
        robDurationSec: 5,
        cooldownSec: 45,
      },
      {
        id: 'shop_dhaba',
        kind: 'shop',
        label: 'Highway Dhaba',
        shortLabel: 'SHOP',
        x: 38,
        z: -50,
        colorHex: 0x34d399,
        colorStr: '#34d399',
        rewardMin: 5000,
        rewardMax: 12000,
        wantedLevel: 1,
        robDurationSec: 5,
        cooldownSec: 40,
      },
      {
        id: 'mission_delivery',
        kind: 'sidemission',
        label: 'VIP Car Delivery',
        shortLabel: 'CAR',
        x: 0,
        z: 14.0,
        colorHex: 0x38bdf8,
        colorStr: '#38bdf8',
        rewardMin: 15000,
        rewardMax: 15000,
        wantedLevel: 0,
        robDurationSec: 0,
        cooldownSec: 0,
        missionKind: 'delivery',
      },
      {
        id: 'mission_gang',
        kind: 'sidemission',
        label: 'Gang Sweep Task',
        shortLabel: 'SWEEP',
        x: 38,
        z: 52,
        colorHex: 0xfb7185,
        colorStr: '#fb7185',
        rewardMin: 18000,
        rewardMax: 18000,
        wantedLevel: 0,
        robDurationSec: 0,
        cooldownSec: 0,
        missionKind: 'eliminate',
      },
      {
        id: 'mission_race',
        kind: 'sidemission',
        label: 'Checkpoint Race',
        shortLabel: 'RACE',
        x: -40,
        z: 74,
        colorHex: 0x60a5fa,
        colorStr: '#60a5fa',
        rewardMin: 14000,
        rewardMax: 14000,
        wantedLevel: 0,
        robDurationSec: 0,
        cooldownSec: 0,
        missionKind: 'race',
      },
    ];

    // Sleek, minimal world markers so skyline & streets stay clean and uncluttered
    const ringGeo = new THREE.RingGeometry(0.95, 1.25, 24);
    const pillarGeo = new THREE.CylinderGeometry(0.035, 0.14, 2.35, 10, 1, true);
    const diamondGeo = new THREE.OctahedronGeometry(0.28, 0);

    for (const d of defs) {
      const g = new THREE.Group();
      const gy = this.getGroundHeight(d.x, d.z);
      g.position.set(d.x, gy + 0.04, d.z);

      const ringMat = new THREE.MeshBasicMaterial({
        color: d.colorHex,
        transparent: true,
        opacity: 0.56,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = -Math.PI * 0.5;
      ring.position.y = 0.05;
      g.add(ring);

      const pillarMat = new THREE.MeshBasicMaterial({
        color: d.colorHex,
        transparent: true,
        opacity: 0.11,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const pillar = new THREE.Mesh(pillarGeo, pillarMat);
      pillar.position.y = 1.2;
      g.add(pillar);

      const diamondMat = new THREE.MeshStandardMaterial({
        color: d.colorHex,
        emissive: d.colorHex,
        emissiveIntensity: 0.85,
        roughness: 0.22,
        metalness: 0.55,
      });
      const diamond = new THREE.Mesh(diamondGeo, diamondMat);
      diamond.position.y = 1.25;
      g.add(diamond);

      // Small glowing dot icon shown when player is far away (> 24m)
      const dotCanvas = document.createElement('canvas');
      dotCanvas.width = 64;
      dotCanvas.height = 64;
      const dCtx = dotCanvas.getContext('2d');
      if (dCtx) {
        const grad = dCtx.createRadialGradient(32, 32, 4, 32, 32, 28);
        grad.addColorStop(0.0, '#ffffff');
        grad.addColorStop(0.32, d.colorStr);
        grad.addColorStop(0.7, `${d.colorStr}66`);
        grad.addColorStop(1.0, 'rgba(0,0,0,0)');
        dCtx.fillStyle = grad;
        dCtx.fillRect(0, 0, 64, 64);
      }
      const dotTex = new THREE.CanvasTexture(dotCanvas);
      dotTex.colorSpace = THREE.SRGBColorSpace;
      this.disposableTextures.push(dotTex);
      const dotMat = new THREE.SpriteMaterial({
        map: dotTex,
        transparent: true,
        opacity: 0.9,
        depthTest: false,
      });
      const dotSprite = new THREE.Sprite(dotMat);
      dotSprite.position.set(0, 1.8, 0);
      dotSprite.scale.set(0.62, 0.62, 1);
      g.add(dotSprite);

      // Compact rounded name label revealed cleanly ONLY as player approaches (< 24m)
      const labelCanvas = document.createElement('canvas');
      labelCanvas.width = 256;
      labelCanvas.height = 64;
      const ctx = labelCanvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = 'rgba(2,6,23,0.78)';
        ctx.beginPath();
        ctx.roundRect(18, 12, 220, 40, 20);
        ctx.fill();
        ctx.strokeStyle = d.colorStr;
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.font = '800 22px system-ui, sans-serif';
        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(d.shortLabel, 128, 33);
      }
      const labelTex = new THREE.CanvasTexture(labelCanvas);
      labelTex.colorSpace = THREE.SRGBColorSpace;
      this.disposableTextures.push(labelTex);
      const spriteMat = new THREE.SpriteMaterial({
        map: labelTex,
        transparent: true,
        opacity: 0,
        depthTest: false,
      });
      const sprite = new THREE.Sprite(spriteMat);
      sprite.position.set(0, 2.0, 0);
      sprite.scale.set(2.1, 0.52, 1);
      g.add(sprite);

      this.scene.add(g);
      this.pois.push({
        ...d,
        cooldownRemaining: 0,
        markerGroup: g,
        ringMesh: ring,
        pillarMesh: pillar,
        diamondMesh: diamond,
        dotSprite,
        labelSprite: sprite,
      });
    }

    // Active Side Mission dynamic target beacon (sleek & readable)
    const sg = new THREE.Group();
    sg.visible = false;
    const sRing = new THREE.Mesh(
      new THREE.RingGeometry(1.8, 2.35, 24),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.78,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    sRing.rotation.x = -Math.PI * 0.5;
    sRing.position.y = 0.14;
    sg.add(sRing);
    const sDia = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.62, 0),
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0ea5e9,
        emissiveIntensity: 1.0,
        roughness: 0.2,
      })
    );
    sDia.position.y = 2.6;
    sg.add(sDia);
    this.sideBeaconGroup = sg;
    this.sideBeaconRing = sRing;
    this.sideBeaconDiamond = sDia;
    this.scene.add(sg);
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) {
      this.fireHeld = false;
      this.joyX = 0;
      this.joyY = 0;
      this.rollInput = 0;
      this.audio.updateLoops(0.016, false, 0, 9999, 0, true, false);
    } else {
      this.lastTime = performance.now();
    }
  }

  public cycleTimeMode(): TimeMode {
    const order: TimeMode[] = ['auto', 'day', 'sunset', 'night'];
    this.timeMode = order[(order.indexOf(this.timeMode) + 1) % order.length];
    this.updateDayNight(0);
    this.showToast(`TIME: ${this.timeMode.toUpperCase()}`, '#38bdf8');
    this.emitHud();
    return this.timeMode;
  }

  public setRainEnabled(enabled: boolean): void {
    this.rainEnabled = enabled;
    this.audio.setRainActive(enabled);
    if (this.rainLines) this.rainLines.visible = enabled;
    this.showToast(enabled ? 'WEATHER: RAIN ON' : 'WEATHER: CLEAR', '#7dd3fc');
    this.emitHud();
  }

  public toggleRain(): boolean {
    this.audio.unlock();
    this.setRainEnabled(!this.rainEnabled);
    return this.rainEnabled;
  }

  public setGraphicsQuality(quality: GraphicsQuality): void {
    this.graphicsQuality = quality;
    persistQuality(quality);
    this.applyGraphicsQuality(quality, true);
    this.showToast(`GRAPHICS: ${quality.toUpperCase()}`, '#fde047');
    this.emitHud();
  }

  private applyGraphicsQuality(q: GraphicsQuality, notifyShadows: boolean): void {
    const dpr = q === 'high' ? Math.min(window.devicePixelRatio || 1, 1.5) : q === 'medium' ? 1.15 : 1.0;
    this.renderer.setPixelRatio(dpr);
    const w = Math.max(1, this.container.clientWidth || window.innerWidth);
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.renderer.setSize(w, h);
    if (this.composer) {
      this.composer.setSize(w, h);
      this.composer.setPixelRatio(dpr);
    }
    if (this.bloomPass) {
      const scale = q === 'high' ? 0.5 : 0.35;
      this.bloomPass.resolution.set(Math.max(1, Math.floor(w * scale)), Math.max(1, Math.floor(h * scale)));
      this.bloomPass.enabled = q !== 'low';
    }
    if (this.gradePass) {
      this.gradePass.enabled = q !== 'low';
    }

    // Shadow map resolution & enablement
    const wantShadows = !this.isSoftwareGl && q !== 'low';
    this.renderer.shadowMap.enabled = wantShadows;
    this.sunLight.castShadow = wantShadows;
    if (wantShadows) {
      const sz = q === 'high' ? 2048 : 1024;
      if (this.sunLight.shadow.mapSize.x !== sz) {
        this.sunLight.shadow.map?.dispose();
        this.sunLight.shadow.map = null;
        this.sunLight.shadow.mapSize.set(sz, sz);
      }
    }
    if (notifyShadows) {
      this.renderer.shadowMap.needsUpdate = true;
    }

    // Particles / Rain density / Volumetric shafts
    this.rainStreakCount = q === 'high' ? 320 : q === 'medium' ? 160 : 80;
    if (this.rainLines) {
      this.rainLines.geometry.setDrawRange(0, this.rainStreakCount * 2);
    }
    if (this.dustPoints) this.dustPoints.visible = q !== 'low';
    if (this.sunShaftGroup && q === 'low') this.sunShaftGroup.visible = false;
    const shaftLimit = q === 'high' ? 6 : q === 'medium' ? 3 : 0;
    for (let i = 0; i < this.sunShaftMeshes.length; i++) {
      this.sunShaftMeshes[i].visible = i < shaftLimit;
    }
    if (this.terrainSystem) {
      this.terrainSystem.midRing.visible = q !== 'low';
      this.terrainSystem.farRing.visible = q === 'high';
      this.terrainSystem.uniforms.uHazeStrength.value = q === 'high' ? 0.62 : q === 'medium' ? 0.48 : 0.34;
    }
    if (this.waterUniforms) {
      this.waterUniforms.uDetail.value = q === 'high' ? 1.0 : q === 'medium' ? 0.65 : 0.25;
    }
    if (this.wetReflector && (q === 'low' || this.isSoftwareGl)) {
      this.wetReflector.visible = false;
    }
    this.smokeMaxActive = q === 'high' ? 48 : q === 'medium' ? 26 : 12;
    this.trafficCap = q === 'high' ? 12 : q === 'medium' ? 8 : 5;
    this.applyTrafficCap();
    if (this.lampShaftsMesh && q === 'low') this.lampShaftsMesh.visible = false;
    if (this.nightPlayerLight && q !== 'high') this.nightPlayerLight.intensity = 0;
  }

  public toggleSlowMo(): boolean {
    this.audio.unlock();
    this.slowMoActive = !this.slowMoActive;
    this.showToast(this.slowMoActive ? 'SLOW-MO: ON (0.35×)' : 'SLOW-MO: OFF', '#fde047');
    this.emitHud();
    return this.slowMoActive;
  }

  public setStoryWaypoint(wp: World3DWaypoint | null): void {
    this.storyWaypoint = wp;
    if (!wp) {
      this.waypointReachedId = null;
      if (this.waypointGroup) this.waypointGroup.visible = false;
      return;
    }
    if (this.waypointReachedId === wp.missionId) {
      this.waypointReachedId = null;
    }
    if (this.waypointGroup) {
      this.waypointGroup.position.set(wp.x, 0, wp.z);
      this.waypointGroup.visible = true;
    }
  }

  public setStoryWaypointReachedCallback(cb: ((missionId: number) => void) | null): void {
    this.onStoryWaypointReached = cb;
  }

  public saveCurrentVehicleToGarage(): void {
    if (!this.activeVehicle) {
      this.showToast('Drive a vehicle into the Garage first!', '#fca5a5');
      return;
    }
    const kind = this.activeVehicle.kind;
    if (!this.savedVehicles.includes(kind)) {
      this.savedVehicles = [kind, ...this.savedVehicles].slice(0, 6);
      persistGarage(this.savedVehicles);
    }
    this.pHp = 100;
    this.audio.playCheatSuccess();
    this.showToast(`Saved ${this.activeVehicle.label} in Garage!`, '#4ade80');
    this.emitHud();
  }

  public spawnFromGarage(kind: VehicleKind): void {
    const sh = WORLD3D_ZONES.safeHouse;
    this.spawnVehicle(kind, sh.garageX, sh.garageZ - 6, Math.PI, false);
    this.audio.playCheatSuccess();
    this.showToast(`${this.getVehicleLabel(kind)} ready at Villa!`, '#4ade80');
  }

  public fastTravelTo(x: number, z: number, label: string): void {
    if (this.vehicleAnim) {
      this.vehicleAnim.vehicle.doorTarget = 0;
      this.vehicleAnim = null;
      this.playerRig.body.rotation.set(0, 0, 0);
      this.playerRig.root.rotation.x = 0;
      if (this.playerRig.boneBindings) this.resetSkinnedHeroPose();
      else this.playerRig.spine.rotation.set(0, 0, 0);
      this.playerRig.root.visible = !this.activeVehicle;
    }
    const cx = THREE.MathUtils.clamp(x, -WORLD_LIMIT + 6, WORLD_LIMIT - 6);
    const cz = THREE.MathUtils.clamp(z, -WORLD_LIMIT + 6, WORLD_LIMIT - 6);
    const travelY = this.getGroundHeight(cx, cz);
    if (this.activeVehicle) {
      this.activeVehicle.x = cx;
      this.activeVehicle.z = cz;
      this.activeVehicle.y = this.activeVehicle.kind === 'jet' || this.activeVehicle.kind === 'heli' ? Math.max(6, travelY + 6) : travelY;
      this.activeVehicle.speed = 0;
      this.activeVehicle.rig.root.position.set(cx, this.activeVehicle.y, cz);
    }
    this.px = cx;
    this.pz = cz;
    this.py = travelY;
    this.playerRig.root.position.set(cx, travelY, cz);
    this.camPos.set(cx, travelY + 7, cz - 10);
    this.showToast(`Traveled to ${label}`, '#38bdf8');
    this.emitHud();
  }

  public getMapSnapshot(): World3DMapSnapshot {
    return {
      playerX: this.px,
      playerZ: this.pz,
      playerYaw: this.activeVehicle ? this.activeVehicle.yaw : this.pyaw,
      worldLimit: WORLD_LIMIT,
      wantedStars: this.wantedStars,
      vehicles: this.vehicles.map((v) => ({
        x: v.x,
        z: v.z,
        kind: v.kind,
        isPolice: v.isPolice,
      })),
      soldiers: this.soldiers.map((s) => ({ x: s.x, z: s.z })),
      waypoint: this.storyWaypoint
        ? { x: this.storyWaypoint.x, z: this.storyWaypoint.z, label: this.storyWaypoint.label }
        : null,
      pois: this.pois.map((p) => ({
        id: p.id,
        kind: p.kind,
        label: p.label,
        shortLabel: p.shortLabel,
        x: p.x,
        z: p.z,
        color: p.colorStr,
        cooldownRemaining: Math.ceil(p.cooldownRemaining),
        missionKind: p.missionKind,
      })),
      sideTarget: this.activeSideMission
        ? {
            x: this.activeSideMission.targets[this.activeSideMission.targetIdx].x,
            z: this.activeSideMission.targets[this.activeSideMission.targetIdx].z,
            label: this.activeSideMission.title,
          }
        : null,
    };
  }

  public triggerJump(): void {
    if (this.activeVehicle || this.playerDeadTimer > 0 || this.vehicleAnim) return;
    if (this.inWater) {
      this.audio.unlock();
      this.pvy = 3.2;
      this.spawnSplash(this.px, 0.04, this.pz, 6);
      return;
    }
    if (this.pGrounded) {
      this.audio.unlock();
      this.audio.playJump();
      this.playerCrouching = false;
      this.playerReloadTimer = 0;
      this.pvy = 8.8;
      this.pGrounded = false;
      this.playerJumpAnimTimer = 0.72;
      if (this.mixamoReady) {
        this.transitionMixamoClip('jump', 0.08, 1.15, true);
      }
    }
  }

  private getDriverDoorWorldPos(v: VehicleEntity, extraOut = 1.05): [number, number] {
    // Local -X (left/driver side) in world space for forward (+sin(yaw), 0, +cos(yaw))
    const lx = -Math.cos(v.yaw) * (v.rig.halfW + extraOut);
    const lz = Math.sin(v.yaw) * (v.rig.halfW + extraOut);
    return this.resolveBuildingCollision(v.x + lx, v.z + lz, 0.65);
  }

  private applyVehicleDoorAngle(v: VehicleEntity, dt: number): void {
    v.doorAngle = THREE.MathUtils.damp(v.doorAngle, v.doorTarget, 9.5, dt);
    if (v.rig.doorL) v.rig.doorL.rotation.y = v.doorAngle;
  }

  public triggerEnterExitVehicle(): void {
    this.audio.unlock();
    if (this.vehicleAnim) return;

    if (this.activeVehicle) {
      const v = this.activeVehicle;
      const hasDoor = Boolean(v.rig.doorL);
      const isGround = v.kind !== 'jet' && v.kind !== 'heli';
      const exitSpeed = Math.abs(v.speed);
      const isBailout = isGround && exitSpeed > 5.5;
      const [seatOutX, seatOutZ] = this.getDriverDoorWorldPos(v, 0.55);
      const [targetX, targetZ] = this.getDriverDoorWorldPos(v, 1.35);

      if (v.rig.rider) v.rig.rider.visible = false;
      if (isGround) {
        v.y = this.getGroundHeight(v.x, v.z);
        v.rig.root.position.y = v.y;
      } else {
        v.quat.setFromAxisAngle(_upAxis, v.yaw);
        v.rig.root.quaternion.copy(v.quat);
        v.rollRate = 0;
        this.rollInput = 0;
        if (v.kind === 'jet') this.hideJetVfx(v);
      }

      this.activeVehicle = null;
      this.px = seatOutX;
      this.pz = seatOutZ;
      this.py = this.getGroundHeight(seatOutX, seatOutZ);
      this.pyaw = v.yaw;
      this.playerRig.root.visible = true;
      this.playerRig.root.position.set(this.px, this.py, this.pz);
      this.playerRig.root.rotation.y = this.pyaw;

      if (isBailout) {
        const dmg = Math.min(75, Math.round((exitSpeed - 4.5) * 2.6));
        this.pHp = Math.max(0, this.pHp - dmg);
        const kmh = Math.round(exitSpeed * 3.6);
        this.shakeIntensity = Math.min(0.45, Math.max(this.shakeIntensity, 0.16 + exitSpeed * 0.01));
        this.spawnSparks(this.px, this.py + 0.65, this.pz, 8);
        this.audio.playCarDoor();
        this.audio.playCrash();
        this.showToast(`BAILOUT! -${dmg} HP (${kmh} km/h)`, '#f87171');
        if (this.pHp <= 0) {
          v.doorTarget = 0;
          this.startPlayerDeath('WASTED! Bailed out too fast');
          return;
        }
        v.doorTarget = hasDoor ? 1.25 : 0;
        const fwdSpeed = Math.min(exitSpeed * 0.58, 9.5);
        this.vehicleAnim = {
          vehicle: v,
          phase: 'exiting_step',
          t: 0,
          dur: 0.62,
          startX: this.px,
          startZ: this.pz,
          startYaw: this.pyaw,
          targetX,
          targetZ,
          bailout: true,
          bailVx: Math.sin(v.yaw) * fwdSpeed - Math.cos(v.yaw) * 2.8,
          bailVz: Math.cos(v.yaw) * fwdSpeed + Math.sin(v.yaw) * 2.8,
          hasDoor,
        };
      } else {
        v.doorTarget = hasDoor ? 1.15 : 0;
        this.audio.playCarDoor();
        this.vehicleAnim = {
          vehicle: v,
          phase: hasDoor ? 'exiting_door' : 'exiting_step',
          t: 0,
          dur: hasDoor ? 0.28 : 0.34,
          startX: this.px,
          startZ: this.pz,
          startYaw: this.pyaw,
          targetX,
          targetZ,
          bailout: false,
          bailVx: 0,
          bailVz: 0,
          hasDoor,
        };
      }
      this.emitHud();
      return;
    }

    if (this.nearVehicle) {
      const v = this.nearVehicle;
      const hasDoor = Boolean(v.rig.doorL);
      const [doorX, doorZ] = this.getDriverDoorWorldPos(v, 1.0);
      const dist = Math.hypot(doorX - this.px, doorZ - this.pz);
      v.speed *= 0.2;
      this.vehicleAnim = {
        vehicle: v,
        phase: dist > 0.45 ? 'entering_walk' : hasDoor ? 'entering_door' : 'entering_sit',
        t: 0,
        dur: dist > 0.45 ? THREE.MathUtils.clamp(dist / 6.5, 0.2, 0.62) : hasDoor ? 0.38 : 0.3,
        startX: this.px,
        startZ: this.pz,
        startYaw: this.pyaw,
        targetX: doorX,
        targetZ: doorZ,
        bailout: false,
        bailVx: 0,
        bailVz: 0,
        hasDoor,
      };
      if (dist <= 0.45 && hasDoor) {
        v.doorTarget = 1.15;
        this.audio.playCarDoor();
      }
      this.emitHud();
    }
  }

  private applySkinnedHeroPose(
    hipsYaw: number,
    spineLean: number,
    spineYaw: number,
    headYaw: number,
    leftLegFwd: number,
    rightLegFwd: number,
    leftKnee: number,
    rightKnee: number,
    leftArmFwd: number,
    rightArmFwd: number,
    leftElbowBend: number,
    rightElbowBend: number
  ): void {
    const b = this.playerRig.boneBindings;
    if (!b) return;
    if (b.hips) {
      _boneQ1.setFromAxisAngle(_upAxis, hipsYaw);
      applyBoneModelDelta(b.hips, _boneQ1);
    }
    if (b.spine) {
      _boneQ1.setFromAxisAngle(_upAxis, spineYaw);
      _boneQ2.setFromAxisAngle(_localRight, spineLean);
      applyBoneModelDelta(b.spine, _boneQ1.multiply(_boneQ2));
    }
    if (b.head) {
      _boneQ1.setFromAxisAngle(_upAxis, headYaw);
      applyBoneModelDelta(b.head, _boneQ1);
    }
    // Legs hang along -Y in rest pose: RotX(-angle) swings thigh FORWARD (+Z); RotX(+knee) bends calf BACK (-Z)
    if (b.leftLeg) {
      _boneQ1.setFromAxisAngle(_localRight, -leftLegFwd);
      applyBoneModelDelta(b.leftLeg, _boneQ1);
    }
    if (b.rightLeg) {
      _boneQ1.setFromAxisAngle(_localRight, -rightLegFwd);
      applyBoneModelDelta(b.rightLeg, _boneQ1);
    }
    if (b.leftShin) {
      _boneQ1.setFromAxisAngle(_localRight, Math.max(0, leftKnee));
      applyBoneModelDelta(b.leftShin, _boneQ1);
    }
    if (b.rightShin) {
      _boneQ1.setFromAxisAngle(_localRight, Math.max(0, rightKnee));
      applyBoneModelDelta(b.rightShin, _boneQ1);
    }
    // Arms start in horizontal T-pose (+X left, -X right): drop straight down around Z first, then swing around X
    if (b.leftArm) {
      _boneQ1.setFromAxisAngle(_localRight, -leftArmFwd);
      _boneQ2.setFromAxisAngle(_zAxis, -1.32);
      applyBoneModelDelta(b.leftArm, _boneQ1.multiply(_boneQ2));
    }
    if (b.rightArm) {
      _boneQ1.setFromAxisAngle(_localRight, -rightArmFwd);
      _boneQ2.setFromAxisAngle(_zAxis, 1.32);
      applyBoneModelDelta(b.rightArm, _boneQ1.multiply(_boneQ2));
    }
    if (b.leftForearm) {
      _boneQ1.setFromAxisAngle(_localRight, -Math.max(0, leftElbowBend));
      applyBoneModelDelta(b.leftForearm, _boneQ1);
    }
    if (b.rightForearm) {
      _boneQ1.setFromAxisAngle(_localRight, -Math.max(0, rightElbowBend));
      applyBoneModelDelta(b.rightForearm, _boneQ1);
    }
  }

  private resetSkinnedHeroPose(): void {
    this.applySkinnedHeroPose(0, 0, 0, 0, 0, 0, 0.04, 0.04, 0, 0, 0.14, 0.14);
  }

  private updateVehicleEntryExitAnim(dt: number): void {
    const anim = this.vehicleAnim;
    if (!anim) return;
    const v = anim.vehicle;
    if (v.destroyed) {
      this.vehicleAnim = null;
      this.playerRig.body.rotation.set(0, 0, 0);
      this.playerRig.root.rotation.x = 0;
      if (this.playerRig.boneBindings) this.resetSkinnedHeroPose();
      else this.playerRig.spine.rotation.set(0, 0, 0);
      this.playerRig.root.visible = !this.activeVehicle;
      return;
    }

    anim.t += dt;
    const p = Math.min(1, anim.t / Math.max(0.05, anim.dur));

    if (anim.phase === 'entering_walk') {
      const e = p * (2 - p);
      this.px = THREE.MathUtils.lerp(anim.startX, anim.targetX, e);
      this.pz = THREE.MathUtils.lerp(anim.startZ, anim.targetZ, e);
      this.py = this.getGroundHeight(this.px, this.pz);
      const faceYaw = Math.atan2(anim.targetX - anim.startX, anim.targetZ - anim.startZ);
      this.pyaw = faceYaw;
      this.playerRig.root.position.set(this.px, this.py, this.pz);
      this.playerRig.root.rotation.y = this.pyaw;

      this.walkPhase += dt * 11.5;
      const s = Math.sin(this.walkPhase);
      if (this.playerRig.boneBindings) {
        this.applySkinnedHeroPose(s * 0.08, 0.08, -s * 0.1, s * 0.05, s * 0.52, -s * 0.52, Math.max(0.05, -s * 0.45), Math.max(0.05, s * 0.45), -s * 0.45, s * 0.45, 0.25, 0.25);
      } else {
        this.playerRig.leftLeg.rotation.x = s * 0.65;
        this.playerRig.rightLeg.rotation.x = -s * 0.65;
        this.playerRig.leftArm.rotation.x = -s * 0.55;
        this.playerRig.rightArm.rotation.x = s * 0.55;
      }
      if (this.mixamoReady) {
        this.transitionMixamoClip('walk', 0.14, 1.15);
        this.playerMixer?.update(dt);
      } else if (this.playerMixer && this.playerWalkAction) {
        this.playerMixer.update(dt * 1.2);
      }

      if (p >= 1) {
        anim.phase = anim.hasDoor ? 'entering_door' : 'entering_sit';
        anim.t = 0;
        anim.dur = anim.hasDoor ? 0.56 : 0.42;
        anim.startX = this.px;
        anim.startZ = this.pz;
        const [seatX, seatZ] = this.getDriverDoorWorldPos(v, 0.22);
        anim.targetX = seatX;
        anim.targetZ = seatZ;
        if (anim.hasDoor) {
          v.doorTarget = 1.15;
          this.audio.playCarDoor();
        }
        if (this.mixamoReady) {
          this.transitionMixamoClip('enterCar', 0.12, 3.2, true);
        }
      }
      return;
    }

    if (anim.phase === 'entering_door') {
      const faceCar = Math.atan2(v.x - this.px, v.z - this.pz);
      this.pyaw = faceCar;
      this.playerRig.root.rotation.y = this.pyaw;
      if (this.mixamoReady) {
        this.playerMixer?.update(dt);
      } else if (this.playerRig.boneBindings) {
        this.applySkinnedHeroPose(0, 0.06, -0.1, 0.08, 0, 0, 0.04, 0.04, 0.08, 1.28, 0.18, 0.35);
      } else {
        this.playerRig.rightArm.rotation.x = THREE.MathUtils.damp(this.playerRig.rightArm.rotation.x, -1.28, 12, dt);
        this.playerRig.rightForearm.rotation.x = THREE.MathUtils.damp(this.playerRig.rightForearm.rotation.x, -0.35, 12, dt);
        this.playerRig.leftLeg.rotation.x = THREE.MathUtils.damp(this.playerRig.leftLeg.rotation.x, 0, 12, dt);
        this.playerRig.rightLeg.rotation.x = THREE.MathUtils.damp(this.playerRig.rightLeg.rotation.x, 0, 12, dt);
      }
      if (p >= 1) {
        anim.phase = 'entering_sit';
        anim.t = 0;
        anim.dur = 0.42;
        anim.startX = this.px;
        anim.startZ = this.pz;
      }
      return;
    }

    if (anim.phase === 'entering_sit') {
      const e = p * p * (3 - 2 * p);
      this.px = THREE.MathUtils.lerp(anim.startX, anim.targetX, e);
      this.pz = THREE.MathUtils.lerp(anim.startZ, anim.targetZ, e);
      this.py = this.getGroundHeight(this.px, this.pz) - e * 0.22;
      this.playerRig.root.position.set(this.px, this.py, this.pz);
      this.playerRig.hips.position.y = THREE.MathUtils.lerp(this.playerRig.hipsRestY, 0.54, e);
      if (this.mixamoReady) {
        this.playerMixer?.update(dt);
      } else if (this.playerRig.boneBindings) {
        this.applySkinnedHeroPose(0, THREE.MathUtils.lerp(0.1, 0.42, e), 0, 0, THREE.MathUtils.lerp(0, 0.72, e), THREE.MathUtils.lerp(0, 0.72, e), THREE.MathUtils.lerp(0.05, 0.85, e), THREE.MathUtils.lerp(0.05, 0.85, e), 0.25, 0.55, 0.35, 0.35);
      } else {
        this.playerRig.spine.rotation.x = THREE.MathUtils.lerp(0.1, 0.45, e);
        this.playerRig.leftLeg.rotation.x = THREE.MathUtils.lerp(0, -0.75, e);
        this.playerRig.rightLeg.rotation.x = THREE.MathUtils.lerp(0, -0.75, e);
      }
      if (p > 0.35 && anim.hasDoor) v.doorTarget = 0;

      if (p >= 1) {
        if (v.isMilitary) {
          this.addWantedHeat(4.5);
          this.showToast(`STOLEN ${v.label}! 5★ MILITARY ALERT`, '#f87171');
        } else if (v.isNpc) {
          this.addWantedHeat(v.isPolice ? 2.2 : 1.1);
        }
        v.isNpc = false;
        v.doorTarget = 0;
        this.adsActive = false;
        this.activeVehicle = v;
        this.playerRig.root.visible = false;
        this.playerRig.hips.position.y = this.playerRig.hipsRestY;
        this.playerRig.body.rotation.set(0, 0, 0);
        this.playerRig.root.rotation.x = 0;
        if (this.playerRig.boneBindings) this.resetSkinnedHeroPose();
        else {
          this.playerRig.spine.rotation.set(0, 0, 0);
          this.playerRig.leftLeg.rotation.x = 0;
          this.playerRig.rightLeg.rotation.x = 0;
        }
        if (v.rig.rider) v.rig.rider.visible = true;
        this.camYaw = v.yaw;
        this.camTimeSinceDrag = 2;
        this.vehicleAnim = null;
        this.emitHud();
      }
      return;
    }

    if (anim.phase === 'exiting_door') {
      const [sx, sz] = this.getDriverDoorWorldPos(v, 0.65);
      this.px = sx;
      this.pz = sz;
      this.py = this.getGroundHeight(sx, sz);
      this.playerRig.root.position.set(this.px, this.py, this.pz);
      this.playerRig.hips.position.y = THREE.MathUtils.lerp(0.58, this.playerRig.hipsRestY - 0.04, p);
      if (this.mixamoReady) {
        if (this.currentMixamoClip !== 'exitCar') {
          this.transitionMixamoClip('exitCar', 0.1, 3.8, true);
        }
        this.playerMixer?.update(dt);
      } else if (this.playerRig.boneBindings) {
        this.applySkinnedHeroPose(0, THREE.MathUtils.lerp(0.38, 0.08, p), 0, 0, THREE.MathUtils.lerp(0.55, 0.05, p), THREE.MathUtils.lerp(0.55, 0.05, p), 0.25, 0.25, 0.15, 0.45, 0.2, 0.3);
      } else {
        this.playerRig.spine.rotation.x = THREE.MathUtils.lerp(0.38, 0.08, p);
      }
      if (p >= 1) {
        anim.phase = 'exiting_step';
        anim.t = 0;
        anim.dur = 0.42;
        anim.startX = this.px;
        anim.startZ = this.pz;
      }
      return;
    }

    // exiting_step (normal step-out OR high-speed bailout tumble)
    if (anim.bailout) {
      const drag = Math.pow(0.14, dt);
      anim.bailVx *= drag;
      anim.bailVz *= drag;
      const [nx, nz] = this.resolveBuildingCollision(this.px + anim.bailVx * dt, this.pz + anim.bailVz * dt, 0.65);
      this.px = nx;
      this.pz = nz;
      const gY = this.getGroundHeight(nx, nz);
      const hop = Math.sin(p * Math.PI) * 0.45 * (1 - p);
      this.py = gY + hop;
      this.playerRig.root.position.set(this.px, this.py, this.pz);
      this.playerRig.root.rotation.x = Math.sin(p * Math.PI) * 1.15;
      this.playerRig.hips.position.y = THREE.MathUtils.lerp(0.56, this.playerRig.hipsRestY, p);
      if (this.mixamoReady) {
        if (this.currentMixamoClip !== 'hitReaction') {
          this.transitionMixamoClip('hitReaction', 0.08, 1.4, true);
        }
        this.playerMixer?.update(dt);
      } else if (this.playerRig.boneBindings) {
        this.applySkinnedHeroPose(0, 0.25 * (1 - p), 0, 0, 0.4 * (1 - p), -0.25 * (1 - p), 0.55 * (1 - p), 0.4 * (1 - p), 0.8 * (1 - p), 0.8 * (1 - p), 0.4, 0.4);
      } else {
        this.playerRig.leftArm.rotation.x = -0.8 * (1 - p);
        this.playerRig.rightArm.rotation.x = -0.8 * (1 - p);
      }
      if (p > 0.28 && p < 0.36) {
        this.spawnSparks(this.px, gY + 0.15, this.pz, 4);
      }
    } else {
      const e = p * (2 - p);
      this.px = THREE.MathUtils.lerp(anim.startX, anim.targetX, e);
      this.pz = THREE.MathUtils.lerp(anim.startZ, anim.targetZ, e);
      this.py = this.getGroundHeight(this.px, this.pz);
      this.playerRig.root.position.set(this.px, this.py, this.pz);
      this.walkPhase += dt * 9;
      const s = Math.sin(this.walkPhase) * (1 - p);
      if (this.mixamoReady) {
        this.transitionMixamoClip('walk', 0.14, 1.0);
        this.playerMixer?.update(dt);
      } else if (this.playerRig.boneBindings) {
        this.applySkinnedHeroPose(s * 0.05, 0.05, -s * 0.06, 0, s * 0.42, -s * 0.42, 0.12, 0.12, -s * 0.3, s * 0.3, 0.18, 0.18);
      } else {
        this.playerRig.leftLeg.rotation.x = s * 0.5;
        this.playerRig.rightLeg.rotation.x = -s * 0.5;
      }
      this.playerRig.hips.position.y = THREE.MathUtils.lerp(this.playerRig.hipsRestY - 0.06, this.playerRig.hipsRestY, e);
    }

    if (p >= 1) {
      v.doorTarget = 0;
      this.playerRig.body.rotation.set(0, 0, 0);
      this.playerRig.root.rotation.x = 0;
      this.playerRig.hips.position.y = this.playerRig.hipsRestY;
      if (this.mixamoReady) {
        this.transitionMixamoClip(this.inventory.equippedWeapon !== 'unarmed' ? 'aimIdle' : 'idle', 0.18, 1.0);
      } else if (this.playerRig.boneBindings) this.resetSkinnedHeroPose();
      else {
        this.playerRig.spine.rotation.set(0, 0, 0);
        this.playerRig.leftLeg.rotation.x = 0;
        this.playerRig.rightLeg.rotation.x = 0;
        this.playerRig.leftArm.rotation.x = 0;
        this.playerRig.rightArm.rotation.x = 0;
      }
      this.vehicleAnim = null;
      this.emitHud();
    }
  }

  public executeCheat(rawCode: string): { ok: boolean; message: string } {
    this.audio.unlock();
    const code = rawCode.trim();
    const baseX = this.activeVehicle ? this.activeVehicle.x : this.px;
    const baseZ = this.activeVehicle ? this.activeVehicle.z : this.pz;
    const baseYaw = this.activeVehicle ? this.activeVehicle.yaw : this.camYaw + Math.PI;
    const dist = this.activeVehicle ? 7.5 : 5;
    const rawSx = THREE.MathUtils.clamp(baseX + Math.sin(baseYaw) * dist, -WORLD_LIMIT + 5, WORLD_LIMIT - 5);
    const rawSz = THREE.MathUtils.clamp(baseZ + Math.cos(baseYaw) * dist, -WORLD_LIMIT + 5, WORLD_LIMIT - 5);
    const spawnRad = code === '777' || code === '888' || code === '999' ? 4.2 : 2.6;
    const [sx, sz] = this.resolveBuildingCollision(rawSx, rawSz, spawnRad);

    if (code === '222') {
      this.spawnVehicle('bike', sx, sz, baseYaw, false, 0x1e293b);
      this.audio.playCheatSuccess();
      this.showToast('DESI BIKE SPAWNED!', '#fde047');
      return { ok: true, message: 'Desi Bike spawned!' };
    }
    if (code === '333') {
      this.spawnVehicle('sports', sx, sz, baseYaw, false, 0xe11d48);
      this.audio.playCheatSuccess();
      this.showToast('SPORTS CAR SPAWNED!', '#fb7185');
      return { ok: true, message: 'Sports Car spawned!' };
    }
    if (code === '444') {
      this.spawnVehicle('auto', sx, sz, baseYaw, false);
      this.audio.playCheatSuccess();
      this.showToast('AUTO RICKSHAW SPAWNED!', '#4ade80');
      return { ok: true, message: 'Auto Rickshaw spawned!' };
    }
    if (code === '555') {
      this.spawnVehicle('police', sx, sz, baseYaw, false);
      this.audio.playCheatSuccess();
      this.showToast('POLICE SUV SPAWNED!', '#60a5fa');
      return { ok: true, message: 'Police SUV spawned!' };
    }
    if (code === '777') {
      this.spawnVehicle('tank', sx, sz, baseYaw, false);
      this.audio.playCheatSuccess();
      this.showToast('ARMY TANK SPAWNED!', '#a3e635');
      return { ok: true, message: 'Army Tank spawned!' };
    }
    if (code === '888') {
      this.spawnVehicle('heli', sx, sz, baseYaw, false);
      this.audio.playCheatSuccess();
      this.showToast('ATTACK HELICOPTER SPAWNED!', '#38bdf8');
      return { ok: true, message: 'Attack Helicopter spawned!' };
    }
    if (code === '999') {
      this.spawnVehicle('jet', sx, sz, baseYaw, false);
      this.audio.playCheatSuccess();
      this.showToast('FIGHTER JET SPAWNED!', '#fb923c');
      return { ok: true, message: 'Fighter Jet spawned!' };
    }
    if (code === '100') {
      this.wantedHeat = Math.max(this.wantedHeat, 4.2);
      this.wantedStars = 5;
      this.ensurePolicePursuers();
      this.audio.playErrorBuzz();
      this.showToast('5★ ALERT!', '#f87171');
      return { ok: true, message: '5 Wanted Stars active!' };
    }
    if (code === '123') {
      this.wantedHeat = 0;
      this.wantedStars = 0;
      this.insideMilitaryAlerted = false;
      this.audio.playCheatSuccess();
      this.showToast('WANTED CLEARED!', '#4ade80');
      return { ok: true, message: 'Wanted stars cleared!' };
    }
    if (code === '111') {
      this.pHp = 100;
      if (this.activeVehicle) this.activeVehicle.hp = 200;
      this.audio.playCheatSuccess();
      this.showToast('FULL HEALTH RESTORED!', '#4ade80');
      return { ok: true, message: 'Health restored to 100%!' };
    }

    this.audio.playErrorBuzz();
    this.showToast(`Unknown code: ${code}`, '#fca5a5');
    return { ok: false, message: 'Try 222, 333, 444, 555, 777, 888, 999, 111, 123' };
  }

  private getCurrentZoneName(): string {
    const x = this.px;
    const z = this.pz;
    const mb = WORLD3D_ZONES.military;
    if (x >= mb.xMin && x <= mb.xMax && z >= mb.zMin && z <= mb.zMax) return 'ARMY CANTT (5★)';
    const sh = WORLD3D_ZONES.safeHouse;
    if (x >= sh.xMin && x <= sh.xMax && z >= sh.zMin && z <= sh.zMax) return 'SAFE HOUSE VILLA';
    const ap = WORLD3D_ZONES.airport;
    if (x >= ap.xMin && x <= ap.xMax && z >= ap.zMin && z <= ap.zMax) return 'AIRPORT & STUNTS';
    const iz = WORLD3D_ZONES.industrial;
    if (x >= iz.xMin && x <= iz.xMax && z >= iz.zMin && z <= iz.zMax) return 'INDUSTRIAL AREA';
    const rv = WORLD3D_ZONES.river;
    if (x >= rv.xMin && x <= rv.xMax) return 'HIGHWAY BRIDGE';
    if (z >= 86) return 'RURAL HIGHWAY';
    return 'DOWNTOWN CITY';
  }

  private showToast(text: string, color: string): void {
    this.toastText = text;
    this.toastColor = color;
    this.toastTimer = 2.8;
  }

  private addWantedHeat(amount: number): void {
    this.wantedHeat = Math.min(5, this.wantedHeat + amount);
    const nextStars = Math.min(5, Math.ceil(this.wantedHeat));
    if (nextStars > this.wantedStars) {
      this.wantedStars = nextStars;
      this.showToast(`WANTED ${nextStars}★`, '#f87171');
    }
    this.ensurePolicePursuers();
  }

  private ensurePolicePursuers(): void {
    if (this.wantedStars <= 0 || this.policeSpawnCooldown > 0) return;
    const activePolice = this.vehicles.filter((v) => v.isPolice && v.isNpc && !v.destroyed).length;
    if (activePolice >= Math.min(3, this.wantedStars)) return;

    const angle = this.camYaw + Math.PI + (Math.random() - 0.5) * 1.4;
    const dist = 36 + Math.random() * 14;
    let sx = THREE.MathUtils.clamp(this.px + Math.sin(angle) * dist, -WORLD_LIMIT + 8, WORLD_LIMIT - 8);
    let sz = THREE.MathUtils.clamp(this.pz + Math.cos(angle) * dist, -WORLD_LIMIT + 8, WORLD_LIMIT - 8);
    [sx, sz] = this.resolveBuildingCollision(sx, sz, 2.2, false);
    if (this.isInWater(sx, sz)) sx = sx < 69 ? 44 : 94;
    this.spawnVehicle('police', sx, sz, Math.atan2(this.px - sx, this.pz - sz), true);
    this.policeSpawnCooldown = 4.2;
  }

  private tryFire(): void {
    if (this.fireCooldown > 0 || this.playerDeadTimer > 0 || this.playerReloadTimer > 0) return;
    this.audio.unlock();
    const isTank = this.activeVehicle?.kind === 'tank';
    const isAircraft = this.activeVehicle?.kind === 'jet' || this.activeVehicle?.kind === 'heli';
    const spec = getWeapon3DSpec(this.inventory.equippedWeapon);

    // Non-tank/non-aircraft uses player's equipped weapon & ammo
    const usingHandWeapon = !isTank && !isAircraft;
    if (usingHandWeapon && spec.id === 'unarmed') {
      // Quick unarmed punch swing & close-range melee check
      this.fireCooldown = spec.fireRate;
      this.pyaw = this.camYaw;
      this.playerMeleeTimer = 0.52;
      if (this.mixamoReady) {
        this.transitionMixamoClip('jabCross', 0.08, 2.0, true);
      } else if (this.playerRig.boneBindings) {
        this.applySkinnedHeroPose(0, 0.12, -0.25, 0.25, 0, 0, 0.08, 0.08, -0.25, 1.65, 0.3, 0.25);
      } else {
        this.playerRig.rightArm.rotation.x = -1.65;
        this.playerRig.rightForearm.rotation.x = -0.3;
      }
      this.recoilTimer = 0.22;
      this.aimBlend = 0.9;
      this.crosshairRecoil = Math.min(1, this.crosshairRecoil + 0.3);
      for (let k = this.soldiers.length - 1; k >= 0; k--) {
        const s = this.soldiers[k];
        if (s.dead) continue;
        if (Math.hypot(s.x - this.px, s.z - this.pz) < 2.8) {
          s.hp -= 30;
          s.hitFlash = 0.14;
          this.spawnSparks(s.x, this.py + 1.2, s.z, 3);
          this.addWantedHeat(0.6);
          if (s.hp <= 0) {
            s.dead = true;
            s.deathTimer = 0.78;
            this.kills += 1;
            this.awardCash(250);
            this.audio.playCash();
            this.showToast('K.O.! +₹250', '#4ade80');
          }
          break;
        }
      }
      return;
    }

    if (usingHandWeapon && spec.id !== 'pistol') {
      const curAmmo = this.inventory.ammo[spec.id] ?? 0;
      if (curAmmo <= 0) {
        this.inventory.equippedWeapon = 'pistol';
        saveInventory3D(this.inventory);
        this.syncPlayerWeaponModel();
        this.showToast(`${spec.shortLabel} empty! Switched to Pistol`, '#fbbf24');
        this.audio.playErrorBuzz();
        this.emitHud();
        return;
      }
      this.inventory.ammo[spec.id] = curAmmo - 1;
      saveInventory3D(this.inventory);
    }

    this.audio.playGunshot(
      isTank || (usingHandWeapon && spec.isExplosive)
        ? 'cannon'
        : usingHandWeapon && spec.id === 'shotgun'
          ? 'shotgun'
          : 'pistol'
    );
    this.fireCooldown = isTank ? 0.65 : isAircraft ? 0.14 : spec.fireRate;

    let dirX = Math.sin(this.activeVehicle ? this.activeVehicle.yaw : this.camYaw);
    let dirY = 0;
    let dirZ = Math.cos(this.activeVehicle ? this.activeVehicle.yaw : this.camYaw);
    let ox = this.px;
    let oy = this.py + 1.25;
    let oz = this.pz;

    if (this.activeVehicle) {
      const av = this.activeVehicle;
      if (av.kind === 'jet' || av.kind === 'heli') {
        _craftFwd.copy(_localFwd).applyQuaternion(av.quat).normalize();
        dirX = _craftFwd.x;
        dirY = _craftFwd.y;
        dirZ = _craftFwd.z;
        _vecA.copy(av.rig.muzzleOffset).applyQuaternion(av.quat);
      } else {
        _vecA.copy(av.rig.muzzleOffset).applyAxisAngle(_upAxis, av.yaw);
      }
      ox = av.x + _vecA.x;
      oy = av.y + _vecA.y;
      oz = av.z + _vecA.z;
    } else {
      this.pyaw = this.camYaw;
      this.playerRig.root.rotation.y = this.pyaw;
      this.fireAnimHoldTimer = 0.28;
      if (this.mixamoReady) {
        this.transitionMixamoClip('fireRifle', 0.06, 1.5, this.currentMixamoClip !== 'fireRifle');
      } else if (this.playerRig.boneBindings) {
        this.applySkinnedHeroPose(0, 0.04, -0.14, 0.14, 0, 0, 0.04, 0.04, 0.1, 1.55, 0.16, 0.08);
      } else {
        this.playerRig.rightArm.rotation.x = -1.55;
        this.playerRig.rightForearm.rotation.x = -0.1;
      }
      this.playerRig.root.updateMatrixWorld(true);
      if (this.adsActive && usingHandWeapon) {
        // In ADS / Sniper Scope mode, fire dead-center down the camera look ray so bullets match the red dot
        this.camera.getWorldDirection(_vecB).normalize();
        dirX = _vecB.x;
        dirY = _vecB.y;
        dirZ = _vecB.z;
        ox = this.camera.position.x + dirX * 1.1;
        oy = this.camera.position.y + dirY * 1.1;
        oz = this.camera.position.z + dirZ * 1.1;
      } else {
        const localMuzzle = this.playerRig.weaponMuzzles[spec.id];
        if (localMuzzle && spec.id !== 'unarmed') {
          _vecA.copy(localMuzzle);
          this.playerRig.weaponSocket.localToWorld(_vecA);
          ox = _vecA.x;
          oy = _vecA.y;
          oz = _vecA.z;
        } else {
          _vecA.copy(this.playerRig.muzzleOffset).applyAxisAngle(_upAxis, this.pyaw);
          ox = this.px + _vecA.x;
          oy = this.py + _vecA.y;
          oz = this.pz + _vecA.z;
        }
      }
      this.recoilTimer = usingHandWeapon && (spec.id === 'shotgun' || spec.id === 'sniper' || spec.isExplosive) ? 0.34 : 0.18;
      this.aimBlend = 1.0;
    }

    const baseYaw = Math.atan2(dirX, dirZ);
    const pellets = usingHandWeapon ? spec.pellets : 1;
    const spread = usingHandWeapon ? spec.spread : 0.015;
    const bSpeed = isTank ? 68 : isAircraft ? 92 : spec.bulletSpeed;
    const bDamage = isTank ? 110 : isAircraft ? 42 : spec.damage;
    const bLife = usingHandWeapon ? Math.max(0.35, spec.range / Math.max(10, bSpeed)) : 1.5;
    const isRpgShot = usingHandWeapon && spec.isExplosive;

    for (let p = 0; p < pellets; p++) {
      const yawJitter = (Math.random() - 0.5) * 2 * spread;
      const sx = isAircraft ? dirX : Math.sin(baseYaw + yawJitter);
      const sz = isAircraft ? dirZ : Math.cos(baseYaw + yawJitter);
      const bullet = new THREE.Mesh(this.bulletGeo, this.bulletMat);
      bullet.scale.setScalar(
        isTank || isRpgShot
          ? 2.6
          : spec.id === 'sniper' && usingHandWeapon
            ? 1.55
            : spec.id === 'shotgun' && usingHandWeapon
              ? 0.85
              : 1
      );
      bullet.position.set(ox, oy, oz);
      if (isAircraft && this.activeVehicle) {
        bullet.quaternion.copy(this.activeVehicle.quat);
      } else {
        bullet.rotation.y = Math.atan2(sx, sz);
      }
      this.scene.add(bullet);

      this.bullets.push({
        mesh: bullet,
        x: ox,
        y: oy,
        z: oz,
        vx: sx * bSpeed,
        vy: dirY * bSpeed,
        vz: sz * bSpeed,
        life: bLife,
        fromEnemy: false,
        isShell: Boolean(isTank || isRpgShot),
        damage: bDamage,
        isRpg: isRpgShot,
      });
    }

    // Distinct per-weapon muzzle flash scale, color & recoil bloom
    const flashScale = isTank ? 2.4 : isAircraft ? 1.25 : spec.muzzleScale;
    const flashColor = isTank ? 0xff9a3b : isAircraft ? 0xffe49e : spec.muzzleColorHex;
    (this.muzzleFlash.material as THREE.MeshBasicMaterial).color.setHex(flashColor);
    this.muzzleFlash.scale.setScalar(Math.max(0.5, flashScale));
    this.muzzleFlash.position.set(ox, oy, oz);
    this.muzzleFlash.visible = true;
    this.muzzleTimer = isTank || isRpgShot ? 0.11 : spec.id === 'shotgun' ? 0.08 : 0.055;
    this.crosshairRecoil = Math.min(1, this.crosshairRecoil + (isTank || isRpgShot ? 0.95 : spec.recoil));
    if (this.flashLight && this.graphicsQuality !== 'low') {
      this.flashLight.position.set(ox, oy, oz);
      this.flashLight.color.setHex(flashColor);
      this.flashLight.intensity = isTank || isRpgShot ? 12.5 : spec.id === 'shotgun' ? 7.2 : 4.2;
      this.flashLightTimer = isTank || isRpgShot ? 0.16 : 0.07;
    }

    // Light, smooth weapon-fire camera shake & subtle FOV kick (preserve ADS zoom while firing!)
    const kick = isTank || isRpgShot ? 0.34 : usingHandWeapon && spec.id === 'sniper' ? (this.adsActive ? 0.08 : 0.24) : usingHandWeapon && spec.id === 'shotgun' ? 0.2 : 0.08;
    this.shakeIntensity = Math.min(0.45, Math.max(this.shakeIntensity, kick));
    this.fovPunch = Math.max(this.fovPunch, isTank || isRpgShot ? 3.0 : this.adsActive ? (spec.id === 'sniper' ? 0.9 : 0.45) : 0.7);
  }

  private spawnSparks(x: number, y: number, z: number, count = 5): void {
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(this.sparkGeo, this.sparkMat);
      mesh.position.set(x, y, z);
      this.scene.add(mesh);
      this.sparks.push({
        mesh,
        vx: (Math.random() - 0.5) * 9,
        vy: 2 + Math.random() * 6,
        vz: (Math.random() - 0.5) * 9,
        life: 0.28 + Math.random() * 0.2,
      });
    }
  }

  private spawnSplash(x: number, y: number, z: number, count = 6): void {
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(this.splashGeo, this.splashMat);
      mesh.position.set(x + (Math.random() - 0.5) * 0.6, y, z + (Math.random() - 0.5) * 0.6);
      this.scene.add(mesh);
      this.sparks.push({
        mesh,
        vx: (Math.random() - 0.5) * 5.2,
        vy: 2.2 + Math.random() * 3.8,
        vz: (Math.random() - 0.5) * 5.2,
        life: 0.34 + Math.random() * 0.22,
      });
    }
  }

  /**
   * Single source of truth for walkable/drivable ground surface height, including
   * elevated highway bridge decks, sloped approach ramps, raised city sidewalks (0.20m),
   * Central Park lawn (0.26m), and road asphalt clearance (0.02m).
   */
  private getGroundHeight(x: number, z: number): number {
    if (x >= BRIDGE_RAMP_WEST_START && x <= BRIDGE_RAMP_EAST_END) {
      for (let i = 0; i < BRIDGE_Z_CENTERS.length; i++) {
        if (Math.abs(z - BRIDGE_Z_CENTERS[i]) <= BRIDGE_HALF_W) {
          if (x >= BRIDGE_DECK_MIN_X && x <= BRIDGE_DECK_MAX_X) {
            return BRIDGE_DECK_Y;
          }
          if (x < BRIDGE_DECK_MIN_X) {
            const t = (x - BRIDGE_RAMP_WEST_START) / (BRIDGE_DECK_MIN_X - BRIDGE_RAMP_WEST_START);
            return THREE.MathUtils.lerp(BRIDGE_BASE_Y, BRIDGE_DECK_Y, THREE.MathUtils.clamp(t, 0, 1));
          }
          const t = (x - BRIDGE_DECK_MAX_X) / (BRIDGE_RAMP_EAST_END - BRIDGE_DECK_MAX_X);
          return THREE.MathUtils.lerp(BRIDGE_DECK_Y, BRIDGE_BASE_Y, THREE.MathUtils.clamp(t, 0, 1));
        }
      }
    }
    // Central Park raised lawn (box top at y = 0.26)
    if (Math.abs(x) <= 15 && Math.abs(z) <= 15) {
      return 0.26;
    }
    // City block raised concrete sidewalks (box center y=0.09, height=0.22 => top y=0.20)
    const halfBlock = BLOCK_SPAN * 0.5;
    if (
      (Math.abs(x + 92) <= halfBlock || Math.abs(x + 48) <= halfBlock || Math.abs(x) <= halfBlock) &&
      (Math.abs(z + 48) <= halfBlock || Math.abs(z) <= halfBlock || Math.abs(z - 48) <= halfBlock)
    ) {
      return 0.2;
    }
    // Slightly above asphalt plane (y=0.01) so tires sit crisp with zero sinking/z-fighting
    return 0.02;
  }

  private isOverBridge(x: number, z: number): boolean {
    if (x < BRIDGE_RAMP_WEST_START || x > BRIDGE_RAMP_EAST_END) return false;
    for (let i = 0; i < BRIDGE_Z_CENTERS.length; i++) {
      if (Math.abs(z - BRIDGE_Z_CENTERS[i]) <= BRIDGE_HALF_W + 0.25) return true;
    }
    return false;
  }

  private isInWater(x: number, z: number): boolean {
    // Coastal river dividing Downtown & East Expansion (elevated bridge decks & ramps stay dry!)
    if (x >= 50.5 && x <= 87.5 && !this.isOverBridge(x, z)) return true;
    // Safe House Villa swimming pool
    if (x >= -85.5 && x <= -74.5 && z >= 106.75 && z <= 113.25) return true;
    return false;
  }

  private isPointInsideWall(x: number, z: number, y: number): boolean {
    if (y > 9.5) return false;
    for (let i = 0; i < this.colliders.length; i++) {
      const b = this.colliders[i];
      if (x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ) return true;
    }
    return false;
  }

  private segmentDistSqToPoint(
    ax: number,
    az: number,
    bx: number,
    bz: number,
    px: number,
    pz: number
  ): number {
    const abx = bx - ax;
    const abz = bz - az;
    const lenSq = abx * abx + abz * abz;
    if (lenSq < 0.0001) {
      const dx = px - ax;
      const dz = pz - az;
      return dx * dx + dz * dz;
    }
    const t = THREE.MathUtils.clamp(((px - ax) * abx + (pz - az) * abz) / lenSq, 0, 1);
    const cx = ax + abx * t;
    const cz = az + abz * t;
    const dx = px - cx;
    const dz = pz - cz;
    return dx * dx + dz * dz;
  }

  private awardCash(amount: number): void {
    this.cash = addSharedCash(amount);
  }

  private resolveBuildingCollision(x: number, z: number, radius: number, allowFlyOver = false): [number, number] {
    let rx = THREE.MathUtils.clamp(x, -WORLD_LIMIT, WORLD_LIMIT);
    let rz = THREE.MathUtils.clamp(z, -WORLD_LIMIT, WORLD_LIMIT);
    if (allowFlyOver) return [rx, rz];

    for (let iter = 0; iter < 3; iter++) {
      let moved = false;
      // 1. AABB buildings, walls, bridge guard rails, hangars, containers, villa, planes
      for (let i = 0; i < this.colliders.length; i++) {
        const b = this.colliders[i];
        const closestX = THREE.MathUtils.clamp(rx, b.minX, b.maxX);
        const closestZ = THREE.MathUtils.clamp(rz, b.minZ, b.maxZ);
        const dx = rx - closestX;
        const dz = rz - closestZ;
        const distSq = dx * dx + dz * dz;
        if (distSq < radius * radius) {
          moved = true;
          if (distSq > 0.0001) {
            const d = Math.sqrt(distSq);
            rx += (dx / d) * (radius - d);
            rz += (dz / d) * (radius - d);
          } else {
            const dl = Math.abs(rx - b.minX);
            const dr = Math.abs(b.maxX - rx);
            const dt = Math.abs(rz - b.minZ);
            const db = Math.abs(b.maxZ - rz);
            const m = Math.min(dl, dr, dt, db);
            if (m === dl) rx = b.minX - radius;
            else if (m === dr) rx = b.maxX + radius;
            else if (m === dt) rz = b.minZ - radius;
            else rz = b.maxZ + radius;
          }
        }
      }

      // 2. Circle-vs-Circle colliders: trees, street lights, traffic signals, smokestacks, ATC tower
      for (let i = 0; i < this.circleColliders.length; i++) {
        const c = this.circleColliders[i];
        const dx = rx - c.x;
        const dz = rz - c.z;
        const minDist = radius + c.r;
        const distSq = dx * dx + dz * dz;
        if (distSq < minDist * minDist) {
          moved = true;
          const d = distSq > 0.0001 ? Math.sqrt(distSq) : 0.01;
          const nx = distSq > 0.0001 ? dx / d : 1;
          const nz = distSq > 0.0001 ? dz / d : 0;
          rx += nx * (minDist - d);
          rz += nz * (minDist - d);
        }
      }

      rx = THREE.MathUtils.clamp(rx, -WORLD_LIMIT, WORLD_LIMIT);
      rz = THREE.MathUtils.clamp(rz, -WORLD_LIMIT, WORLD_LIMIT);
      if (!moved) break;
    }
    return [rx, rz];
  }

  private resolveVehicleCollisionForPoint(
    x: number,
    z: number,
    radius: number,
    ignoreVehicle: VehicleEntity | null = null
  ): { x: number; z: number; hitVehicle: VehicleEntity | null } {
    let rx = x;
    let rz = z;
    let hitVehicle: VehicleEntity | null = null;
    for (let i = 0; i < this.vehicles.length; i++) {
      const other = this.vehicles[i];
      if (other === ignoreVehicle || other.y > 2.2) continue;
      const otherR = Math.max(other.rig.halfW, other.rig.halfL * 0.68);
      const dx = rx - other.x;
      const dz = rz - other.z;
      const minDist = radius + otherR;
      const distSq = dx * dx + dz * dz;
      if (distSq < minDist * minDist) {
        const d = distSq > 0.0001 ? Math.sqrt(distSq) : 0.01;
        const nx = distSq > 0.0001 ? dx / d : 1;
        const nz = distSq > 0.0001 ? dz / d : 0;
        const overlap = minDist - d;
        rx += nx * overlap;
        rz += nz * overlap;
        hitVehicle = other;
      }
    }
    return { x: rx, z: rz, hitVehicle };
  }

  private updateDayNight(dt: number): void {
    if (this.timeMode === 'auto') {
      this.timeOfDay = (this.timeOfDay + dt * 0.009) % 1;
    } else if (this.timeMode === 'day') {
      this.timeOfDay = 0.32;
    } else if (this.timeMode === 'sunset') {
      this.timeOfDay = 0.56;
    } else {
      this.timeOfDay = 0.86;
    }

    const t = this.timeOfDay;
    const sunElev = Math.sin(t * Math.PI * 2); // >0 day, <0 night
    const dayFactor = THREE.MathUtils.clamp((sunElev + 0.1) / 0.65, 0, 1);
    const sunsetFactor = THREE.MathUtils.clamp(1 - Math.abs(sunElev) / 0.28, 0, 1);
    this.isNight = dayFactor < 0.35;

    // Sky & fog interpolation (slightly overcast moody slate haze during rain)
    _tmpColor.copy(_skyNight).lerp(_skyDay, dayFactor).lerp(_skySunset, sunsetFactor * 0.55);
    if (this.wetness > 0.01) {
      _tmpColor.lerp(_fogRain, this.wetness * (0.25 + dayFactor * 0.35));
    }
    if (this.scene.background instanceof THREE.Color) {
      this.scene.background.copy(_tmpColor);
    } else {
      this.scene.background = _tmpColor.clone();
    }
    this.skyDomeMat.color.copy(_tmpColor).lerp(_whiteColor, dayFactor * (0.65 - this.wetness * 0.32));
    if (this.scene.fog instanceof THREE.Fog || this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.copy(_fogNight).lerp(_fogDay, dayFactor).lerp(_fogSunset, sunsetFactor * 0.5);
      if (this.wetness > 0.01) {
        this.scene.fog.color.lerp(_fogRain, this.wetness * 0.42);
      }
    }

    // Sun / cool moonlight position & intensities (follow player so soft shadow map stays crisp!)
    const sunAngle = t * Math.PI * 2;
    const sunOffX = Math.cos(sunAngle) * 78;
    const sunOffY = Math.max(26, Math.abs(sunElev) * 72);
    this.sunLight.position.set(this.px + sunOffX, sunOffY, this.pz + 48);
    this.sunLight.target.position.set(this.px, 0, this.pz);
    this.sunLight.color.copy(_sunNight).lerp(_sunDay, dayFactor).lerp(_sunSunset, sunsetFactor * 0.55);
    this.sunLight.intensity = (0.48 + dayFactor * 2.05) * (1 - this.wetness * 0.28);
    this.hemiLight.intensity = 0.42 + dayFactor * 0.54;
    this.hemiLight.color.setHex(this.isNight ? 0x5c82c4 : 0x9bc2ea);

    // Warm glowing building windows & Interior Mapping 3D rooms at sunset/night
    const winGlow = this.isNight ? 0.45 : sunsetFactor > 0.15 ? sunsetFactor * 0.25 : 0;
    for (let i = 0; i < this.nightWindowMats.length; i++) {
      this.nightWindowMats[i].emissiveIntensity = winGlow;
    }
    const interiorNight = this.isNight ? 1.0 : THREE.MathUtils.clamp(sunsetFactor * 0.85, 0, 1);
    const nowSec = performance.now() * 0.001;
    if (this.cityInteriorUniforms) {
      this.cityInteriorUniforms.uNightFactor.value = interiorNight;
      this.cityInteriorUniforms.uTime.value = nowSec;
      this.cityInteriorUniforms.uSunDir.value.set(sunOffX, sunOffY, 48).normalize();
      if (this.scene.fog instanceof THREE.FogExp2) {
        this.cityInteriorUniforms.uFogColor.value.copy(this.scene.fog.color);
        this.cityInteriorUniforms.uFogDensity.value = this.scene.fog.density;
      }
    }
    if (this.horizonInteriorUniforms) {
      this.horizonInteriorUniforms.uNightFactor.value = interiorNight;
      this.horizonInteriorUniforms.uTime.value = nowSec;
      this.horizonInteriorUniforms.uSunDir.value.set(sunOffX, sunOffY, 48).normalize();
      if (this.scene.fog instanceof THREE.FogExp2) {
        this.horizonInteriorUniforms.uFogColor.value.copy(this.scene.fog.color);
        this.horizonInteriorUniforms.uFogDensity.value = Math.max(0.0016, this.scene.fog.density * 0.72);
      }
    }
    // Sync animated river water reflections & GPU wind cloth flags
    if (this.waterUniforms) {
      this.waterUniforms.uTime.value = nowSec;
      this.waterUniforms.uSunDir.value.set(sunOffX, sunOffY, 48).normalize();
      this.waterUniforms.uSunColor.value.copy(this.sunLight.color);
      this.waterUniforms.uSkyColor.value.copy(this.skyDomeMat.color);
      this.waterUniforms.uDeepColor.value.setHex(this.isNight ? 0x0a1e2e : sunsetFactor > 0.3 ? 0x1c3a4c : 0x134254);
      this.waterUniforms.uShallowColor.value.setHex(this.isNight ? 0x143347 : sunsetFactor > 0.3 ? 0x3b6573 : 0x28788a);
      if (this.scene.fog instanceof THREE.FogExp2) {
        this.waterUniforms.uFogColor.value.copy(this.scene.fog.color);
        this.waterUniforms.uFogDensity.value = this.scene.fog.density;
      }
    }
    const windStr = 0.95 + this.wetness * 0.95;
    const clothLight = 0.45 + dayFactor * 0.62;
    for (let i = 0; i < this.clothUniforms.length; i++) {
      this.clothUniforms[i].uTime.value = nowSec;
      this.clothUniforms[i].uWindStrength.value = windStr;
      this.clothUniforms[i].uBrightness.value = clothLight;
    }

    // Subtle player-following warm headlight/street fill light (High quality at night only)
    if (this.nightPlayerLight) {
      const enableNightFill = this.graphicsQuality === 'high' && (this.isNight || sunsetFactor > 0.45);
      this.nightPlayerLight.position.set(this.px, this.py + 4.2, this.pz);
      this.nightPlayerLight.intensity = enableNightFill ? (this.isNight ? 16 : 6) : 0;
    }

    // Glowing Indian neon street signboards (HOTEL, CAFE, DOSA, CHAI, RADIO)
    const neonGlow = this.isNight
      ? 1.85 + this.wetness * 0.45
      : sunsetFactor > 0.15
        ? 0.65 + sunsetFactor * 1.05 + this.wetness * 0.25
        : 0.22 + this.wetness * 0.55;
    for (let i = 0; i < this.neonSignMats.length; i++) {
      this.neonSignMats[i].emissiveIntensity = neonGlow;
    }

    // Wet-road planar puddle Reflector (visible ONLY during rain on Medium/High GPU)
    if (this.wetReflector && this.wetReflectorMat) {
      const showRefl = !this.isSoftwareGl && this.graphicsQuality !== 'low' && this.wetness > 0.04;
      this.wetReflector.visible = showRefl;
      if (showRefl) {
        this.wetReflectorMat.uniforms.uTime.value = nowSec;
        const nightBoost = this.isNight ? 1.25 : 0.9;
        this.wetReflectorMat.uniforms.uOpacity.value = Math.min(0.46, this.wetness * 0.34 * nightBoost);
      }
    }

    // Toggle Street Lamps, Misty Volumetric Light Shafts & Headlight Glow
    if (this.streetLampMat) {
      this.streetLampMat.emissiveIntensity = this.isNight ? 2.4 : sunsetFactor > 0.25 ? 1.2 : 0.35;
    }
    if (this.lampShaftsMesh && this.lampShaftMat) {
      const showLampShafts =
        this.graphicsQuality !== 'low' && (this.isNight || sunsetFactor > 0.22 || this.wetness > 0.35);
      this.lampShaftsMesh.visible = showLampShafts;
      this.lampShaftMat.opacity = this.isNight
        ? 0.18 + this.wetness * 0.1
        : Math.max(sunsetFactor * 0.12, this.wetness * 0.09);
    }
    if (this.sunShaftGroup && this.sunShaftMat) {
      this.sunShaftGroup.visible = this.graphicsQuality !== 'low' && dayFactor > 0.16 && this.wetness < 0.7;
      this.sunShaftGroup.position.set(this.px, 0, this.pz);
      this.sunShaftGroup.rotation.y = Math.atan2(sunOffX, 48);
      this.sunShaftMat.color.setHex(sunsetFactor > 0.25 ? 0xffcb80 : 0xffe8b8);
      this.sunShaftMat.opacity = Math.max(0, 0.06 + sunsetFactor * 0.06) * dayFactor * (1 - this.wetness * 0.62);
    }
    if (this.dustMat) {
      this.dustMat.opacity = (this.isNight ? 0.24 : 0.42) * (1 - this.wetness * 0.5);
      this.dustMat.color.setHex(this.isNight ? 0xa5b4fc : sunsetFactor > 0.35 ? 0xffcb8c : 0xffebc2);
    }
    if (this.bloomPass) {
      this.bloomPass.strength = this.isNight ? 0.36 : 0.22 + this.wetness * 0.08;
    }
    if (this.gradePass) {
      this.gradePass.uniforms.uWarmth.value = this.isNight ? -0.032 : (0.032 + sunsetFactor * 0.04) * (1 - this.wetness * 0.65);
      this.gradePass.uniforms.uVignette.value = this.isNight ? 0.35 : 0.26;
    }
    if (this.scene.fog instanceof THREE.FogExp2) {
      const baseFog = this.isNight ? 0.004 : sunsetFactor > 0.3 ? 0.0035 : 0.0029;
      this.scene.fog.density = baseFog + this.wetness * 0.0018;
    }
    // Sync Rayleigh atmospheric scattering & lighting uniforms on eroded clipmap mountains
    if (this.terrainSystem) {
      const u = this.terrainSystem.uniforms;
      u.uSunDir.value.set(sunOffX, sunOffY, 48).normalize();
      u.uSunColor.value.copy(this.sunLight.color).multiplyScalar(this.isNight ? 0.55 : 0.95);
      u.uAmbientColor.value.setHex(this.isNight ? 0x263864 : sunsetFactor > 0.3 ? 0x8f7a96 : 0x7ba4d6);
      u.uRayleighColor.value
        .setHex(this.isNight ? 0x1c315e : sunsetFactor > 0.3 ? 0x9aa4cf : 0x6ea8e8)
        .lerp(_fogRain, this.wetness * 0.45);
      if (this.scene.fog instanceof THREE.FogExp2) {
        u.uFogColor.value.copy(this.scene.fog.color);
        u.uFogDensity.value = 0.0018 + this.wetness * 0.0014 + (this.isNight ? 0.0007 : 0);
      }
    }
    for (let i = 0; i < this.vehicles.length; i++) {
      const cone = this.vehicles[i].rig.headlightCone;
      if (cone) cone.visible = this.isNight || this.wetness > 0.55;
    }
    for (let i = 0; i < this.watchtowerBeams.length; i++) {
      const beam = this.watchtowerBeams[i];
      beam.visible = this.isNight || sunsetFactor > 0.3;
      beam.rotation.y += dt * (0.45 + i * 0.08);
    }
  }

  private updateTrafficSignals(dt: number): void {
    this.signalTimer += dt;
    if (this.signalPhase === 0 && this.signalTimer > 6) {
      this.signalPhase = 1;
      this.signalTimer = 0;
    } else if (this.signalPhase === 1 && this.signalTimer > 6) {
      this.signalPhase = 2;
      this.signalTimer = 0;
    } else if (this.signalPhase === 2 && this.signalTimer > 2) {
      this.signalPhase = 0;
      this.signalTimer = 0;
    }

    for (let i = 0; i < this.trafficSignals.length; i++) {
      const sig = this.trafficSignals[i];
      sig.redMat.color.setHex(this.signalPhase === 0 ? 0xff2a2a : 0x3b0c0c);
      sig.yellowMat.color.setHex(this.signalPhase === 2 ? 0xfacc15 : 0x3b2c06);
      sig.greenMat.color.setHex(this.signalPhase === 1 ? 0x22c55e : 0x063016);
    }
  }

  private readMoveInput(): { x: number; y: number } {
    let kx = 0;
    let ky = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) kx -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) kx += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) ky -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) ky += 1;
    const kLen = Math.hypot(kx, ky);
    if (kLen > 1) {
      kx /= kLen;
      ky /= kLen;
    }
    const useJoy = Math.hypot(this.joyX, this.joyY) > 0.06;
    return { x: useJoy ? this.joyX : kx, y: useJoy ? this.joyY : ky };
  }

  private step(rawDt: number): void {
    // Smooth bullet-time slow motion (0.35x when SLOW-MO is active)
    const targetScale = this.slowMoActive ? 0.35 : 1;
    this.timeScale = THREE.MathUtils.damp(this.timeScale, targetScale, 8, rawDt);
    const dt = rawDt * this.timeScale;

    this.fireCooldown = Math.max(0, this.fireCooldown - rawDt);
    this.policeSpawnCooldown = Math.max(0, this.policeSpawnCooldown - dt);
    this.camTimeSinceDrag += rawDt;

    if (this.toastTimer > 0) {
      this.toastTimer -= rawDt;
      if (this.toastTimer <= 0) this.toastText = null;
    }
    if (this.muzzleTimer > 0) {
      this.muzzleTimer -= rawDt;
      if (this.muzzleTimer <= 0) this.muzzleFlash.visible = false;
    }
    if (this.flashLightTimer > 0 && this.flashLight) {
      this.flashLightTimer -= rawDt;
      if (this.flashLightTimer <= 0) this.flashLight.intensity = 0;
    }
    if (this.fireHeld) this.tryFire();
    this.crosshairRecoil = THREE.MathUtils.damp(this.crosshairRecoil, this.fireHeld ? 0.25 : 0, 10, rawDt);
    this.aimTargetHit = this.checkAimTarget();

    // Smooth rain wetness transition on roads, sidewalks & tarmac
    const targetWet = this.rainEnabled ? 1 : 0;
    const prevWet = this.wetness;
    this.wetness = THREE.MathUtils.damp(this.wetness, targetWet, this.rainEnabled ? 0.9 : 0.45, rawDt);
    if (Math.abs(this.wetness - prevWet) > 0.001) {
      for (let i = 0; i < this.wetSurfaceMats.length; i++) {
        const ws = this.wetSurfaceMats[i];
        ws.mat.roughness = THREE.MathUtils.lerp(ws.baseRoughness, ws.wetRoughness, this.wetness);
        ws.mat.envMapIntensity = THREE.MathUtils.lerp(ws.baseEnv, ws.wetEnv, this.wetness);
        ws.mat.color.copy(ws.baseColor).multiplyScalar(1 - this.wetness * 0.28);
      }
    }

    // Update falling rain streaks tightly wrapped around the ACTIVE camera lens (zero GC)
    if (this.rainEnabled && this.rainLines && this.rainOffsets) {
      const attr = this.rainLines.geometry.getAttribute('position') as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;
      const fallSpeed = 34 * rawDt;
      const cx = this.camera.position.x;
      const cy = this.camera.position.y;
      const cz = this.camera.position.z;
      for (let i = 0; i < this.rainStreakCount; i++) {
        const i3 = i * 3;
        const i6 = i * 6;
        this.rainOffsets[i3 + 1] -= fallSpeed;
        if (this.rainOffsets[i3 + 1] < -5) {
          this.rainOffsets[i3 + 1] += 18;
          this.rainOffsets[i3] = (Math.random() - 0.5) * 32;
          this.rainOffsets[i3 + 2] = (Math.random() - 0.5) * 32;
        }
        const rx = cx + this.rainOffsets[i3];
        const ry = cy + this.rainOffsets[i3 + 1];
        const rz = cz + this.rainOffsets[i3 + 2];
        arr[i6] = rx;
        arr[i6 + 1] = ry;
        arr[i6 + 2] = rz;
        arr[i6 + 3] = rx - 0.11;
        arr[i6 + 4] = ry - 1.35;
        arr[i6 + 5] = rz - 0.06;
      }
      attr.needsUpdate = true;
    }

    this.updateDayNight(dt);
    this.updateTrafficSignals(dt);

    // Animate 3D Story Waypoint beacon & check arrival
    if (this.storyWaypoint && this.waypointGroup) {
      this.waypointPulse += rawDt * 2.6;
      if (this.waypointDiamond) {
        this.waypointDiamond.rotation.y += rawDt * 2.1;
        this.waypointDiamond.position.y = 5.4 + Math.sin(this.waypointPulse) * 0.75;
      }
      if (this.waypointRing) {
        const s = 1 + Math.sin(this.waypointPulse * 1.5) * 0.14;
        this.waypointRing.scale.set(s, s, 1);
      }
      const distWp = Math.hypot(this.px - this.storyWaypoint.x, this.pz - this.storyWaypoint.z);
      if (distWp < 10.5 && this.waypointReachedId !== this.storyWaypoint.missionId) {
        this.waypointReachedId = this.storyWaypoint.missionId;
        this.audio.playCheatSuccess();
        this.onStoryWaypointReached?.(this.storyWaypoint.missionId);
      }
    }

    // Distance culling every 0.25s for smooth 60fps Android performance
    this.cullTimer += dt;
    if (this.cullTimer >= 0.25) {
      this.cullTimer = 0;
      for (let i = 0; i < this.cullables.length; i++) {
        const c = this.cullables[i];
        const dx = c.x - this.camPos.x;
        const dz = c.z - this.camPos.z;
        c.obj.visible = dx * dx + dz * dz <= c.maxDistSq;
      }
    }

    // Military Base Trespassing check (triggers instant 5★ Military Alert!)
    const mb = WORLD3D_ZONES.military;
    const inBase =
      this.px >= mb.xMin && this.px <= mb.xMax && this.pz >= mb.zMin && this.pz <= mb.zMax;
    if (inBase && !this.insideMilitaryAlerted) {
      this.insideMilitaryAlerted = true;
      this.wantedHeat = 5;
      this.wantedStars = 5;
      this.audio.playErrorBuzz();
      this.showToast('RESTRICTED AREA! 5★ MILITARY ALERT', '#ef4444');
      this.ensurePolicePursuers();
    } else if (!inBase && this.wantedStars === 0) {
      this.insideMilitaryAlerted = false;
    }

    // Safe House Villa Heal & Garage pad check
    const sh = WORLD3D_ZONES.safeHouse;
    this.atSafeHouseGarage =
      Math.hypot(this.px - sh.garageX, this.pz - sh.garageZ) < 6.5;
    if (Math.hypot(this.px - sh.healX, this.pz - sh.healZ) < 4.5) {
      if (this.pHp < 100) {
        this.pHp = 100;
        this.audio.playCash();
        this.showToast('SAFE HOUSE: HP 100% RESTORED', '#4ade80');
      }
      this.wantedHeat = Math.max(0, this.wantedHeat - dt * 0.45);
    }

    if (this.wantedHeat > 0) {
      this.wantedHeat = Math.max(0, this.wantedHeat - dt * (inBase ? 0 : 0.065));
      this.wantedStars = Math.min(5, Math.ceil(this.wantedHeat));
      if (this.wantedStars > 0) this.ensurePolicePursuers();
    }

    // Escape-with-jewellery-loot payout once wanted stars drop to 0!
    if (this.pendingJewelleryLoot > 0 && this.wantedStars === 0) {
      const cashOut = this.pendingJewelleryLoot;
      this.pendingJewelleryLoot = 0;
      this.awardCash(cashOut);
      this.audio.playCheatSuccess();
      this.audio.playCash();
      this.showToast(`ESCAPED! Jewellery loot sold +₹${cashOut.toLocaleString('en-IN')}`, '#4ade80');
    }

    // Update World POIs with crisp distance-based icon -> label scaling
    this.poiPulse += rawDt * 2.4;
    let closestPoi: string | null = null;
    let closestPoiDist = 6.2;
    for (let i = 0; i < this.pois.length; i++) {
      const p = this.pois[i];
      if (p.cooldownRemaining > 0) p.cooldownRemaining = Math.max(0, p.cooldownRemaining - rawDt);
      const d = Math.hypot(this.px - p.x, this.pz - p.z);
      // 0 when far (>26m => tiny glowing dot only), 1 when close (<=13m => crisp name label)
      const nearFactor = THREE.MathUtils.clamp(1 - (d - 13) / 13, 0, 1);

      if (p.diamondMesh) {
        p.diamondMesh.rotation.y += rawDt * 1.8;
        p.diamondMesh.position.y = 1.2 + Math.sin(this.poiPulse + i) * 0.14;
        const ds = 0.72 + nearFactor * 0.28;
        p.diamondMesh.scale.setScalar(ds);
      }
      if (p.ringMesh) {
        const s = (0.92 + nearFactor * 0.12) + Math.sin(this.poiPulse * 1.3 + i) * 0.05;
        p.ringMesh.scale.set(s, s, 1);
      }
      if (p.pillarMesh) {
        const pMat = p.pillarMesh.material as THREE.MeshBasicMaterial;
        pMat.opacity = 0.06 + nearFactor * 0.08;
      }
      if (p.dotSprite) {
        const dotMat = p.dotSprite.material as THREE.SpriteMaterial;
        dotMat.opacity = (1 - nearFactor) * 0.88;
        p.dotSprite.visible = dotMat.opacity > 0.04;
        const dotScale = THREE.MathUtils.clamp(0.45 + d * 0.012, 0.48, 1.05);
        p.dotSprite.scale.set(dotScale, dotScale, 1);
      }
      if (p.labelSprite) {
        const lblMat = p.labelSprite.material as THREE.SpriteMaterial;
        lblMat.opacity = nearFactor * 0.96;
        p.labelSprite.visible = nearFactor > 0.05;
        const ls = 0.78 + nearFactor * 0.22;
        p.labelSprite.scale.set(2.1 * ls, 0.52 * ls, 1);
      }
      if (d < closestPoiDist) {
        closestPoiDist = d;
        closestPoi = p.id;
      }
    }
    this.nearPoiId = closestPoi;

    // Active Robbery progress bar (must stay within 16m of Bank / Shop!)
    if (this.activeRob) {
      const poi = this.pois.find((p) => p.id === this.activeRob?.poiId);
      if (!poi || Math.hypot(this.px - poi.x, this.pz - poi.z) > 16) {
        this.showToast('ROBBERY CANCELLED! Stay near target', '#fbbf24');
        this.activeRob = null;
      } else {
        this.activeRob.elapsed += rawDt;
        if (this.activeRob.elapsed >= this.activeRob.durationSec) {
          const payout = this.activeRob.reward;
          const label = this.activeRob.label;
          poi.cooldownRemaining = poi.cooldownSec;
          this.activeRob = null;
          this.awardCash(payout);
          this.audio.playCheatSuccess();
          this.audio.playCash();
          this.showToast(`${label} CLEARED! +₹${payout.toLocaleString('en-IN')}`, '#4ade80');
        }
      }
    }

    // Active Side Mission tracking
    if (this.activeSideMission && this.sideBeaconGroup) {
      const sm = this.activeSideMission;
      const tgt = sm.targets[sm.targetIdx];
      this.sideBeaconGroup.visible = true;
      this.sideBeaconGroup.position.set(tgt.x, this.getGroundHeight(tgt.x, tgt.z), tgt.z);
      if (this.sideBeaconDiamond) {
        this.sideBeaconDiamond.rotation.y += rawDt * 2.5;
        this.sideBeaconDiamond.position.y = 4.2 + Math.sin(this.poiPulse * 1.4) * 0.65;
      }
      if (this.sideBeaconRing) {
        const s = 1 + Math.sin(this.poiPulse * 2.0) * 0.14;
        this.sideBeaconRing.scale.set(s, s, 1);
      }

      if (sm.kind === 'delivery') {
        const dGoal = Math.hypot(this.px - tgt.x, this.pz - tgt.z);
        if (dGoal < 10.5 && this.activeVehicle) {
          this.awardCash(sm.reward);
          this.audio.playCheatSuccess();
          this.audio.playCash();
          this.showToast(`DELIVERY COMPLETE! +₹${sm.reward.toLocaleString('en-IN')}`, '#4ade80');
          this.activeSideMission = null;
          this.sideBeaconGroup.visible = false;
        }
      } else if (sm.kind === 'eliminate') {
        const alive = sm.spawnedSoldiers.filter((s) => !s.dead).length;
        if (alive === 0) {
          this.awardCash(sm.reward);
          this.audio.playCheatSuccess();
          this.audio.playCash();
          this.showToast(`GANG SWEEP DONE! +₹${sm.reward.toLocaleString('en-IN')}`, '#4ade80');
          this.activeSideMission = null;
          this.sideBeaconGroup.visible = false;
        }
      } else if (sm.kind === 'race') {
        const dCp = Math.hypot(this.px - tgt.x, this.pz - tgt.z);
        if (dCp < 11.0) {
          sm.targetIdx += 1;
          if (sm.targetIdx >= sm.targets.length) {
            this.awardCash(sm.reward);
            this.audio.playCheatSuccess();
            this.audio.playCash();
            this.showToast(`RACE WON! +₹${sm.reward.toLocaleString('en-IN')}`, '#4ade80');
            this.activeSideMission = null;
            this.sideBeaconGroup.visible = false;
          } else {
            this.audio.playCash();
            this.showToast(`CHECKPOINT ${sm.targetIdx}/${sm.targets.length}!`, '#38bdf8');
          }
        }
      }
    } else if (this.sideBeaconGroup) {
      this.sideBeaconGroup.visible = false;
    }

    const move = this.readMoveInput();
    if (this.playerDeadTimer > 0) {
      this.playerDeadTimer -= dt;
      if (this.mixamoReady && this.playerMixer) {
        this.transitionMixamoClip('death', 0.12, 1.0);
        this.playerMixer.update(dt);
      }
      this.playerRig.root.position.set(this.px, this.getGroundHeight(this.px, this.pz), this.pz);
      if (this.playerDeadTimer <= 0) {
        this.pHp = 100;
        this.wantedHeat = 0;
        this.wantedStars = 0;
        this.pendingJewelleryLoot = 0;
        this.activeRob = null;
        this.insideMilitaryAlerted = false;
        this.fastTravelTo(-82, 122, 'Safe House Villa');
        if (this.mixamoReady) {
          this.transitionMixamoClip(this.inventory.equippedWeapon !== 'unarmed' ? 'aimIdle' : 'idle', 0.2, 1.0, true);
        }
        this.showToast(this.playerDeathReason, '#f87171');
      }
    } else if (this.vehicleAnim) {
      const animVehicle = this.vehicleAnim.vehicle;
      this.updateVehicleEntryExitAnim(dt);
      this.applyVehicleDoorAngle(animVehicle, dt);
    } else if (this.activeVehicle) {
      this.updateDrivenVehicle(this.activeVehicle, move.x, move.y, dt);
      this.applyVehicleDoorAngle(this.activeVehicle, dt);
      this.px = this.activeVehicle.x;
      this.pz = this.activeVehicle.z;
      this.py = this.activeVehicle.y;
    } else {
      this.updatePlayerOnFoot(move.x, move.y, dt);
    }

    this.updateTrafficMilitaryAndSoldiers(dt);
    this.updateBulletsAndSparks(dt);
    this.updateNearestVehicle();
    this.updateCamera(dt);

    // Update floating ambient dust particles around player camera (zero GC)
    if (this.dustPoints && this.dustOffsets) {
      const posAttr = this.dustPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      const tNow = performance.now() * 0.00045;
      for (let i = 0; i < this.dustOffsets.length; i += 3) {
        this.dustOffsets[i] += dt * 0.38;
        this.dustOffsets[i + 2] += Math.sin(tNow + i) * dt * 0.22;
        if (this.dustOffsets[i] > 32) this.dustOffsets[i] -= 64;
        if (this.dustOffsets[i + 2] > 32) this.dustOffsets[i + 2] -= 64;
        if (this.dustOffsets[i + 2] < -32) this.dustOffsets[i + 2] += 64;
        arr[i] = this.px + this.dustOffsets[i];
        arr[i + 1] = this.py + this.dustOffsets[i + 1] + Math.sin(tNow * 1.6 + i * 0.7) * 0.35;
        arr[i + 2] = this.pz + this.dustOffsets[i + 2];
      }
      posAttr.needsUpdate = true;
    }

    // Measure real spatial distances for police siren & nearby ambient traffic audio
    let nearestPoliceDist = 9999;
    let nearestTrafficDist = 9999;
    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      if (v === this.activeVehicle || v.destroyed) continue;
      const d = Math.hypot(v.x - this.px, v.z - this.pz);
      if (v.isPolice && v.isNpc && d < nearestPoliceDist) nearestPoliceDist = d;
      if (v.isNpc && Math.abs(v.speed) > 1.2 && d < nearestTrafficDist) nearestTrafficDist = d;
    }

    const speed = this.activeVehicle ? Math.abs(this.activeVehicle.speed) : 0;
    this.audio.updateLoops(
      dt,
      Boolean(this.activeVehicle),
      speed / 30,
      nearestPoliceDist,
      this.wantedStars,
      false,
      this.activeVehicle?.kind === 'heli',
      nearestTrafficDist,
      140
    );

    this.hudEmitTimer += dt;
    const emitInterval = this.fireHeld || this.crosshairRecoil > 0.04 ? 0.05 : 0.1;
    if (this.hudEmitTimer >= emitInterval) {
      this.hudEmitTimer = 0;
      this.emitHud();
    }
  }

  private updatePlayerOnFoot(mx: number, my: number, dt: number): void {
    const mag = Math.min(1, Math.hypot(mx, my));
    const forwardX = Math.sin(this.camYaw);
    const forwardZ = Math.cos(this.camYaw);
    const rightX = -Math.cos(this.camYaw);
    const rightZ = Math.sin(this.camYaw);
    const wishX = forwardX * -my + rightX * mx;
    const wishZ = forwardZ * -my + rightZ * mx;

    const wasInWater = this.inWater;
    const preGroundY = this.getGroundHeight(this.px, this.pz);
    this.inWater = preGroundY < 0.05 && this.isInWater(this.px, this.pz) && this.py <= 0.25;
    this.splashTimer = Math.max(0, this.splashTimer - dt);
    this.waterWarnCooldown = Math.max(0, this.waterWarnCooldown - dt);
    if (this.inWater && !wasInWater) {
      this.spawnSplash(this.px, 0.04, this.pz, 9);
      this.showToast('SWIMMING!', '#38bdf8');
    }

    const baseSpeed = this.playerCrouching ? 3.2 : mag > 0.65 ? 10.2 : 5.8;
    const moveSpeed = (this.inWater ? baseSpeed * 0.42 : baseSpeed) * (this.adsActive ? 0.52 : 1);

    // Decay action timers cleanly
    this.recoilTimer = Math.max(0, this.recoilTimer - dt);
    this.fireAnimHoldTimer = Math.max(0, this.fireAnimHoldTimer - dt);
    this.playerReloadTimer = Math.max(0, this.playerReloadTimer - dt);
    this.playerHitTimer = Math.max(0, this.playerHitTimer - dt);
    this.playerMeleeTimer = Math.max(0, this.playerMeleeTimer - dt);
    this.playerJumpAnimTimer = Math.max(0, this.playerJumpAnimTimer - dt);
    this.crouchBlend = THREE.MathUtils.damp(this.crouchBlend, this.playerCrouching ? 1 : 0, 10, dt);

    const targetAim = this.adsActive || this.fireHeld || this.recoilTimer > 0 ? 1 : 0;
    this.aimBlend = THREE.MathUtils.damp(this.aimBlend, targetAim, 12, dt);
    const recoilKick = this.recoilTimer > 0 ? Math.sin((this.recoilTimer / 0.2) * Math.PI) : 0;
    const isSprint = mag > 0.65 && !this.inWater && !this.adsActive && !this.playerCrouching;
    const isAirborne = !this.pGrounded && !this.inWater;
    const hasWeapon = this.inventory.equippedWeapon !== 'unarmed';
    const restHipY = this.playerRig.hipsRestY;

    if (mag > 0.08) {
      this.pyaw = this.adsActive
        ? lerpAngle(this.pyaw, this.camYaw, Math.min(1, dt * 18))
        : lerpAngle(this.pyaw, Math.atan2(wishX, wishZ), Math.min(1, dt * 12));
      const nx = this.px + (wishX / Math.max(mag, 0.01)) * mag * moveSpeed * dt;
      const nz = this.pz + (wishZ / Math.max(mag, 0.01)) * mag * moveSpeed * dt;
      let [rx, rz] = this.resolveBuildingCollision(nx, nz, 0.55);
      // Solid collision against all parked/traffic/police vehicles
      const vHit = this.resolveVehicleCollisionForPoint(rx, rz, 0.55, null);
      rx = vHit.x;
      rz = vHit.z;
      this.px = rx;
      this.pz = rz;

      this.walkPhase += dt * (this.inWater ? 5.8 : isSprint ? 12.6 : 8.2);
      const s = Math.sin(this.walkPhase);
      const c = Math.cos(this.walkPhase);
      const stride = this.inWater ? 0.85 : isSprint ? 0.78 : 0.48;
      const kneeMax = isSprint ? 1.05 : 0.68;

      if (this.playerRig.boneBindings) {
        const s = Math.sin(this.walkPhase);
        const c = Math.cos(this.walkPhase);
        const stride = this.inWater ? 0.65 : isSprint ? 0.72 : 0.46;
        const kneeMax = isSprint ? 0.95 : 0.58;
        const readyArmFwd = hasWeapon && !this.inWater ? 0.72 : this.inWater ? 1.1 : -s * stride * 0.72;
        const aimArmFwd = 1.54 + recoilKick * 0.24;
        const rightArmFwd = THREE.MathUtils.lerp(readyArmFwd, aimArmFwd, this.aimBlend);
        const rightElbow = THREE.MathUtils.lerp(hasWeapon && !this.inWater ? 0.22 : 0.18, 0.06 + recoilKick * 0.22, this.aimBlend);
        if (isAirborne) {
          this.applySkinnedHeroPose(0, 0.18, 0, 0, 0.55, -0.32, 0.85, 0.55, 0.45, rightArmFwd, 0.45, rightElbow);
        } else {
          this.applySkinnedHeroPose(
            s * (isSprint ? 0.12 : 0.08),
            (this.inWater ? 0.3 : isSprint ? 0.18 : 0.06) - recoilKick * 0.12,
            -s * (isSprint ? 0.18 : 0.1) - 0.14 * this.aimBlend,
            s * 0.05 + 0.14 * this.aimBlend,
            -s * stride,
            s * stride,
            Math.max(0.05, -c * kneeMax * 0.55 + Math.max(0, s) * 0.25),
            Math.max(0.05, c * kneeMax * 0.55 + Math.max(0, -s) * 0.25),
            this.inWater ? 1.0 + s * 0.45 : s * stride * 0.75,
            rightArmFwd,
            this.inWater ? 0.3 : 0.2 + Math.max(0, s) * 0.3,
            rightElbow
          );
        }
      } else if (!this.playerRig.isGlbRig) {
        if (isAirborne) {
          this.playerRig.hips.position.y = THREE.MathUtils.damp(this.playerRig.hips.position.y, restHipY + 0.04, 10, dt);
          this.playerRig.spine.rotation.x = THREE.MathUtils.damp(this.playerRig.spine.rotation.x, 0.22, 10, dt);
          this.playerRig.leftLeg.rotation.x = THREE.MathUtils.damp(this.playerRig.leftLeg.rotation.x, -0.58, 10, dt);
          this.playerRig.rightLeg.rotation.x = THREE.MathUtils.damp(this.playerRig.rightLeg.rotation.x, 0.35, 10, dt);
          this.playerRig.leftShin.rotation.x = THREE.MathUtils.damp(this.playerRig.leftShin.rotation.x, 0.85, 10, dt);
          this.playerRig.rightShin.rotation.x = THREE.MathUtils.damp(this.playerRig.rightShin.rotation.x, 0.55, 10, dt);
          this.playerRig.leftArm.rotation.x = THREE.MathUtils.damp(this.playerRig.leftArm.rotation.x, -0.45, 10, dt);
          this.playerRig.leftForearm.rotation.x = THREE.MathUtils.damp(this.playerRig.leftForearm.rotation.x, -0.55, 10, dt);
        } else {
          this.playerRig.hips.position.y = restHipY + Math.abs(c) * (isSprint ? 0.055 : 0.028);
          this.playerRig.hips.rotation.y = s * (isSprint ? 0.14 : 0.09);
          this.playerRig.spine.rotation.x = THREE.MathUtils.damp(
            this.playerRig.spine.rotation.x,
            (this.inWater ? 0.32 : isSprint ? 0.2 : 0.06) - recoilKick * 0.14,
            12,
            dt
          );
          this.playerRig.spine.rotation.y = -s * (isSprint ? 0.2 : 0.12);
          this.playerRig.head.rotation.y = s * 0.06;

          this.playerRig.leftLeg.rotation.x = s * stride;
          this.playerRig.rightLeg.rotation.x = -s * stride;
          this.playerRig.leftShin.rotation.x = Math.max(0.06, -c * kneeMax * 0.55 + Math.max(0, s) * 0.25);
          this.playerRig.rightShin.rotation.x = Math.max(0.06, c * kneeMax * 0.55 + Math.max(0, -s) * 0.25);

          this.playerRig.leftArm.rotation.x = this.inWater ? -1.1 + s * 0.55 : -s * stride * 0.85;
          this.playerRig.leftForearm.rotation.x = this.inWater ? -0.3 : -0.35 - Math.max(0, -s) * 0.45;
        }
      }

      if (this.inWater && this.splashTimer <= 0) {
        this.spawnSplash(this.px, 0.02, this.pz, 4);
        this.splashTimer = 0.24;
      }

      // Surface-aware procedural footsteps (asphalt / concrete / grass / water)
      this.footstepTimer -= dt;
      if (this.footstepTimer <= 0 && (this.pGrounded || this.inWater)) {
        this.audio.playFootstep(this.getGroundSurface(this.px, this.pz), mag > 0.65);
        this.footstepTimer = this.inWater ? 0.56 : mag > 0.65 ? 0.29 : 0.44;
      }
      this.runBobPhase += dt * (mag > 0.65 ? 12.2 : 8.0);
    } else {
      if (this.adsActive) {
        this.pyaw = lerpAngle(this.pyaw, this.camYaw, Math.min(1, dt * 18));
      }
      this.footstepTimer = Math.min(this.footstepTimer, 0.08);
      const breathe = Math.sin(performance.now() * 0.0028);

      if (this.playerRig.boneBindings) {
        const readyArmFwd = hasWeapon && !this.inWater ? 0.68 : this.inWater ? 0.9 : 0.02;
        const aimArmFwd = 1.54 + recoilKick * 0.24;
        const rightArmFwd = THREE.MathUtils.lerp(readyArmFwd, aimArmFwd, this.aimBlend);
        const rightElbow = THREE.MathUtils.lerp(hasWeapon && !this.inWater ? 0.22 : 0.16, 0.06 + recoilKick * 0.22, this.aimBlend);
        if (isAirborne) {
          this.applySkinnedHeroPose(0, 0.14, -0.1 * this.aimBlend, 0.1 * this.aimBlend, 0.45, -0.2, 0.72, 0.45, 0.25, rightArmFwd, 0.22, rightElbow);
        } else {
          this.applySkinnedHeroPose(
            0,
            breathe * 0.02 - recoilKick * 0.12,
            -0.16 * this.aimBlend,
            0.16 * this.aimBlend,
            0,
            0,
            0.04,
            0.04,
            this.inWater ? 0.9 : breathe * 0.03,
            rightArmFwd,
            0.16,
            rightElbow
          );
        }
      } else {
        this.playerRig.hips.position.y = THREE.MathUtils.damp(this.playerRig.hips.position.y, restHipY + breathe * 0.012, 8, dt);
        this.playerRig.hips.rotation.y = THREE.MathUtils.damp(this.playerRig.hips.rotation.y, 0, 10, dt);
        this.playerRig.spine.rotation.x = THREE.MathUtils.damp(
          this.playerRig.spine.rotation.x,
          breathe * 0.02 - recoilKick * 0.16,
          12,
          dt
        );
        this.playerRig.spine.rotation.y = THREE.MathUtils.damp(this.playerRig.spine.rotation.y, -0.18 * this.aimBlend, 10, dt);
        this.playerRig.head.rotation.y = THREE.MathUtils.damp(this.playerRig.head.rotation.y, 0.18 * this.aimBlend, 10, dt);

        if (!this.playerRig.isGlbRig) {
          if (isAirborne) {
            this.playerRig.leftLeg.rotation.x = THREE.MathUtils.damp(this.playerRig.leftLeg.rotation.x, -0.45, 10, dt);
            this.playerRig.rightLeg.rotation.x = THREE.MathUtils.damp(this.playerRig.rightLeg.rotation.x, 0.2, 10, dt);
            this.playerRig.leftShin.rotation.x = THREE.MathUtils.damp(this.playerRig.leftShin.rotation.x, 0.75, 10, dt);
            this.playerRig.rightShin.rotation.x = THREE.MathUtils.damp(this.playerRig.rightShin.rotation.x, 0.45, 10, dt);
          } else {
            this.playerRig.leftLeg.rotation.x = THREE.MathUtils.damp(this.playerRig.leftLeg.rotation.x, 0, 10, dt);
            this.playerRig.rightLeg.rotation.x = THREE.MathUtils.damp(this.playerRig.rightLeg.rotation.x, 0, 10, dt);
            this.playerRig.leftShin.rotation.x = THREE.MathUtils.damp(this.playerRig.leftShin.rotation.x, 0.05, 10, dt);
            this.playerRig.rightShin.rotation.x = THREE.MathUtils.damp(this.playerRig.rightShin.rotation.x, 0.05, 10, dt);
          }
          this.playerRig.leftArm.rotation.x = THREE.MathUtils.damp(this.playerRig.leftArm.rotation.x, this.inWater ? -0.9 : 0, 10, dt);
          this.playerRig.leftForearm.rotation.x = THREE.MathUtils.damp(this.playerRig.leftForearm.rotation.x, -0.18, 10, dt);
        }
      }
    }

    const groundY = this.getGroundHeight(this.px, this.pz);
    if (this.inWater) {
      const bob = Math.sin(performance.now() * 0.004) * 0.06;
      const targetWaterY = -0.74 + bob;
      this.pvy = THREE.MathUtils.damp(this.pvy, 0, 6, dt);
      this.py = THREE.MathUtils.damp(this.py, targetWaterY, 6, dt) + this.pvy * dt;
      this.pGrounded = false;
    } else if (!this.pGrounded || this.pvy > 0) {
      this.pvy -= 22.5 * dt;
      this.py += this.pvy * dt;
      if (this.py <= groundY) {
        this.py = groundY;
        this.pvy = 0;
        this.pGrounded = true;
      }
    } else {
      this.py = this.py < groundY ? groundY : THREE.MathUtils.damp(this.py, groundY, 24, dt);
      if (Math.abs(this.py - groundY) < 0.015) this.py = groundY;
    }

    // Update Mixamo FBX AnimationMixer state machine (Idle, Walk, Run, Aim, Fire, Reload, Jump, Death, Strafe, Crouch, Hit, Melee)
    if (this.mixamoReady && this.playerMixer && this.mixamoActions) {
      let yawDelta = this.pyaw - this.lastPlayerYaw;
      while (yawDelta > Math.PI) yawDelta -= Math.PI * 2;
      while (yawDelta < -Math.PI) yawDelta += Math.PI * 2;
      const yawRate = yawDelta / Math.max(0.001, dt);
      this.lastPlayerYaw = this.pyaw;

      // Lateral vs forward movement relative to facing yaw for crisp left/right strafe detection
      const pFwdX = Math.sin(this.pyaw);
      const pFwdZ = Math.cos(this.pyaw);
      const pRightX = -Math.cos(this.pyaw);
      const pRightZ = Math.sin(this.pyaw);
      const moveNorm = Math.max(0.01, mag);
      const wishDirX = wishX / moveNorm;
      const wishDirZ = wishZ / moveNorm;
      const fwdDot = mag > 0.08 ? wishDirX * pFwdX + wishDirZ * pFwdZ : 0;
      const rightDot = mag > 0.08 ? wishDirX * pRightX + wishDirZ * pRightZ : 0;
      const isStrafing =
        mag > 0.12 &&
        (this.adsActive || (hasWeapon && Math.abs(mx) > 0.35 && Math.abs(my) < 0.45)) &&
        Math.abs(rightDot) > Math.abs(fwdDot) * 0.72;

      if (this.playerReloadTimer > 0) {
        this.transitionMixamoClip('reload', 0.1, 1.35);
      } else if (isAirborne || this.playerJumpAnimTimer > 0) {
        this.transitionMixamoClip('jump', 0.08, 1.15);
      } else if (this.playerHitTimer > 0) {
        this.transitionMixamoClip('hitReaction', 0.08, 1.8);
      } else if (this.playerMeleeTimer > 0) {
        this.transitionMixamoClip('jabCross', 0.08, 2.0);
      } else if (this.fireAnimHoldTimer > 0 || (this.fireHeld && hasWeapon)) {
        this.transitionMixamoClip('fireRifle', 0.08, 1.4);
      } else if (this.playerCrouching) {
        if (!this.crouchEntered && this.mixamoActions.crouchEnter) {
          this.transitionMixamoClip('crouchEnter', 0.14, 2.4, true);
          this.crouchEntered = true;
        } else {
          const enterAct = this.mixamoActions.crouchEnter;
          const enterDone = !enterAct || enterAct.time >= enterAct.getClip().duration - 0.12;
          if (enterDone) {
            this.transitionMixamoClip('crouch', 0.2, mag > 0.08 ? 1.4 : 0.65);
          }
        }
      } else if (isStrafing) {
        if (rightDot < 0) {
          this.transitionMixamoClip('strafeLeft', 0.14, this.adsActive ? 0.9 : 1.15);
        } else {
          this.transitionMixamoClip('strafeRight', 0.14, this.adsActive ? 0.9 : 1.15);
        }
      } else if (mag > 0.65 && !this.inWater && !this.adsActive) {
        const useFullSprint = mag > 0.88;
        this.transitionMixamoClip(useFullSprint ? 'running' : 'run', 0.16, useFullSprint ? 1.05 : 1.0);
      } else if (mag > 0.08) {
        this.transitionMixamoClip('walk', 0.18, this.inWater ? 0.7 : this.adsActive ? 0.78 : 1.08);
      } else if (this.adsActive || hasWeapon) {
        if (yawRate < -2.4 && this.mixamoActions.rightTurn) {
          this.transitionMixamoClip('rightTurn', 0.16, 1.4);
        } else {
          this.transitionMixamoClip('aimIdle', 0.18, 1.0);
        }
      } else {
        this.transitionMixamoClip('idle', 0.22, 0.9);
      }

      this.playerMixer.update(dt);
    } else if (this.playerMixer && this.playerWalkAction) {
      const targetRate = mag > 0.08 ? (this.inWater ? 0.65 : isSprint ? 1.5 : this.adsActive ? 0.72 : 1.0) : 0;
      this.playerWalkAction.timeScale = THREE.MathUtils.damp(this.playerWalkAction.timeScale, targetRate, 10, dt);
      this.playerMixer.update(dt);
    }

    // Layer Euler weapon ready/aim pose ONLY for legacy non-Mixamo, non-SkinnedMesh rigs
    if (!this.mixamoReady && !this.playerRig.boneBindings && (hasWeapon || this.aimBlend > 0.02 || !this.playerRig.isGlbRig)) {
      const readyArmX = hasWeapon && !this.inWater ? -0.64 : this.inWater ? -0.9 : 0;
      const aimArmX = -1.52 - recoilKick * 0.28;
      const targetArmX = THREE.MathUtils.lerp(readyArmX, aimArmX, this.aimBlend);
      const targetForeX = THREE.MathUtils.lerp(
        hasWeapon && !this.inWater ? -0.22 : -0.18,
        -0.08 - recoilKick * 0.26,
        this.aimBlend
      );
      this.glbArmPoseX = THREE.MathUtils.damp(this.glbArmPoseX, targetArmX, 15, dt);
      this.glbForePoseX = THREE.MathUtils.damp(this.glbForePoseX, targetForeX, 15, dt);
      this.playerRig.rightArm.rotation.x = this.glbArmPoseX;
      this.playerRig.rightForearm.rotation.x = this.glbForePoseX;
    } else if (!this.mixamoReady && !this.playerRig.boneBindings && mag <= 0.08) {
      this.glbArmPoseX = THREE.MathUtils.damp(this.glbArmPoseX, 0, 12, dt);
      this.glbForePoseX = THREE.MathUtils.damp(this.glbForePoseX, -0.12, 12, dt);
      this.playerRig.rightArm.rotation.x = this.glbArmPoseX;
      this.playerRig.rightForearm.rotation.x = this.glbForePoseX;
    }

    this.playerRig.root.position.set(this.px, this.py, this.pz);
    this.playerRig.root.rotation.y = this.pyaw;
    this.playerRig.shadow.visible = !this.inWater;
    this.playerRig.shadow.position.y = Math.max(0.03, groundY + 0.03 - this.py);
  }

  private updateDrivenVehicle(v: VehicleEntity, mx: number, my: number, dt: number): void {
    const isAircraft = v.kind === 'jet' || v.kind === 'heli';
    const curGroundY = this.getGroundHeight(v.x, v.z);
    const inWater = !isAircraft && curGroundY < 0.05 && v.y <= 0.6 && this.isInWater(v.x, v.z);
    const accelRate = v.kind === 'jet' ? 32 : v.kind === 'sports' ? 25 : v.kind === 'tank' ? 14 : 21;
    const maxSpeed = v.kind === 'jet' ? 48 : v.kind === 'sports' ? 34 : v.kind === 'heli' ? 28 : v.kind === 'tank' ? 15 : 27;
    const throttle = -my;

    if (Math.abs(throttle) > 0.08 && !inWater) v.speed += throttle * accelRate * dt;
    else if (inWater && Math.abs(throttle) > 0.08) v.speed += throttle * accelRate * 0.22 * dt;
    else v.speed = THREE.MathUtils.damp(v.speed, 0, isAircraft ? 1.5 : inWater ? 5.2 : 2.3, dt);
    v.speed = THREE.MathUtils.clamp(v.speed, inWater ? -3 : -10, inWater ? 5 : maxSpeed);

    const steerFactor = isAircraft ? 1 : Math.min(1, Math.abs(v.speed) / 4.5);
    const dirSign = v.speed >= 0 ? 1 : -1;
    this.lastSteerInput = mx * steerFactor;

    let rollCmd = this.rollInput;
    if (this.keys.has('KeyQ')) rollCmd -= 1;
    if (this.keys.has('KeyC') || this.keys.has('KeyZ')) rollCmd += 1;
    rollCmd = THREE.MathUtils.clamp(rollCmd, -1, 1);

    // Spin helicopter blades
    if (v.rig.mainRotor) v.rig.mainRotor.rotation.y += dt * 26;
    if (v.rig.tailRotor) v.rig.tailRotor.rotation.x += dt * 32;

    this.splashTimer = Math.max(0, this.splashTimer - dt);
    this.waterWarnCooldown = Math.max(0, this.waterWarnCooldown - dt);

    const vRadius = Math.max(v.rig.halfW, v.rig.halfL * 0.65);
    let nextX = v.x;
    let nextZ = v.z;

    if (v.kind === 'jet') {
      // Quaternion-based Fighter Jet flight (zero gimbal lock during 90° knife-edge rolls & full loops!)
      const airborne = v.y >= 1.2 || v.speed >= 19;
      if (!airborne) {
        v.yaw -= mx * 2.1 * steerFactor * dirSign * dt;
        _qLevel.setFromAxisAngle(_upAxis, v.yaw);
        // Gentle nose-up takeoff pitch as speed climbs past 14
        if (v.speed > 13 && throttle > 0.05) {
          _qDelta.setFromAxisAngle(_localRight, -0.14 * ((v.speed - 13) / 6));
          _qLevel.multiply(_qDelta);
        }
        v.quat.slerp(_qLevel, Math.min(1, dt * 8.5));
        nextX = v.x + Math.sin(v.yaw) * v.speed * dt;
        nextZ = v.z + Math.cos(v.yaw) * v.speed * dt;
        if (v.speed >= 18) v.y = THREE.MathUtils.damp(v.y, 3.0, 2.8, dt);
      } else {
        // Keep stall-safe cruise momentum while airborne unless actively braking low to land
        const minCruise = v.y < 5 && my > 0.25 ? 0 : 17;
        v.speed = THREE.MathUtils.clamp(v.speed, minCruise, 48);

        // Local-axis Quaternion rotations: Roll (Z), Pitch (X), Coordinated Yaw (Y)
        const targetRollRate = rollCmd * 2.85 + mx * 1.15;
        v.rollRate = THREE.MathUtils.damp(v.rollRate, targetRollRate, 8.5, dt);
        if (Math.abs(v.rollRate) > 0.002) {
          _qDelta.setFromAxisAngle(_localFwd, v.rollRate * dt);
          v.quat.multiply(_qDelta);
        }
        if (Math.abs(mx) > 0.02) {
          _qDelta.setFromAxisAngle(_upAxis, -mx * 1.32 * dt);
          v.quat.premultiply(_qDelta);
        }
        if (Math.abs(my) > 0.04) {
          // Push UP (my < 0) => pitch nose UP smoothly (right-hand rule around +X)
          _qDelta.setFromAxisAngle(_localRight, my * 1.55 * dt);
          v.quat.multiply(_qDelta);
        }
        v.quat.normalize();

        _craftFwd.copy(_localFwd).applyQuaternion(v.quat).normalize();
        nextX = v.x + _craftFwd.x * v.speed * dt;
        nextZ = v.z + _craftFwd.z * v.speed * dt;
        v.y = THREE.MathUtils.clamp(v.y + _craftFwd.y * v.speed * dt, curGroundY, 95);
        v.yaw = Math.atan2(_craftFwd.x, _craftFwd.z);

        // Soft automatic upright safety near ground so skimming low doesn't flip upside-down
        if (v.y < 3.0 && Math.abs(rollCmd) < 0.05) {
          _qLevel.setFromAxisAngle(_upAxis, v.yaw);
          v.quat.slerp(_qLevel, Math.min(1, dt * 4.2));
        }
      }
    } else if (v.kind === 'heli') {
      // Quaternion-based Attack Helicopter (smooth pitch/bank/roll strafing, zero gimbal lock!)
      v.yaw -= mx * 2.15 * dt;
      const targetAlt = Math.abs(throttle) > 0.1 || v.y > 0.5 ? 11.5 : 0;
      v.y = THREE.MathUtils.damp(v.y, Math.min(36, targetAlt), 2.5, dt);

      _qLevel.setFromAxisAngle(_upAxis, v.yaw);
      // Forward pitch tilt
      _qDelta.setFromAxisAngle(_localRight, throttle * 0.24);
      _qLevel.multiply(_qDelta);
      // Banking + tactical Roll Left/Right tilt
      const bankAngle = -mx * 0.28 + rollCmd * 0.45;
      _qDelta.setFromAxisAngle(_localFwd, bankAngle);
      _qLevel.multiply(_qDelta);
      v.quat.slerp(_qLevel, Math.min(1, dt * 7.5));

      _craftRight.set(1, 0, 0).applyQuaternion(_qLevel);
      const strafeSpeed = -rollCmd * 14.5;
      nextX = v.x + (Math.sin(v.yaw) * v.speed + _craftRight.x * strafeSpeed) * dt;
      nextZ = v.z + (Math.cos(v.yaw) * v.speed + _craftRight.z * strafeSpeed) * dt;
    } else {
      v.yaw -= mx * (v.kind === 'bike' ? 2.85 : 2.25) * steerFactor * dirSign * dt;
      if (inWater) {
        // Water drag & sinking for ground vehicles off the bridge
        v.y = THREE.MathUtils.damp(v.y, -0.52, 4.5, dt);
        v.vy = 0;
        if (this.splashTimer <= 0) {
          this.spawnSplash(v.x, 0.06, v.z, 7);
          this.splashTimer = 0.22;
        }
        if (this.waterWarnCooldown <= 0) {
          this.showToast('WATER HAZARD!', '#38bdf8');
          this.waterWarnCooldown = 3.2;
        }
      } else {
        // Check Mega Stunt Ramp launch!
        for (let i = 0; i < this.ramps.length; i++) {
          const r = this.ramps[i];
          const dx = v.x - r.x;
          const dz = v.z - r.z;
          if (Math.abs(dx) < r.halfW + 1.2 && Math.abs(dz) < r.halfL + 1.2 && v.speed > 10 && v.y < curGroundY + 1.2) {
            v.vy = Math.min(14.5, v.speed * 0.48);
            this.audio.playJump();
            this.showToast('MEGA STUNT!', '#fde047');
          }
        }
        if (v.vy > 0 || v.y > curGroundY + 0.25) {
          v.vy -= 21 * dt;
          v.y += v.vy * dt;
          if (v.y <= curGroundY) {
            v.y = curGroundY;
            v.vy = 0;
          }
        } else {
          // Smoothly track bridge ramps & flat deck; hard floor prevents sinking inside deck
          v.y = v.y < curGroundY ? curGroundY : THREE.MathUtils.damp(v.y, curGroundY, 22, dt);
          v.vy = 0;
        }
      }
      nextX = v.x + Math.sin(v.yaw) * v.speed * dt;
      nextZ = v.z + Math.cos(v.yaw) * v.speed * dt;
    }

    let [cx, cz] = this.resolveBuildingCollision(nextX, nextZ, vRadius, v.y > 4.2);

    // Gentle bounce & slow-down when colliding with walls, poles, trees, or rails
    if (Math.hypot(cx - nextX, cz - nextZ) > 0.04) {
      if (Math.abs(v.speed) > 4) {
        this.spawnSparks(cx, v.y + 0.9, cz, 4);
        this.spawnSmokePuff(cx, v.y + 0.9, cz, { count: 2, color: 0xbcbab5, startScale: 0.7, endScale: 2.6, life: 0.85, rise: 1.8, opacity: 0.46 });
        this.audio.playCrash(Math.min(0.85, Math.abs(v.speed) / 28));
        this.shakeIntensity = Math.min(0.32, Math.max(this.shakeIntensity, 0.12));
      }
      v.speed *= -0.25;
    }

    // Solid vehicle-vs-vehicle collision push-back & bounce!
    if (v.y <= 2.2) {
      const vHit = this.resolveVehicleCollisionForPoint(cx, cz, vRadius, v);
      if (vHit.hitVehicle) {
        cx = vHit.x;
        cz = vHit.z;
        const other = vHit.hitVehicle;
        if (Math.abs(v.speed) > 3.5) {
          this.spawnSparks((cx + other.x) * 0.5, 0.9, (cz + other.z) * 0.5, 5);
          this.spawnSmokePuff((cx + other.x) * 0.5, 1.0, (cz + other.z) * 0.5, { count: 2, color: 0x9ca3af, startScale: 0.75, endScale: 2.8, life: 0.95, rise: 2.0, opacity: 0.5 });
          this.audio.playCrash(Math.min(0.8, Math.abs(v.speed) / 26));
          this.shakeIntensity = Math.min(0.35, Math.max(this.shakeIntensity, 0.15));
          // Slight knockback on struck car if not destroyed
          const pushAngle = Math.atan2(other.x - cx, other.z - cz);
          [other.x, other.z] = this.resolveBuildingCollision(
            other.x + Math.sin(pushAngle) * 0.35,
            other.z + Math.cos(pushAngle) * 0.35,
            Math.max(other.rig.halfW, other.rig.halfL * 0.65)
          );
          if (other.isPolice) this.addWantedHeat(0.6);
        }
        v.speed *= -0.22;
      }
    }

    v.x = cx;
    v.z = cz;
    const postGroundY = this.getGroundHeight(v.x, v.z);
    if (!inWater && v.y < postGroundY) {
      v.y = postGroundY;
      v.vy = Math.max(0, v.vy);
    }

    v.wheelAngle += (v.speed * dt) / 0.36;
    for (const w of v.rig.wheels) w.rotation.x = v.wheelAngle;
    v.rig.root.position.set(v.x, v.y, v.z);
    if (isAircraft) {
      v.rig.root.quaternion.copy(v.quat);
      v.rig.body.rotation.z = 0;
    } else {
      // Smooth pitch tilt matching bridge ramp slope so chassis sits flush on inclines!
      const fwdX = Math.sin(v.yaw);
      const fwdZ = Math.cos(v.yaw);
      const aheadY = this.getGroundHeight(v.x + fwdX * 1.4, v.z + fwdZ * 1.4);
      const behindY = this.getGroundHeight(v.x - fwdX * 1.4, v.z - fwdZ * 1.4);
      const targetPitch = v.y <= postGroundY + 0.15 ? -Math.atan2(aheadY - behindY, 2.8) : 0;
      v.rig.body.rotation.x = THREE.MathUtils.damp(v.rig.body.rotation.x, targetPitch, 14, dt);
      v.rig.body.rotation.z = THREE.MathUtils.damp(
        v.rig.body.rotation.z,
        (v.kind === 'bike' ? -0.32 : -0.05) * mx * steerFactor,
        8,
        dt
      );
      v.rig.root.rotation.y = v.yaw;
    }

    // Fighter Jet VFX: Shock Diamond Afterburners, Supersonic Mach Vapor Cone & Wingtip Vortices
    if (v.kind === 'jet') {
      const absSpeed = Math.abs(v.speed);
      if (v.rig.afterburnerGroup) {
        const thrusting = throttle > 0.08 && v.speed > 6;
        v.rig.afterburnerGroup.visible = thrusting;
        if (thrusting) {
          const power = THREE.MathUtils.clamp((v.speed - 4) / 40, 0.35, 1.35) * (0.85 + Math.random() * 0.22);
          v.rig.afterburnerGroup.scale.set(0.85 + power * 0.25, 0.85 + power * 0.25, power * 1.15);
          if (v.rig.shockDiamonds) {
            for (let i = 0; i < v.rig.shockDiamonds.length; i++) {
              const dm = v.rig.shockDiamonds[i];
              const pulse = 0.82 + Math.sin(performance.now() * 0.045 + i * 1.4) * 0.24;
              dm.scale.set((0.75 - i * 0.1) * pulse, (0.75 - i * 0.1) * pulse, 1.55 * pulse);
            }
          }
        }
      }

      // Mach 1+ Vapor Cone condensation snap
      if (v.speed >= 39 && !this.machTriggered) {
        this.machTriggered = true;
        this.vaporConeTimer = 1.45;
        this.shakeIntensity = Math.min(0.42, Math.max(this.shakeIntensity, 0.28));
        this.fovPunch = Math.max(this.fovPunch, 3.8);
        this.showToast('SONIC BOOM! MACH 1+', '#bae6fd');
        this.audio.playExplosion(0.45, 0, 170);
      } else if (v.speed < 34) {
        this.machTriggered = false;
      }

      if (v.rig.vaporCone) {
        if (this.vaporConeTimer > 0) {
          this.vaporConeTimer = Math.max(0, this.vaporConeTimer - dt);
          const p = 1 - this.vaporConeTimer / 1.45; // 0 -> 1
          v.rig.vaporCone.visible = true;
          const sc = 0.72 + p * 0.85;
          v.rig.vaporCone.scale.set(sc, sc, 0.85 + p * 0.4);
          const vm = v.rig.vaporCone.material;
          if (vm instanceof THREE.MeshBasicMaterial) {
            vm.opacity = Math.sin(Math.min(1, p * 3.2) * Math.PI * 0.5) * (1 - p) * 0.72;
          }
        } else {
          v.rig.vaporCone.visible = false;
        }
      }

      // Wingtip vortex trails
      if (this.vortexLeftLine && this.vortexRightLine && v.rig.wingtipL && v.rig.wingtipR) {
        const showTrail = absSpeed > 18 || (Math.abs(mx) > 0.35 && absSpeed > 12);
        if (showTrail) {
          v.rig.body.updateWorldMatrix(true, false);
          _vecA.copy(v.rig.wingtipL).applyMatrix4(v.rig.body.matrixWorld);
          _vecB.copy(v.rig.wingtipR).applyMatrix4(v.rig.body.matrixWorld);
          const cnt = 28;
          if (!this.vortexActive) {
            this.vortexActive = true;
            for (let i = 0; i < cnt; i++) {
              this.vortexLeftPts[i * 3] = _vecA.x;
              this.vortexLeftPts[i * 3 + 1] = _vecA.y;
              this.vortexLeftPts[i * 3 + 2] = _vecA.z;
              this.vortexRightPts[i * 3] = _vecB.x;
              this.vortexRightPts[i * 3 + 1] = _vecB.y;
              this.vortexRightPts[i * 3 + 2] = _vecB.z;
            }
          } else {
            this.vortexLeftPts.copyWithin(3, 0, (cnt - 1) * 3);
            this.vortexRightPts.copyWithin(3, 0, (cnt - 1) * 3);
            this.vortexLeftPts[0] = _vecA.x;
            this.vortexLeftPts[1] = _vecA.y;
            this.vortexLeftPts[2] = _vecA.z;
            this.vortexRightPts[0] = _vecB.x;
            this.vortexRightPts[1] = _vecB.y;
            this.vortexRightPts[2] = _vecB.z;
          }
          (this.vortexLeftLine.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
          (this.vortexRightLine.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
          this.vortexLeftLine.visible = true;
          this.vortexRightLine.visible = true;
        } else {
          this.vortexActive = false;
          this.vortexLeftLine.visible = false;
          this.vortexRightLine.visible = false;
        }
      }
    }

    // Soft volumetric engine/vapor trail puffs behind fast-flying Fighter Jet
    this.jetSmokeTimer = Math.max(0, this.jetSmokeTimer - dt);
    if (v.kind === 'jet' && Math.abs(v.speed) > 20 && this.jetSmokeTimer <= 0) {
      _vecA.set(0, 1.16, -4.5).applyQuaternion(v.quat);
      this.spawnSmokePuff(v.x + _vecA.x, v.y + _vecA.y, v.z + _vecA.z, {
        count: 1,
        color: 0xeff6ff,
        startScale: 0.75,
        endScale: 3.4,
        life: 1.05,
        rise: 0.35,
        spread: 0.25,
        opacity: 0.34,
      });
      this.jetSmokeTimer = this.graphicsQuality === 'high' ? 0.055 : 0.1;
    }

    // Tire burnout smoke during hard steering / fast launch on dry asphalt
    this.burnoutSmokeTimer = Math.max(0, this.burnoutSmokeTimer - dt);
    if (!isAircraft && !inWater && v.y < 0.3 && Math.abs(mx) > 0.55 && Math.abs(v.speed) > 8 && this.burnoutSmokeTimer <= 0) {
      const bx = v.x - Math.sin(v.yaw) * v.rig.halfL * 0.85;
      const bz = v.z - Math.cos(v.yaw) * v.rig.halfL * 0.85;
      this.spawnSmokePuff(bx, 0.32, bz, {
        count: 1,
        color: 0xd6d3d1,
        startScale: 0.55,
        endScale: 2.1,
        life: 0.75,
        rise: 1.1,
        spread: 0.65,
        opacity: 0.38,
      });
      this.burnoutSmokeTimer = 0.095;
    }

    // Tire water spray splashes when driving fast on wet asphalt
    this.tireSprayTimer = Math.max(0, this.tireSprayTimer - dt);
    if (!isAircraft && !inWater && v.y < 0.3 && this.wetness > 0.35 && Math.abs(v.speed) > 9 && this.tireSprayTimer <= 0) {
      const backX = v.x - Math.sin(v.yaw) * v.rig.halfL * 0.85;
      const backZ = v.z - Math.cos(v.yaw) * v.rig.halfL * 0.85;
      this.spawnSplash(backX, 0.16, backZ, 2);
      this.tireSprayTimer = 0.09;
    }

    if (this.camTimeSinceDrag > 1.7 && Math.abs(v.speed) > 1.5) {
      this.camYaw = lerpAngle(this.camYaw, v.yaw, dt * 2.4);
    }
  }

  private updateTrafficMilitaryAndSoldiers(dt: number): void {
    const px = this.px;
    const pz = this.pz;

    for (let i = this.vehicles.length - 1; i >= 0; i--) {
      const v = this.vehicles[i];
      if (v === this.activeVehicle) continue;
      if (!this.vehicleAnim || this.vehicleAnim.vehicle !== v) {
        this.applyVehicleDoorAngle(v, dt);
      }

      // Decay hit-flash tint
      if (v.hitFlash > 0) {
        v.hitFlash = Math.max(0, v.hitFlash - dt);
        for (let m = 0; m < v.materials.length; m++) {
          v.materials[m].emissive.setHex(v.hitFlash > 0 ? 0xff4422 : 0x000000);
          v.materials[m].emissiveIntensity = v.hitFlash > 0 ? 1.1 : 0;
        }
      }

      // Destroyed wreck cleanup countdown
      if (v.destroyed) {
        v.destroyTimer -= dt;
        if (v.destroyTimer <= 0) {
          this.scene.remove(v.rig.root);
          this.vehicles.splice(i, 1);
        }
        continue;
      }

      if (v.rig.mainRotor) v.rig.mainRotor.rotation.y += dt * 4;
      if (v.rig.tailRotor) v.rig.tailRotor.rotation.x += dt * 10;
      if (v.isPolice) {
        v.sirenPhase += dt * 10;
        const flash = Math.sin(v.sirenPhase) > 0;
        if (v.rig.sirenRed && v.rig.sirenBlue) {
          v.rig.sirenRed.visible = flash;
          v.rig.sirenBlue.visible = !flash;
        }
      }

      // Military Tank aims turret and fires at intruder!
      if (v.kind === 'tank' && v.isNpc && this.wantedStars >= 4) {
        const dx = px - v.x;
        const dz = pz - v.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 72 && v.rig.turret && dist > 0.1) {
          v.rig.turret.rotation.y = lerpAngle(v.rig.turret.rotation.y, Math.atan2(dx, dz) - v.yaw, dt * 3);
          v.fireTimer -= dt;
          if (v.fireTimer <= 0) {
            v.fireTimer = 2.6;
            this.spawnEnemyShot(v.x, 1.9, v.z, dx / dist, dz / dist, 38, true);
          }
        }
      }

      if (!v.isNpc) continue;
      if (!v.isPolice && !v.isMilitary && !v.rig.root.visible) continue;

      const vRadius = Math.max(v.rig.halfW, v.rig.halfL * 0.65);

      if (v.isPolice && this.wantedStars > 0) {
        const dx = px - v.x;
        const dz = pz - v.z;
        const dist = Math.hypot(dx, dz);
        const stoppingDist = 7.5;
        const targetYaw = Math.atan2(dx, dz);
        v.yaw = lerpAngle(v.yaw, targetYaw, Math.min(1, dt * 4.5));

        if (dist > stoppingDist) {
          // Steer cleanly toward player with inter-vehicle separation so SUVs don't stack
          let sepX = 0;
          let sepZ = 0;
          for (let j = 0; j < this.vehicles.length; j++) {
            if (i === j) continue;
            const o = this.vehicles[j];
            const ox = v.x - o.x;
            const oz = v.z - o.z;
            const od = Math.hypot(ox, oz);
            if (od > 0.01 && od < 6.5) {
              sepX += (ox / od) * (6.5 - od);
              sepZ += (oz / od) * (6.5 - od);
            }
          }
          const chaseSpeed = v.baseSpeed + this.wantedStars * 1.1;
          v.speed = THREE.MathUtils.damp(v.speed, chaseSpeed, 4.5, dt);
          const nx = v.x + (Math.sin(v.yaw) * v.speed + sepX * 1.4) * dt;
          const nz = v.z + (Math.cos(v.yaw) * v.speed + sepZ * 1.4) * dt;
          let [rx, rz] = this.resolveBuildingCollision(nx, nz, vRadius);
          const vHit = this.resolveVehicleCollisionForPoint(rx, rz, vRadius, v);
          rx = vHit.x;
          rz = vHit.z;
          v.x = rx;
          v.z = rz;
        } else {
          // Inside stoppingDistance: FULL STOP, face player, fire bursts (ZERO circling!)
          v.speed = THREE.MathUtils.damp(v.speed, 0, 8.5, dt);
          if (Math.abs(v.speed) < 0.25) v.speed = 0;
          v.fireTimer -= dt;
          if (v.fireTimer <= 0 && dist > 0.1) {
            v.fireTimer = Math.max(1.2, 2.0 - this.wantedStars * 0.12);
            this.spawnEnemyShot(v.x, 1.35, v.z, dx / dist, dz / dist, 34, false);
          }
        }
      } else if (v.kind !== 'tank') {
        if (v.turnCooldown > 0) v.turnCooldown -= dt;
        const distToP = Math.hypot(px - v.x, pz - v.z);
        const fwdX = v.laneAxis === 'x' ? v.laneDir : 0;
        const fwdZ = v.laneAxis === 'z' ? v.laneDir : 0;
        // Stop politely if player is directly in front of the vehicle
        const dxP = px - v.x;
        const dzP = pz - v.z;
        const aheadDot = dxP * fwdX + dzP * fwdZ;
        const lateralDist = Math.abs(dxP * fwdZ - dzP * fwdX);
        const playerBlocking = aheadDot > 0 && aheadDot < 8.5 && lateralDist < 3.6 && distToP < 9.5;

        const targetSpeed = playerBlocking ? 0 : v.baseSpeed;
        v.speed = THREE.MathUtils.damp(v.speed, targetSpeed, playerBlocking ? 8.5 : 4.5, dt);

        const prevX = v.x;
        const prevZ = v.z;
        let nx = v.x;
        let nz = v.z;

        // Strictly hug designated asphalt lane center (never drift onto sidewalks or buildings!)
        if (v.laneAxis === 'x') {
          nx += v.laneDir * v.speed * dt;
          nz = THREE.MathUtils.damp(v.z, v.laneCoord, 6.0, dt);
          if (nx >= v.laneMax) {
            nx = v.laneMax - 0.5;
            v.laneDir = -1;
            v.laneCoord = v.laneRoadCenter - v.laneDir * 3.2;
          } else if (nx <= v.laneMin) {
            nx = v.laneMin + 0.5;
            v.laneDir = 1;
            v.laneCoord = v.laneRoadCenter - v.laneDir * 3.2;
          }
          v.yaw = v.laneDir === 1 ? Math.PI * 0.5 : -Math.PI * 0.5;
        } else {
          nz += v.laneDir * v.speed * dt;
          nx = THREE.MathUtils.damp(v.x, v.laneCoord, 6.0, dt);
          if (nz >= v.laneMax) {
            nz = v.laneMax - 0.5;
            v.laneDir = -1;
            v.laneCoord = v.laneRoadCenter + v.laneDir * 3.2;
          } else if (nz <= v.laneMin) {
            nz = v.laneMin + 0.5;
            v.laneDir = 1;
            v.laneCoord = v.laneRoadCenter + v.laneDir * 3.2;
          }
          v.yaw = v.laneDir === 1 ? 0 : Math.PI;
        }

        // Solid AABB buildings/poles/guardrails + Circle trees + Vehicle separation!
        let [rx, rz] = this.resolveBuildingCollision(nx, nz, vRadius, false);
        const vHit = this.resolveVehicleCollisionForPoint(rx, rz, vRadius, v);
        rx = vHit.x;
        rz = vHit.z;

        // Keep out of river unless on a bridge deck
        if (this.isInWater(rx, rz) && this.getGroundHeight(rx, rz) <= 0.1) {
          rx = prevX;
          rz = prevZ;
          v.speed = 0;
          if (v.turnCooldown <= 0) {
            v.laneDir = (v.laneDir === 1 ? -1 : 1) as 1 | -1;
            v.laneCoord =
              v.laneAxis === 'x'
                ? v.laneRoadCenter - v.laneDir * 3.2
                : v.laneRoadCenter + v.laneDir * 3.2;
            v.turnCooldown = 2.0;
          }
        }

        const moved = Math.hypot(rx - prevX, rz - prevZ);
        const intended = Math.abs(v.speed * dt);
        v.x = rx;
        v.z = rz;

        // If blocked by a wall, pole, or stopped car (not the player), brake cleanly & reverse lane after 1.3s
        if (!playerBlocking && intended > 0.02 && moved < intended * 0.35) {
          v.speed = 0;
          v.stuckTimer += dt;
          if (v.stuckTimer > 1.3 && v.turnCooldown <= 0) {
            v.stuckTimer = 0;
            v.laneDir = (v.laneDir === 1 ? -1 : 1) as 1 | -1;
            v.laneCoord =
              v.laneAxis === 'x'
                ? v.laneRoadCenter - v.laneDir * 3.2
                : v.laneRoadCenter + v.laneDir * 3.2;
            v.turnCooldown = 2.2;
          }
        } else {
          v.stuckTimer = Math.max(0, v.stuckTimer - dt * 0.8);
        }
      }

      const npcGroundY = this.getGroundHeight(v.x, v.z);
      v.y = THREE.MathUtils.damp(v.y, npcGroundY, 20, dt);
      if (v.y < npcGroundY) v.y = npcGroundY;
      const nfx = Math.sin(v.yaw);
      const nfz = Math.cos(v.yaw);
      const nAheadY = this.getGroundHeight(v.x + nfx * 1.4, v.z + nfz * 1.4);
      const nBehindY = this.getGroundHeight(v.x - nfx * 1.4, v.z - nfz * 1.4);
      v.rig.body.rotation.x = THREE.MathUtils.damp(
        v.rig.body.rotation.x,
        -Math.atan2(nAheadY - nBehindY, 2.8),
        14,
        dt
      );

      v.wheelAngle += (v.speed * dt) / 0.36;
      for (const w of v.rig.wheels) w.rotation.x = v.wheelAngle;
      v.rig.root.position.set(v.x, v.y, v.z);
      v.rig.root.rotation.y = v.yaw;
    }

    // Army Soldiers: separation force, stoppingDistance, solid collision, hit-flash, fall animation
    for (let i = this.soldiers.length - 1; i >= 0; i--) {
      const s = this.soldiers[i];

      if (s.dead) {
        s.deathTimer -= dt;
        s.root.rotation.x = THREE.MathUtils.damp(s.root.rotation.x, Math.PI * 0.48, 8, dt);
        s.root.position.set(s.x, Math.max(-0.2, s.root.position.y - dt * 0.4), s.z);
        if (s.deathTimer <= 0) {
          for (const m of s.materials) m.dispose();
          this.scene.remove(s.root);
          this.soldiers.splice(i, 1);
        }
        continue;
      }

      if (s.hitFlash > 0) {
        s.hitFlash = Math.max(0, s.hitFlash - dt);
        for (const m of s.materials) {
          m.emissive.setHex(s.hitFlash > 0 ? 0xff2211 : 0x000000);
          m.emissiveIntensity = s.hitFlash > 0 ? 1.5 : 0;
        }
      }

      const dx = px - s.x;
      const dz = pz - s.z;
      const dist = Math.hypot(dx, dz);
      const stoppingDist = 6.0;

      // Inter-soldier separation so squads spread out naturally
      let sepX = 0;
      let sepZ = 0;
      for (let j = 0; j < this.soldiers.length; j++) {
        if (i === j || this.soldiers[j].dead) continue;
        const other = this.soldiers[j];
        const ox = s.x - other.x;
        const oz = s.z - other.z;
        const od = Math.hypot(ox, oz);
        if (od > 0.01 && od < 2.6) {
          sepX += (ox / od) * (2.6 - od) * 2.4;
          sepZ += (oz / od) * (2.6 - od) * 2.4;
        }
      }

      s.recoil = Math.max(0, s.recoil - dt);
      const sRecoilKick = s.recoil > 0 ? Math.sin((s.recoil / 0.16) * Math.PI) : 0;

      if (this.wantedStars >= 4 && dist < 58 && dist > 0.1) {
        s.yaw = lerpAngle(s.yaw, Math.atan2(dx, dz), Math.min(1, dt * 8));
        s.root.rotation.y = s.yaw;

        if (dist > stoppingDist) {
          const nx = s.x + ((dx / dist) * 4.5 + sepX) * dt;
          const nz = s.z + ((dz / dist) * 4.5 + sepZ) * dt;
          [s.x, s.z] = this.resolveBuildingCollision(nx, nz, 0.55);
          s.phase += dt * 9;
          const ss = Math.sin(s.phase);
          const sc = Math.cos(s.phase);
          s.hips.position.y = 0.84 + Math.abs(sc) * 0.03;
          s.spine.rotation.x = 0.08 - sRecoilKick * 0.12;
          s.spine.rotation.y = -ss * 0.1;
          s.leftLeg.rotation.x = ss * 0.55;
          s.rightLeg.rotation.x = -ss * 0.55;
          s.leftShin.rotation.x = Math.max(0.05, -sc * 0.4);
          s.rightShin.rotation.x = Math.max(0.05, sc * 0.4);
        } else {
          // Stop cleanly, hold stance, apply subtle separation only, and fire!
          const nx = s.x + sepX * dt * 0.6;
          const nz = s.z + sepZ * dt * 0.6;
          [s.x, s.z] = this.resolveBuildingCollision(nx, nz, 0.55);
          s.hips.position.y = THREE.MathUtils.damp(s.hips.position.y, 0.84, 10, dt);
          s.spine.rotation.x = THREE.MathUtils.damp(s.spine.rotation.x, -sRecoilKick * 0.14, 12, dt);
          s.spine.rotation.y = THREE.MathUtils.damp(s.spine.rotation.y, 0, 10, dt);
          s.leftLeg.rotation.x = THREE.MathUtils.damp(s.leftLeg.rotation.x, 0, 10, dt);
          s.rightLeg.rotation.x = THREE.MathUtils.damp(s.rightLeg.rotation.x, 0, 10, dt);
          s.leftShin.rotation.x = THREE.MathUtils.damp(s.leftShin.rotation.x, 0.08, 10, dt);
          s.rightShin.rotation.x = THREE.MathUtils.damp(s.rightShin.rotation.x, 0.08, 10, dt);
        }
        s.rightArm.rotation.x = THREE.MathUtils.damp(s.rightArm.rotation.x, -sRecoilKick * 0.28, 16, dt);

        s.fireTimer -= dt;
        if (s.fireTimer <= 0) {
          s.fireTimer = 1.45;
          s.recoil = 0.16;
          this.spawnEnemyShot(s.x, 1.3, s.z, dx / dist, dz / dist, 34, false);
        }
      } else {
        s.hips.position.y = THREE.MathUtils.damp(s.hips.position.y, 0.84, 10, dt);
        s.spine.rotation.x = THREE.MathUtils.damp(s.spine.rotation.x, 0, 10, dt);
        s.spine.rotation.y = THREE.MathUtils.damp(s.spine.rotation.y, 0, 10, dt);
        s.leftLeg.rotation.x = THREE.MathUtils.damp(s.leftLeg.rotation.x, 0, 10, dt);
        s.rightLeg.rotation.x = THREE.MathUtils.damp(s.rightLeg.rotation.x, 0, 10, dt);
        s.leftShin.rotation.x = THREE.MathUtils.damp(s.leftShin.rotation.x, 0.04, 10, dt);
        s.rightShin.rotation.x = THREE.MathUtils.damp(s.rightShin.rotation.x, 0.04, 10, dt);
        s.rightArm.rotation.x = THREE.MathUtils.damp(s.rightArm.rotation.x, 0.22, 10, dt);
      }
      s.root.position.set(s.x, this.getGroundHeight(s.x, s.z), s.z);
    }
  }

  private spawnEnemyShot(
    x: number,
    y: number,
    z: number,
    dx: number,
    dz: number,
    speed: number,
    isShell: boolean
  ): void {
    const mesh = new THREE.Mesh(this.bulletGeo, this.enemyBulletMat);
    mesh.scale.setScalar(isShell ? 2.2 : 1);
    mesh.position.set(x, y, z);
    mesh.rotation.y = Math.atan2(dx, dz);
    this.scene.add(mesh);
    this.bullets.push({
      mesh,
      x,
      y,
      z,
      vx: dx * speed,
      vy: 0,
      vz: dz * speed,
      life: 1.5,
      fromEnemy: true,
      isShell,
      damage: isShell ? 22 : 7,
    });
    this.audio.playGunshot(isShell ? 'cannon' : 'cop', Math.hypot(x - this.px, z - this.pz), 130);
  }

  private triggerExplosionAoE(x: number, y: number, z: number, radius = 8.5, baseDamage = 150): void {
    this.audio.playExplosion(0.95, Math.hypot(x - this.px, z - this.pz), 185);
    this.spawnSparks(x, Math.max(0.8, y), z, 18);
    this.spawnSmokePuff(x, Math.max(1.2, y), z, {
      count: 6,
      color: 0x3b3835,
      startScale: 1.4,
      endScale: 6.4,
      life: 2.2,
      rise: 3.4,
      spread: 1.8,
      opacity: 0.72,
    });
    this.spawnSmokePuff(x, Math.max(1.0, y), z, {
      count: 4,
      color: 0xffa64d,
      startScale: 1.2,
      endScale: 4.5,
      life: 0.65,
      rise: 2.8,
      spread: 1.2,
      opacity: 0.78,
    });
    this.shakeIntensity = Math.min(0.6, Math.max(this.shakeIntensity, 0.42));
    this.fovPunch = Math.max(this.fovPunch, 3.6);
    if (this.flashLight && this.graphicsQuality !== 'low') {
      this.flashLight.position.set(x, Math.max(1.8, y), z);
      this.flashLight.color.setHex(0xff8a2b);
      this.flashLight.intensity = 22;
      this.flashLightTimer = 0.3;
    }

    for (let k = this.soldiers.length - 1; k >= 0; k--) {
      const s = this.soldiers[k];
      if (s.dead) continue;
      const d = Math.hypot(s.x - x, s.z - z);
      if (d <= radius) {
        s.hp -= baseDamage * (1 - d / (radius * 1.4));
        s.hitFlash = 0.2;
        if (s.hp <= 0) {
          s.dead = true;
          s.deathTimer = 0.78;
          this.kills += 1;
          this.awardCash(250);
          this.audio.playCash();
        }
      }
    }
    for (let k = 0; k < this.vehicles.length; k++) {
      const v = this.vehicles[k];
      if (v === this.activeVehicle || v.destroyed) continue;
      const d = Math.hypot(v.x - x, v.z - z);
      if (d <= radius + 1.5) {
        v.hp -= baseDamage * (1 - d / ((radius + 1.5) * 1.4));
        v.hitFlash = 0.16;
        if (v.hp <= 0) {
          v.destroyed = true;
          v.destroyTimer = 4.5;
          v.speed = 0;
          v.rig.body.rotation.z = 0.12;
          for (const m of v.materials) {
            m.color.setHex(0x22252a);
            m.emissive.setHex(0x331100);
            m.emissiveIntensity = 0.35;
          }
          if (v.rig.sirenRed) v.rig.sirenRed.visible = false;
          if (v.rig.sirenBlue) v.rig.sirenBlue.visible = false;
          const reward = v.kind === 'tank' ? 1500 : v.isPolice || v.isMilitary ? 800 : 400;
          this.kills += 1;
          this.awardCash(reward);
        }
      }
    }
  }

  private updateBulletsAndSparks(dt: number): void {
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      const prevX = b.x;
      const prevZ = b.z;
      b.life -= dt;
      b.x += b.vx * dt;
      b.z += b.vz * dt;
      b.mesh.position.set(b.x, b.y, b.z);

      let hit = b.life <= 0;

      // Bullet vs building / wall collision (no shooting through solid concrete!)
      if (!hit && this.isPointInsideWall(b.x, b.z, b.y)) {
        if (b.isRpg) this.triggerExplosionAoE(prevX, b.y, prevZ, 9.0, b.damage);
        else this.spawnSparks(prevX, b.y, prevZ, 4);
        hit = true;
      }

      if (!hit && b.fromEnemy) {
        if (this.segmentDistSqToPoint(prevX, prevZ, b.x, b.z, this.px, this.pz) < 1.8 * 1.8) {
          this.pHp = Math.max(0, this.pHp - (b.isShell ? 22 : 7));
          this.spawnSparks(b.x, b.y, b.z, 5);
          this.shakeIntensity = Math.min(0.4, Math.max(this.shakeIntensity, b.isShell ? 0.28 : 0.08));
          hit = true;
          if (this.pHp <= 0) {
            this.startPlayerDeath('WASTED! Recovered at Safe House');
          } else if (!this.activeVehicle && this.playerDeadTimer <= 0 && !this.vehicleAnim) {
            this.playerHitTimer = 0.48;
            if (this.mixamoReady) {
              this.transitionMixamoClip('hitReaction', 0.08, 1.8, true);
            }
          }
        }
      } else if (!hit) {
        // Player bullets hitting soldiers (segment check prevents fast-bullet tunneling!)
        for (let k = this.soldiers.length - 1; k >= 0; k--) {
          const s = this.soldiers[k];
          if (s.dead) continue;
          if (this.segmentDistSqToPoint(prevX, prevZ, b.x, b.z, s.x, s.z) < 1.25 * 1.25) {
            if (b.isRpg) {
              this.triggerExplosionAoE(s.x, b.y, s.z, 9.5, b.damage);
            } else {
              s.hp -= b.damage;
              s.hitFlash = 0.14;
              this.spawnSparks(s.x, b.y, s.z, 6);
              if (s.hp <= 0) {
                s.dead = true;
                s.deathTimer = 0.78;
                this.kills += 1;
                this.awardCash(250);
                this.audio.playCash();
                this.showToast('KILL! +₹250', '#4ade80');
              }
            }
            this.addWantedHeat(0.8);
            hit = true;
            break;
          }
        }
        // Player bullets hitting vehicles (police, military & traffic!)
        if (!hit) {
          for (let k = 0; k < this.vehicles.length; k++) {
            const v = this.vehicles[k];
            if (v === this.activeVehicle || v.destroyed || !v.rig.root.visible) continue;
            const hitR = Math.max(v.rig.halfW, v.rig.halfL * 0.72) + 0.4;
            if (this.segmentDistSqToPoint(prevX, prevZ, b.x, b.z, v.x, v.z) < hitR * hitR) {
              if (b.isRpg) {
                this.triggerExplosionAoE(b.x, b.y, b.z, 9.5, b.damage);
              } else {
                this.spawnSparks(b.x, b.y, b.z, 6);
                v.hp -= b.damage;
                v.hitFlash = 0.12;
                if (v.hp <= 0) {
                  v.destroyed = true;
                  v.destroyTimer = 4.5;
                  v.speed = 0;
                  v.rig.body.rotation.z = 0.12;
                  for (const m of v.materials) {
                    m.color.setHex(0x22252a);
                    m.emissive.setHex(0x331100);
                    m.emissiveIntensity = 0.35;
                  }
                  if (v.rig.sirenRed) v.rig.sirenRed.visible = false;
                  if (v.rig.sirenBlue) v.rig.sirenBlue.visible = false;
                  const reward = v.kind === 'tank' ? 1500 : v.isPolice || v.isMilitary ? 800 : 400;
                  this.kills += 1;
                  this.awardCash(reward);
                  this.audio.playExplosion(0.9, Math.hypot(v.x - this.px, v.z - this.pz), 170);
                  this.spawnSparks(v.x, 1.3, v.z, 16);
                  this.spawnSmokePuff(v.x, 1.8, v.z, { count: 6, color: 0x3b3835, startScale: 1.5, endScale: 6.2, life: 2.3, rise: 3.4, spread: 1.6, opacity: 0.68 });
                  this.spawnSmokePuff(v.x, 1.4, v.z, { count: 3, color: 0xffa64d, startScale: 1.1, endScale: 4.0, life: 0.65, rise: 2.8, spread: 1.0, opacity: 0.72 });
                  if (this.flashLight && this.graphicsQuality !== 'low') {
                    this.flashLight.position.set(v.x, 2.2, v.z);
                    this.flashLight.color.setHex(0xff8a2b);
                    this.flashLight.intensity = 18;
                    this.flashLightTimer = 0.28;
                  }
                  this.shakeIntensity = Math.min(0.55, Math.max(this.shakeIntensity, 0.38));
                  this.fovPunch = Math.max(this.fovPunch, 3.2);
                  this.showToast(`BOOM! +₹${reward}`, '#facc15');
                }
              }
              this.addWantedHeat(v.isPolice ? 0.9 : v.isMilitary ? 1.1 : 0.45);
              hit = true;
              break;
            }
          }
        }
      }

      if (hit) {
        this.scene.remove(b.mesh);
        this.bullets.splice(i, 1);
      }
    }

    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i];
      s.life -= dt;
      s.vy -= 18 * dt;
      s.mesh.position.x += s.vx * dt;
      s.mesh.position.y += s.vy * dt;
      s.mesh.position.z += s.vz * dt;
      s.mesh.scale.setScalar(Math.max(0.05, s.life * 2.5));
      if (s.life <= 0) {
        this.scene.remove(s.mesh);
        this.sparks.splice(i, 1);
      }
    }

    // Update pooled Volumetric Smoke puffs (expand, rise, fade out smoothly)
    for (let i = 0; i < this.smokePool.length; i++) {
      const p = this.smokePool[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        p.sprite.visible = false;
        continue;
      }
      const prog = 1 - p.life / p.maxLife;
      p.sprite.position.x += p.vx * dt;
      p.sprite.position.y += p.vy * dt;
      p.sprite.position.z += p.vz * dt;
      const sc = THREE.MathUtils.lerp(p.startScale, p.endScale, prog);
      p.sprite.scale.set(sc, sc, 1);
      p.mat.opacity = p.baseOpacity * (1 - prog * prog);
    }
  }

  private updateNearestVehicle(): void {
    if (this.activeVehicle) {
      this.nearVehicle = null;
      return;
    }
    let best: VehicleEntity | null = null;
    let bestDist = 5.4;
    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      const d = Math.hypot(v.x - this.px, v.z - this.pz);
      if (d < bestDist) {
        bestDist = d;
        best = v;
      }
    }
    this.nearVehicle = best;
  }

  private updateCamera(dt: number): void {
    const inVeh = Boolean(this.activeVehicle);
    const speedRatio = this.activeVehicle ? Math.min(1, Math.abs(this.activeVehicle.speed) / 34) : 0;
    const onFootMag = inVeh ? 0 : Math.min(1, Math.hypot(this.readMoveInput().x, this.readMoveInput().y));
    const isSprintingOnFoot = !inVeh && !this.inWater && !this.adsActive && onFootMag > 0.65;
    const eqWeapon = this.inventory.equippedWeapon;
    const isAds = this.adsActive && !inVeh && eqWeapon !== 'unarmed';
    this.adsBlend = THREE.MathUtils.damp(this.adsBlend, isAds ? 1 : 0, 12, dt);

    // Smooth FOV transition for ADS/Sniper Scope zoom, driving speed & weapon recoil punch
    this.fovPunch = THREE.MathUtils.damp(this.fovPunch, 0, 12, dt);
    const adsFov =
      eqWeapon === 'sniper' ? 17 : eqWeapon === 'ak47' ? 30 : eqWeapon === 'rpg' ? 32 : 38;
    const targetFov = isAds
      ? adsFov + this.fovPunch
      : inVeh
        ? 55 + speedRatio * 14 + this.fovPunch
        : 55 + (isSprintingOnFoot ? 3.5 : 0) + this.fovPunch;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, isAds ? 10.5 : 6.2, dt);
      this.camera.updateProjectionMatrix();
    }

    // Hide character head/body while inside full-screen Sniper Scope lens; always show otherwise
    if (!inVeh && !this.vehicleAnim) {
      this.playerRig.root.visible = !(isAds && eqWeapon === 'sniper' && this.adsBlend > 0.45);
    }

    // Subtle optional radial speed blur on capable GPUs (zero cost when walking/slow)
    if (this.gradePass) {
      this.gradePass.uniforms.uSpeedBlur.value = inVeh ? Math.max(0, (speedRatio - 0.38) * 1.4) : 0;
    }

    // Slightly lower GTA-style focus height + organic sprinting head-bob + crouch dip
    const bobY = isSprintingOnFoot ? Math.sin(this.runBobPhase * 2) * 0.055 : 0;
    const crouchDip = inVeh ? 0 : this.crouchBlend * 0.42;
    const focusY = this.py + (inVeh ? 1.55 : isAds ? 1.56 : 1.38) - crouchDip + bobY;
    _vecB.set(this.px, focusY, this.pz);
    this.camTargetPos.lerp(_vecB, Math.min(1, dt * (isAds ? 20 : 11.5)));

    const isLarge = this.activeVehicle?.kind === 'jet' || this.activeVehicle?.kind === 'heli' || this.activeVehicle?.kind === 'tank';
    const dist = inVeh ? (isLarge ? 12.6 : 7.3) + speedRatio * 2.2 : 5.3;
    const isAirborneJet = this.activeVehicle?.kind === 'jet' && this.activeVehicle.y >= 1.2 && this.camTimeSinceDrag > 1.4;
    if (isAirborneJet && this.activeVehicle) {
      // Smooth GTA-5 style quaternion chase camera (zero gimbal lock during loops & knife-edge rolls!)
      _craftFwd.copy(_localFwd).applyQuaternion(this.activeVehicle.quat).normalize();
      _craftUp.set(0, 1, 0).applyQuaternion(this.activeVehicle.quat).normalize();
      _camDesired
        .copy(this.camTargetPos)
        .addScaledVector(_craftFwd, -dist)
        .addScaledVector(_craftUp, 2.8);
      _camDesired.y = Math.max(1.2, _camDesired.y);
      this.camPos.lerp(_camDesired, Math.min(1, dt * 7.8));
      this.camera.position.copy(this.camPos);

      const totalShake = this.shakeIntensity + (speedRatio > 0.45 ? (speedRatio - 0.45) * 0.035 : 0);
      if (totalShake > 0.002) {
        _shakeOffset.set(
          (Math.random() - 0.5) * 2 * totalShake,
          (Math.random() - 0.5) * 1.5 * totalShake,
          (Math.random() - 0.5) * 1.8 * totalShake
        );
        this.camera.position.add(_shakeOffset);
        this.shakeIntensity = THREE.MathUtils.damp(this.shakeIntensity, 0, 14, dt);
      } else {
        this.shakeIntensity = 0;
      }

      _camLookTarget.copy(this.camTargetPos).addScaledVector(_craftFwd, 6.0);
      // Blend camera up vector toward jet's local up so 90° knife-edge & barrel rolls feel thrilling & smooth
      _camUp.copy(_upAxis).lerp(_craftUp, 0.58).normalize();
      _lookMat.lookAt(this.camera.position, _camLookTarget, _camUp);
      _qLook.setFromRotationMatrix(_lookMat);
      this.camera.quaternion.slerp(_qLook, Math.min(1, dt * 9.5));
      this.camYaw = this.activeVehicle.yaw;
      return;
    }

    if (isAds) {
      const pitch = THREE.MathUtils.clamp(this.camPitch, -0.26, 0.96);
      const isFullScope = eqWeapon === 'sniper';
      const adsDist = isFullScope ? 0.35 : 2.3;
      const cosP = Math.cos(pitch);
      const sinP = Math.sin(pitch);
      const shoulderOffset = isFullScope ? 0 : 0.42;
      const rightX = -Math.cos(this.camYaw) * shoulderOffset;
      const rightZ = Math.sin(this.camYaw) * shoulderOffset;

      _camDesired.set(
        this.camTargetPos.x + rightX - Math.sin(this.camYaw) * cosP * adsDist,
        Math.max(1.05, this.camTargetPos.y + sinP * adsDist * 0.35),
        this.camTargetPos.z + rightZ - Math.cos(this.camYaw) * cosP * adsDist
      );
      this.camPos.lerp(_camDesired, Math.min(1, dt * 16));
      this.camera.position.copy(this.camPos);

      if (this.shakeIntensity > 0.002) {
        _shakeOffset.set(
          (Math.random() - 0.5) * 2 * this.shakeIntensity,
          (Math.random() - 0.5) * 1.5 * this.shakeIntensity,
          0
        );
        this.camera.position.add(_shakeOffset);
        this.shakeIntensity = THREE.MathUtils.damp(this.shakeIntensity, 0, 14, dt);
      } else {
        this.shakeIntensity = 0;
      }

      // Aim strictly downrange along (camYaw, -pitch) so sniper reticle hits exact center pixel
      _camLookTarget.set(
        this.camera.position.x + Math.sin(this.camYaw) * cosP * 40,
        this.camera.position.y - sinP * 40,
        this.camera.position.z + Math.cos(this.camYaw) * cosP * 40
      );
      _lookMat.lookAt(this.camera.position, _camLookTarget, _upAxis);
      _qLook.setFromRotationMatrix(_lookMat);
      this.camera.quaternion.slerp(_qLook, Math.min(1, dt * 20));
      return;
    }

    const pitch = THREE.MathUtils.clamp(this.camPitch, -0.05, 0.85);
    const hDist = Math.cos(pitch) * dist;
    const vDist = Math.sin(pitch) * dist;

    _camDesired.set(
      this.camTargetPos.x - Math.sin(this.camYaw) * hDist,
      Math.max(0.95, this.camTargetPos.y + vDist),
      this.camTargetPos.z - Math.cos(this.camYaw) * hDist
    );
    this.camPos.lerp(_camDesired, Math.min(1, dt * 8.2));
    this.camera.position.copy(this.camPos);

    // Subtle decaying weapon/explosion shake + light high-speed road vibration
    const roadVib = inVeh && speedRatio > 0.45 ? (speedRatio - 0.45) * 0.035 : 0;
    const totalShake = this.shakeIntensity + roadVib;
    if (totalShake > 0.002) {
      _shakeOffset.set(
        (Math.random() - 0.5) * 2 * totalShake,
        (Math.random() - 0.5) * 1.5 * totalShake,
        (Math.random() - 0.5) * 1.8 * totalShake
      );
      this.camera.position.add(_shakeOffset);
      this.shakeIntensity = THREE.MathUtils.damp(this.shakeIntensity, 0, 14, dt);
    } else {
      this.shakeIntensity = 0;
    }

    _camLookTarget.set(
      this.camTargetPos.x + Math.sin(this.camYaw) * (inVeh ? 3.2 : 1.4),
      this.camTargetPos.y + (inVeh ? 0.28 : 0.2),
      this.camTargetPos.z + Math.cos(this.camYaw) * (inVeh ? 3.2 : 1.4)
    );
    _lookMat.lookAt(this.camera.position, _camLookTarget, _upAxis);
    _qLook.setFromRotationMatrix(_lookMat);

    // Gentle damped banking roll while steering fast in a vehicle via quaternion
    const targetRoll = inVeh ? -this.lastSteerInput * speedRatio * 0.028 : 0;
    this.lastSteerInput = THREE.MathUtils.damp(this.lastSteerInput, 0, 8, dt);
    this.camRoll = THREE.MathUtils.damp(this.camRoll, targetRoll, 7, dt);
    if (Math.abs(this.camRoll) > 0.0005) {
      _qDelta.setFromAxisAngle(_localFwd, this.camRoll);
      _qLook.multiply(_qDelta);
    }
    this.camera.quaternion.slerp(_qLook, Math.min(1, dt * 14));
  }

  private emitHud(): void {
    const nearPoiObj = this.nearPoiId ? this.pois.find((p) => p.id === this.nearPoiId) ?? null : null;
    this.onHud({
      hp: Math.round(this.pHp),
      wantedStars: this.wantedStars,
      inVehicle: Boolean(this.activeVehicle),
      vehicleKind: this.activeVehicle ? this.activeVehicle.kind : null,
      vehicleLabel: this.activeVehicle ? this.activeVehicle.label : null,
      nearVehicleLabel: this.nearVehicle ? this.nearVehicle.label : null,
      speedKmh: this.activeVehicle ? Math.round(Math.abs(this.activeVehicle.speed) * 4.2) : 0,
      altitudeM: this.activeVehicle ? Math.round(this.activeVehicle.y) : Math.round(this.py),
      zoneName: this.getCurrentZoneName(),
      timeMode: this.timeMode,
      isNight: this.isNight,
      atSafeHouseGarage: this.atSafeHouseGarage,
      savedVehicles: this.savedVehicles,
      toastText: this.toastText,
      toastColor: this.toastColor,
      muted: this.audio.isMuted(),
      contextLost: this.contextLost,
      slowMoActive: this.slowMoActive,
      glbLoaded: this.glbLoaded,
      kills: this.kills,
      cash: this.cash,
      inWater: this.inWater,
      rainEnabled: this.rainEnabled,
      graphicsQuality: this.graphicsQuality,
      nearPoi: nearPoiObj
        ? {
            id: nearPoiObj.id,
            kind: nearPoiObj.kind,
            label: nearPoiObj.label,
            shortLabel: nearPoiObj.shortLabel,
            x: nearPoiObj.x,
            z: nearPoiObj.z,
            color: nearPoiObj.colorStr,
            cooldownRemaining: Math.ceil(nearPoiObj.cooldownRemaining),
            missionKind: nearPoiObj.missionKind,
          }
        : null,
      robState: this.activeRob
        ? {
            poiId: this.activeRob.poiId,
            label: this.activeRob.label,
            progress: Math.min(1, this.activeRob.elapsed / Math.max(0.1, this.activeRob.durationSec)),
            durationSec: this.activeRob.durationSec,
            reward: this.activeRob.reward,
          }
        : null,
      pendingJewelleryLoot: this.pendingJewelleryLoot,
      equippedWeapon: this.inventory.equippedWeapon,
      ownedWeapons: this.inventory.ownedWeapons,
      ammo: { ...this.inventory.ammo },
      ownedJewellery: [...this.inventory.ownedJewellery],
      sideMission: this.activeSideMission
        ? {
            id: this.activeSideMission.id,
            kind: this.activeSideMission.kind,
            title: this.activeSideMission.title,
            detail: this.activeSideMission.detail,
            reward: this.activeSideMission.reward,
            targetX: this.activeSideMission.targets[this.activeSideMission.targetIdx].x,
            targetZ: this.activeSideMission.targets[this.activeSideMission.targetIdx].z,
            progressText:
              this.activeSideMission.kind === 'eliminate'
                ? `${this.activeSideMission.spawnedSoldiers.filter((s) => !s.dead).length} left`
                : this.activeSideMission.kind === 'race'
                  ? `CP ${this.activeSideMission.targetIdx + 1}/${this.activeSideMission.targets.length}`
                  : 'Go to Villa',
          }
        : null,
      isFiring: this.fireHeld || this.recoilTimer > 0.02,
      aimTargetHit: this.aimTargetHit,
      crosshairRecoil: this.crosshairRecoil,
      adsActive: this.adsActive,
      crouching: this.playerCrouching,
      reloading: this.playerReloadTimer > 0,
      isDead: this.playerDeadTimer > 0,
      animState: this.currentMixamoClip ?? 'idle',
    });
  }

  private startLoop(): void {
    this.running = true;
    this.lastTime = performance.now();
    const tick = () => {
      if (!this.running || this.disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
      this.lastTime = now;
      if (!this.contextLost) {
        if (!this.paused) {
          this.step(dt);
        }
        if (this.composer && this.graphicsQuality !== 'low') {
          this.composer.render();
        } else {
          this.renderer.render(this.scene, this.camera);
        }
      }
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
    this.cleanupKeys?.();
    this.cleanupCtx?.();

    this.playerMixer?.stopAllAction();

    this.scene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        // Never dispose geometries/textures belonging to cached GLB library, clipmap terrain, or planar reflector
        if (mesh.userData.isSharedGlb || mesh.userData.isTerrainClipmap || mesh.userData.isPlanarReflector) return;
        mesh.geometry?.dispose();
        if (mesh.userData.isSharedInteriorMat || mesh.userData.isSharedWaterMat || mesh.userData.isSharedClothMat) return;
        const mat = mesh.material;
        if (Array.isArray(mat)) {
          mat.forEach((m) => {
            if (m.userData?.isSharedGlbClone) {
              m.dispose();
              return;
            }
            if (
              'map' in m &&
              m.map &&
              !(m.map as THREE.Texture).userData?.isSharedHeroTex &&
              !this.disposableTextures.includes(m.map as THREE.Texture)
            ) {
              (m.map as THREE.Texture).dispose();
            }
            m.dispose();
          });
        } else if (mat) {
          if (mat.userData?.isSharedGlbClone) {
            mat.dispose();
          } else {
            if (
              'map' in mat &&
              mat.map &&
              !(mat.map as THREE.Texture).userData?.isSharedHeroTex &&
              !this.disposableTextures.includes(mat.map as THREE.Texture)
            ) {
              (mat.map as THREE.Texture).dispose();
            }
            mat.dispose();
          }
        }
      }
    });

    this.terrainSystem?.dispose();
    this.terrainSystem = null;
    this.cityInteriorMat?.dispose();
    this.cityInteriorMat = null;
    this.cityInteriorUniforms = null;
    this.horizonWindowMat?.dispose();
    this.horizonWindowMat = null;
    this.horizonInteriorUniforms = null;
    this.waterMat?.dispose();
    this.waterMat = null;
    this.waterUniforms = null;
    for (const cm of this.clothMats) cm.dispose();
    this.clothMats = [];
    this.clothUniforms = [];
    this.neonSignMats = [];
    if (this.wetReflector) {
      this.wetReflector.geometry.dispose();
      this.wetReflectorMat?.dispose();
      this.wetReflector.dispose();
      this.wetReflector = null;
      this.wetReflectorMat = null;
    }
    for (const p of this.smokePool) p.mat.dispose();
    this.smokePool = [];
    if (this.vortexLeftLine) {
      this.vortexLeftLine.geometry.dispose();
      (this.vortexLeftLine.material as THREE.Material).dispose();
      this.vortexLeftLine = null;
    }
    if (this.vortexRightLine) {
      this.vortexRightLine.geometry.dispose();
      (this.vortexRightLine.material as THREE.Material).dispose();
      this.vortexRightLine = null;
    }
    for (const tex of this.disposableTextures) tex.dispose();
    this.disposableTextures = [];
    this.wallTexCache.clear();
    this.bulletGeo.dispose();
    this.bulletMat.dispose();
    this.enemyBulletMat.dispose();
    this.sparkGeo.dispose();
    this.sparkMat.dispose();
    this.splashGeo.dispose();
    this.splashMat.dispose();
    this.contactShadowTex.dispose();
    this.pmremTarget.dispose();
    this.bloomPass?.dispose();
    this.composer?.dispose();
    if (this.rainLines) {
      this.rainLines.geometry.dispose();
      this.rainMat?.dispose();
    }
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
