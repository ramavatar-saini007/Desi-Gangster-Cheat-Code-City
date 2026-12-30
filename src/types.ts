export type GameMode = 'TITLE_MENU' | 'PLAYING' | 'PAUSED' | 'WASTED' | 'BUSTED';

export type WeatherMode = 'day' | 'night' | 'rain';

export type WeaponType = 'pistol' | 'shotgun' | 'hmg' | 'laser';

export type PlayerOutfitId = 'red_jacket' | 'black_don' | 'desi_kurta';

export type GangId = 'bazaar_boys' | 'cargo_mafia';

export type GraphicsQuality = 'high' | 'low';

export interface PlayerOutfitSpec {
  id: PlayerOutfitId;
  name: string;
  shortLabel: string;
  jacketMain: string;
  jacketDark: string;
  jacketLight: string;
  pants: string;
  trim: string;
  shoeAccent: string;
  skinTone: string;
  skinDark: string;
  glassesFrame: string;
  swatch: string;
}

export const PLAYER_OUTFITS: PlayerOutfitSpec[] = [
  {
    id: 'red_jacket',
    name: 'Bambaiyya Red',
    shortLabel: 'RED',
    jacketMain: '#b91c1c',
    jacketDark: '#7f1d1d',
    jacketLight: '#dc2626',
    pants: '#1e3a5f',
    trim: '#facc15',
    shoeAccent: '#dc2626',
    skinTone: '#c68642',
    skinDark: '#8f5623',
    glassesFrame: '#facc15',
    swatch: '#dc2626',
  },
  {
    id: 'black_don',
    name: 'Black Don',
    shortLabel: 'DON',
    jacketMain: '#18181b',
    jacketDark: '#09090b',
    jacketLight: '#3f3f46',
    pants: '#1f2937',
    trim: '#38bdf8',
    shoeAccent: '#38bdf8',
    skinTone: '#d49a6a',
    skinDark: '#9a6539',
    glassesFrame: '#e2e8f0',
    swatch: '#18181b',
  },
  {
    id: 'desi_kurta',
    name: 'Desi Swag',
    shortLabel: 'KURTA',
    jacketMain: '#d97706',
    jacketDark: '#92400e',
    jacketLight: '#f59e0b',
    pants: '#f1f5f9',
    trim: '#10b981',
    shoeAccent: '#10b981',
    skinTone: '#b0723b',
    skinDark: '#7c4a21',
    glassesFrame: '#fde047',
    swatch: '#f59e0b',
  },
];

export interface Roadblock {
  id: string;
  x: number;
  y: number;
  angle: number;
  w: number;
  h: number;
  hp: number;
  alive: boolean;
}

export interface GangTurf {
  id: GangId;
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  bandanaColor: string;
  shirtColor: string;
  captured: boolean;
  remainingMembers: number;
  totalMembers: number;
}

export type VehicleType =
  | 'bike'
  | 'suv'
  | 'tank'
  | 'police'
  | 'auto'
  | 'sedan'
  | 'hatchback'
  | 'supercar'
  | 'truck'
  | 'helicopter';

export interface Vec2 {
  x: number;
  y: number;
}

export interface Building {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  height: number; // 2.5D perspective extrusion factor (1.0 - 2.6)
  color: string;
  roofColor: string;
  trimColor: string;
  kind:
    | 'house'
    | 'shop'
    | 'police_station'
    | 'hospital'
    | 'petrol_canopy'
    | 'apartment'
    | 'kiosk'
    | 'atc_tower'
    | 'villa'
    | 'warehouse'
    | 'stadium_stand';
  label?: string;
  hasAc?: boolean;
  hasWaterTank?: boolean;
  roofAngle?: number;
}

export interface StuntRamp {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  angle: number; // Direction of boost (radians)
}

export interface FuelBarrel {
  id: string;
  x: number;
  y: number;
  radius: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  respawnTimer: number;
  fuseTimer: number; // >0 means about to chain-explode
}

export interface TreeProp {
  x: number;
  y: number;
  r: number;
  shade: string;
}

export interface ParkZone {
  x: number;
  y: number;
  w: number;
  h: number;
  fountainX: number;
  fountainY: number;
  fountainR: number;
}

export interface RoadLine {
  orientation: 'v' | 'h';
  pos: number; // center x (if v) or center y (if h)
  width: number;
}

export interface AirportZone {
  x: number;
  y: number;
  w: number;
  h: number;
  runwayX: number;
  runwayY: number;
  runwayW: number;
  runwayH: number;
  supercarSpawn: Vec2;
  heliPad: Vec2;
}

export interface StadiumZone {
  x: number;
  y: number;
  w: number;
  h: number;
  cx: number;
  cy: number;
  rx: number;
  ry: number;
}

export interface LakeZone {
  x: number;
  y: number;
  w: number;
  h: number;
  cx: number;
  cy: number;
  rx: number;
  ry: number;
}

export interface SpeedBreaker {
  x: number;
  y: number;
  w: number;
  h: number;
  orientation: 'h' | 'v';
}

export interface ZoneLabel {
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface BenchProp {
  x: number;
  y: number;
  angle: number;
}

export interface MilitaryBaseZone {
  x: number;
  y: number;
  w: number;
  h: number;
  gateX: number;
  gateY: number;
  helipad: Vec2;
  tankSpawn: Vec2;
  jetSpawn: Vec2;
}

export interface SafeHouseZone {
  x: number;
  y: number;
  w: number;
  h: number;
  garageX: number;
  garageY: number;
  healX: number;
  healY: number;
}

export interface RectZone {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface CityMapData {
  width: number;
  height: number;
  roads: RoadLine[];
  roadWidth: number;
  sidewalkWidth: number;
  buildings: Building[];
  ramps: StuntRamp[];
  barrels: FuelBarrel[];
  trees: TreeProp[];
  benches: BenchProp[];
  speedBreakers: SpeedBreaker[];
  park: ParkZone;
  airport: AirportZone;
  stadium: StadiumZone;
  lake: LakeZone;
  militaryBase?: MilitaryBaseZone;
  safeHouse?: SafeHouseZone;
  industrialZone?: RectZone;
  ruralZone?: RectZone;
  river?: RectZone;
  bridges?: RectZone[];
  zones: ZoneLabel[];
  policeSpawn: Vec2;
  hospitalSpawn: Vec2;
  petrolCenter: Vec2;
  petrolCenter2: Vec2;
  playerSpawn: Vec2;
  streetLights: Vec2[];
}

export interface PlayerState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  radius: number;
  hp: number;
  maxHp: number;
  armor: number;
  maxArmor: number;
  cash: number;
  weapon: WeaponType;
  unlockedWeapons: WeaponType[];
  vehicleId: string | null;
  godMode: boolean;
  superJump: boolean;
  walkCycle: number;
  fireCooldown: number;
  hitFlash: number;
  punchAnim: number;
  jumpZ: number;
  jumpVz: number;
  boostCooldown: number;
  invulnTimer: number;
}

export interface Vehicle {
  id: string;
  type: VehicleType;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  turretAngle: number;
  speed: number;
  width: number;
  length: number;
  color: string;
  accentColor: string;
  hp: number;
  maxHp: number;
  maxSpeed: number;
  accel: number;
  turnSpeed: number;
  driver: 'none' | 'player' | 'traffic' | 'police';
  alive: boolean;
  sirenPhase: number;
  aiDir: number;
  aiLaneAxis: 'h' | 'v';
  aiRoadIndex: number;
  jumpZ: number;
  jumpVz: number;
  boostTimer: number;
  rampCooldown: number;
  fireCooldown: number;
  smokeTimer: number;
  burnTimer: number;
  braking: boolean;
  stuckTimer: number;
  avoidTimer: number;
  avoidDir: number;
  neonEnabled?: boolean;
  neonColor?: string;
  missionTarget?: boolean;
}

export interface NPC {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  radius: number;
  role: 'civilian' | 'cop' | 'gang';
  gangId?: GangId;
  homeX?: number;
  homeY?: number;
  hostile?: boolean;
  hp: number;
  maxHp: number;
  shirtColor: string;
  skinColor: string;
  walkCycle: number;
  fireCooldown: number;
  panicTimer: number;
  wanderTimer: number;
  hitFlash: number;
  alive: boolean;
  missionTarget?: boolean;
}

export interface Projectile {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  kind: 'bullet' | 'rocket' | 'laser' | 'cannon' | 'cop_bullet' | 'gang_bullet';
  owner: 'player' | 'cop' | 'gang';
  damage: number;
  life: number;
  maxLife: number;
  explosiveRadius: number;
  color: string;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  grow: number;
  alpha: number;
  life: number;
  maxLife: number;
  color: string;
  kind: 'circle' | 'spark' | 'ring' | 'smoke' | 'debris' | 'muzzle';
}

export interface SkidMark {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  alpha: number;
  width: number;
  color: string;
}

export interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  size: number;
}

export interface CashPickup {
  id: string;
  x: number;
  y: number;
  value: number;
  life: number;
  bobPhase: number;
}

export interface RainDrop {
  x: number;
  y: number;
  len: number;
  speed: number;
}

export interface InputState {
  moveX: number; // -1..1
  moveY: number; // -1..1
  fire: boolean;
  boost: boolean;
  handbrake?: boolean;
}

export type MissionKind =
  | 'courier_delivery'
  | 'car_chase'
  | 'target_elimination'
  | 'cash_run'
  | 'petrol_chaos'
  | 'stunt_mania'
  | 'police_escape';

export interface ActiveMissionSnapshot {
  kind: MissionKind;
  title: string;
  objective: string;
  reward: number;
  progress: number;
  target: number;
  timeLeft: number | null; // seconds, null if untimed
  storyMissionId?: number;
}

export interface GpsWaypoint {
  x: number;
  y: number;
  label: string;
  isMission?: boolean;
}

export interface MapSnapshot {
  map: CityMapData;
  playerX: number;
  playerY: number;
  playerAngle: number;
  waypoint: GpsWaypoint | null;
  policePositions: Vec2[];
  copsOnFoot: Vec2[];
  missionTargets: Vec2[];
  turfs: GangTurf[];
}

export interface SavedProgress {
  cash: number;
  unlockedWeapons: WeaponType[];
  missionsCompleted: number;
  capturedTurfs: GangId[];
  cheat111LastCashAt?: number;
  outfitId?: PlayerOutfitId;
}

export interface HudSnapshot {
  hp: number;
  maxHp: number;
  armor: number;
  maxArmor: number;
  specialEnergy: number; // 0..100 yellow GTA 5 Special bar
  specialActive: boolean;
  weaponWheelOpen: boolean;
  outfitId: PlayerOutfitId;
  bustedProgress: number; // 0..1 warning bar when cops are pinning player
  cash: number;
  weapon: WeaponType;
  unlockedWeapons: WeaponType[];
  wantedStars: number;
  wantedHeat: number; // 0..1 progress to next star
  wantedCooling: boolean;
  wantedCooldownProgress: number; // 0..1 progress toward dropping a star
  inVehicle: boolean;
  vehicleType: VehicleType | null;
  vehicleHp: number;
  vehicleMaxHp: number;
  speedKmh: number;
  nearVehicle: boolean;
  nearVehicleName: string | null;
  weather: WeatherMode;
  godMode: boolean;
  superJump: boolean;
  muted: boolean;
  toastText: string | null;
  toastColor: string;
  vipRemainingMs: number | null; // null if lifetime or locked
  isLifetimeVip: boolean;
  zoneName: string;
  hasWaypoint: boolean;
  waypointLabel: string | null;
  gpsDistanceM: number;
  activeMission: ActiveMissionSnapshot | null;
  missionsCompleted: number;
  radioOn: boolean;
  comboMultiplier: number;
  comboProgress: number; // 0..1 remaining timer ratio
  activeDriftCash: number;
  graphicsQuality: GraphicsQuality;
  capturedTurfs: GangId[];
}

export interface CheatCodeInfo {
  code: string;
  title: string;
  description: string;
  vip: boolean;
}

export interface VipState {
  lifetime: boolean;
  tempExpiresAt: number; // epoch ms
}

export const CHEAT_CODES: CheatCodeInfo[] = [
  { code: '100', title: 'Police Heat', description: 'Spawns 2 Police Jeeps & sets Wanted 3★', vip: false },
  { code: '111', title: 'Full Heal + Repair', description: 'Restores HP, repairs vehicle & +₹2,000', vip: false },
  { code: '123', title: 'Clear Wanted', description: 'Removes all police stars & heat', vip: false },
  { code: '222', title: 'Desi Bike', description: 'Spawns a fast Bullet/Splendor bike', vip: false },
  { code: '333', title: 'Desi Supercar', description: 'Spawns an ultra-fast neon sports car', vip: false },
  { code: '404', title: 'Desi Shotgun', description: 'Equips a 5-pellet close-range spread shotgun', vip: false },
  { code: '444', title: 'Black SUV', description: 'Spawns a heavy Thar/Scorpio SUV', vip: false },
  { code: '666', title: 'Desi Highway Truck', description: 'Spawns a heavy "HORN OK PLEASE" truck', vip: false },
  { code: '700', title: 'Desi Chopper', description: 'Spawns a flyable armed helicopter', vip: false },
  { code: '777', title: 'Heavy MG / Rocket', description: 'Equips explosive heavy rounds', vip: false },
  { code: '999', title: 'God Mode', description: 'Infinite HP, super speed & golden aura', vip: false },
  { code: '000', title: 'Weather & Time', description: 'Cycles Day → Night → Monsoon Rain', vip: false },
  { code: '888', title: 'Battle Tank', description: 'Spawns an explosive-shell tank', vip: true },
  { code: '555', title: 'Laser + Super Jump', description: 'Equips laser beam & mega jump', vip: true },
];
