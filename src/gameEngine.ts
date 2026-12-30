import { AudioManager } from './audio';
import {
  buildCityDecor,
  CityDecor,
  drawDetailedRoof,
  drawHindiSignboard,
  drawParkDetails,
  drawRoadblockBarricade,
  drawStreetAnimal,
  drawStreetProp,
  getCityPatterns,
  getTreeSprite,
  HINDI_SIGN_MAP,
} from './cityArt';
import { circleIntersectsRect, createCityMap, resolveCircleRect, ROAD_CENTERS, ROAD_WIDTH, WORLD_SIZE } from './cityMap';
import {
  getRotorBlurSprite,
  getSoftShadowSprite,
  getTankTurretSprite,
  getVehicleSprite,
  hashString,
  shadeColor,
} from './spriteCache';
import {
  ActiveMissionSnapshot,
  CashPickup,
  CityMapData,
  FloatingText,
  GameMode,
  GangId,
  GangTurf,
  GpsWaypoint,
  GraphicsQuality,
  HudSnapshot,
  InputState,
  MapSnapshot,
  MissionKind,
  NPC,
  Particle,
  PLAYER_OUTFITS,
  PlayerOutfitId,
  PlayerOutfitSpec,
  PlayerState,
  Projectile,
  RainDrop,
  Roadblock,
  SavedProgress,
  SkidMark,
  Vehicle,
  VehicleType,
  VipState,
  WeaponType,
  WeatherMode,
} from './types';

const SAVE_STORAGE_KEY = 'desi_gangster_save_v1';
const GFX_STORAGE_KEY = 'desi_gangster_gfx_v1';
const MAX_PARTICLES_HIGH = 180;
const MAX_PARTICLES_LOW = 75;
const MAX_RAIN_HIGH = 120;
const MAX_RAIN_LOW = 45;
const MAX_SKIDS = 210;
const MAX_FLOATING_TEXTS = 28;
const WANTED_COOL_SECONDS = 7.5;
const POLICE_VISION_RADIUS = 540;
const SPECIAL_DURATION_SEC = 5.0;
const COMBO_WINDOW_SEC = 5.0;
const CHEAT_111_CASH_COOLDOWN_MS = 5 * 60 * 1000;

let uidCounter = 1;
const nextId = (prefix: string) => `${prefix}_${uidCounter++}`;

const VEHICLE_SPECS: Record<
  VehicleType,
  { width: number; length: number; hp: number; maxSpeed: number; accel: number; turnSpeed: number; label: string; colors: string[] }
> = {
  bike: {
    width: 20,
    length: 44,
    hp: 110,
    maxSpeed: 540,
    accel: 640,
    turnSpeed: 3.9,
    label: 'Desi Bike',
    colors: ['#111827', '#b91c1c', '#1e3a8a'],
  },
  suv: {
    width: 44,
    length: 84,
    hp: 460,
    maxSpeed: 470,
    accel: 470,
    turnSpeed: 2.85,
    label: 'Black SUV',
    colors: ['#111827'],
  },
  tank: {
    width: 58,
    length: 92,
    hp: 1400,
    maxSpeed: 255,
    accel: 240,
    turnSpeed: 2.0,
    label: 'Battle Tank',
    colors: ['#3f4f2f'],
  },
  police: {
    width: 40,
    length: 76,
    hp: 240,
    maxSpeed: 410,
    accel: 400,
    turnSpeed: 3.0,
    label: 'Police Jeep',
    colors: ['#f8fafc'],
  },
  auto: {
    width: 34,
    length: 54,
    hp: 130,
    maxSpeed: 275,
    accel: 320,
    turnSpeed: 3.4,
    label: 'Auto-Rickshaw',
    colors: ['#facc15'],
  },
  sedan: {
    width: 38,
    length: 72,
    hp: 170,
    maxSpeed: 340,
    accel: 320,
    turnSpeed: 2.8,
    label: 'Sedan',
    colors: ['#e11d48', '#0284c7', '#f59e0b', '#e2e8f0', '#059669'],
  },
  hatchback: {
    width: 36,
    length: 62,
    hp: 150,
    maxSpeed: 320,
    accel: 310,
    turnSpeed: 3.1,
    label: 'Hatchback',
    colors: ['#ea580c', '#6366f1', '#14b8a6', '#f43f5e', '#eab308'],
  },
  supercar: {
    width: 42,
    length: 82,
    hp: 260,
    maxSpeed: 680,
    accel: 760,
    turnSpeed: 3.45,
    label: 'Desi Supercar',
    colors: ['#ef4444', '#f59e0b', '#06b6d4', '#a855f7'],
  },
  truck: {
    width: 54,
    length: 118,
    hp: 820,
    maxSpeed: 335,
    accel: 250,
    turnSpeed: 2.0,
    label: 'Desi Truck',
    colors: ['#f59e0b', '#ea580c', '#e11d48'],
  },
  helicopter: {
    width: 46,
    length: 98,
    hp: 380,
    maxSpeed: 540,
    accel: 420,
    turnSpeed: 3.1,
    label: 'Desi Chopper',
    colors: ['#0f766e', '#1e3a8a', '#dc2626'],
  },
};

const CIVILIAN_SHIRTS = ['#e11d48', '#f59e0b', '#0d9488', '#2563eb', '#9333ea', '#ea580c', '#16a34a', '#ec4899'];
const SKIN_TONES = ['#c68642', '#a86b36', '#d8a472', '#8d5524'];

const WEAPON_LABELS: Record<WeaponType, string> = {
  pistol: 'Pistol',
  shotgun: 'Desi Shotgun',
  hmg: 'Heavy MG',
  laser: 'Laser Gun',
};

export class GameEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private minimapCanvas: HTMLCanvasElement | null = null;
  private minimapCtx: CanvasRenderingContext2D | null = null;
  private lightCanvas: HTMLCanvasElement;
  private lightCtx: CanvasRenderingContext2D;

  private audio: AudioManager;
  private map: CityMapData;
  private cityDecor: CityDecor;
  private mode: GameMode = 'TITLE_MENU';
  private rafId: number | null = null;
  private lastTime = 0;
  private hudTimer = 0;
  private minimapTimer = 0;
  private groundVehBuf: Vehicle[] = [];
  private airVehBuf: Vehicle[] = [];
  private onHudUpdate: (snapshot: HudSnapshot) => void;
  private onModeChange: (mode: GameMode) => void;

  private viewW = 1280;
  private viewH = 720;
  private camX = 1320;
  private camY = 1080;
  private camZoom = 1.0;
  private shakeX = 0;
  private shakeY = 0;
  private shakeVx = 0;
  private shakeVy = 0;

  private weather: WeatherMode = 'day';
  private rainDrops: RainDrop[] = [];
  private rainSplashes: Array<{ x: number; y: number; r: number; maxR: number; alpha: number }> = [];
  private lightningAlpha = 0;
  private lightningTimer = 5.5;
  private timeElapsed = 0;

  private player!: PlayerState;
  private vehicles: Vehicle[] = [];
  private npcs: NPC[] = [];
  private projectiles: Projectile[] = [];
  private particles: Particle[] = [];
  private skidMarks: SkidMark[] = [];
  private floatingTexts: FloatingText[] = [];
  private cashPickups: CashPickup[] = [];

  private wantedPoints = 0; // 0..500 -> 0..5 stars
  private wantedStars = 0;
  private wantedCooldownTimer = 0;
  private policeSpawnTimer = 0;
  private wantedCooling = false;

  private toastText: string | null = null;
  private toastColor = '#f59e0b';
  private toastTimer = 0;

  private input: InputState = { moveX: 0, moveY: 0, fire: false, boost: false, handbrake: false };
  private vipState: VipState = { lifetime: false, tempExpiresAt: 0 };

  // GTA 5 Mechanics: Special Ability (Bullet Time), Weapon Wheel, Outfits, Roadblocks & Busted
  private specialEnergy = 100; // 0..100
  private specialActive = false;
  private weaponWheelOpen = false;
  private outfitId: PlayerOutfitId = 'red_jacket';
  private bustedTimer = 0;
  private roadblocks: Roadblock[] = [];
  private roadblockSpawnTimer = 0;
  private crashSoundTimer = 0;
  private wastedGrayAlpha = 0;

  private lastHudSig = '';
  // GPS Waypoint, Missions & Auto-Save progress
  private waypoint: GpsWaypoint | null = null;
  private missionOrder: MissionKind[] = [
    'courier_delivery',
    'police_escape',
    'car_chase',
    'target_elimination',
    'petrol_chaos',
    'stunt_mania',
  ];
  private lastMissionKind: MissionKind | null = null;
  private activeMission:
    | (ActiveMissionSnapshot & {
        targetX?: number;
        targetY?: number;
        reachedPeakWanted?: boolean;
        requiredWanted?: number;
        courierStops?: Array<{ x: number; y: number; label: string }>;
        chaseVehicleId?: string;
        targetNpcIds?: string[];
      })
    | null = null;
  private missionsCompleted = 0;
  private onStoryMissionComplete: ((missionId: number, title: string, reward: number) => void) | null = null;
  private onStoryMissionFail: ((missionId: number, title: string, reason: string) => void) | null = null;
  private saveTimer = 0;
  private cheat111LastCashAt = 0;
  private rotorAngle = 0;

  // Rival Gangs & Turf Wars
  private capturedTurfs: GangId[] = [];
  private turfs: GangTurf[] = [];

  // Drift Score & Chaos Combo Multiplier
  private comboLevel = 0; // 0 = inactive, 1 = 1st hit, 2..5 = 1.25x..2x
  private comboTimer = 0;
  private driftCashAccum = 0;
  private driftGraceTimer = 0;

  // Budget Phone Graphics Quality
  private graphicsQuality: GraphicsQuality = 'high';

  constructor(
    canvas: HTMLCanvasElement,
    audio: AudioManager,
    onHudUpdate: (snapshot: HudSnapshot) => void,
    onModeChange: (mode: GameMode) => void
  ) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Could not acquire 2D context');
    this.ctx = ctx;

    this.lightCanvas = document.createElement('canvas');
    const lCtx = this.lightCanvas.getContext('2d');
    if (!lCtx) throw new Error('Could not acquire lightmap context');
    this.lightCtx = lCtx;

    this.audio = audio;
    this.onHudUpdate = onHudUpdate;
    this.onModeChange = onModeChange;
    this.map = createCityMap();
    this.cityDecor = buildCityDecor(this.map, ROAD_CENTERS);

    this.graphicsQuality = this.loadGraphicsQuality();
    this.initRain();
    this.resetWorld();
    this.resize();
  }

  private loadGraphicsQuality(): GraphicsQuality {
    try {
      const val = window.localStorage.getItem(GFX_STORAGE_KEY);
      return val === 'low' ? 'low' : 'high';
    } catch {
      return 'high';
    }
  }

  public setGraphicsQuality(q: GraphicsQuality): void {
    this.graphicsQuality = q;
    try {
      window.localStorage.setItem(GFX_STORAGE_KEY, q);
    } catch {
      // ignore storage errors
    }
    this.resize();
    if (q === 'low' && this.particles.length > MAX_PARTICLES_LOW) {
      this.particles.splice(0, this.particles.length - MAX_PARTICLES_LOW);
    }
    this.showToast(`Graphics: ${q.toUpperCase()}`, q === 'low' ? '#38bdf8' : '#4ade80');
    this.emitHud();
  }

  public toggleRadio(): void {
    this.audio.unlock();
    const on = this.audio.toggleRadio();
    this.showToast(on ? 'FM 98.3 DESI BEATS' : 'Radio Off', on ? '#facc15' : '#cbd5e1');
    this.emitHud();
  }

  public grantDailyCash(amount: number): void {
    this.player.cash += amount;
    this.saveProgress();
    this.audio.playCheatSuccess();
    this.showToast(`DAILY BONUS! +₹${amount.toLocaleString('en-IN')}`, '#4ade80');
    this.emitHud();
  }

  public grantStoreCash(amount: number): void {
    this.player.cash += amount;
    this.saveProgress();
    this.audio.playCheatSuccess();
    this.showToast(`STORE PACK! +₹${amount.toLocaleString('en-IN')}`, '#4ade80');
    this.emitHud();
  }

  public setMinimapCanvas(canvas: HTMLCanvasElement | null): void {
    this.minimapCanvas = canvas;
    this.minimapCtx = canvas ? canvas.getContext('2d') : null;
    if (this.minimapCtx) {
      this.minimapTimer = 0;
      this.renderMinimap();
    }
  }

  public setVipState(vip: VipState): void {
    this.vipState = vip;
    this.enforceVipPerks();
    this.emitHud();
  }

  public setInput(next: Partial<InputState>): void {
    this.input = { ...this.input, ...next };
  }

  public setHandbrake(active: boolean): void {
    this.input.handbrake = active;
  }

  public setWeaponWheelOpen(open: boolean): void {
    if (open && this.mode !== 'PLAYING') return;
    if (this.weaponWheelOpen === open) return;
    this.weaponWheelOpen = open;
    this.audio.unlock();
    this.audio.playSlowMo(open);
    if (open) {
      this.input.fire = false;
    }
    this.emitHud();
  }

  public selectWeapon(w: WeaponType): void {
    if (!this.player.unlockedWeapons.includes(w)) return;
    this.player.weapon = w;
    this.weaponWheelOpen = false;
    this.showToast(`Equipped: ${WEAPON_LABELS[w]}`, '#facc15');
    this.audio.playDialBeep('5');
    this.emitHud();
  }

  public triggerSpecialAbility(): void {
    if (this.mode !== 'PLAYING') return;
    this.audio.unlock();
    if (this.specialActive) {
      this.specialActive = false;
      this.audio.playSlowMo(false);
      this.emitHud();
      return;
    }
    if (this.specialEnergy < 18) {
      this.showToast('Special Charging...', '#facc15');
      this.audio.playErrorBuzz();
      return;
    }
    this.specialActive = true;
    this.audio.playSlowMo(true);
    this.showToast('SLOW-MO ACTIVE!', '#fde047');
    this.emitHud();
  }

  public cycleOutfit(): void {
    const idx = PLAYER_OUTFITS.findIndex((o) => o.id === this.outfitId);
    const next = PLAYER_OUTFITS[(idx + 1) % PLAYER_OUTFITS.length];
    this.outfitId = next.id;
    this.saveProgress();
    this.audio.playDialBeep('8');
    this.spawnBurst(this.player.x, this.player.y, next.trim, 14, 115);
    this.showToast(`OUTFIT: ${next.name}`, next.trim);
    this.emitHud();
  }

  private getCurrentOutfit(): PlayerOutfitSpec {
    return PLAYER_OUTFITS.find((o) => o.id === this.outfitId) ?? PLAYER_OUTFITS[0];
  }

  public getMode(): GameMode {
    return this.mode;
  }

  public setMode(mode: GameMode): void {
    this.mode = mode;
    if (mode !== 'PLAYING') {
      this.weaponWheelOpen = false;
      this.specialActive = false;
    }
    if (mode === 'PAUSED' || mode === 'TITLE_MENU') {
      this.audio.updateLoops(0, false, 0, 9999, 0, true);
    }
    if (mode !== 'WASTED' && mode !== 'BUSTED') {
      this.wastedGrayAlpha = 0;
    }
    this.onModeChange(mode);
    this.emitHud();
  }

  public start(): void {
    if (this.rafId !== null) return;
    this.lastTime = performance.now();
    const loop = (now: number) => {
      const rawMs = now - this.lastTime;
      // Smooth 60 FPS frame pacing on 90/120Hz Android screens to avoid overheating & jitter
      if (rawMs < 15.2) {
        this.rafId = requestAnimationFrame(loop);
        return;
      }
      this.lastTime = now;
      const dt = Math.min(0.05, Math.max(0.001, rawMs / 1000));

      this.tick(dt);
      this.render();
      if (this.mode !== 'TITLE_MENU') {
        this.minimapTimer += dt;
        if (this.minimapTimer >= 0.083) {
          this.minimapTimer = 0;
          this.renderMinimap();
        }
      }

      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  public destroy(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.audio.updateLoops(0, false, 0, 9999, 0, true);
  }

  public resize(): void {
    const parent = this.canvas.parentElement;
    const w = parent ? parent.clientWidth : window.innerWidth;
    const h = parent ? parent.clientHeight : window.innerHeight;
    const maxDpr = this.graphicsQuality === 'low' ? 1.0 : 1.5;
    const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
    this.viewW = Math.max(320, w);
    this.viewH = Math.max(240, h);
    this.canvas.width = Math.floor(this.viewW * dpr);
    this.canvas.height = Math.floor(this.viewH * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Lower-res lightmap for smooth 60fps night glow (even lighter on LOW)
    const lmScale = this.graphicsQuality === 'low' ? 0.25 : 0.42;
    this.lightCanvas.width = Math.max(120, Math.floor(this.viewW * lmScale));
    this.lightCanvas.height = Math.max(90, Math.floor(this.viewH * lmScale));
  }

  private loadProgress(): SavedProgress {
    try {
      const raw = window.localStorage.getItem(SAVE_STORAGE_KEY);
      if (!raw) return { cash: 500, unlockedWeapons: ['pistol'], missionsCompleted: 0, capturedTurfs: [], cheat111LastCashAt: 0 };
      const parsed = JSON.parse(raw) as Partial<SavedProgress>;
      const validWeapons: WeaponType[] = Array.isArray(parsed.unlockedWeapons)
        ? (parsed.unlockedWeapons.filter(
            (w) => w === 'pistol' || w === 'shotgun' || w === 'hmg'
          ) as WeaponType[])
        : ['pistol'];
      if (!validWeapons.includes('pistol')) validWeapons.unshift('pistol');
      const validTurfs: GangId[] = Array.isArray(parsed.capturedTurfs)
        ? (parsed.capturedTurfs.filter((t) => t === 'bazaar_boys' || t === 'cargo_mafia') as GangId[])
        : [];
      const lastCashAt =
        typeof parsed.cheat111LastCashAt === 'number' && Number.isFinite(parsed.cheat111LastCashAt)
          ? Math.max(0, parsed.cheat111LastCashAt)
          : 0;
      const validOutfit: PlayerOutfitId =
        parsed.outfitId === 'black_don' || parsed.outfitId === 'desi_kurta' ? parsed.outfitId : 'red_jacket';
      return {
        cash: typeof parsed.cash === 'number' && Number.isFinite(parsed.cash) ? Math.max(0, Math.floor(parsed.cash)) : 500,
        unlockedWeapons: validWeapons,
        missionsCompleted:
          typeof parsed.missionsCompleted === 'number' && Number.isFinite(parsed.missionsCompleted)
            ? Math.max(0, Math.floor(parsed.missionsCompleted))
            : 0,
        capturedTurfs: validTurfs,
        cheat111LastCashAt: lastCashAt,
        outfitId: validOutfit,
      };
    } catch {
      return {
        cash: 500,
        unlockedWeapons: ['pistol'],
        missionsCompleted: 0,
        capturedTurfs: [],
        cheat111LastCashAt: 0,
        outfitId: 'red_jacket',
      };
    }
  }

  private saveProgress(): void {
    try {
      const payload: SavedProgress = {
        cash: Math.floor(this.player.cash),
        // Never persist VIP laser weapon permanently across reloads
        unlockedWeapons: this.player.unlockedWeapons.filter((w) => w !== 'laser'),
        missionsCompleted: this.missionsCompleted,
        capturedTurfs: [...this.capturedTurfs],
        cheat111LastCashAt: this.cheat111LastCashAt,
        outfitId: this.outfitId,
      };
      window.localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage failures in restricted WebViews
    }
  }

  public resetWorld(): void {
    const saved = this.loadProgress();
    this.map = createCityMap();
    this.missionsCompleted = saved.missionsCompleted;
    this.lastMissionKind = null;
    this.cheat111LastCashAt = saved.cheat111LastCashAt ?? 0;
    this.capturedTurfs = [...saved.capturedTurfs];
    this.comboLevel = 0;
    this.comboTimer = 0;
    this.driftCashAccum = 0;
    this.driftGraceTimer = 0;
    this.outfitId = saved.outfitId ?? 'red_jacket';
    this.specialEnergy = 100;
    this.specialActive = false;
    this.weaponWheelOpen = false;
    this.bustedTimer = 0;
    this.roadblocks = [];
    this.roadblockSpawnTimer = 0;
    this.crashSoundTimer = 0;
    this.wastedGrayAlpha = 0;
    this.player = {
      x: this.map.playerSpawn.x,
      y: this.map.playerSpawn.y,
      vx: 0,
      vy: 0,
      angle: 0,
      radius: 14,
      hp: 100,
      maxHp: 100,
      armor: 0,
      maxArmor: 100,
      cash: saved.cash,
      weapon: 'pistol',
      unlockedWeapons: [...saved.unlockedWeapons],
      vehicleId: null,
      godMode: false,
      superJump: false,
      walkCycle: 0,
      fireCooldown: 0,
      hitFlash: 0,
      punchAnim: 0,
      jumpZ: 0,
      jumpVz: 0,
      boostCooldown: 0,
      invulnTimer: 1.5,
    };
    this.activeMission = null;
    this.waypoint = null;

    this.vehicles = [];
    this.npcs = [];
    this.projectiles = [];
    this.particles = [];
    this.skidMarks = [];
    this.floatingTexts = [];
    this.cashPickups = [];
    this.wantedPoints = 0;
    this.wantedStars = 0;
    this.wantedCooldownTimer = 0;
    this.wantedCooling = false;
    this.policeSpawnTimer = 2;
    this.shakeX = 0;
    this.shakeY = 0;
    this.shakeVx = 0;
    this.shakeVy = 0;
    this.toastText = null;
    this.toastTimer = 0;
    this.lightningAlpha = 0;
    this.lightningTimer = 4.5 + Math.random() * 4;
    this.rainSplashes = [];

    // Parked starter Desi Bike & Auto near player spawn so fun starts immediately
    this.spawnVehicle('bike', this.player.x + 86, this.player.y + 42, 0, 'none');
    this.spawnVehicle('auto', this.player.x - 140, this.player.y + 38, 0, 'none');
    // Parked Police Jeeps at Police HQ
    this.spawnVehicle('police', this.map.policeSpawn.x, this.map.policeSpawn.y, Math.PI / 2, 'none');
    this.spawnVehicle('police', this.map.policeSpawn.x + 74, this.map.policeSpawn.y, Math.PI / 2, 'none');
    // Parked Desi Supercar at the Airport Apron!
    this.spawnVehicle('supercar', this.map.airport.supercarSpawn.x, this.map.airport.supercarSpawn.y, 0, 'none');
    // Parked flyable Desi Helicopter on the Airport Helipad!
    this.spawnVehicle('helicopter', this.map.airport.heliPad.x, this.map.airport.heliPad.y, -Math.PI / 2, 'none');
    // Parked Desi Highway Truck near the Highway Dhaba strip
    this.spawnVehicle('truck', 2510, 4520, 0, 'none');

    // Spawn expanded AI traffic cars driving smoothly along the 6x6 road grid
    this.spawnInitialTraffic(24);
    // Spawn roaming Desi pedestrians across the expanded city
    this.spawnInitialCivilians(42);
    // Initialize Rival Gang Territories & patrolling armed gang members
    this.initGangTurfs();

    this.camX = this.player.x;
    this.camY = this.player.y;
    this.camZoom = 1.0;
    this.emitHud();
  }

  public respawnAtHospital(): void {
    this.player.hp = this.player.maxHp;
    this.player.vehicleId = null;
    this.player.x = this.map.hospitalSpawn.x;
    this.player.y = this.map.hospitalSpawn.y;
    this.player.vx = 0;
    this.player.vy = 0;
    this.player.jumpZ = 0;
    this.player.jumpVz = 0;
    this.player.invulnTimer = 2.5;
    // Clear active police chase on hospital respawn
    this.wantedPoints = 0;
    this.wantedStars = 0;
    this.wantedCooling = false;
    this.bustedTimer = 0;
    this.roadblocks = [];
    this.wastedGrayAlpha = 0;
    this.specialActive = false;
    this.weaponWheelOpen = false;
    this.specialEnergy = Math.max(this.specialEnergy, 65);
    this.npcs = this.npcs.filter((n) => n.role !== 'cop');
    this.vehicles.forEach((v) => {
      if (v.driver === 'police') v.driver = 'none';
    });
    this.projectiles = [];
    const wasBusted = this.mode === 'BUSTED';
    this.spawnFloatingText(
      this.player.x,
      this.player.y - 30,
      wasBusted ? 'RELEASED ON BAIL' : 'RESPAWNED AT HOSPITAL',
      '#38bdf8',
      18
    );
    this.setMode('PLAYING');
  }

  public cycleWeapon(): void {
    if (this.player.unlockedWeapons.length <= 1) return;
    const idx = this.player.unlockedWeapons.indexOf(this.player.weapon);
    const next = this.player.unlockedWeapons[(idx + 1) % this.player.unlockedWeapons.length];
    this.player.weapon = next;
    this.showToast(`Equipped: ${WEAPON_LABELS[next]}`, '#facc15');
    this.audio.playDialBeep('5');
    this.emitHud();
  }

  public triggerEnterExitVehicle(): void {
    if (this.mode !== 'PLAYING') return;
    this.audio.unlock();

    if (this.player.vehicleId) {
      const v = this.vehicles.find((veh) => veh.id === this.player.vehicleId);
      if (v) {
        v.driver = 'none';
        if (v.type === 'helicopter') {
          // Land safely at nearest clear ground spot if hovering over a building
          const safe = this.findClearSpot(v.x, v.y, this.player.radius + 4);
          this.player.x = safe.x;
          this.player.y = safe.y;
          v.speed = 0;
          v.vx = 0;
          v.vy = 0;
        } else {
          const exitAngle = v.angle - Math.PI / 2;
          const exitDist = v.width / 2 + 22;
          const ex = v.x + Math.cos(exitAngle) * exitDist;
          const ey = v.y + Math.sin(exitAngle) * exitDist;
          const altEx = v.x - Math.cos(exitAngle) * exitDist;
          const altEy = v.y - Math.sin(exitAngle) * exitDist;
          if (!this.isCircleBlocked(ex, ey, this.player.radius)) {
            this.player.x = ex;
            this.player.y = ey;
          } else if (!this.isCircleBlocked(altEx, altEy, this.player.radius)) {
            this.player.x = altEx;
            this.player.y = altEy;
          } else {
            const safe = this.findClearSpot(v.x, v.y - v.length / 2 - 20, this.player.radius);
            this.player.x = safe.x;
            this.player.y = safe.y;
          }
        }
        this.player.angle = v.angle;
      }
      this.player.vehicleId = null;
      this.audio.playCarDoor();
      this.emitHud();
      return;
    }

    const nearest = this.findNearestEnterableVehicle(105);
    if (!nearest) return;

    // Hijacking a moving traffic or police vehicle adds wanted heat
    if (nearest.driver === 'police') {
      this.addWantedPoints(100);
    } else if (nearest.driver === 'traffic') {
      this.addWantedPoints(35);
    }

    nearest.driver = 'player';
    this.player.vehicleId = nearest.id;
    this.player.x = nearest.x;
    this.player.y = nearest.y;
    this.player.jumpZ = 0;
    this.player.jumpVz = 0;
    this.audio.playCarDoor();
    this.spawnFloatingText(
      nearest.x,
      nearest.y - 44,
      VEHICLE_SPECS[nearest.type].label.toUpperCase(),
      '#facc15',
      15
    );
    this.emitHud();
  }

  public triggerBoostJump(): void {
    if (this.mode !== 'PLAYING') return;
    this.audio.unlock();

    if (this.player.vehicleId) {
      const v = this.vehicles.find((veh) => veh.id === this.player.vehicleId);
      if (v && v.alive && v.jumpZ <= 1) {
        if (this.player.boostCooldown <= 0) {
          v.boostTimer = 0.85;
          v.speed = Math.min(v.maxSpeed * 1.45, Math.max(v.speed + 240, v.maxSpeed * 1.05));
          v.jumpVz = 220;
          this.player.boostCooldown = 1.6;
          this.audio.playJump();
          this.spawnBurst(v.x - Math.cos(v.angle) * (v.length / 2), v.y - Math.sin(v.angle) * (v.length / 2), '#fb923c', 10, 140);
          this.spawnFloatingText(v.x, v.y - 40, 'BOOST!', '#fb923c', 16);
        }
      }
      return;
    }

    if (this.player.jumpZ <= 1 && this.player.boostCooldown <= 0) {
      const mega = this.player.superJump || this.player.godMode;
      this.player.jumpVz = mega ? 430 : 250;
      const dashSpeed = mega ? 520 : 320;
      const len = Math.hypot(this.input.moveX, this.input.moveY);
      const ang = len > 0.1 ? Math.atan2(this.input.moveY, this.input.moveX) : this.player.angle;
      this.player.vx = Math.cos(ang) * dashSpeed;
      this.player.vy = Math.sin(ang) * dashSpeed;
      this.player.boostCooldown = mega ? 0.55 : 0.9;
      this.audio.playJump();
      this.spawnBurst(this.player.x, this.player.y, mega ? '#38bdf8' : '#fef08a', mega ? 14 : 6, 120);
      if (mega) {
        this.spawnFloatingText(this.player.x, this.player.y - 32, 'SUPER JUMP!', '#38bdf8', 16);
      }
    }
  }

  public triggerHorn(): void {
    if (this.mode !== 'PLAYING' || !this.player.vehicleId) return;
    const v = this.vehicles.find((veh) => veh.id === this.player.vehicleId && veh.alive);
    if (!v) return;
    this.audio.unlock();
    const kind = v.type === 'bike' ? 'bike' : v.type === 'truck' ? 'truck' : 'car';
    this.audio.playHorn(kind);
    this.spawnFloatingText(
      v.x,
      v.y - v.width * 0.65 - 18,
      v.type === 'truck' ? 'HORN OK!' : v.type === 'bike' ? 'PIP-PIP!' : 'HONK!',
      v.type === 'truck' ? '#facc15' : '#e2e8f0',
      15
    );
    // Nearby pedestrians step away when honked at
    for (const n of this.npcs) {
      if (n.alive && n.role === 'civilian' && Math.hypot(n.x - v.x, n.y - v.y) < 230) {
        n.panicTimer = Math.max(n.panicTimer, 2.2);
      }
    }
  }

  public executeCheatCode(code: string): { ok: boolean; message: string; needsVip?: boolean } {
    const clean = code.trim();

    if ((clean === '888' || clean === '555') && !this.isVipUnlocked()) {
      return { ok: false, message: 'VIP Cheat Locked', needsVip: true };
    }

    switch (clean) {
      case '100': {
        this.wantedPoints = Math.max(this.wantedPoints, 310);
        this.wantedStars = 3;
        this.wantedCooldownTimer = 0;
        for (let i = 0; i < 2; i++) {
          const ang = this.player.angle + (i === 0 ? -0.9 : 0.9);
          const sx = this.clamp(this.player.x + Math.cos(ang) * 260, 120, WORLD_SIZE - 120);
          const sy = this.clamp(this.player.y + Math.sin(ang) * 260, 120, WORLD_SIZE - 120);
          const safe = this.findClearSpot(sx, sy, 48);
          this.spawnVehicle('police', safe.x, safe.y, Math.atan2(this.player.y - safe.y, this.player.x - safe.x), 'police');
          this.spawnCop(safe.x + (i === 0 ? -36 : 36), safe.y + 36);
        }
        this.celebrateCheat('POLICE HEAT! 3★ WANTED', '#ef4444');
        return { ok: true, message: '2 Police Jeeps spawned! Wanted Level 3★' };
      }

      case '111': {
        this.player.hp = this.player.maxHp;
        if (this.player.vehicleId) {
          const pv = this.vehicles.find((veh) => veh.id === this.player.vehicleId && veh.alive);
          if (pv) pv.hp = pv.maxHp;
        }
        this.spawnBurst(this.player.x, this.player.y, '#4ade80', 18, 160);
        const now = Date.now();
        const elapsed = now - this.cheat111LastCashAt;
        if (elapsed >= CHEAT_111_CASH_COOLDOWN_MS) {
          this.player.cash += 2000;
          this.cheat111LastCashAt = now;
          this.saveProgress();
          this.celebrateCheat('HEALED + REPAIRED! +₹2,000', '#4ade80');
          return { ok: true, message: 'Full HP, vehicle repaired & ₹2,000 cash!' };
        }
        const remSec = Math.ceil((CHEAT_111_CASH_COOLDOWN_MS - elapsed) / 1000);
        const remMin = Math.floor(remSec / 60);
        const remS = remSec % 60;
        const waitText = remMin > 0 ? `${remMin}m ${remS}s` : `${remS}s`;
        this.celebrateCheat('HEALED + REPAIRED!', '#4ade80');
        return { ok: true, message: `Healed & repaired! ₹2,000 bonus ready in ${waitText}` };
      }

      case '123': {
        const failedEscape = this.activeMission?.kind === 'police_escape';
        this.wantedPoints = 0;
        this.wantedStars = 0;
        this.wantedCooldownTimer = 0;
        this.wantedCooling = false;
        this.npcs = this.npcs.filter((n) => n.role !== 'cop');
        this.vehicles.forEach((v) => {
          if (v.driver === 'police') v.driver = 'none';
        });
        this.spawnBurst(this.player.x, this.player.y, '#38bdf8', 18, 160);
        if (failedEscape) {
          this.failActiveMission('Police Escape Failed! (Cheat 123)');
          this.audio.playCheatSuccess();
          this.emitHud();
          return { ok: true, message: 'Wanted cleared! Police Escape mission failed.' };
        }
        this.celebrateCheat('WANTED LEVEL CLEARED!', '#38bdf8');
        return { ok: true, message: 'All police stars and heat cleared!' };
      }

      case '222': {
        const spot = this.findClearSpotNearPlayer(92);
        this.spawnVehicle('bike', spot.x, spot.y, this.player.angle, 'none');
        this.spawnBurst(spot.x, spot.y, '#facc15', 16, 160);
        this.celebrateCheat('DESI BIKE SPAWNED!', '#facc15');
        return { ok: true, message: 'Desi Bike spawned right next to you!' };
      }

      case '333': {
        const spot = this.findClearSpotNearPlayer(118);
        this.spawnVehicle('supercar', spot.x, spot.y, this.player.angle, 'none');
        this.spawnBurst(spot.x, spot.y, '#06b6d4', 22, 190);
        this.celebrateCheat('DESI SUPERCAR SPAWNED!', '#06b6d4');
        return { ok: true, message: 'Ultra-fast neon Desi Supercar spawned!' };
      }

      case '404': {
        if (!this.player.unlockedWeapons.includes('shotgun')) {
          this.player.unlockedWeapons.push('shotgun');
        }
        this.player.weapon = 'shotgun';
        this.saveProgress();
        this.spawnBurst(this.player.x, this.player.y, '#f59e0b', 18, 165);
        this.celebrateCheat('DESI SHOTGUN EQUIPPED!', '#f59e0b');
        return { ok: true, message: '5-pellet Desi Shotgun equipped!' };
      }

      case '444': {
        const spot = this.findClearSpotNearPlayer(112);
        this.spawnVehicle('suv', spot.x, spot.y, this.player.angle, 'none');
        this.spawnBurst(spot.x, spot.y, '#f8fafc', 18, 170);
        this.celebrateCheat('BLACK SUV SPAWNED!', '#f8fafc');
        return { ok: true, message: 'Black SUV (Thar/Scorpio style) spawned!' };
      }

      case '666': {
        const spot = this.findClearSpotNearPlayer(138);
        this.spawnVehicle('truck', spot.x, spot.y, this.player.angle, 'none');
        this.spawnBurst(spot.x, spot.y, '#f59e0b', 22, 185);
        this.celebrateCheat('DESI TRUCK SPAWNED!', '#f59e0b');
        return { ok: true, message: 'HORN OK PLEASE Highway Truck spawned!' };
      }

      case '700': {
        const spot = this.findClearSpotNearPlayer(135);
        this.spawnVehicle('helicopter', spot.x, spot.y, this.player.angle, 'none');
        this.spawnBurst(spot.x, spot.y, '#2dd4bf', 22, 190);
        this.celebrateCheat('DESI CHOPPER SPAWNED!', '#2dd4bf');
        return { ok: true, message: 'Flyable armed Desi Chopper spawned nearby!' };
      }

      case '777': {
        if (!this.player.unlockedWeapons.includes('hmg')) {
          this.player.unlockedWeapons.push('hmg');
        }
        this.player.weapon = 'hmg';
        this.saveProgress();
        this.spawnBurst(this.player.x, this.player.y, '#fb923c', 16, 150);
        this.celebrateCheat('HEAVY MG / ROCKET EQUIPPED!', '#fb923c');
        return { ok: true, message: 'Explosive Heavy MG equipped!' };
      }

      case '999': {
        this.player.godMode = !this.player.godMode;
        if (this.player.godMode) {
          this.player.hp = this.player.maxHp;
          this.celebrateCheat('GOD MODE ACTIVATED!', '#fbbf24');
          return { ok: true, message: 'God Mode ON: Infinite HP + Super Speed!' };
        }
        this.showToast('God Mode OFF', '#cbd5e1');
        this.audio.playDialBeep('0');
        return { ok: true, message: 'God Mode turned off.' };
      }

      case '000': {
        const order: WeatherMode[] = ['day', 'night', 'rain'];
        const nextIdx = (order.indexOf(this.weather) + 1) % order.length;
        this.weather = order[nextIdx];
        const names: Record<WeatherMode, string> = {
          day: 'SUNNY DAY',
          night: 'NIGHT MODE',
          rain: 'MONSOON RAIN',
        };
        this.celebrateCheat(`WEATHER: ${names[this.weather]}`, '#38bdf8');
        return { ok: true, message: `Weather switched to ${names[this.weather]}` };
      }

      case '888': {
        const spot = this.findClearSpotNearPlayer(128);
        this.spawnVehicle('tank', spot.x, spot.y, this.player.angle, 'none');
        this.spawnBurst(spot.x, spot.y, '#a3e635', 22, 200);
        this.celebrateCheat('VIP BATTLE TANK SPAWNED!', '#a3e635');
        return { ok: true, message: 'Battle Tank spawned! Shoot explosive shells!' };
      }

      case '555': {
        if (!this.player.unlockedWeapons.includes('laser')) {
          this.player.unlockedWeapons.push('laser');
        }
        this.player.weapon = 'laser';
        this.player.superJump = true;
        this.spawnBurst(this.player.x, this.player.y, '#38bdf8', 22, 180);
        this.celebrateCheat('VIP LASER + SUPER JUMP!', '#38bdf8');
        return { ok: true, message: 'Laser Gun + Super Speed Jump active!' };
      }

      default:
        this.audio.playErrorBuzz();
        return { ok: false, message: 'Invalid Cheat Code' };
    }
  }

  private isVipUnlocked(): boolean {
    return this.vipState.lifetime || this.vipState.tempExpiresAt > Date.now();
  }

  private enforceVipPerks(): void {
    if (!this.player || this.isVipUnlocked()) return;
    let changed = false;
    const laserIdx = this.player.unlockedWeapons.indexOf('laser');
    if (laserIdx !== -1) {
      this.player.unlockedWeapons.splice(laserIdx, 1);
      changed = true;
    }
    if (this.player.weapon === 'laser') {
      this.player.weapon = this.player.unlockedWeapons[0] ?? 'pistol';
      changed = true;
    }
    if (this.player.superJump) {
      this.player.superJump = false;
      changed = true;
    }
    if (changed) {
      this.showToast('VIP expired: Laser & Super Jump removed', '#f59e0b');
      this.emitHud();
    }
  }

  private celebrateCheat(text: string, color: string): void {
    this.audio.playCheatSuccess();
    this.showToast(text, color);
    this.spawnFloatingText(this.player.x, this.player.y - 46, 'CHEAT ACTIVATED!', color, 20);
    this.emitHud();
  }

  private showToast(text: string, color = '#facc15'): void {
    this.toastText = text;
    this.toastColor = color;
    this.toastTimer = 2.8;
  }

  // --- SIMULATION TICK ---
  private tick(rawDt: number): void {
    if (this.mode === 'PAUSED') {
      return;
    }

    if (this.toastTimer > 0) {
      this.toastTimer -= rawDt;
      if (this.toastTimer <= 0) this.toastText = null;
    }
    if (this.crashSoundTimer > 0) {
      this.crashSoundTimer -= rawDt;
    }

    // GTA 5 dynamic time scaling: Weapon Wheel (0.2x), Bullet Time (0.35x), Wasted/Busted (0.22x)
    let timeScale = 1.0;
    if (this.mode === 'WASTED' || this.mode === 'BUSTED') {
      timeScale = 0.22;
      this.wastedGrayAlpha = Math.min(0.88, this.wastedGrayAlpha + rawDt * 1.45);
    } else if (this.weaponWheelOpen) {
      timeScale = 0.2;
    } else if (this.specialActive && this.mode === 'PLAYING') {
      timeScale = 0.35;
      this.specialEnergy = Math.max(0, this.specialEnergy - (100 / SPECIAL_DURATION_SEC) * rawDt);
      if (this.specialEnergy <= 0) {
        this.specialActive = false;
        this.audio.playSlowMo(false);
        this.emitHud();
      }
    } else if (this.mode === 'PLAYING' && this.specialEnergy < 100) {
      // Passive recharge + faster refill while driving fast or drifting
      let recharge = 6.0;
      if (this.driftCashAccum > 0) recharge += 14.0;
      else if (this.player.vehicleId) recharge += 4.5;
      this.specialEnergy = Math.min(100, this.specialEnergy + recharge * rawDt);
    }

    const dt = rawDt * timeScale;
    this.timeElapsed += dt;

    // Spring-damped camera shake smoothing
    if (
      Math.abs(this.shakeX) > 0.02 ||
      Math.abs(this.shakeY) > 0.02 ||
      Math.abs(this.shakeVx) > 0.05 ||
      Math.abs(this.shakeVy) > 0.05
    ) {
      const stiffness = 360;
      const damping = 26;
      const ax = -stiffness * this.shakeX - damping * this.shakeVx;
      const ay = -stiffness * this.shakeY - damping * this.shakeVy;
      this.shakeVx += ax * rawDt;
      this.shakeVy += ay * rawDt;
      this.shakeX = this.clamp(this.shakeX + this.shakeVx * rawDt, -6, 6);
      this.shakeY = this.clamp(this.shakeY + this.shakeVy * rawDt, -6, 6);
    } else {
      this.shakeX = 0;
      this.shakeY = 0;
      this.shakeVx = 0;
      this.shakeVy = 0;
    }

    // In TITLE_MENU, run a gentle live city backdrop around Central Park & Downtown
    if (this.mode === 'TITLE_MENU') {
      this.updateTrafficVehicles(dt);
      this.updateNPCs(dt);
      this.updateRain(dt);
      this.camX = 2510 + Math.sin(this.timeElapsed * 0.14) * 320;
      this.camY = 2080 + Math.cos(this.timeElapsed * 0.11) * 180;
      this.camZoom += (0.9 - this.camZoom) * Math.min(1, rawDt * 3);
      return;
    }

    if (this.mode === 'PLAYING' && !this.weaponWheelOpen) {
      this.updatePlayer(dt);
    }

    this.updateVehicles(dt);
    this.updateRoadblocks(dt);
    this.updateNPCs(dt);
    this.updateProjectiles(dt);
    this.updateFuelBarrels(dt);
    this.updatePickups(dt);
    this.updateParticles(dt);
    this.updateSkidMarks(dt);
    this.updateFloatingTexts(dt);
    this.updateWantedSystem(dt);
    this.updateBustedCheck(rawDt);
    this.updateRain(dt);
    this.updateMissionsAndGps(dt);
    this.updateComboTimer(dt);
    this.enforceVipPerks();

    // Periodic auto-save every 8s during active play
    this.saveTimer += rawDt;
    if (this.saveTimer >= 8) {
      this.saveTimer = 0;
      this.saveProgress();
    }

    // Refresh HUD periodically while Special bar/Busted bar changes
    this.hudTimer += rawDt;
    if (this.hudTimer >= 0.1) {
      this.hudTimer = 0;
      this.emitHud();
    }

    // Smooth forward-biased camera follow with player lower/back & dynamic speed zoom-out
    const headingX = Math.cos(this.player.angle);
    const headingY = Math.sin(this.player.angle);
    // Keep player slightly lower/back on screen so more road ahead is visible
    const lowerBiasY = this.viewH < 520 ? 34 : 52;
    let targetX = this.player.x + headingX * 42;
    let targetY = this.player.y + headingY * 42 - lowerBiasY;
    let targetZoom = this.viewW < 760 ? 0.9 : 1.0;

    if (this.player.vehicleId) {
      const v = this.vehicles.find((veh) => veh.id === this.player.vehicleId);
      if (v) {
        const speedRatio = Math.min(1, Math.abs(v.speed) / Math.max(1, v.maxSpeed));
        const forwardLook = 68 + speedRatio * 96;
        targetX = v.x + Math.cos(v.angle) * forwardLook + v.vx * 0.24;
        targetY = v.y + Math.sin(v.angle) * forwardLook + v.vy * 0.24 - lowerBiasY;
        const baseDriveZoom =
          v.type === 'helicopter'
            ? 0.72
            : v.type === 'supercar'
              ? 0.81
              : v.type === 'truck' || v.type === 'tank'
                ? 0.83
                : v.type === 'bike'
                  ? 0.86
                  : 0.88;
        const clampedBase = this.viewW < 760 ? Math.min(0.78, baseDriveZoom) : baseDriveZoom;
        targetZoom = clampedBase - speedRatio * (v.type === 'helicopter' ? 0.16 : 0.2);
      }
    }
    const camLerp = 1 - Math.exp(-7.2 * dt);
    const zoomLerp = 1 - Math.exp(-3.4 * dt);
    this.camX += (targetX - this.camX) * camLerp;
    this.camY += (targetY - this.camY) * camLerp;
    this.camZoom += (targetZoom - this.camZoom) * zoomLerp;

    const halfVisW = (this.viewW * 0.5) / this.camZoom;
    const halfVisH = (this.viewH * 0.5) / this.camZoom;
    this.camX = this.clamp(this.camX, Math.min(WORLD_SIZE * 0.5, halfVisW * 0.72), Math.max(WORLD_SIZE * 0.5, WORLD_SIZE - halfVisW * 0.72));
    this.camY = this.clamp(this.camY, Math.min(WORLD_SIZE * 0.5, halfVisH * 0.72), Math.max(WORLD_SIZE * 0.5, WORLD_SIZE - halfVisH * 0.72));

    // Audio loops update (with soft helicopter rotor thump)
    let speedRatio = 0;
    let isHeli = false;
    if (this.player.vehicleId) {
      const v = this.vehicles.find((veh) => veh.id === this.player.vehicleId);
      if (v) {
        speedRatio = Math.abs(v.speed) / Math.max(1, v.maxSpeed);
        isHeli = v.type === 'helicopter';
      }
    }
    const nearestPoliceDist = this.getNearestPoliceDistance();
    this.audio.updateLoops(
      dt,
      Boolean(this.player.vehicleId) && this.mode === 'PLAYING',
      speedRatio,
      nearestPoliceDist,
      this.wantedStars,
      this.mode !== 'PLAYING',
      isHeli
    );

    this.hudTimer += dt;
    if (this.hudTimer >= 0.08) {
      this.hudTimer = 0;
      this.emitHud();
    }
  }

  // --- GPS WAYPOINT, FAST TRAVEL, MISSIONS & CASH SHOP ---
  public getMapSnapshot(): MapSnapshot {
    return {
      map: this.map,
      playerX: this.player.x,
      playerY: this.player.y,
      playerAngle: this.player.angle,
      waypoint: this.waypoint ? { ...this.waypoint } : null,
      policePositions: this.vehicles.filter((v) => v.alive && v.driver === 'police').map((v) => ({ x: v.x, y: v.y })),
      copsOnFoot: this.npcs.filter((n) => n.alive && n.role === 'cop').map((n) => ({ x: n.x, y: n.y })),
      missionTargets: [
        ...this.vehicles.filter((v) => v.alive && v.missionTarget).map((v) => ({ x: v.x, y: v.y })),
        ...this.npcs.filter((n) => n.alive && n.missionTarget).map((n) => ({ x: n.x, y: n.y })),
      ],
      turfs: this.turfs.map((t) => ({ ...t })),
    };
  }

  public setGpsWaypoint(x: number, y: number, label = 'Waypoint', isMission = false): void {
    this.waypoint = {
      x: this.clamp(x, 80, WORLD_SIZE - 80),
      y: this.clamp(y, 80, WORLD_SIZE - 80),
      label,
      isMission,
    };
    this.audio.playDialBeep('9');
    this.showToast(`GPS Set: ${label}`, isMission ? '#facc15' : '#22d3ee');
    this.emitHud();
  }

  public clearGpsWaypoint(): void {
    this.waypoint = null;
    this.emitHud();
  }

  public fastTravelTo(x: number, y: number, label = 'Destination'): void {
    const safe = this.findNearestRoadClearSpot(x, y);
    if (this.player.vehicleId) {
      const v = this.vehicles.find((veh) => veh.id === this.player.vehicleId && veh.alive);
      if (v) {
        v.x = safe.x;
        v.y = safe.y;
        v.speed = 0;
        v.vx = 0;
        v.vy = 0;
      }
    }
    this.player.x = safe.x;
    this.player.y = safe.y;
    this.player.vx = 0;
    this.player.vy = 0;
    this.camX = safe.x;
    this.camY = safe.y;
    if (this.waypoint && !this.waypoint.isMission) {
      this.waypoint = null;
    }
    this.audio.playCheatSuccess();
    this.spawnBurst(safe.x, safe.y, '#38bdf8', 18, 160);
    this.showToast(`Arrived: ${label}`, '#38bdf8');
    this.emitHud();
  }

  private findNearestRoadClearSpot(tx: number, ty: number): { x: number; y: number } {
    const cx = this.clamp(tx, 140, WORLD_SIZE - 140);
    const cy = this.clamp(ty, 140, WORLD_SIZE - 140);
    if (!this.isCircleBlocked(cx, cy, 42)) return { x: cx, y: cy };
    // Snap to closest road center avenue
    let bestRoadX = ROAD_CENTERS[0];
    let bestRoadY = ROAD_CENTERS[0];
    for (const rc of ROAD_CENTERS) {
      if (Math.abs(rc - cx) < Math.abs(bestRoadX - cx)) bestRoadX = rc;
      if (Math.abs(rc - cy) < Math.abs(bestRoadY - cy)) bestRoadY = rc;
    }
    const candA = { x: bestRoadX, y: cy };
    const candB = { x: cx, y: bestRoadY };
    const dA = Math.hypot(candA.x - cx, candA.y - cy);
    const dB = Math.hypot(candB.x - cx, candB.y - cy);
    const best = dA <= dB ? candA : candB;
    return this.findClearSpot(best.x, best.y, 44);
  }

  private clearMissionEntities(): void {
    for (const v of this.vehicles) {
      if (v.missionTarget) v.missionTarget = false;
    }
    for (const n of this.npcs) {
      if (n.missionTarget) n.missionTarget = false;
    }
  }

  public startNextMission(): void {
    this.clearMissionEntities();
    // Random Task Manager: avoid repeating the exact previous mission type
    const pool = this.missionOrder.filter((m) => m !== this.lastMissionKind);
    const kind = pool[Math.floor(Math.random() * pool.length)];
    this.lastMissionKind = kind;

    if (kind === 'courier_delivery') {
      const landmarks = [
        { x: this.map.airport.supercarSpawn.x, y: this.map.airport.supercarSpawn.y, label: 'Airport Apron' },
        { x: this.map.stadium.cx, y: this.map.stadium.cy, label: 'Cricket Stadium' },
        { x: this.map.policeSpawn.x, y: this.map.policeSpawn.y, label: 'Police HQ' },
        { x: this.map.petrolCenter.x, y: this.map.petrolCenter.y, label: 'Desi Petrol Pump' },
        { x: this.map.petrolCenter2.x, y: this.map.petrolCenter2.y, label: 'Highway Petrol' },
        { x: this.map.park.fountainX, y: this.map.park.fountainY + 120, label: 'Central Park' },
      ];
      const shuffled = [...landmarks].sort(() => Math.random() - 0.5);
      const count = 2 + (Math.random() < 0.45 ? 1 : 0); // 2 to 3 stops
      const stops = shuffled.slice(0, count);
      const first = stops[0];
      const reward = count === 3 ? 1650 : 1250;
      this.activeMission = {
        kind: 'courier_delivery',
        title: 'Courier Delivery',
        objective: `Deliver to ${first.label}`,
        reward,
        progress: 0,
        target: count,
        timeLeft: count === 3 ? 85 : 62,
        targetX: first.x,
        targetY: first.y,
        courierStops: stops,
      };
      this.setGpsWaypoint(first.x, first.y, first.label, true);
    } else if (kind === 'car_chase') {
      const roadIdx = 1 + Math.floor(Math.random() * Math.max(1, ROAD_CENTERS.length - 2));
      const axis: 'h' | 'v' = Math.random() < 0.5 ? 'h' : 'v';
      const dir = Math.random() < 0.5 ? 1 : -1;
      const rc = ROAD_CENTERS[roadIdx];
      const offset = 620 + Math.random() * 260;
      const sx = axis === 'h' ? this.clamp(this.player.x + dir * offset, 340, WORLD_SIZE - 340) : rc + (dir > 0 ? -40 : 40);
      const sy = axis === 'h' ? rc + (dir > 0 ? 40 : -40) : this.clamp(this.player.y + dir * offset, 340, WORLD_SIZE - 340);
      const angle = axis === 'h' ? (dir > 0 ? 0 : Math.PI) : dir > 0 ? Math.PI / 2 : -Math.PI / 2;
      const targetCar = this.spawnVehicle('supercar', sx, sy, angle, 'traffic');
      targetCar.aiLaneAxis = axis;
      targetCar.aiRoadIndex = roadIdx;
      targetCar.aiDir = dir;
      targetCar.color = '#dc2626';
      targetCar.maxSpeed = Math.round(VEHICLE_SPECS.supercar.maxSpeed * 0.78);
      targetCar.hp = 165;
      targetCar.maxHp = 165;
      targetCar.missionTarget = true;
      this.activeMission = {
        kind: 'car_chase',
        title: 'Car Chase',
        objective: 'Stop & wreck the red getaway car',
        reward: 1600,
        progress: 0,
        target: 1,
        timeLeft: 95,
        chaseVehicleId: targetCar.id,
      };
      this.setGpsWaypoint(targetCar.x, targetCar.y, 'Getaway Car', true);
      this.showToast('Mission: Wreck the Getaway Car!', '#ef4444');
    } else if (kind === 'target_elimination') {
      const count = 2 + (Math.random() < 0.45 ? 1 : 0); // 2 to 3 armed targets
      const ids: string[] = [];
      for (let i = 0; i < count; i++) {
        const ang = (Math.PI * 2 * i) / count + Math.random() * 0.7;
        const dist = 360 + Math.random() * 240;
        const spot = this.findNearestRoadClearSpot(this.player.x + Math.cos(ang) * dist, this.player.y + Math.sin(ang) * dist);
        const targetNpc: NPC = {
          id: nextId('target'),
          x: spot.x,
          y: spot.y,
          vx: 0,
          vy: 0,
          angle: Math.random() * Math.PI * 2,
          radius: 13,
          role: 'gang',
          gangId: i % 2 === 0 ? 'bazaar_boys' : 'cargo_mafia',
          homeX: spot.x,
          homeY: spot.y,
          hostile: true,
          hp: 95,
          maxHp: 95,
          shirtColor: '#991b1b',
          skinColor: '#c68b59',
          walkCycle: 0,
          fireCooldown: 1.4,
          panicTimer: 0,
          wanderTimer: 1.2,
          hitFlash: 0,
          alive: true,
          missionTarget: true,
        };
        this.npcs.push(targetNpc);
        ids.push(targetNpc.id);
      }
      const first = this.npcs.find((n) => n.id === ids[0]);
      this.activeMission = {
        kind: 'target_elimination',
        title: 'Target Elimination',
        objective: `Eliminate ${count} marked targets`,
        reward: count * 550,
        progress: 0,
        target: count,
        timeLeft: 90,
        targetNpcIds: ids,
      };
      if (first) this.setGpsWaypoint(first.x, first.y, 'Target', true);
      this.showToast(`Mission: Eliminate ${count} Targets!`, '#ef4444');
    } else if (kind === 'petrol_chaos') {
      const count = 3 + Math.floor(Math.random() * 3); // 3 to 5 fuel tanks
      const reward = count * 300;
      this.activeMission = {
        kind: 'petrol_chaos',
        title: 'Petrol Pump Chaos',
        objective: `Blow up ${count} fuel tanks`,
        reward,
        progress: 0,
        target: count,
        timeLeft: null,
      };
      this.setGpsWaypoint(this.map.petrolCenter.x, this.map.petrolCenter.y, 'Fuel Tanks', true);
    } else if (kind === 'stunt_mania') {
      const count = 2 + Math.floor(Math.random() * 3); // 2 to 4 stunt ramps
      const reward = count * 320;
      this.activeMission = {
        kind: 'stunt_mania',
        title: 'Stunt Mania',
        objective: `Hit ${count} Stunt Ramps`,
        reward,
        progress: 0,
        target: count,
        timeLeft: null,
      };
      this.showToast(`Mission: Hit ${count} Stunt Ramps!`, '#facc15');
    } else {
      const reqStars = Math.random() < 0.4 ? 3 : 2;
      const reward = reqStars === 3 ? 1850 : 1300;
      this.activeMission = {
        kind: 'police_escape',
        title: 'Police Escape',
        objective: `Hit ${reqStars}★ Wanted & escape`,
        reward,
        progress: 0,
        target: 1,
        timeLeft: null,
        reachedPeakWanted: this.wantedStars >= reqStars,
        requiredWanted: reqStars,
      };
      if (this.wantedStars < reqStars) {
        this.addWantedPoints(reqStars === 3 ? 305 : 205);
      }
      this.showToast(`Mission: Escape ${reqStars}★ Cops!`, '#ef4444');
    }

    this.audio.playDialBeep('7');
    this.emitHud();
  }

  public setStoryCompleteCallback(
    cb: ((missionId: number, title: string, reward: number) => void) | null
  ): void {
    this.onStoryMissionComplete = cb;
  }

  public setStoryFailCallback(
    cb: ((missionId: number, title: string, reason: string) => void) | null
  ): void {
    this.onStoryMissionFail = cb;
  }

  public startStoryMission(spec: {
    id: number;
    title: string;
    kind: MissionKind;
    targetCount: number;
    timeLimitSec: number | null;
    requiredStars?: number;
    reward: number;
  }): void {
    this.clearMissionEntities();
    this.lastMissionKind = spec.kind;

    if (spec.kind === 'courier_delivery') {
      const landmarks = [
        { x: this.map.airport.supercarSpawn.x, y: this.map.airport.supercarSpawn.y, label: 'Airport Apron' },
        { x: this.map.stadium.cx, y: this.map.stadium.cy, label: 'Cricket Stadium' },
        { x: this.map.policeSpawn.x, y: this.map.policeSpawn.y, label: 'Police HQ' },
        { x: this.map.petrolCenter.x, y: this.map.petrolCenter.y, label: 'Desi Petrol Pump' },
        { x: this.map.petrolCenter2.x, y: this.map.petrolCenter2.y, label: 'Highway Petrol' },
        { x: this.map.park.fountainX, y: this.map.park.fountainY + 120, label: 'Central Park' },
      ];
      const shuffled = [...landmarks].sort(() => Math.random() - 0.5);
      const count = Math.max(1, Math.min(shuffled.length, spec.targetCount));
      const stops = shuffled.slice(0, count).map((lm) => {
        const safe = this.findNearestRoadClearSpot(lm.x, lm.y);
        return { x: safe.x, y: safe.y, label: lm.label };
      });
      const first = stops[0];
      this.activeMission = {
        kind: 'courier_delivery',
        title: spec.title,
        objective: `Deliver to ${first.label}`,
        reward: spec.reward,
        progress: 0,
        target: count,
        timeLeft: spec.timeLimitSec,
        targetX: first.x,
        targetY: first.y,
        courierStops: stops,
        storyMissionId: spec.id,
      };
      this.setGpsWaypoint(first.x, first.y, first.label, true);
    } else if (spec.kind === 'car_chase') {
      const roadIdx = 1 + Math.floor(Math.random() * Math.max(1, ROAD_CENTERS.length - 2));
      const axis: 'h' | 'v' = Math.random() < 0.5 ? 'h' : 'v';
      const dir = Math.random() < 0.5 ? 1 : -1;
      const rc = ROAD_CENTERS[roadIdx];
      const offset = 620 + Math.random() * 240;
      const rawSx = axis === 'h' ? this.clamp(this.player.x + dir * offset, 340, WORLD_SIZE - 340) : rc + (dir > 0 ? -40 : 40);
      const rawSy = axis === 'h' ? rc + (dir > 0 ? 40 : -40) : this.clamp(this.player.y + dir * offset, 340, WORLD_SIZE - 340);
      const safeSpot = this.findNearestRoadClearSpot(rawSx, rawSy);
      const angle = axis === 'h' ? (dir > 0 ? 0 : Math.PI) : dir > 0 ? Math.PI / 2 : -Math.PI / 2;
      const targetCar = this.spawnVehicle('supercar', safeSpot.x, safeSpot.y, angle, 'traffic');
      targetCar.aiLaneAxis = axis;
      targetCar.aiRoadIndex = roadIdx;
      targetCar.aiDir = dir;
      targetCar.color = spec.id === 15 ? '#111827' : '#dc2626';
      targetCar.maxSpeed = Math.round(VEHICLE_SPECS.supercar.maxSpeed * (spec.id === 15 ? 0.86 : 0.78));
      const carHp = spec.id === 15 ? 240 : 165;
      targetCar.hp = carHp;
      targetCar.maxHp = carHp;
      targetCar.missionTarget = true;
      this.activeMission = {
        kind: 'car_chase',
        title: spec.title,
        objective: spec.id === 15 ? 'Stop & wreck Saluja’s armored car' : 'Stop & wreck the getaway car',
        reward: spec.reward,
        progress: 0,
        target: 1,
        timeLeft: spec.timeLimitSec,
        chaseVehicleId: targetCar.id,
        storyMissionId: spec.id,
      };
      this.setGpsWaypoint(targetCar.x, targetCar.y, 'Getaway Car', true);
    } else if (spec.kind === 'target_elimination') {
      const count = Math.max(1, spec.targetCount);
      const ids: string[] = [];
      for (let i = 0; i < count; i++) {
        const ang = (Math.PI * 2 * i) / count + Math.random() * 0.5;
        const dist = 360 + Math.random() * 220;
        const spot = this.findNearestRoadClearSpot(this.player.x + Math.cos(ang) * dist, this.player.y + Math.sin(ang) * dist);
        const targetNpc: NPC = {
          id: nextId('target'),
          x: spot.x,
          y: spot.y,
          vx: 0,
          vy: 0,
          angle: Math.random() * Math.PI * 2,
          radius: 13,
          role: 'gang',
          gangId: i % 2 === 0 ? 'bazaar_boys' : 'cargo_mafia',
          homeX: spot.x,
          homeY: spot.y,
          hostile: true,
          hp: 95,
          maxHp: 95,
          shirtColor: '#991b1b',
          skinColor: '#c68b59',
          walkCycle: 0,
          fireCooldown: 1.4,
          panicTimer: 0,
          wanderTimer: 1.2,
          hitFlash: 0,
          alive: true,
          missionTarget: true,
        };
        this.npcs.push(targetNpc);
        ids.push(targetNpc.id);
      }
      const first = this.npcs.find((n) => n.id === ids[0]);
      this.activeMission = {
        kind: 'target_elimination',
        title: spec.title,
        objective: `Eliminate ${count} marked targets`,
        reward: spec.reward,
        progress: 0,
        target: count,
        timeLeft: spec.timeLimitSec,
        targetNpcIds: ids,
        storyMissionId: spec.id,
      };
      if (first) this.setGpsWaypoint(first.x, first.y, 'Target', true);
    } else if (spec.kind === 'petrol_chaos') {
      const count = Math.max(1, spec.targetCount);
      const aliveCount = this.map.barrels.filter((b) => b.alive).length;
      if (aliveCount < count) {
        for (const b of this.map.barrels) {
          if (!b.alive) {
            b.alive = true;
            b.hp = b.maxHp;
            b.fuseTimer = 0;
            b.respawnTimer = 0;
          }
        }
      }
      this.activeMission = {
        kind: 'petrol_chaos',
        title: spec.title,
        objective: `Blow up ${count} fuel tanks`,
        reward: spec.reward,
        progress: 0,
        target: count,
        timeLeft: spec.timeLimitSec,
        storyMissionId: spec.id,
      };
      this.setGpsWaypoint(this.map.petrolCenter.x, this.map.petrolCenter.y, 'Fuel Tanks', true);
    } else if (spec.kind === 'stunt_mania') {
      const count = Math.max(1, spec.targetCount);
      this.activeMission = {
        kind: 'stunt_mania',
        title: spec.title,
        objective: `Hit ${count} Stunt Ramps`,
        reward: spec.reward,
        progress: 0,
        target: count,
        timeLeft: spec.timeLimitSec,
        storyMissionId: spec.id,
      };
    } else {
      const reqStars = spec.requiredStars ?? 2;
      this.activeMission = {
        kind: 'police_escape',
        title: spec.title,
        objective: `Hit ${reqStars}★ Wanted & escape`,
        reward: spec.reward,
        progress: 0,
        target: 1,
        timeLeft: spec.timeLimitSec,
        reachedPeakWanted: this.wantedStars >= reqStars,
        requiredWanted: reqStars,
        storyMissionId: spec.id,
      };
      if (this.wantedStars < reqStars) {
        this.addWantedPoints(reqStars === 3 ? 305 : 205);
      }
    }

    this.audio.playDialBeep('7');
    this.showToast(`कहानी मिशन: ${spec.title}`, '#facc15');
    this.emitHud();
  }

  private completeMission(): void {
    if (!this.activeMission) return;
    const reward = this.activeMission.reward;
    const title = this.activeMission.title;
    const storyMissionId = this.activeMission.storyMissionId;
    this.clearMissionEntities();
    this.player.cash += reward;
    this.missionsCompleted += 1;
    if (this.waypoint?.isMission) this.waypoint = null;
    this.activeMission = null;
    this.saveProgress();
    this.audio.playCheatSuccess();
    this.showToast(`${title} DONE! +₹${reward.toLocaleString('en-IN')}`, '#4ade80');
    this.spawnFloatingText(this.player.x, this.player.y - 52, `MISSION +₹${reward}`, '#4ade80', 22);
    this.emitHud();
    if (typeof storyMissionId === 'number') {
      this.onStoryMissionComplete?.(storyMissionId, title, reward);
    }
  }

  private failActiveMission(reason?: string): void {
    if (!this.activeMission) return;
    const title = this.activeMission.title;
    const storyMissionId = this.activeMission.storyMissionId;
    const finalReason = reason ?? `${title} Failed!`;
    this.clearMissionEntities();
    if (this.waypoint?.isMission) this.waypoint = null;
    this.activeMission = null;
    this.showToast(finalReason, '#f87171');
    this.emitHud();
    if (typeof storyMissionId === 'number') {
      this.onStoryMissionFail?.(storyMissionId, title, finalReason);
    }
  }

  private updateMissionsAndGps(dt: number): void {
    // Auto-clear manual GPS on arrival
    if (this.waypoint && !this.waypoint.isMission) {
      if (Math.hypot(this.player.x - this.waypoint.x, this.player.y - this.waypoint.y) < 95) {
        this.showToast(`Reached ${this.waypoint.label}!`, '#22d3ee');
        this.waypoint = null;
      }
    }

    const m = this.activeMission;
    if (!m || this.mode !== 'PLAYING') return;

    if (m.timeLeft !== null) {
      m.timeLeft -= dt;
      if (m.timeLeft <= 0) {
        this.failActiveMission(`${m.title} Failed!`);
        return;
      }
    }

    if ((m.kind === 'cash_run' || m.kind === 'courier_delivery') && m.targetX !== undefined && m.targetY !== undefined) {
      if (Math.hypot(this.player.x - m.targetX, this.player.y - m.targetY) < 125) {
        if (m.kind === 'courier_delivery' && m.courierStops) {
          m.progress += 1;
          if (m.progress >= m.target) {
            this.completeMission();
          } else {
            const nextStop = m.courierStops[m.progress];
            m.targetX = nextStop.x;
            m.targetY = nextStop.y;
            m.objective = `Deliver to ${nextStop.label}`;
            this.setGpsWaypoint(nextStop.x, nextStop.y, nextStop.label, true);
            this.audio.playCash();
            this.spawnFloatingText(this.player.x, this.player.y - 38, `STOP ${m.progress}/${m.target} ✓`, '#38bdf8', 18);
          }
        } else {
          this.completeMission();
        }
      }
    } else if (m.kind === 'car_chase' && m.chaseVehicleId) {
      const targetVeh = this.vehicles.find((v) => v.id === m.chaseVehicleId && v.alive);
      if (!targetVeh) {
        this.completeMission();
      } else if (this.waypoint) {
        this.waypoint.x = targetVeh.x;
        this.waypoint.y = targetVeh.y;
      }
    } else if (m.kind === 'target_elimination' && m.targetNpcIds) {
      const aliveTargets = this.npcs.filter((n) => n.alive && m.targetNpcIds?.includes(n.id));
      m.progress = m.target - aliveTargets.length;
      if (aliveTargets.length === 0) {
        this.completeMission();
      } else if (this.waypoint) {
        // Track closest remaining target
        let closest = aliveTargets[0];
        let bestD = Math.hypot(closest.x - this.player.x, closest.y - this.player.y);
        for (const t of aliveTargets) {
          const d = Math.hypot(t.x - this.player.x, t.y - this.player.y);
          if (d < bestD) {
            bestD = d;
            closest = t;
          }
        }
        this.waypoint.x = closest.x;
        this.waypoint.y = closest.y;
      }
    } else if (m.kind === 'police_escape') {
      const req = m.requiredWanted ?? 2;
      if (this.wantedStars >= req) {
        m.reachedPeakWanted = true;
        m.objective = 'Lose all Wanted stars!';
      }
      if (m.reachedPeakWanted && this.wantedStars === 0) {
        this.completeMission();
      }
    }
  }

  // Cash Shop actions (rebalanced higher prices)
  public buyArmor(): { ok: boolean; message: string } {
    if (this.player.armor >= this.player.maxArmor) {
      return { ok: false, message: 'Armor is already full!' };
    }
    if (this.player.cash < 1500) {
      this.audio.playErrorBuzz();
      return { ok: false, message: 'Need ₹1,500 cash!' };
    }
    this.player.cash -= 1500;
    this.player.armor = this.player.maxArmor;
    this.saveProgress();
    this.audio.playCheatSuccess();
    this.showToast('Full Armor Vest Equipped!', '#38bdf8');
    this.emitHud();
    return { ok: true, message: 'Full +100 Shield Armor equipped!' };
  }

  public buyRepairAndNitro(): { ok: boolean; message: string } {
    const pv = this.player.vehicleId ? this.vehicles.find((v) => v.id === this.player.vehicleId && v.alive) : null;
    if (!pv) return { ok: false, message: 'Enter a vehicle first!' };
    if (this.player.cash < 900) {
      this.audio.playErrorBuzz();
      return { ok: false, message: 'Need ₹900 cash!' };
    }
    this.player.cash -= 900;
    pv.hp = pv.maxHp;
    pv.boostTimer = 2.4;
    pv.maxSpeed = Math.round(VEHICLE_SPECS[pv.type].maxSpeed * 1.15);
    this.saveProgress();
    this.audio.playCheatSuccess();
    this.showToast('Repaired & Nitro Tuned!', '#facc15');
    this.emitHud();
    return { ok: true, message: 'Vehicle repaired & Nitro tuned!' };
  }

  public buyHeavyMg(): { ok: boolean; message: string } {
    if (this.player.unlockedWeapons.includes('hmg')) {
      return { ok: false, message: 'Heavy MG already unlocked!' };
    }
    if (this.player.cash < 6500) {
      this.audio.playErrorBuzz();
      return { ok: false, message: 'Need ₹6,500 cash!' };
    }
    this.player.cash -= 6500;
    this.player.unlockedWeapons.push('hmg');
    this.player.weapon = 'hmg';
    this.saveProgress();
    this.audio.playCheatSuccess();
    this.showToast('Heavy MG Unlocked Forever!', '#fb923c');
    this.emitHud();
    return { ok: true, message: 'Heavy MG unlocked & auto-saved!' };
  }

  public buySupercarDelivery(): { ok: boolean; message: string } {
    if (this.player.cash < 4500) {
      this.audio.playErrorBuzz();
      return { ok: false, message: 'Need ₹4,500 cash!' };
    }
    this.player.cash -= 4500;
    const spot = this.findClearSpotNearPlayer(118);
    this.spawnVehicle('supercar', spot.x, spot.y, this.player.angle, 'none');
    this.spawnBurst(spot.x, spot.y, '#06b6d4', 20, 185);
    this.saveProgress();
    this.audio.playCheatSuccess();
    this.showToast('Supercar Delivered!', '#06b6d4');
    this.emitHud();
    return { ok: true, message: 'Neon Desi Supercar delivered nearby!' };
  }

  public buyShotgun(): { ok: boolean; message: string } {
    if (this.player.unlockedWeapons.includes('shotgun')) {
      return { ok: false, message: 'Desi Shotgun already unlocked!' };
    }
    if (this.player.cash < 3200) {
      this.audio.playErrorBuzz();
      return { ok: false, message: 'Need ₹3,200 cash!' };
    }
    this.player.cash -= 3200;
    this.player.unlockedWeapons.push('shotgun');
    this.player.weapon = 'shotgun';
    this.saveProgress();
    this.audio.playCheatSuccess();
    this.showToast('Desi Shotgun Unlocked!', '#f59e0b');
    this.emitHud();
    return { ok: true, message: '5-pellet Desi Shotgun unlocked & saved!' };
  }

  public paintCurrentVehicle(color: string, label: string): { ok: boolean; message: string } {
    const pv = this.player.vehicleId ? this.vehicles.find((v) => v.id === this.player.vehicleId && v.alive) : null;
    if (!pv) return { ok: false, message: 'Enter a vehicle first!' };
    if (this.player.cash < 750) {
      this.audio.playErrorBuzz();
      return { ok: false, message: 'Need ₹750 cash!' };
    }
    this.player.cash -= 750;
    pv.color = color;
    this.saveProgress();
    this.audio.playCheatSuccess();
    this.spawnBurst(pv.x, pv.y, color, 16, 140);
    this.showToast(`Painted: ${label}`, color === '#111827' ? '#cbd5e1' : color);
    this.emitHud();
    return { ok: true, message: `Vehicle repainted ${label}!` };
  }

  public toggleVehicleNeon(color: string): { ok: boolean; message: string } {
    const pv = this.player.vehicleId ? this.vehicles.find((v) => v.id === this.player.vehicleId && v.alive) : null;
    if (!pv) return { ok: false, message: 'Enter a vehicle first!' };
    if (!pv.neonEnabled) {
      if (this.player.cash < 800) {
        this.audio.playErrorBuzz();
        return { ok: false, message: 'Need ₹800 cash!' };
      }
      this.player.cash -= 800;
      pv.neonEnabled = true;
      pv.neonColor = color;
      this.saveProgress();
      this.audio.playCheatSuccess();
      this.spawnBurst(pv.x, pv.y, color, 18, 150);
      this.showToast('Neon Underglow ON!', color);
      this.emitHud();
      return { ok: true, message: 'Neon Underglow installed & switched ON!' };
    }
    pv.neonEnabled = false;
    this.audio.playDialBeep('0');
    this.emitHud();
    return { ok: true, message: 'Neon Underglow switched OFF.' };
  }

  private updatePlayer(dt: number): void {
    const p = this.player;
    if (p.fireCooldown > 0) p.fireCooldown -= dt;
    if (p.hitFlash > 0) p.hitFlash -= dt;
    if (p.punchAnim > 0) p.punchAnim -= dt;
    if (p.boostCooldown > 0) p.boostCooldown -= dt;
    if (p.invulnTimer > 0) p.invulnTimer -= dt;
    if (p.godMode) p.hp = p.maxHp;

    // If inside vehicle, position syncs from vehicle
    if (p.vehicleId) {
      const v = this.vehicles.find((veh) => veh.id === p.vehicleId && veh.alive);
      if (!v) {
        p.vehicleId = null;
      } else {
        p.x = v.x;
        p.y = v.y;
        p.angle = v.angle;
        if (this.input.boost && p.boostCooldown <= 0) {
          this.triggerBoostJump();
        }
        if (this.input.fire) {
          this.fireFromVehicle(v);
        }
        return;
      }
    }

    // Jump physics on foot
    if (p.jumpZ > 0 || p.jumpVz > 0) {
      p.jumpZ += p.jumpVz * dt;
      p.jumpVz -= (p.superJump ? 860 : 980) * dt;
      if (p.jumpZ <= 0) {
        p.jumpZ = 0;
        p.jumpVz = 0;
        if (p.superJump) {
          this.spawnBurst(p.x, p.y, '#38bdf8', 10, 90);
        }
      }
    }

    // On-foot movement
    const mx = this.input.moveX;
    const my = this.input.moveY;
    const mag = Math.min(1, Math.hypot(mx, my));
    const speedMult = p.godMode ? 1.85 : p.superJump ? 1.45 : 1.0;
    const maxSpeed = 245 * speedMult;

    if (mag > 0.08) {
      const nx = mx / Math.hypot(mx, my);
      const ny = my / Math.hypot(mx, my);
      const targetVx = nx * maxSpeed * mag;
      const targetVy = ny * maxSpeed * mag;
      const blend = 1 - Math.exp(-14 * dt);
      p.vx += (targetVx - p.vx) * blend;
      p.vy += (targetVy - p.vy) * blend;
      p.angle = Math.atan2(ny, nx);
      p.walkCycle += dt * (9.5 + mag * 5) * (p.godMode ? 1.4 : 1);
    } else {
      const friction = Math.exp(-12 * dt);
      p.vx *= friction;
      p.vy *= friction;
    }

    const movedX = this.clamp(p.x + p.vx * dt, 32, WORLD_SIZE - 32);
    const movedY = this.clamp(p.y + p.vy * dt, 32, WORLD_SIZE - 32);
    const resolved = this.resolveWorldCollision(movedX, movedY, p.radius);
    p.x = resolved.x;
    p.y = resolved.y;
    if (resolved.hit) {
      // Remove only the normal component so the player slides smoothly along walls
      const vn = p.vx * resolved.nx + p.vy * resolved.ny;
      if (vn < 0) {
        p.vx -= vn * resolved.nx;
        p.vy -= vn * resolved.ny;
      }
    }

    // God mode sparkle trail
    if (p.godMode && Math.random() < 0.35) {
      this.pushParticle({
        x: p.x + (Math.random() - 0.5) * 24,
        y: p.y + (Math.random() - 0.5) * 24,
        vx: (Math.random() - 0.5) * 30,
        vy: (Math.random() - 0.5) * 30 - 15,
        size: 3 + Math.random() * 3,
        grow: -2,
        alpha: 0.9,
        life: 0.35,
        maxLife: 0.35,
        color: '#fde047',
        kind: 'spark',
      });
    }

    if (this.input.boost && p.boostCooldown <= 0 && p.jumpZ <= 1) {
      this.triggerBoostJump();
    }

    if (this.input.fire) {
      this.firePlayerWeapon();
    }
  }

  private getAimAngle(originX: number, originY: number, fallbackAngle: number, maxRange: number): number {
    let bestAngle = fallbackAngle;
    let bestDist = maxRange;

    // Prioritize cops and hostile gang members first, then explosive barrels
    for (const n of this.npcs) {
      if (!n.alive || (n.role !== 'cop' && n.role !== 'gang')) continue;
      const d = Math.hypot(n.x - originX, n.y - originY);
      if (d < bestDist) {
        bestDist = d;
        bestAngle = Math.atan2(n.y - originY, n.x - originX);
      }
    }
    if (bestDist < maxRange) return bestAngle;

    for (const b of this.map.barrels) {
      if (!b.alive) continue;
      const d = Math.hypot(b.x - originX, b.y - originY);
      if (d < bestDist * 0.85) {
        bestDist = d;
        bestAngle = Math.atan2(b.y - originY, b.x - originX);
      }
    }
    return bestAngle;
  }

  private firePlayerWeapon(): void {
    const p = this.player;
    if (p.fireCooldown > 0) return;
    this.audio.unlock();

    // Melee punch check when very close to an NPC using default pistol
    if (p.weapon === 'pistol') {
      const closeNpc = this.npcs.find((n) => n.alive && Math.hypot(n.x - p.x, n.y - p.y) < 42);
      if (closeNpc) {
        p.punchAnim = 0.22;
        p.fireCooldown = 0.28;
        p.angle = Math.atan2(closeNpc.y - p.y, closeNpc.x - p.x);
        this.damageNPC(closeNpc, 42, true);
        this.spawnBurst(closeNpc.x, closeNpc.y, '#fef08a', 6, 90);
        this.audio.playCarDoor();
        return;
      }
    }

    const aimAngle = this.getAimAngle(p.x, p.y, p.angle, 430);
    p.angle = aimAngle;
    const muzzleX = p.x + Math.cos(aimAngle) * 20;
    const muzzleY = p.y + Math.sin(aimAngle) * 20;

    if (p.weapon === 'pistol') {
      p.fireCooldown = 0.21;
      this.projectiles.push({
        id: nextId('proj'),
        x: muzzleX,
        y: muzzleY,
        vx: Math.cos(aimAngle) * 760,
        vy: Math.sin(aimAngle) * 760,
        angle: aimAngle,
        kind: 'bullet',
        owner: 'player',
        damage: 34,
        life: 0.9,
        maxLife: 0.9,
        explosiveRadius: 0,
        color: '#fef08a',
      });
      this.spawnMuzzleFlash(muzzleX, muzzleY, '#fde047', 12);
      this.audio.playGunshot('pistol');
      this.addShake(0.03, 0.7);
    } else if (p.weapon === 'shotgun') {
      p.fireCooldown = 0.56;
      const spreads = [-0.22, -0.11, 0, 0.11, 0.22];
      for (const offset of spreads) {
        const a = aimAngle + offset + (Math.random() - 0.5) * 0.04;
        this.projectiles.push({
          id: nextId('proj'),
          x: muzzleX,
          y: muzzleY,
          vx: Math.cos(a) * 820,
          vy: Math.sin(a) * 820,
          angle: a,
          kind: 'bullet',
          owner: 'player',
          damage: 28,
          life: 0.36,
          maxLife: 0.36,
          explosiveRadius: 0,
          color: '#fbbf24',
        });
      }
      this.spawnMuzzleFlash(muzzleX, muzzleY, '#fbbf24', 22);
      this.audio.playGunshot('shotgun');
      this.addShake(0.06, 1.5);
    } else if (p.weapon === 'hmg') {
      p.fireCooldown = 0.14;
      const spread = (Math.random() - 0.5) * 0.08;
      const a = aimAngle + spread;
      this.projectiles.push({
        id: nextId('proj'),
        x: muzzleX,
        y: muzzleY,
        vx: Math.cos(a) * 680,
        vy: Math.sin(a) * 680,
        angle: a,
        kind: 'rocket',
        owner: 'player',
        damage: 90,
        life: 1.15,
        maxLife: 1.15,
        explosiveRadius: 95,
        color: '#fb923c',
      });
      this.spawnMuzzleFlash(muzzleX, muzzleY, '#fb923c', 18);
      this.audio.playGunshot('hmg');
      this.addShake(0.04, 1.1);
    } else if (p.weapon === 'laser') {
      p.fireCooldown = 0.12;
      this.projectiles.push({
        id: nextId('proj'),
        x: muzzleX,
        y: muzzleY,
        vx: Math.cos(aimAngle) * 1120,
        vy: Math.sin(aimAngle) * 1120,
        angle: aimAngle,
        kind: 'laser',
        owner: 'player',
        damage: 78,
        life: 0.75,
        maxLife: 0.75,
        explosiveRadius: 34,
        color: '#38bdf8',
      });
      this.spawnMuzzleFlash(muzzleX, muzzleY, '#38bdf8', 16);
      this.audio.playGunshot('laser');
      this.addShake(0.025, 0.5);
    }

    // Nearby civilians panic when shots are fired
    this.panicNearbyNPCs(p.x, p.y, 380);
  }

  private fireFromVehicle(v: Vehicle): void {
    if (v.fireCooldown > 0) return;
    this.audio.unlock();

    if (v.type === 'tank') {
      const aimAngle = this.getAimAngle(v.x, v.y, v.turretAngle, 560);
      v.turretAngle = aimAngle;
      v.fireCooldown = 0.55;
      const mx = v.x + Math.cos(aimAngle) * 52;
      const my = v.y + Math.sin(aimAngle) * 52;
      this.projectiles.push({
        id: nextId('proj'),
        x: mx,
        y: my,
        vx: Math.cos(aimAngle) * 620,
        vy: Math.sin(aimAngle) * 620,
        angle: aimAngle,
        kind: 'cannon',
        owner: 'player',
        damage: 160,
        life: 1.4,
        maxLife: 1.4,
        explosiveRadius: 145,
        color: '#facc15',
      });
      this.spawnMuzzleFlash(mx, my, '#fb923c', 26);
      this.audio.playGunshot('cannon');
      this.addShake(0.09, 2.8);
      v.speed -= 45; // Tank recoil
      this.panicNearbyNPCs(v.x, v.y, 500);
    } else if (v.type === 'helicopter') {
      // Rapid twin mounted machine guns
      const aimAngle = this.getAimAngle(v.x, v.y, v.angle, 640);
      v.fireCooldown = 0.095;
      const sideX = -Math.sin(v.angle) * 18;
      const sideY = Math.cos(v.angle) * 18;
      for (const s of [-1, 1]) {
        const mx = v.x + Math.cos(v.angle) * 32 + sideX * s;
        const my = v.y + Math.sin(v.angle) * 32 + sideY * s;
        const a = aimAngle + (Math.random() - 0.5) * 0.05;
        this.projectiles.push({
          id: nextId('proj'),
          x: mx,
          y: my,
          vx: Math.cos(a) * 900,
          vy: Math.sin(a) * 900,
          angle: a,
          kind: 'bullet',
          owner: 'player',
          damage: 28,
          life: 0.9,
          maxLife: 0.9,
          explosiveRadius: 0,
          color: '#fde047',
        });
        this.spawnMuzzleFlash(mx, my, '#fde047', 10);
      }
      this.audio.playGunshot('hmg');
      this.addShake(0.025, 0.5);
      this.panicNearbyNPCs(v.x, v.y, 440);
    } else {
      // Drive-by shooting with player's current weapon
      const origCooldown = this.player.fireCooldown;
      if (origCooldown <= 0) {
        this.firePlayerWeapon();
        v.fireCooldown = this.player.fireCooldown;
      }
    }
  }

  private updateVehicles(dt: number): void {
    for (let i = this.vehicles.length - 1; i >= 0; i--) {
      const v = this.vehicles[i];
      if (!v.alive) {
        this.vehicles.splice(i, 1);
        continue;
      }

      if (v.fireCooldown > 0) v.fireCooldown -= dt;
      if (v.boostTimer > 0) v.boostTimer -= dt;
      if (v.rampCooldown > 0) v.rampCooldown -= dt;

      // Helicopter rotor spin + smooth takeoff/landing altitude
      if (v.type === 'helicopter') {
        const targetAlt = v.driver === 'player' ? 62 : 0;
        const altDiff = targetAlt - v.jumpZ;
        v.jumpZ += altDiff * Math.min(1, dt * (v.driver === 'player' ? 2.4 : 2.8));
        if (Math.abs(v.jumpZ) < 0.4 && targetAlt === 0) v.jumpZ = 0;
        if (v.driver === 'player' || v.jumpZ > 2) {
          this.rotorAngle += dt * (v.driver === 'player' ? 24 : 11);
        }
      } else if (v.jumpZ > 0 || v.jumpVz > 0) {
        // Jump physics for ground vehicles (stunt ramps / boost)
        v.jumpZ += v.jumpVz * dt;
        v.jumpVz -= 560 * dt;
        if (v.jumpZ <= 0) {
          v.jumpZ = 0;
          v.jumpVz = 0;
          this.spawnBurst(v.x, v.y, '#e2e8f0', 8, 80);
        }
      }

      // Realistic damage stages: dark smoke under 50% HP, flickering fire under 25% HP
      const hpRatio = v.hp / v.maxHp;
      if (hpRatio < 0.5 && this.inView(v.x, v.y, 120)) {
        v.smokeTimer -= dt;
        if (v.smokeTimer <= 0) {
          v.smokeTimer = hpRatio < 0.25 ? 0.055 : 0.13;
          const hoodX = v.x + Math.cos(v.angle) * (v.length * 0.28);
          const hoodY = v.y + Math.sin(v.angle) * (v.length * 0.28);
          this.pushParticle({
            x: hoodX + (Math.random() - 0.5) * 10,
            y: hoodY + (Math.random() - 0.5) * 10,
            vx: (Math.random() - 0.5) * 32,
            vy: -32 - Math.random() * 22,
            size: hpRatio < 0.25 ? 11 : 9,
            grow: 18,
            alpha: 0.65,
            life: 0.68,
            maxLife: 0.68,
            color: hpRatio < 0.25 ? '#1f2937' : '#334155',
            kind: 'smoke',
          });
          if (hpRatio < 0.25) {
            this.pushParticle({
              x: hoodX + (Math.random() - 0.5) * 12,
              y: hoodY + (Math.random() - 0.5) * 12,
              vx: (Math.random() - 0.5) * 26,
              vy: -42 - Math.random() * 28,
              size: 7 + Math.random() * 5,
              grow: -10,
              alpha: 0.95,
              life: 0.26,
              maxLife: 0.26,
              color: Math.random() < 0.5 ? '#f97316' : '#facc15',
              kind: 'circle',
            });
          }
        }
        if (hpRatio < 0.15 && v.driver !== 'player') {
          v.burnTimer += dt;
          if (v.burnTimer > 2.2) {
            this.destroyVehicle(v);
            continue;
          }
        }
      }

      if (v.driver === 'player') {
        this.updatePlayerDrivenVehicle(v, dt);
      } else if (v.driver === 'police') {
        this.updatePoliceVehicle(v, dt);
      } else if (v.driver === 'traffic') {
        this.updateSingleTrafficVehicle(v, dt);
      } else {
        // Parked deceleration
        v.speed *= Math.exp(-5.5 * dt);
        v.vx = Math.cos(v.angle) * v.speed;
        v.vy = Math.sin(v.angle) * v.speed;
      }

      // Move vehicle (flying helicopter glides freely OVER buildings & trees!)
      const prevX = v.x;
      const prevY = v.y;
      const rad = Math.min(v.width, v.length) * 0.48;
      const nextX = this.clamp(v.x + v.vx * dt, rad + 12, WORLD_SIZE - rad - 12);
      const nextY = this.clamp(v.y + v.vy * dt, rad + 12, WORLD_SIZE - rad - 12);
      if (v.type === 'helicopter' && v.jumpZ > 14) {
        v.x = nextX;
        v.y = nextY;
      } else {
        const res = this.resolveWorldCollision(nextX, nextY, rad);
        v.x = res.x;
        v.y = res.y;

        if (res.hit) {
          const vn = v.vx * res.nx + v.vy * res.ny;
          if (vn < 0) {
            const impact = Math.abs(vn);
            v.vx -= vn * res.nx * 1.12;
            v.vy -= vn * res.ny * 1.12;
            v.speed = v.vx * Math.cos(v.angle) + v.vy * Math.sin(v.angle);
            if (v.driver === 'player' && impact > 95) {
              this.addShake(0.08, Math.min(5.5, impact * 0.016));
              const hitX = v.x - res.nx * rad;
              const hitY = v.y - res.ny * rad;
              this.spawnBurst(hitX, hitY, '#fde047', 6, 115);
              this.pushParticle({
                x: hitX,
                y: hitY,
                vx: (Math.random() - 0.5) * 30,
                vy: -24 - Math.random() * 20,
                size: 8,
                grow: 16,
                alpha: 0.5,
                life: 0.52,
                maxLife: 0.52,
                color: '#cbd5e1',
                kind: 'smoke',
              });
              if (this.crashSoundTimer <= 0) {
                this.crashSoundTimer = 0.22;
                this.audio.playCrash(impact / 320);
              }
            }
            if (v.driver === 'police' && v.avoidTimer <= 0) {
              v.avoidTimer = 0.65;
              const cross = Math.cos(v.angle) * res.ny - Math.sin(v.angle) * res.nx;
              v.avoidDir = cross >= 0 ? 1 : -1;
            }
          }
        }
      }

      // Stunt ramp detection (ground vehicles only)
      if (v.type !== 'helicopter' && v.rampCooldown <= 0 && Math.abs(v.speed) > 135) {
        for (const r of this.map.ramps) {
          if (v.x > r.x && v.x < r.x + r.w && v.y > r.y && v.y < r.y + r.h) {
            v.rampCooldown = 1.6;
            v.jumpVz = 310;
            v.boostTimer = 1.15;
            v.speed = Math.max(v.speed + 230, v.maxSpeed * 1.28);
            this.audio.playJump();
            if (v.driver === 'player') {
              const mult = this.registerChaosEvent();
              const reward = Math.round(120 * mult);
              this.player.cash += reward;
              this.spawnFloatingText(
                v.x,
                v.y - 45,
                mult > 1 ? `STUNT JUMP! +₹${reward} (${mult}x)` : `STUNT JUMP! +₹${reward}`,
                '#facc15',
                20
              );
              this.addShake(0.14, 4.5);
              if (this.activeMission?.kind === 'stunt_mania') {
                this.activeMission.progress += 1;
                if (this.activeMission.progress >= this.activeMission.target) {
                  this.completeMission();
                }
              }
            }
            this.spawnBurst(v.x, v.y, '#fb923c', 12, 145);
            break;
          }
        }
      }

      // Vehicle hitting NPCs
      if (Math.abs(v.speed) > 85 && v.jumpZ < 18) {
        for (const n of this.npcs) {
          if (!n.alive) continue;
          const d = Math.hypot(n.x - v.x, n.y - v.y);
          if (d < rad + n.radius) {
            const byPlayer = v.driver === 'player';
            this.damageNPC(n, Math.abs(v.speed) * 0.55, byPlayer);
            n.vx = Math.cos(v.angle) * 260;
            n.vy = Math.sin(v.angle) * 260;
          }
        }
      }

      // Vehicle hitting explosive barrels
      if (Math.abs(v.speed) > 90 && v.jumpZ < 20) {
        for (const b of this.map.barrels) {
          if (!b.alive) continue;
          if (Math.hypot(b.x - v.x, b.y - v.y) < rad + b.radius) {
            this.detonateBarrel(b, v.driver === 'player');
          }
        }
      }

      // Vehicle vs Vehicle collision (oriented half-extent projection so long trucks/cars never overlap!)
      for (let j = i - 1; j >= 0; j--) {
        const o = this.vehicles[j];
        if (!o.alive || Math.abs(v.jumpZ - o.jumpZ) > 25) continue;
        const dx = o.x - v.x;
        const dy = o.y - v.y;
        const dist = Math.hypot(dx, dy);
        if (dist > (v.length + o.length) * 0.6) continue;
        const px = dist > 0.001 ? dx / dist : Math.cos(v.angle);
        const py = dist > 0.001 ? dy / dist : Math.sin(v.angle);

        // Projected half-extents of both oriented vehicle boxes onto the separation axis
        const vCos = Math.cos(v.angle);
        const vSin = Math.sin(v.angle);
        const oCos = Math.cos(o.angle);
        const oSin = Math.sin(o.angle);
        const extV = Math.abs(vCos * px + vSin * py) * (v.length * 0.5) + Math.abs(-vSin * px + vCos * py) * (v.width * 0.5);
        const extO = Math.abs(oCos * px + oSin * py) * (o.length * 0.5) + Math.abs(-oSin * px + oCos * py) * (o.width * 0.5);
        const minDist = extV + extO + 4;

        if (dist < minDist) {
          const push = minDist - dist;
          // Traffic vehicles don't push the player's tank; otherwise split evenly
          const vRatio = v.driver === 'traffic' && o.driver === 'traffic' ? 0.5 : v.type === 'tank' ? 0.1 : o.type === 'tank' ? 0.9 : 0.5;
          const oRatio = 1 - vRatio;
          v.x -= px * push * vRatio;
          v.y -= py * push * vRatio;
          o.x += px * push * oRatio;
          o.y += py * push * oRatio;

          // Damp closing velocity so vehicles queue solidly instead of tunneling or jittering
          const relVx = o.vx - v.vx;
          const relVy = o.vy - v.vy;
          const closing = relVx * px + relVy * py;
          if (closing < 0) {
            if (v.driver === 'traffic' && o.driver === 'traffic') {
              const slow = Math.min(Math.max(0, v.speed), Math.max(0, o.speed));
              // Rear vehicle yields smoothly to front vehicle speed
              if (vCos * px + vSin * py > 0.5) {
                v.speed = Math.min(v.speed, slow);
                v.vx = vCos * v.speed;
                v.vy = vSin * v.speed;
                v.braking = true;
              } else if (oCos * (-px) + oSin * (-py) > 0.5) {
                o.speed = Math.min(o.speed, slow);
                o.vx = oCos * o.speed;
                o.vy = oSin * o.speed;
                o.braking = true;
              }
            } else {
              v.vx += px * closing * vRatio * 0.7;
              v.vy += py * closing * vRatio * 0.7;
              o.vx -= px * closing * oRatio * 0.7;
              o.vy -= py * closing * oRatio * 0.7;
            }
          }

          const relSpeed = Math.hypot(relVx, relVy);
          if (relSpeed > 115) {
            const cx = (v.x + o.x) / 2;
            const cy = (v.y + o.y) / 2;
            this.spawnBurst(cx, cy, '#fde047', 8, 115);
            this.pushParticle({
              x: cx,
              y: cy,
              vx: (Math.random() - 0.5) * 28,
              vy: -20 - Math.random() * 18,
              size: 9,
              grow: 18,
              alpha: 0.52,
              life: 0.55,
              maxLife: 0.55,
              color: '#94a3b8',
              kind: 'smoke',
            });
            if ((v.driver === 'player' || o.driver === 'player') && this.crashSoundTimer <= 0) {
              this.crashSoundTimer = 0.22;
              this.audio.playCrash(relSpeed / 300);
            }
            if (v.type === 'tank' && o.type !== 'tank') {
              o.hp -= 120;
              if (o.hp <= 0) this.destroyVehicle(o);
            } else if (o.type === 'tank' && v.type !== 'tank') {
              v.hp -= 120;
              if (v.hp <= 0) this.destroyVehicle(v);
            } else if (v.type === 'truck' && o.type !== 'truck' && o.type !== 'tank') {
              o.hp -= relSpeed * 0.34;
              o.vx += px * 160;
              o.vy += py * 160;
              if (o.hp <= 0) this.destroyVehicle(o);
            } else if (o.type === 'truck' && v.type !== 'truck' && v.type !== 'tank') {
              v.hp -= relSpeed * 0.34;
              v.vx -= px * 160;
              v.vy -= py * 160;
              if (v.hp <= 0) this.destroyVehicle(v);
            } else if (v.driver === 'player' && !this.player.godMode) {
              o.hp -= relSpeed * 0.14;
              if (o.hp <= 0) this.destroyVehicle(o);
            }
          }
        }
      }

      // Siren animation
      if (v.type === 'police') {
        v.sirenPhase += dt * (this.wantedStars > 0 ? 11 : 3);
      }

      // Skid marks & white tyre smoke when drifting, handbraking, or turning sharply at speed
      const actualSpeed = Math.hypot(v.x - prevX, v.y - prevY) / Math.max(0.001, dt);
      const moveAngle = Math.atan2(v.y - prevY, v.x - prevX);
      const slipAngle = Math.abs(this.normalizeAngle(moveAngle - v.angle));
      const isPlayerDrift = v.driver === 'player' && Boolean(this.input.handbrake) && actualSpeed > 95;
      const isDrifting = slipAngle > 0.22 || v.braking || isPlayerDrift || (v.driver === 'player' && v.boostTimer > 0.35);
      if (v.jumpZ < 4 && actualSpeed > 95 && isDrifting) {
        const rearDist = v.length * 0.34;
        const rearX = v.x - Math.cos(v.angle) * rearDist;
        const rearY = v.y - Math.sin(v.angle) * rearDist;
        const pRearX = prevX - Math.cos(v.angle) * rearDist;
        const pRearY = prevY - Math.sin(v.angle) * rearDist;
        if (v.type === 'bike') {
          this.addSkidMark(rearX, rearY, pRearX, pRearY, isPlayerDrift ? 4.2 : 3.5);
        } else {
          const sideX = -Math.sin(v.angle) * (v.width * 0.34);
          const sideY = Math.cos(v.angle) * (v.width * 0.34);
          const wMark = v.type === 'tank' ? 6.5 : isPlayerDrift ? 5.6 : 4.5;
          this.addSkidMark(rearX + sideX, rearY + sideY, pRearX + sideX, pRearY + sideY, wMark);
          this.addSkidMark(rearX - sideX, rearY - sideY, pRearX - sideX, pRearY - sideY, wMark);
          // Tyre smoke puffs during active drifts
          if ((slipAngle > 0.24 || isPlayerDrift) && Math.random() < 0.48 && this.inView(rearX, rearY, 60)) {
            this.pushParticle({
              x: rearX + (Math.random() < 0.5 ? sideX : -sideX),
              y: rearY + (Math.random() < 0.5 ? sideY : -sideY),
              vx: (Math.random() - 0.5) * 26,
              vy: (Math.random() - 0.5) * 26,
              size: 7.5,
              grow: 18,
              alpha: 0.44,
              life: 0.42,
              maxLife: 0.42,
              color: '#e2e8f0',
              kind: 'smoke',
            });
          }
        }
      }

      // Sustained Drift Score & Cash Payout for player ground vehicles
      if (v.driver === 'player' && v.type !== 'helicopter') {
        if (v.jumpZ < 4 && actualSpeed > 140 && slipAngle > 0.25) {
          this.driftCashAccum += dt * actualSpeed * slipAngle * 0.24;
          this.driftGraceTimer = 0.48;
        } else if (this.driftGraceTimer > 0) {
          this.driftGraceTimer -= dt;
          if (this.driftGraceTimer <= 0 && this.driftCashAccum > 0) {
            if (this.driftCashAccum >= 30) {
              const mult = this.getComboMultiplier();
              const payout = Math.round(this.driftCashAccum * mult);
              this.player.cash += payout;
              this.audio.playCash();
              this.spawnFloatingText(
                v.x,
                v.y - 42,
                mult > 1 ? `DRIFT +₹${payout} (${mult}x)` : `DRIFT +₹${payout}`,
                '#22d3ee',
                19
              );
              this.spawnBurst(v.x, v.y, '#22d3ee', 8, 120);
            }
            this.driftCashAccum = 0;
          }
        }
      }

      // Tank turret follows aim
      if (v.type === 'tank' && v.driver === 'player') {
        const desired = this.getAimAngle(v.x, v.y, v.angle, 560);
        const diff = this.normalizeAngle(desired - v.turretAngle);
        v.turretAngle += diff * Math.min(1, dt * 8);
      } else {
        v.turretAngle = v.angle;
      }
    }
  }

  private updatePlayerDrivenVehicle(v: Vehicle, dt: number): void {
    const mx = this.input.moveX;
    const my = this.input.moveY;
    const mag = Math.min(1, Math.hypot(mx, my));
    const speedLimit = v.maxSpeed * (v.boostTimer > 0 ? 1.42 : 1) * (this.player.godMode ? 1.25 : 1);
    const handbrake = Boolean(this.input.handbrake) && v.type !== 'helicopter';
    v.braking = handbrake && Math.abs(v.speed) > 45;

    if (mag > 0.08) {
      const targetAngle = Math.atan2(my, mx);
      const diff = this.normalizeAngle(targetAngle - v.angle);
      // Responsive arcade steering — handbrake gives extra whip rotation for smooth GTA 5 drifts!
      const speedFactor = 0.85 + Math.min(0.65, Math.abs(v.speed) / 260);
      const turnRate = v.turnSpeed * speedFactor * (handbrake ? 1.48 : 1);
      v.angle += this.clamp(diff, -turnRate * dt, turnRate * dt);

      const alignment = Math.cos(diff);
      if (handbrake) {
        // Gentle bleed while sliding sideways so drift momentum feels juicy
        v.speed *= Math.exp(-1.55 * dt);
      } else if (alignment > -0.25) {
        v.speed += v.accel * mag * Math.max(0.4, alignment) * dt;
      } else {
        // Hard drift-braking into reverse
        v.speed -= v.accel * 1.55 * dt;
        v.braking = v.speed > 40;
      }
    } else {
      v.braking = Math.abs(v.speed) > 95 || handbrake;
      v.speed *= Math.exp(-(handbrake ? 5.2 : 3.8) * dt);
    }

    v.speed = this.clamp(v.speed, -speedLimit * 0.45, speedLimit);

    // Arcade grip/drift blending (handbrake drops rear grip sharply for wide controllable slides!)
    const desiredVx = Math.cos(v.angle) * v.speed;
    const desiredVy = Math.sin(v.angle) * v.speed;
    const grip = handbrake
      ? 1.95
      : v.type === 'bike'
        ? 9.4
        : v.type === 'tank'
          ? 11.5
          : v.type === 'truck'
            ? 8.0
            : v.braking
              ? 3.4
              : v.type === 'supercar'
                ? 6.2
                : 5.5;
    const blend = 1 - Math.exp(-grip * dt);
    v.vx += (desiredVx - v.vx) * blend;
    v.vy += (desiredVy - v.vy) * blend;
  }

  private updatePoliceVehicle(v: Vehicle, dt: number): void {
    if (this.wantedStars === 0) {
      v.driver = 'traffic';
      v.braking = false;
      return;
    }

    const dx = this.player.x - v.x;
    const dy = this.player.y - v.y;
    const dist = Math.hypot(dx, dy);
    let desiredAngle = Math.atan2(dy, dx);

    // 5-angle fan whisker obstacle avoidance so Police Jeeps smoothly clear walls & corners
    const probeDist = 104;
    const probeRad = Math.min(v.width, v.length) * 0.56;
    const aheadBlocked = this.isCircleBlocked(
      v.x + Math.cos(v.angle) * probeDist,
      v.y + Math.sin(v.angle) * probeDist,
      probeRad
    );

    if (v.avoidTimer > 0) {
      v.avoidTimer -= dt;
      desiredAngle = v.angle + v.avoidDir * 1.18;
    } else if (aheadBlocked) {
      const candidates = [-0.55, 0.55, -1.1, 1.1];
      let chosenDir: number | null = null;
      for (const offset of candidates) {
        const a = v.angle + offset;
        if (!this.isCircleBlocked(v.x + Math.cos(a) * probeDist, v.y + Math.sin(a) * probeDist, probeRad * 0.82)) {
          chosenDir = offset < 0 ? -1 : 1;
          break;
        }
      }
      v.avoidDir = chosenDir ?? (Math.random() < 0.5 ? 1 : -1);
      v.avoidTimer = 0.52;
      desiredAngle = v.angle + v.avoidDir * 1.05;
    }

    // Stuck recovery: cleanly reverse and pivot away if pinned against a wall
    const actualMove = Math.hypot(v.vx, v.vy);
    if (actualMove < 45 && dist > 140) {
      v.stuckTimer += dt;
      if (v.stuckTimer > 0.55) {
        v.stuckTimer = 0;
        v.avoidTimer = 0.85;
        v.avoidDir = Math.random() < 0.5 ? 1 : -1;
        v.speed = -185;
      }
    } else {
      v.stuckTimer = 0;
    }

    const diff = this.normalizeAngle(desiredAngle - v.angle);
    v.angle += this.clamp(diff, -v.turnSpeed * 1.05 * dt, v.turnSpeed * 1.05 * dt);

    const chaseSpeed = v.avoidTimer > 0 && v.speed < 0 ? -150 : dist > 155 ? v.maxSpeed * (0.68 + this.wantedStars * 0.045) : v.maxSpeed * 0.32;
    v.braking = chaseSpeed < v.speed - 80;
    v.speed += (chaseSpeed - v.speed) * Math.min(1, dt * 3.8);
    v.vx = Math.cos(v.angle) * v.speed;
    v.vy = Math.sin(v.angle) * v.speed;

    // Occasionally deploy an armed cop when close
    if (dist < 260 && dist > 85 && v.fireCooldown <= 0 && this.countCops() < 2 + this.wantedStars * 2) {
      v.fireCooldown = 4.6;
      const sx = v.x - Math.sin(v.angle) * 34;
      const sy = v.y + Math.cos(v.angle) * 34;
      if (!this.isCircleBlocked(sx, sy, 14)) {
        this.spawnCop(sx, sy);
      }
    }
  }

  private updateTrafficVehicles(dt: number): void {
    for (const v of this.vehicles) {
      if (v.driver !== 'traffic' || !v.alive) continue;
      this.updateSingleTrafficVehicle(v, dt);
      const rad = Math.min(v.width, v.length) * 0.45;
      const res = this.resolveWorldCollision(
        this.clamp(v.x + v.vx * dt, 60, WORLD_SIZE - 60),
        this.clamp(v.y + v.vy * dt, 60, WORLD_SIZE - 60),
        rad
      );
      v.x = res.x;
      v.y = res.y;
    }
  }

  private updateSingleTrafficVehicle(v: Vehicle, dt: number): void {
    let targetCruise = v.missionTarget ? v.maxSpeed * 0.66 : v.maxSpeed * 0.44;
    v.braking = false;

    if (v.aiLaneAxis === 'h') {
      v.angle = v.aiDir > 0 ? 0 : Math.PI;
      if (v.x < 160) v.aiDir = 1;
      if (v.x > WORLD_SIZE - 160) v.aiDir = -1;
      const laneY = ROAD_CENTERS[v.aiRoadIndex] + (v.aiDir > 0 ? 40 : -40);
      v.y += (laneY - v.y) * Math.min(1, dt * 4.2);
    } else {
      v.angle = v.aiDir > 0 ? Math.PI / 2 : -Math.PI / 2;
      if (v.y < 160) v.aiDir = 1;
      if (v.y > WORLD_SIZE - 160) v.aiDir = -1;
      const laneX = ROAD_CENTERS[v.aiRoadIndex] + (v.aiDir > 0 ? -40 : 40);
      v.x += (laneX - v.x) * Math.min(1, dt * 4.2);
    }

    const fx = Math.cos(v.angle);
    const fy = Math.sin(v.angle);
    const rx = -fy;
    const ry = fx;

    // 0. Forward wall-check so traffic never freezes nose-first against a building edge
    const wallAhead = this.isCircleBlocked(v.x + fx * (v.length * 0.68), v.y + fy * (v.length * 0.68), v.width * 0.48);
    if (wallAhead) {
      v.aiDir = -v.aiDir;
      v.speed = Math.max(40, v.speed * 0.4);
      v.stuckTimer = 0;
    }

    // 1. Yield cleanly with full stop if the player (on foot or in vehicle) is ahead in the lane
    const pdx = this.player.x - v.x;
    const pdy = this.player.y - v.y;
    const pFwd = pdx * fx + pdy * fy;
    const pLat = Math.abs(pdx * rx + pdy * ry);
    if (pFwd > 0 && pLat < v.width * 0.72 + 18) {
      const pGap = pFwd - v.length * 0.5 - 24;
      if (pGap < 46) {
        targetCruise = 0;
        v.braking = true;
      } else if (pGap < 115) {
        targetCruise = Math.min(targetCruise, targetCruise * ((pGap - 46) / 69));
        v.braking = true;
      }
    }

    // 2. Keep a safe bumper-to-bumper following distance and queue behind ANY vehicle ahead
    const SAFE_STOP_GAP = 42;
    const SLOW_DOWN_GAP = 135;
    for (const other of this.vehicles) {
      if (other === v || !other.alive || Math.abs(v.jumpZ - other.jumpZ) > 25) continue;
      const dx = other.x - v.x;
      const dy = other.y - v.y;
      const fwd = dx * fx + dy * fy;
      if (fwd <= 0 || fwd > 260) continue;

      const lat = Math.abs(dx * rx + dy * ry);
      const oCos = Math.cos(other.angle);
      const oSin = Math.sin(other.angle);
      // True projected half-length and half-width of the other vehicle relative to our travel direction
      const oHalfFwd = Math.abs(oCos * fx + oSin * fy) * (other.length * 0.5) + Math.abs(-oSin * fx + oCos * fy) * (other.width * 0.5);
      const oHalfLat = Math.abs(oCos * rx + oSin * ry) * (other.length * 0.5) + Math.abs(-oSin * rx + oCos * ry) * (other.width * 0.5);

      if (lat < v.width * 0.5 + oHalfLat + 8) {
        const gap = fwd - v.length * 0.5 - oHalfFwd;
        if (gap < SAFE_STOP_GAP) {
          targetCruise = 0;
          v.braking = true;
          break;
        }
        if (gap < SLOW_DOWN_GAP) {
          const sameWay = oCos * fx + oSin * fy > 0.5;
          const leadSpeed = sameWay ? Math.max(0, other.speed) : 0;
          const ratio = (gap - SAFE_STOP_GAP) / (SLOW_DOWN_GAP - SAFE_STOP_GAP);
          const allowed = leadSpeed + (targetCruise - leadSpeed) * ratio;
          targetCruise = Math.min(targetCruise, allowed * (ratio < 0.35 ? 0.5 : 1));
          v.braking = true;
        }
      }
    }

    // Crisp braking response when queuing, smooth acceleration when clear
    const accelRate = targetCruise < v.speed ? 8.5 : 4.0;
    v.speed += (targetCruise - v.speed) * Math.min(1, dt * accelRate);
    if (targetCruise === 0 && v.speed < 8) v.speed = 0;
    v.vx = fx * v.speed;
    v.vy = fy * v.speed;
  }

  private updateNPCs(dt: number): void {
    let aliveCivilians = 0;

    for (let i = this.npcs.length - 1; i >= 0; i--) {
      const n = this.npcs[i];
      if (!n.alive) {
        this.npcs.splice(i, 1);
        continue;
      }

      if (n.hitFlash > 0) n.hitFlash -= dt;
      if (n.fireCooldown > 0) n.fireCooldown -= dt;

      if (n.role === 'cop') {
        if (this.wantedStars === 0) {
          // Patrol calmly when wanted stars are gone
          n.wanderTimer -= dt;
          if (n.wanderTimer <= 0) {
            n.wanderTimer = 2 + Math.random() * 2;
            n.angle = Math.random() * Math.PI * 2;
          }
          n.vx = Math.cos(n.angle) * 55;
          n.vy = Math.sin(n.angle) * 55;
        } else {
          const dx = this.player.x - n.x;
          const dy = this.player.y - n.y;
          const dist = Math.hypot(dx, dy);
          n.angle = Math.atan2(dy, dx);

          if (dist > 190) {
            n.vx = Math.cos(n.angle) * 145;
            n.vy = Math.sin(n.angle) * 145;
          } else if (dist < 110) {
            n.vx = -Math.cos(n.angle) * 70;
            n.vy = -Math.sin(n.angle) * 70;
          } else {
            // Strafe while shooting
            n.vx = -Math.sin(n.angle) * 65;
            n.vy = Math.cos(n.angle) * 65;
          }

          if (dist < 420 && n.fireCooldown <= 0 && this.mode === 'PLAYING') {
            n.fireCooldown = 0.85 + Math.random() * 0.55;
            const spread = (Math.random() - 0.5) * 0.14;
            const a = n.angle + spread;
            this.projectiles.push({
              id: nextId('proj'),
              x: n.x + Math.cos(a) * 16,
              y: n.y + Math.sin(a) * 16,
              vx: Math.cos(a) * 540,
              vy: Math.sin(a) * 540,
              angle: a,
              kind: 'cop_bullet',
              owner: 'cop',
              damage: 9,
              life: 0.95,
              maxLife: 0.95,
              explosiveRadius: 0,
              color: '#fca5a5',
            });
            this.audio.playGunshot('cop');
            this.spawnMuzzleFlash(n.x + Math.cos(a) * 16, n.y + Math.sin(a) * 16, '#fde047', 9);
          }
        }
      } else if (n.role === 'gang') {
        const turf = this.turfs.find((t) => t.id === n.gangId);
        const playerInTurf =
          turf &&
          this.player.x >= turf.x &&
          this.player.x <= turf.x + turf.w &&
          this.player.y >= turf.y &&
          this.player.y <= turf.y + turf.h;
        // Turn hostile if player walks into turf on foot (weapon drawn) or shoots inside turf
        if (turf && !turf.captured && playerInTurf && (!this.player.vehicleId || this.input.fire)) {
          n.hostile = true;
        }

        const dx = this.player.x - n.x;
        const dy = this.player.y - n.y;
        const dist = Math.hypot(dx, dy);

        if (n.hostile && this.mode === 'PLAYING' && dist < 560) {
          n.angle = Math.atan2(dy, dx);
          if (dist > 205) {
            n.vx = Math.cos(n.angle) * 125;
            n.vy = Math.sin(n.angle) * 125;
          } else if (dist < 115) {
            n.vx = -Math.cos(n.angle) * 60;
            n.vy = -Math.sin(n.angle) * 60;
          } else {
            n.vx = -Math.sin(n.angle) * 58;
            n.vy = Math.cos(n.angle) * 58;
          }
          if (dist < 410 && n.fireCooldown <= 0) {
            n.fireCooldown = 0.95 + Math.random() * 0.55;
            const spread = (Math.random() - 0.5) * 0.16;
            const a = n.angle + spread;
            this.projectiles.push({
              id: nextId('proj'),
              x: n.x + Math.cos(a) * 16,
              y: n.y + Math.sin(a) * 16,
              vx: Math.cos(a) * 510,
              vy: Math.sin(a) * 510,
              angle: a,
              kind: 'gang_bullet',
              owner: 'gang',
              damage: 8,
              life: 0.9,
              maxLife: 0.9,
              explosiveRadius: 0,
              color: turf?.bandanaColor ?? '#f97316',
            });
            this.audio.playGunshot('cop');
            this.spawnMuzzleFlash(n.x + Math.cos(a) * 16, n.y + Math.sin(a) * 16, '#fde047', 9);
          }
        } else {
          // Patrol inside own turf territory
          n.wanderTimer -= dt;
          if (n.wanderTimer <= 0) {
            n.wanderTimer = 1.8 + Math.random() * 2.5;
            const hx = n.homeX ?? n.x;
            const hy = n.homeY ?? n.y;
            if (Math.hypot(n.x - hx, n.y - hy) > 220) {
              n.angle = Math.atan2(hy - n.y, hx - n.x);
            } else {
              n.angle = Math.random() * Math.PI * 2;
            }
          }
          n.vx = Math.cos(n.angle) * 52;
          n.vy = Math.sin(n.angle) * 52;
        }
      } else {
        aliveCivilians++;
        if (n.panicTimer > 0) {
          n.panicTimer -= dt;
          const away = Math.atan2(n.y - this.player.y, n.x - this.player.x);
          n.angle = away;
          n.vx = Math.cos(away) * 135;
          n.vy = Math.sin(away) * 135;
        } else {
          n.wanderTimer -= dt;
          if (n.wanderTimer <= 0) {
            n.wanderTimer = 2 + Math.random() * 3.5;
            n.angle = Math.random() * Math.PI * 2;
          }
          n.vx = Math.cos(n.angle) * 48;
          n.vy = Math.sin(n.angle) * 48;
        }
      }

      const speed = Math.hypot(n.vx, n.vy);
      if (speed > 10) n.walkCycle += dt * (speed * 0.08);

      const resolved = this.resolveWorldCollision(
        this.clamp(n.x + n.vx * dt, 40, WORLD_SIZE - 40),
        this.clamp(n.y + n.vy * dt, 40, WORLD_SIZE - 40),
        n.radius
      );
      n.x = resolved.x;
      n.y = resolved.y;
      if (resolved.hit) {
        // Steer tangentially around walls instead of getting pinned on corners
        if (n.role === 'cop') {
          const tangentX = -resolved.ny;
          const tangentY = resolved.nx;
          const dot = tangentX * (this.player.x - n.x) + tangentY * (this.player.y - n.y);
          const sign = dot >= 0 ? 1 : -1;
          n.angle = Math.atan2(tangentY * sign, tangentX * sign);
        } else {
          n.angle += Math.PI * 0.55;
        }
      }
    }

    // Keep expanded 5200x5200 city feeling lively
    if (aliveCivilians < 36 && Math.random() < 0.06) {
      this.spawnRandomCivilian();
    }
  }

  private updateProjectiles(dt: number): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      pr.life -= dt;
      if (pr.life <= 0) {
        if (pr.explosiveRadius > 0) {
          this.createExplosion(pr.x, pr.y, pr.explosiveRadius, pr.damage, pr.owner === 'player');
        }
        this.projectiles.splice(i, 1);
        continue;
      }

      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;

      // Rocket smoke trail
      if (pr.kind === 'rocket' || pr.kind === 'cannon') {
        this.pushParticle({
          x: pr.x,
          y: pr.y,
          vx: (Math.random() - 0.5) * 20,
          vy: (Math.random() - 0.5) * 20,
          size: 5,
          grow: 10,
          alpha: 0.6,
          life: 0.25,
          maxLife: 0.25,
          color: '#cbd5e1',
          kind: 'smoke',
        });
      }

      let hit = false;

      // World/building collision
      if (pr.x < 0 || pr.x > WORLD_SIZE || pr.y < 0 || pr.y > WORLD_SIZE || this.isCircleBlocked(pr.x, pr.y, 4)) {
        hit = true;
      }

      // Explosive barrel collision
      if (!hit) {
        for (const b of this.map.barrels) {
          if (!b.alive) continue;
          if (Math.hypot(b.x - pr.x, b.y - pr.y) < b.radius + 7) {
            b.hp -= pr.damage;
            hit = true;
            if (b.hp <= 0) {
              this.detonateBarrel(b, pr.owner === 'player');
            }
            break;
          }
        }
      }

      // Player hit (by cop or rival gang member)
      if (!hit && (pr.owner === 'cop' || pr.owner === 'gang')) {
        if (this.player.vehicleId) {
          const pv = this.vehicles.find((veh) => veh.id === this.player.vehicleId);
          if (pv && Math.hypot(pv.x - pr.x, pv.y - pr.y) < Math.max(pv.width, pv.length) * 0.45) {
            if (!this.player.godMode) {
              pv.hp -= pr.damage * 0.7;
              if (pv.hp <= 0) this.destroyVehicle(pv);
            }
            hit = true;
          }
        } else if (Math.hypot(this.player.x - pr.x, this.player.y - pr.y) < this.player.radius + 5) {
          this.damagePlayer(pr.damage);
          hit = true;
        }
      }

      // NPC hit
      if (!hit && pr.owner === 'player') {
        for (const n of this.npcs) {
          if (!n.alive) continue;
          if (Math.hypot(n.x - pr.x, n.y - pr.y) < n.radius + 7) {
            this.damageNPC(n, pr.damage, true);
            hit = true;
            break;
          }
        }
      }

      // Vehicle hit
      if (!hit && pr.owner === 'player') {
        for (const v of this.vehicles) {
          if (!v.alive || v.id === this.player.vehicleId) continue;
          if (Math.hypot(v.x - pr.x, v.y - pr.y) < Math.max(v.width, v.length) * 0.46) {
            v.hp -= pr.damage;
            this.spawnBurst(pr.x, pr.y, '#fde047', 4, 80);
            if (v.hp <= 0) {
              this.destroyVehicle(v);
            }
            hit = true;
            break;
          }
        }
      }

      if (hit) {
        if (pr.explosiveRadius > 0) {
          this.createExplosion(pr.x, pr.y, pr.explosiveRadius, pr.damage, pr.owner === 'player');
        } else {
          this.spawnBurst(pr.x, pr.y, pr.color, 5, 70);
        }
        this.projectiles.splice(i, 1);
      }
    }
  }

  private updateFuelBarrels(dt: number): void {
    for (const b of this.map.barrels) {
      if (!b.alive) {
        b.respawnTimer -= dt;
        if (b.respawnTimer <= 0) {
          b.alive = true;
          b.hp = b.maxHp;
          b.fuseTimer = 0;
        }
      } else if (b.fuseTimer > 0) {
        b.fuseTimer -= dt;
        if (b.fuseTimer <= 0) {
          this.detonateBarrel(b, true);
        }
      }
    }
  }

  private detonateBarrel(b: { x: number; y: number; alive: boolean; respawnTimer: number; fuseTimer: number }, byPlayer: boolean): void {
    if (!b.alive) return;
    b.alive = false;
    b.respawnTimer = 18;
    b.fuseTimer = 0;
    this.createExplosion(b.x, b.y, 175, 160, byPlayer);
    if (byPlayer) {
      const mult = this.registerChaosEvent();
      const reward = Math.round(100 * mult);
      this.addWantedPoints(110);
      this.spawnFloatingText(
        b.x,
        b.y - 34,
        mult > 1 ? `BOOM! +₹${reward} (${mult}x)` : `BOOM! +₹${reward}`,
        '#fb923c',
        18
      );
      this.player.cash += reward;
      if (this.activeMission?.kind === 'petrol_chaos') {
        this.activeMission.progress += 1;
        if (this.activeMission.progress >= this.activeMission.target) {
          this.completeMission();
        }
      }
    }

    // Trigger chain explosion on neighboring barrels
    for (const other of this.map.barrels) {
      if (other.alive && other.fuseTimer <= 0) {
        const d = Math.hypot(other.x - b.x, other.y - b.y);
        if (d < 170) {
          other.fuseTimer = 0.18 + Math.random() * 0.14;
        }
      }
    }
  }

  private createExplosion(x: number, y: number, radius: number, damage: number, byPlayer: boolean): void {
    this.audio.playExplosion(radius / 120);
    this.addShake(0.32, Math.min(16, radius * 0.085));

    // Shockwave ring
    this.pushParticle({
      x,
      y,
      vx: 0,
      vy: 0,
      size: 16,
      grow: radius * 3.8,
      alpha: 0.9,
      life: 0.36,
      maxLife: 0.36,
      color: '#fde047',
      kind: 'ring',
    });

    // Fireball & smoke particles
    const count = Math.min(34, Math.floor(radius * 0.2));
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 50 + Math.random() * (radius * 1.9);
      const isSmoke = i % 3 === 0;
      this.pushParticle({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        size: isSmoke ? 14 + Math.random() * 14 : 7 + Math.random() * 12,
        grow: isSmoke ? 24 : -10,
        alpha: isSmoke ? 0.72 : 1,
        life: isSmoke ? 0.85 : 0.48 + Math.random() * 0.2,
        maxLife: isSmoke ? 0.85 : 0.68,
        color: isSmoke ? '#1f2937' : i % 2 === 0 ? '#f97316' : '#facc15',
        kind: isSmoke ? 'smoke' : 'circle',
      });
    }

    // Shockwave damage to NPCs
    for (const n of this.npcs) {
      if (!n.alive) continue;
      const d = Math.hypot(n.x - x, n.y - y);
      if (d < radius) {
        const falloff = 1 - d / radius;
        this.damageNPC(n, damage * (0.4 + falloff * 0.9), byPlayer);
      }
    }

    // Shockwave damage to vehicles
    for (const v of this.vehicles) {
      if (!v.alive) continue;
      const d = Math.hypot(v.x - x, v.y - y);
      if (d < radius) {
        const falloff = 1 - d / radius;
        if (!(v.driver === 'player' && this.player.godMode)) {
          v.hp -= damage * (0.45 + falloff * 0.9);
        }
        const push = Math.atan2(v.y - y, v.x - x);
        v.vx += Math.cos(push) * 240 * falloff;
        v.vy += Math.sin(push) * 240 * falloff;
        if (v.hp <= 0) this.destroyVehicle(v);
      }
    }

    // Damage player if nearby (unless God Mode)
    const dPlayer = Math.hypot(this.player.x - x, this.player.y - y);
    if (dPlayer < radius && !this.player.godMode && !this.player.vehicleId) {
      const falloff = 1 - dPlayer / radius;
      this.damagePlayer(damage * 0.42 * falloff);
    }

    this.panicNearbyNPCs(x, y, radius * 2.8);
  }

  private destroyVehicle(v: Vehicle): void {
    if (!v.alive) return;
    v.alive = false;
    const wasPlayerIn = v.driver === 'player';
    if (wasPlayerIn) {
      this.player.vehicleId = null;
      if (!this.player.godMode) this.damagePlayer(45);
    }
    this.createExplosion(v.x, v.y, 130, 110, true);
    this.addWantedPoints(v.type === 'police' ? 120 : 65);
    this.dropCash(v.x, v.y, v.type === 'police' ? 180 : 100);
    if (v.missionTarget && this.activeMission?.kind === 'car_chase' && this.activeMission.chaseVehicleId === v.id) {
      this.completeMission();
    }
  }

  private damageNPC(n: NPC, dmg: number, byPlayer: boolean): void {
    if (!n.alive) return;
    n.hp -= dmg;
    n.hitFlash = 0.14;
    if (n.role === 'civilian') n.panicTimer = 6;
    if (n.role === 'gang' && byPlayer && n.gangId) {
      // Alert whole gang squad in that turf
      for (const mate of this.npcs) {
        if (mate.alive && mate.role === 'gang' && mate.gangId === n.gangId) {
          mate.hostile = true;
        }
      }
    }
    if (byPlayer && dmg >= 15) {
      this.spawnFloatingText(n.x + (Math.random() - 0.5) * 14, n.y - 20, `-${Math.round(dmg)}`, '#fca5a5', 13);
    }

    if (n.hp <= 0) {
      n.alive = false;
      this.spawnBurst(n.x, n.y, '#ef4444', 10, 95);
      if (byPlayer) {
        if (n.role === 'gang' && n.gangId) {
          const mult = this.registerChaosEvent();
          this.dropCash(n.x, n.y, Math.round(150 * mult));
          this.checkTurfCapture(n.gangId);
        } else if (n.role === 'cop') {
          const mult = this.registerChaosEvent();
          this.addWantedPoints(85);
          this.dropCash(n.x, n.y, Math.round(120 * mult));
        } else {
          this.addWantedPoints(42);
          this.dropCash(n.x, n.y, 60 + Math.floor(Math.random() * 60));
        }
      }
    }
  }

  private damagePlayer(dmg: number): void {
    if (this.player.godMode || this.player.invulnTimer > 0 || this.mode !== 'PLAYING') return;
    let remaining = dmg;
    if (this.player.armor > 0) {
      const absorbed = Math.min(this.player.armor, remaining);
      this.player.armor -= absorbed;
      remaining -= absorbed;
    }
    if (remaining > 0) {
      this.player.hp = Math.max(0, this.player.hp - remaining);
    }
    this.player.hitFlash = 0.18;
    this.addShake(0.14, 5);
    if (this.player.hp <= 0) {
      this.player.vehicleId = null;
      const penalty = Math.floor(this.player.cash * 0.1);
      this.player.cash = Math.max(0, Math.floor(this.player.cash) - penalty);
      if (this.activeMission) {
        this.failActiveMission(`${this.activeMission.title} Failed!`);
      }
      if (penalty > 0) {
        this.spawnFloatingText(this.player.x, this.player.y - 36, `-${penalty} CASH`, '#f87171', 18);
      }
      this.saveProgress();
      this.emitHud();
      this.audio.playWasted();
      this.setMode('WASTED');
    }
  }

  private dropCash(x: number, y: number, value: number): void {
    this.cashPickups.push({
      id: nextId('cash'),
      x: x + (Math.random() - 0.5) * 18,
      y: y + (Math.random() - 0.5) * 18,
      value,
      life: 25,
      bobPhase: Math.random() * Math.PI * 2,
    });
  }

  private updatePickups(dt: number): void {
    for (let i = this.cashPickups.length - 1; i >= 0; i--) {
      const c = this.cashPickups[i];
      c.life -= dt;
      c.bobPhase += dt * 4.5;
      if (c.life <= 0) {
        this.cashPickups.splice(i, 1);
        continue;
      }
      if (Math.hypot(this.player.x - c.x, this.player.y - c.y) < 38) {
        this.player.cash += c.value;
        this.audio.playCash();
        this.spawnFloatingText(c.x, c.y - 16, `+₹${c.value}`, '#4ade80', 17);
        this.cashPickups.splice(i, 1);
      }
    }
  }

  private addWantedPoints(pts: number): void {
    this.wantedPoints = Math.min(500, this.wantedPoints + pts);
    const stars = Math.min(5, Math.floor(this.wantedPoints / 100));
    if (stars > this.wantedStars) {
      this.wantedStars = stars;
      this.showToast(`WANTED ${stars}★! Police Incoming`, '#ef4444');
    }
    this.wantedCooldownTimer = 0;
    this.wantedCooling = false;
  }

  private updateWantedSystem(dt: number): void {
    if (this.wantedStars <= 0) {
      this.wantedCooling = false;
      this.bustedTimer = 0;
      this.roadblocks = [];
      return;
    }

    const nearestPoliceDist = this.getNearestPoliceDistance();
    const outOfSight = nearestPoliceDist > POLICE_VISION_RADIUS;

    if (outOfSight) {
      this.wantedCooling = true;
      this.wantedCooldownTimer += dt;
      if (this.wantedCooldownTimer >= WANTED_COOL_SECONDS) {
        this.wantedCooldownTimer = 0;
        this.wantedStars -= 1;
        this.wantedPoints = this.wantedStars * 100;
        if (this.wantedStars === 0) {
          this.roadblocks = [];
          this.showToast('ESCAPED! Wanted Cleared', '#4ade80');
        }
      }
    } else {
      this.wantedCooling = false;
      this.wantedCooldownTimer = Math.max(0, this.wantedCooldownTimer - dt * 1.4);
    }

    // Spawn pursuing Police Jeeps up to limit (4★+ escalates force dramatically!)
    this.policeSpawnTimer -= dt;
    const activePoliceCars = this.vehicles.filter((v) => v.alive && v.driver === 'police').length;
    const maxPoliceCars = this.wantedStars >= 4 ? 7 : Math.min(5, this.wantedStars + 1);
    if (this.policeSpawnTimer <= 0 && activePoliceCars < maxPoliceCars) {
      this.policeSpawnTimer = Math.max(2.6, 8.5 - this.wantedStars * 1.2);
      const ang = Math.random() * Math.PI * 2;
      const sx = this.clamp(this.player.x + Math.cos(ang) * 620, 120, WORLD_SIZE - 120);
      const sy = this.clamp(this.player.y + Math.sin(ang) * 620, 120, WORLD_SIZE - 120);
      const safe = this.findClearSpot(sx, sy, 48);
      this.spawnVehicle('police', safe.x, safe.y, Math.atan2(this.player.y - safe.y, this.player.x - safe.x), 'police');
    }

    // 3★+ Police Roadblocks deployed ahead along the nearest road
    if (this.wantedStars >= 3) {
      this.roadblockSpawnTimer -= dt;
      const activeBarricades = this.roadblocks.filter((rb) => rb.alive).length;
      if (this.roadblockSpawnTimer <= 0 && activeBarricades < 3) {
        this.roadblockSpawnTimer = this.wantedStars >= 4 ? 10 : 14;
        this.spawnPoliceRoadblockAhead();
      }
    }
  }

  private spawnPoliceRoadblockAhead(): void {
    const pv = this.player.vehicleId ? this.vehicles.find((v) => v.id === this.player.vehicleId) : null;
    const heading = pv ? pv.angle : this.player.angle;
    const rawX = this.clamp(this.player.x + Math.cos(heading) * 660, 220, WORLD_SIZE - 220);
    const rawY = this.clamp(this.player.y + Math.sin(heading) * 660, 220, WORLD_SIZE - 220);

    // Snap near closest road intersection center axis so barricades cut across lanes cleanly
    let bestRx = ROAD_CENTERS[0];
    let bestRy = ROAD_CENTERS[0];
    for (const rc of ROAD_CENTERS) {
      if (Math.abs(rc - rawX) < Math.abs(bestRx - rawX)) bestRx = rc;
      if (Math.abs(rc - rawY) < Math.abs(bestRy - rawY)) bestRy = rc;
    }
    const horizontalBar = Math.abs(Math.sin(heading)) >= Math.abs(Math.cos(heading));
    const bx = horizontalBar ? bestRx : rawX;
    const by = horizontalBar ? rawY : bestRy;
    const angle = horizontalBar ? 0 : Math.PI / 2;

    if (this.isCircleBlocked(bx, by, 30)) return;
    // Place two striped steel barricades side-by-side with a slight gap
    const perpX = horizontalBar ? 1 : 0;
    const perpY = horizontalBar ? 0 : 1;
    for (const off of [-34, 34]) {
      this.roadblocks.push({
        id: nextId('rb'),
        x: bx + perpX * off,
        y: by + perpY * off,
        angle,
        w: 56,
        h: 14,
        hp: 80,
        alive: true,
      });
    }
    this.showToast('ROADBLOCK AHEAD!', '#38bdf8');
  }

  private updateRoadblocks(dt: number): void {
    for (let i = this.roadblocks.length - 1; i >= 0; i--) {
      const rb = this.roadblocks[i];
      if (!rb.alive) {
        this.roadblocks.splice(i, 1);
        continue;
      }
      // Clean up far-away roadblocks
      if (Math.hypot(rb.x - this.player.x, rb.y - this.player.y) > 1550) {
        this.roadblocks.splice(i, 1);
        continue;
      }
      // Vehicle collision breaks barricades into sparks & debris!
      for (const v of this.vehicles) {
        if (!v.alive || v.jumpZ > 16 || v.driver === 'police') continue;
        const d = Math.hypot(v.x - rb.x, v.y - rb.y);
        if (d < Math.max(v.width, v.length) * 0.45 + 24) {
          rb.alive = false;
          v.speed *= v.type === 'tank' || v.type === 'truck' ? 0.92 : 0.72;
          v.vx *= v.type === 'tank' || v.type === 'truck' ? 0.92 : 0.72;
          v.vy *= v.type === 'tank' || v.type === 'truck' ? 0.92 : 0.72;
          this.spawnBurst(rb.x, rb.y, '#ef4444', 10, 150);
          this.spawnBurst(rb.x, rb.y, '#fde047', 8, 125);
          if (v.driver === 'player') {
            this.addShake(0.1, 4.2);
            this.audio.playCrash(0.85);
            this.registerChaosEvent();
          }
          break;
        }
      }
    }
    void dt;
  }

  private updateBustedCheck(rawDt: number): void {
    if (this.mode !== 'PLAYING' || this.wantedStars <= 0 || this.player.godMode || this.weaponWheelOpen) {
      this.bustedTimer = Math.max(0, this.bustedTimer - rawDt * 1.6);
      return;
    }
    const pv = this.player.vehicleId ? this.vehicles.find((v) => v.id === this.player.vehicleId) : null;
    if (pv && pv.type === 'helicopter' && pv.jumpZ > 16) {
      this.bustedTimer = Math.max(0, this.bustedTimer - rawDt * 2);
      return;
    }
    const speed = pv ? Math.abs(pv.speed) : Math.hypot(this.player.vx, this.player.vy);
    const nearestCopDist = this.getNearestPoliceDistance();
    if (nearestCopDist < 72 && speed < 55) {
      this.bustedTimer += rawDt;
      if (this.bustedTimer >= 2.4) {
        this.bustedTimer = 0;
        this.player.vehicleId = null;
        const fine = Math.floor(this.player.cash * 0.12);
        this.player.cash = Math.max(0, Math.floor(this.player.cash) - fine);
        if (this.activeMission) {
          this.failActiveMission(`${this.activeMission.title} Failed!`);
        }
        if (fine > 0) {
          this.spawnFloatingText(this.player.x, this.player.y - 36, `-₹${fine} BAIL`, '#60a5fa', 18);
        }
        this.saveProgress();
        this.emitHud();
        this.audio.playBusted();
        this.setMode('BUSTED');
      }
    } else {
      this.bustedTimer = Math.max(0, this.bustedTimer - rawDt * 1.35);
    }
  }

  private getNearestPoliceDistance(): number {
    let best = 9999;
    for (const v of this.vehicles) {
      if (v.alive && v.driver === 'police') {
        best = Math.min(best, Math.hypot(v.x - this.player.x, v.y - this.player.y));
      }
    }
    for (const n of this.npcs) {
      if (n.alive && n.role === 'cop') {
        best = Math.min(best, Math.hypot(n.x - this.player.x, n.y - this.player.y));
      }
    }
    return best;
  }

  private countCops(): number {
    return this.npcs.filter((n) => n.alive && n.role === 'cop').length;
  }

  private panicNearbyNPCs(x: number, y: number, radius: number): void {
    for (const n of this.npcs) {
      if (n.alive && n.role === 'civilian' && Math.hypot(n.x - x, n.y - y) < radius) {
        n.panicTimer = 6.5;
      }
    }
  }

  // --- SPAWN HELPERS ---
  private spawnVehicle(type: VehicleType, x: number, y: number, angle: number, driver: Vehicle['driver']): Vehicle {
    const spec = VEHICLE_SPECS[type];
    const color = spec.colors[Math.floor(Math.random() * spec.colors.length)];
    const v: Vehicle = {
      id: nextId('veh'),
      type,
      x,
      y,
      vx: 0,
      vy: 0,
      angle,
      turretAngle: angle,
      speed: 0,
      width: spec.width,
      length: spec.length,
      color,
      accentColor: type === 'auto' ? '#16a34a' : type === 'police' ? '#1e3a8a' : type === 'bike' ? '#f59e0b' : '#f8fafc',
      hp: spec.hp,
      maxHp: spec.hp,
      maxSpeed: spec.maxSpeed,
      accel: spec.accel,
      turnSpeed: spec.turnSpeed,
      driver,
      alive: true,
      sirenPhase: Math.random() * Math.PI * 2,
      aiDir: 1,
      aiLaneAxis: 'h',
      aiRoadIndex: 0,
      jumpZ: 0,
      jumpVz: 0,
      boostTimer: 0,
      rampCooldown: 0,
      fireCooldown: 0,
      smokeTimer: 0,
      burnTimer: 0,
      braking: false,
      stuckTimer: 0,
      avoidTimer: 0,
      avoidDir: 1,
      neonEnabled: type === 'supercar',
      neonColor: type === 'supercar' ? '#06b6d4' : undefined,
    };
    this.vehicles.push(v);
    return v;
  }

  // --- RIVAL GANGS, TURF WARS & CHAOS COMBO HELPERS ---
  private initGangTurfs(): void {
    const bazZone = this.map.zones.find((z) => 2510 >= z.x && 2510 <= z.x + z.w && 790 >= z.y && 790 <= z.y + z.h);
    const cargoZone = this.map.zones.find((z) => 3370 >= z.x && 3370 <= z.x + z.w && 3370 >= z.y && 3370 <= z.y + z.h);

    this.turfs = [
      {
        id: 'bazaar_boys',
        name: 'Bazaar Boys',
        x: bazZone?.x ?? 2150,
        y: bazZone?.y ?? 430,
        w: bazZone?.w ?? 720,
        h: bazZone?.h ?? 720,
        bandanaColor: '#f97316',
        shirtColor: '#c2410c',
        captured: this.capturedTurfs.includes('bazaar_boys'),
        remainingMembers: 0,
        totalMembers: 5,
      },
      {
        id: 'cargo_mafia',
        name: 'Cargo Mafia',
        x: cargoZone?.x ?? 3010,
        y: cargoZone?.y ?? 3010,
        w: cargoZone?.w ?? 720,
        h: cargoZone?.h ?? 720,
        bandanaColor: '#a855f7',
        shirtColor: '#6b21a8',
        captured: this.capturedTurfs.includes('cargo_mafia'),
        remainingMembers: 0,
        totalMembers: 5,
      },
    ];

    for (const turf of this.turfs) {
      if (turf.captured) continue;
      let spawned = 0;
      const cx = turf.x + turf.w * 0.5;
      const cy = turf.y + turf.h * 0.5;
      for (let i = 0; i < turf.totalMembers; i++) {
        const ang = (i / turf.totalMembers) * Math.PI * 2;
        const px = cx + Math.cos(ang) * 195;
        const py = cy + Math.sin(ang) * 195;
        const spot = this.findClearSpot(px, py, 24);
        this.npcs.push({
          id: nextId('gang'),
          x: spot.x,
          y: spot.y,
          vx: 0,
          vy: 0,
          angle: Math.random() * Math.PI * 2,
          radius: 13,
          role: 'gang',
          gangId: turf.id,
          homeX: spot.x,
          homeY: spot.y,
          hostile: false,
          hp: 95,
          maxHp: 95,
          shirtColor: turf.shirtColor,
          skinColor: SKIN_TONES[i % SKIN_TONES.length],
          walkCycle: 0,
          fireCooldown: 0.6 + Math.random() * 0.5,
          panicTimer: 0,
          wanderTimer: 1 + Math.random() * 2,
          hitFlash: 0,
          alive: true,
        });
        spawned++;
      }
      turf.remainingMembers = spawned;
    }
  }

  private checkTurfCapture(gangId: GangId): void {
    const turf = this.turfs.find((t) => t.id === gangId);
    if (!turf || turf.captured) return;
    const alive = this.npcs.filter((n) => n.alive && n.role === 'gang' && n.gangId === gangId).length;
    turf.remainingMembers = alive;
    if (alive <= 0) {
      turf.captured = true;
      if (!this.capturedTurfs.includes(gangId)) {
        this.capturedTurfs.push(gangId);
      }
      this.player.cash += 1800;
      this.registerChaosEvent();
      this.saveProgress();
      this.audio.playCheatSuccess();
      this.showToast(`TURF CAPTURED! ${turf.name} +₹1,800`, '#4ade80');
      this.spawnFloatingText(this.player.x, this.player.y - 54, 'TURF CAPTURED! +₹1,800', '#4ade80', 22);
      this.spawnBurst(this.player.x, this.player.y, '#4ade80', 26, 200);
      this.emitHud();
    }
  }

  private getComboMultiplier(): number {
    if (this.comboLevel <= 1) return 1;
    // Balanced economy: softer ramp 1.25x, 1.5x, 1.75x, max 2x
    return Math.min(2, 1 + (this.comboLevel - 1) * 0.25);
  }

  private registerChaosEvent(): number {
    this.comboLevel = Math.min(5, this.comboLevel + 1);
    this.comboTimer = COMBO_WINDOW_SEC;
    return this.getComboMultiplier();
  }

  private updateComboTimer(dt: number): void {
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) {
        this.comboTimer = 0;
        this.comboLevel = 0;
      }
    }
  }

  private spawnInitialTraffic(count: number): void {
    const types: VehicleType[] = ['auto', 'sedan', 'hatchback', 'auto', 'sedan', 'bike', 'truck', 'hatchback'];
    for (let i = 0; i < count; i++) {
      const axis: 'h' | 'v' = i % 2 === 0 ? 'h' : 'v';
      const roadIdx = i % ROAD_CENTERS.length;
      const dir = Math.random() < 0.5 ? 1 : -1;
      const roadCenter = ROAD_CENTERS[roadIdx];
      const along = 250 + Math.random() * (WORLD_SIZE - 500);
      const x = axis === 'h' ? along : roadCenter + (dir > 0 ? -40 : 40);
      const y = axis === 'h' ? roadCenter + (dir > 0 ? 40 : -40) : along;
      const type = types[Math.floor(Math.random() * types.length)];
      const angle = axis === 'h' ? (dir > 0 ? 0 : Math.PI) : dir > 0 ? Math.PI / 2 : -Math.PI / 2;
      const v = this.spawnVehicle(type, x, y, angle, 'traffic');
      v.aiLaneAxis = axis;
      v.aiRoadIndex = roadIdx;
      v.aiDir = dir;
      v.speed = v.maxSpeed * 0.4;
    }
  }

  private spawnInitialCivilians(count: number): void {
    for (let i = 0; i < count; i++) {
      this.spawnRandomCivilian();
    }
  }

  private spawnRandomCivilian(): void {
    for (let attempt = 0; attempt < 10; attempt++) {
      const x = 180 + Math.random() * (WORLD_SIZE - 360);
      const y = 180 + Math.random() * (WORLD_SIZE - 360);
      if (!this.isCircleBlocked(x, y, 16)) {
        this.npcs.push({
          id: nextId('civ'),
          x,
          y,
          vx: 0,
          vy: 0,
          angle: Math.random() * Math.PI * 2,
          radius: 11,
          role: 'civilian',
          hp: 40,
          maxHp: 40,
          shirtColor: CIVILIAN_SHIRTS[Math.floor(Math.random() * CIVILIAN_SHIRTS.length)],
          skinColor: SKIN_TONES[Math.floor(Math.random() * SKIN_TONES.length)],
          walkCycle: Math.random() * 10,
          fireCooldown: 0,
          panicTimer: 0,
          wanderTimer: 1 + Math.random() * 3,
          hitFlash: 0,
          alive: true,
        });
        return;
      }
    }
  }

  private spawnCop(x: number, y: number): void {
    this.npcs.push({
      id: nextId('cop'),
      x,
      y,
      vx: 0,
      vy: 0,
      angle: 0,
      radius: 12,
      role: 'cop',
      hp: 85,
      maxHp: 85,
      shirtColor: '#c29d67', // Classic Khaki uniform!
      skinColor: SKIN_TONES[Math.floor(Math.random() * SKIN_TONES.length)],
      walkCycle: 0,
      fireCooldown: 0.7,
      panicTimer: 0,
      wanderTimer: 2,
      hitFlash: 0,
      alive: true,
    });
  }

  private findNearestEnterableVehicle(maxDist: number): Vehicle | null {
    let best: Vehicle | null = null;
    let bestDist = maxDist;
    for (const v of this.vehicles) {
      if (!v.alive || v.driver === 'player') continue;
      const d = Math.hypot(v.x - this.player.x, v.y - this.player.y);
      if (d < bestDist) {
        bestDist = d;
        best = v;
      }
    }
    return best;
  }

  private findClearSpotNearPlayer(dist: number): { x: number; y: number } {
    for (let i = 0; i < 8; i++) {
      const ang = this.player.angle + (i * Math.PI) / 4;
      const sx = this.clamp(this.player.x + Math.cos(ang) * dist, 100, WORLD_SIZE - 100);
      const sy = this.clamp(this.player.y + Math.sin(ang) * dist, 100, WORLD_SIZE - 100);
      if (!this.isCircleBlocked(sx, sy, 46)) return { x: sx, y: sy };
    }
    return { x: this.player.x + dist, y: this.player.y };
  }

  private findClearSpot(x: number, y: number, r: number): { x: number; y: number } {
    if (!this.isCircleBlocked(x, y, r)) return { x, y };
    for (let dist = 40; dist <= 220; dist += 40) {
      for (let i = 0; i < 8; i++) {
        const ang = (i * Math.PI) / 4;
        const tx = this.clamp(x + Math.cos(ang) * dist, 80, WORLD_SIZE - 80);
        const ty = this.clamp(y + Math.sin(ang) * dist, 80, WORLD_SIZE - 80);
        if (!this.isCircleBlocked(tx, ty, r)) return { x: tx, y: ty };
      }
    }
    return { x, y };
  }

  private isCircleBlocked(cx: number, cy: number, r: number): boolean {
    for (const b of this.map.buildings) {
      if (circleIntersectsRect(cx, cy, r, b.x, b.y, b.w, b.h)) return true;
    }
    const f = this.map.park;
    if (Math.hypot(cx - f.fountainX, cy - f.fountainY) < f.fountainR + r) return true;
    // KeepLake oval softly solid
    const lk = this.map.lake;
    const lx = (cx - lk.cx) / (lk.rx + r);
    const ly = (cy - lk.cy) / (lk.ry + r);
    if (lx * lx + ly * ly < 1) return true;
    return false;
  }

  private resolveWorldCollision(
    x: number,
    y: number,
    r: number
  ): { x: number; y: number; hit: boolean; nx: number; ny: number } {
    let rx = x;
    let ry = y;
    let hit = false;
    let nx = 0;
    let ny = 0;

    for (let iter = 0; iter < 2; iter++) {
      let moved = false;
      for (const b of this.map.buildings) {
        const res = resolveCircleRect(rx, ry, r, b.x, b.y, b.w, b.h);
        if (res.hit) {
          rx += res.pushX;
          ry += res.pushY;
          hit = true;
          moved = true;
          nx = res.nx;
          ny = res.ny;
        }
      }

      // Central Park fountain solid circle collision
      const f = this.map.park;
      const fdx = rx - f.fountainX;
      const fdy = ry - f.fountainY;
      const fd = Math.hypot(fdx, fdy);
      const fMin = f.fountainR + r;
      if (fd < fMin && fd > 0.001) {
        const fnx = fdx / fd;
        const fny = fdy / fd;
        rx += fnx * (fMin - fd);
        ry += fny * (fMin - fd);
        hit = true;
        moved = true;
        nx = fnx;
        ny = fny;
      }

      // Lakefront Park elliptical water boundary push-out
      const lk = this.map.lake;
      const lrx = lk.rx + r;
      const lry = lk.ry + r;
      const lnx = (rx - lk.cx) / lrx;
      const lny = (ry - lk.cy) / lry;
      const lDist = Math.hypot(lnx, lny);
      if (lDist < 1 && lDist > 0.0001) {
        const px = lk.cx + (lnx / lDist) * lrx;
        const py = lk.cy + (lny / lDist) * lry;
        rx = px;
        ry = py;
        hit = true;
        moved = true;
        nx = lnx / lDist;
        ny = lny / lDist;
      }

      rx = this.clamp(rx, r, WORLD_SIZE - r);
      ry = this.clamp(ry, r, WORLD_SIZE - r);
      if (!moved) break;
    }

    return { x: rx, y: ry, hit, nx, ny };
  }

  // --- EFFECTS HELPERS ---
  private addShake(duration: number, mag: number): void {
    // Inject a smooth velocity impulse into the harmonic camera spring
    const angle = Math.random() * Math.PI * 2;
    const scale = Math.min(1.2, Math.max(0.35, duration / 0.14));
    const impulse = mag * 20 * scale;
    this.shakeVx = this.clamp(this.shakeVx + Math.cos(angle) * impulse, -180, 180);
    this.shakeVy = this.clamp(this.shakeVy + Math.sin(angle) * impulse, -180, 180);
  }

  private pushParticle(p: Particle): void {
    const cap = this.graphicsQuality === 'low' ? MAX_PARTICLES_LOW : MAX_PARTICLES_HIGH;
    if (this.particles.length >= cap) {
      this.particles.shift();
    }
    this.particles.push(p);
  }

  private spawnBurst(x: number, y: number, color: string, count: number, speed: number): void {
    if (!this.inView(x, y, 120)) return;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = (0.3 + Math.random() * 0.7) * speed;
      this.pushParticle({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        size: 3 + Math.random() * 4,
        grow: -4,
        alpha: 1,
        life: 0.28 + Math.random() * 0.2,
        maxLife: 0.48,
        color,
        kind: 'spark',
      });
    }
  }

  private spawnMuzzleFlash(x: number, y: number, color: string, size: number): void {
    this.pushParticle({
      x,
      y,
      vx: 0,
      vy: 0,
      size,
      grow: 40,
      alpha: 0.95,
      life: 0.08,
      maxLife: 0.08,
      color,
      kind: 'muzzle',
    });
  }

  private spawnFloatingText(x: number, y: number, text: string, color: string, size = 16): void {
    if (this.floatingTexts.length >= MAX_FLOATING_TEXTS) {
      this.floatingTexts.shift();
    }
    this.floatingTexts.push({
      x,
      y,
      vy: -54,
      text,
      color,
      life: 1.25,
      maxLife: 1.25,
      size,
    });
  }

  private addSkidMark(x1: number, y1: number, x2: number, y2: number, width = 4.5): void {
    this.skidMarks.push({ x1, y1, x2, y2, alpha: 0.46, width, color: '#0f172a' });
    if (this.skidMarks.length > MAX_SKIDS) {
      this.skidMarks.shift();
    }
  }

  private updateParticles(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      if (pt.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= Math.exp(-3 * dt);
      pt.vy *= Math.exp(-3 * dt);
      pt.size = Math.max(0.5, pt.size + pt.grow * dt);
    }
  }

  private updateSkidMarks(dt: number): void {
    for (let i = this.skidMarks.length - 1; i >= 0; i--) {
      this.skidMarks[i].alpha -= dt * 0.04;
      if (this.skidMarks[i].alpha <= 0) this.skidMarks.splice(i, 1);
    }
  }

  private updateFloatingTexts(dt: number): void {
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.life -= dt;
      ft.y += ft.vy * dt;
      ft.vy *= 0.96;
      if (ft.life <= 0) this.floatingTexts.splice(i, 1);
    }
  }

  private initRain(): void {
    this.rainDrops = [];
    for (let i = 0; i < MAX_RAIN_HIGH; i++) {
      this.rainDrops.push({
        x: Math.random() * 1600,
        y: Math.random() * 900,
        len: 14 + Math.random() * 18,
        speed: 680 + Math.random() * 240,
      });
    }
  }

  private updateRain(dt: number): void {
    if (this.weather !== 'rain') {
      this.lightningAlpha = 0;
      if (this.rainSplashes.length > 0) this.rainSplashes = [];
      return;
    }

    const activeDrops = this.graphicsQuality === 'low' ? MAX_RAIN_LOW : MAX_RAIN_HIGH;
    for (let i = 0; i < activeDrops && i < this.rainDrops.length; i++) {
      const d = this.rainDrops[i];
      d.x -= d.speed * 0.25 * dt;
      d.y += d.speed * dt;
      if (d.y > this.viewH + 20) {
        d.y = -20;
        d.x = Math.random() * (this.viewW + 200);
      }
      if (d.x < -20) {
        d.x = this.viewW + 20;
      }
    }

    // Ground raindrop splash rings (scaled down on LOW graphics)
    const maxSplashes = this.graphicsQuality === 'low' ? 12 : 34;
    if (this.rainSplashes.length < maxSplashes && Math.random() < (this.graphicsQuality === 'low' ? 0.55 : 0.85)) {
      const hw = this.viewW / (2 * this.camZoom);
      const hh = this.viewH / (2 * this.camZoom);
      this.rainSplashes.push({
        x: this.camX + (Math.random() - 0.5) * hw * 2,
        y: this.camY + (Math.random() - 0.5) * hh * 2,
        r: 2,
        maxR: 11 + Math.random() * 9,
        alpha: 0.45,
      });
    }
    for (let i = this.rainSplashes.length - 1; i >= 0; i--) {
      const sp = this.rainSplashes[i];
      sp.r += dt * 36;
      sp.alpha -= dt * 1.15;
      if (sp.alpha <= 0 || sp.r >= sp.maxR) {
        this.rainSplashes.splice(i, 1);
      }
    }

    // Occasional monsoon lightning flash + rolling thunder audio
    if (this.lightningAlpha > 0) {
      this.lightningAlpha = Math.max(0, this.lightningAlpha - dt * 2.4);
    }
    this.lightningTimer -= dt;
    if (this.lightningTimer <= 0) {
      this.lightningTimer = 7 + Math.random() * 9;
      this.lightningAlpha = 0.72;
      if (this.mode === 'PLAYING') {
        this.audio.playThunder();
      }
    }
  }

  private clamp(v: number, min: number, max: number): number {
    return Math.max(min, Math.min(max, v));
  }

  private normalizeAngle(a: number): number {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }

  // --- HUD SNAPSHOT ---
  private emitHud(): void {
    const pv = this.player.vehicleId ? this.vehicles.find((v) => v.id === this.player.vehicleId) : null;
    const near = !pv ? this.findNearestEnterableVehicle(105) : null;
    const now = Date.now();
    const vipRem = !this.vipState.lifetime && this.vipState.tempExpiresAt > now ? this.vipState.tempExpiresAt - now : null;

    const gpsDist = this.waypoint
      ? Math.round(Math.hypot(this.waypoint.x - this.player.x, this.waypoint.y - this.player.y) / 4)
      : 0;

    const cashInt = Math.floor(this.player.cash);
    const hpInt = Math.ceil(this.player.hp);
    const armorInt = Math.ceil(this.player.armor);
    const speedKmh = pv ? Math.round(Math.abs(pv.speed) * 0.24) : 0;
    const vehHpInt = pv ? Math.max(0, Math.ceil(pv.hp)) : 0;
    const missionTimeInt =
      this.activeMission && this.activeMission.timeLeft !== null ? Math.max(0, Math.ceil(this.activeMission.timeLeft)) : -1;
    const comboMult = this.getComboMultiplier();
    const driftCash = this.driftCashAccum >= 20 ? Math.round(this.driftCashAccum * comboMult) : 0;
    const cooldownProg = this.wantedCooling ? Math.round(Math.min(1, this.wantedCooldownTimer / WANTED_COOL_SECONDS) * 20) : 0;
    const comboProg = this.comboLevel >= 2 ? Math.round(Math.max(0, Math.min(1, this.comboTimer / COMBO_WINDOW_SEC)) * 20) : 0;
    const vipSec = vipRem !== null ? Math.ceil(vipRem / 1000) : -1;
    const zoneName = this.getCurrentZoneName();
    const specialInt = Math.round(this.specialEnergy);
    const bustedInt = Math.round(Math.min(1, this.bustedTimer / 2.4) * 20);
    const sig = `${hpInt}|${armorInt}|${specialInt}|${this.specialActive ? 1 : 0}|${this.weaponWheelOpen ? 1 : 0}|${this.outfitId}|${bustedInt}|${cashInt}|${this.player.weapon}|${this.player.unlockedWeapons.length}|${this.wantedStars}|${this.wantedCooling ? 1 : 0}|${cooldownProg}|${pv ? pv.type : ''}|${vehHpInt}|${speedKmh}|${near ? near.type : ''}|${this.weather}|${this.player.godMode ? 1 : 0}|${this.player.superJump ? 1 : 0}|${this.audio.isMuted() ? 1 : 0}|${this.toastText ?? ''}|${vipSec}|${this.vipState.lifetime ? 1 : 0}|${zoneName}|${this.waypoint ? gpsDist : -1}|${this.activeMission ? `${this.activeMission.kind}:${this.activeMission.progress}:${missionTimeInt}:${this.activeMission.objective}` : ''}|${this.missionsCompleted}|${this.audio.isRadioOn() ? 1 : 0}|${comboMult}|${comboProg}|${driftCash}|${this.graphicsQuality}|${this.capturedTurfs.length}`;
    if (sig === this.lastHudSig) return;
    this.lastHudSig = sig;

    this.onHudUpdate({
      hp: hpInt,
      maxHp: this.player.maxHp,
      armor: armorInt,
      maxArmor: this.player.maxArmor,
      specialEnergy: specialInt,
      specialActive: this.specialActive,
      weaponWheelOpen: this.weaponWheelOpen,
      outfitId: this.outfitId,
      bustedProgress: Math.min(1, this.bustedTimer / 2.4),
      cash: cashInt,
      weapon: this.player.weapon,
      unlockedWeapons: [...this.player.unlockedWeapons],
      wantedStars: this.wantedStars,
      wantedHeat: (this.wantedPoints % 100) / 100,
      wantedCooling: this.wantedCooling,
      wantedCooldownProgress: this.wantedCooling ? Math.min(1, this.wantedCooldownTimer / WANTED_COOL_SECONDS) : 0,
      inVehicle: Boolean(pv),
      vehicleType: pv ? pv.type : null,
      vehicleHp: vehHpInt,
      vehicleMaxHp: pv ? pv.maxHp : 1,
      speedKmh,
      nearVehicle: Boolean(near),
      nearVehicleName: near ? VEHICLE_SPECS[near.type].label : null,
      weather: this.weather,
      godMode: this.player.godMode,
      superJump: this.player.superJump,
      muted: this.audio.isMuted(),
      toastText: this.toastText,
      toastColor: this.toastColor,
      vipRemainingMs: vipRem,
      isLifetimeVip: this.vipState.lifetime,
      zoneName,
      hasWaypoint: Boolean(this.waypoint),
      waypointLabel: this.waypoint ? this.waypoint.label : null,
      gpsDistanceM: gpsDist,
      activeMission: this.activeMission
        ? {
            kind: this.activeMission.kind,
            title: this.activeMission.title,
            objective: this.activeMission.objective,
            reward: this.activeMission.reward,
            progress: this.activeMission.progress,
            target: this.activeMission.target,
            timeLeft: missionTimeInt >= 0 ? missionTimeInt : null,
            storyMissionId: this.activeMission.storyMissionId,
          }
        : null,
      missionsCompleted: this.missionsCompleted,
      radioOn: this.audio.isRadioOn(),
      comboMultiplier: comboMult,
      comboProgress: this.comboLevel >= 2 ? Math.max(0, Math.min(1, this.comboTimer / COMBO_WINDOW_SEC)) : 0,
      activeDriftCash: driftCash,
      graphicsQuality: this.graphicsQuality,
      capturedTurfs: [...this.capturedTurfs],
    });
  }

  private getCurrentZoneName(): string {
    const px = this.player.x;
    const py = this.player.y;
    for (const z of this.map.zones) {
      if (px >= z.x && px <= z.x + z.w && py >= z.y && py <= z.y + z.h) {
        return z.name;
      }
    }
    return 'DOWNTOWN';
  }

  // --- RENDERING ---
  private render(): void {
    const ctx = this.ctx;
    const w = this.viewW;
    const h = this.viewH;

    // Warm sunlit dusty earth base around city blocks (cached tileable texture)
    const patterns = getCityPatterns(ctx);
    ctx.fillStyle = this.weather === 'night' ? '#1b202b' : '#d2c2a3';
    ctx.fillRect(0, 0, w, h);

    // Camera transform with smooth dynamic speed zoom & spring-damped shake
    const sx = this.shakeX;
    const sy = this.shakeY;
    const zoom = this.camZoom;

    ctx.save();
    ctx.translate(w / 2 + sx, h / 2 + sy);
    ctx.scale(zoom, zoom);
    ctx.translate(-this.camX, -this.camY);

    // Tileable world earth/dust texture behind city blocks
    const earthPat = this.weather === 'night' ? patterns.earthNight : patterns.earth;
    if (earthPat) {
      const vw = w / zoom + 200;
      const vh = h / zoom + 200;
      ctx.fillStyle = earthPat;
      ctx.fillRect(this.camX - vw / 2, this.camY - vh / 2, vw, vh);
    }

    this.drawRoadsAndSidewalks(ctx);
    this.drawSpeedBreakers(ctx);
    this.drawPark(ctx);
    this.drawLake(ctx);
    this.drawStadium(ctx);
    this.drawAirport(ctx);
    this.drawPetrolLot(ctx, this.map.petrolCenter, 'DESI PETROL');
    this.drawPetrolLot(ctx, this.map.petrolCenter2, 'HIGHWAY PETROL');
    this.drawTurfZones(ctx);
    this.drawBenches(ctx);
    this.drawRamps(ctx);
    this.drawSkidMarks(ctx);
    this.drawRainSplashes(ctx);
    this.drawStreetPropsAndAnimals(ctx);
    this.drawCashPickups(ctx);
    this.drawFuelBarrels(ctx);
    for (const rb of this.roadblocks) {
      if (rb.alive && this.inView(rb.x, rb.y, 70)) {
        drawRoadblockBarricade(ctx, rb.x, rb.y, rb.w, rb.h, rb.angle, this.timeElapsed);
      }
    }

    // Highlight ring around nearest enterable vehicle when on foot
    if (!this.player.vehicleId && this.mode === 'PLAYING') {
      const near = this.findNearestEnterableVehicle(105);
      if (near) {
        const pulse = 1 + Math.sin(this.timeElapsed * 7) * 0.08;
        const r = (Math.max(near.width, near.length) * 0.58 + 8) * pulse;
        ctx.save();
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 3.5;
        ctx.setLineDash([10, 6]);
        ctx.beginPath();
        ctx.arc(near.x, near.y, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.font = 'bold 14px "Barlow Condensed", sans-serif';
        ctx.textAlign = 'center';
        ctx.strokeStyle = 'rgba(0,0,0,0.85)';
        ctx.lineWidth = 4;
        ctx.strokeText(`ENTER ${VEHICLE_SPECS[near.type].label.toUpperCase()}`, near.x, near.y - r - 8);
        ctx.fillStyle = '#fde047';
        ctx.fillText(`ENTER ${VEHICLE_SPECS[near.type].label.toUpperCase()}`, near.x, near.y - r - 8);
        ctx.restore();
      }
    }

    // NPCs (viewport-culled)
    for (const n of this.npcs) {
      if (this.inView(n.x, n.y, 40)) this.drawNPC(ctx, n);
    }

    // Player on foot
    if (!this.player.vehicleId) {
      this.drawPlayer(ctx);
    }

    // Reuse buffers to avoid per-frame array allocations / GC stutters
    const groundVehicles = this.groundVehBuf;
    const airborneVehicles = this.airVehBuf;
    groundVehicles.length = 0;
    airborneVehicles.length = 0;
    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      if (!this.inView(v.x, v.y, 140)) continue;
      if (v.type === 'helicopter' && v.jumpZ > 10) airborneVehicles.push(v);
      else groundVehicles.push(v);
    }
    if (groundVehicles.length > 1) {
      groundVehicles.sort((a, b) => a.jumpZ - b.jumpZ);
    }
    for (let i = 0; i < groundVehicles.length; i++) {
      this.drawVehicle(ctx, groundVehicles[i]);
    }

    this.drawProjectiles(ctx);
    this.drawBuildings(ctx);
    this.drawTrees(ctx);
    this.drawOverheadPolesAndWires(ctx);

    // Airborne helicopters fly cleanly OVER buildings & trees!
    for (let i = 0; i < airborneVehicles.length; i++) {
      this.drawVehicle(ctx, airborneVehicles[i]);
    }

    // GPS Waypoint ground beacon & glowing directional arrow around player
    this.drawGpsOverlay(ctx);

    this.drawParticles(ctx);
    this.drawFloatingTexts(ctx);

    // City boundary wall border
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 18;
    ctx.strokeRect(0, 0, WORLD_SIZE, WORLD_SIZE);

    ctx.restore();

    // Weather & Time atmospheric overlays
    if (this.weather === 'night') {
      this.drawNightLighting(ctx, sx, sy, zoom);
    } else if (this.weather === 'rain') {
      ctx.fillStyle = 'rgba(15, 28, 46, 0.34)';
      ctx.fillRect(0, 0, w, h);
      this.drawRainHeadlightBeams(ctx, sx, sy, zoom);
      this.drawRain(ctx);
      if (this.lightningAlpha > 0.01) {
        ctx.fillStyle = `rgba(226, 232, 240, ${(this.lightningAlpha * 0.55).toFixed(3)})`;
        ctx.fillRect(0, 0, w, h);
      }
    }

    // GTA 5 Special Ability (Bullet Time) warm golden screen wash & subtle border
    if (this.specialActive) {
      ctx.fillStyle = 'rgba(250, 204, 21, 0.14)';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(253, 224, 71, 0.55)';
      ctx.lineWidth = 6;
      ctx.strokeRect(3, 3, w - 6, h - 6);
    }

    // Wasted / Busted slow-motion grey cinematic tint
    if (this.wastedGrayAlpha > 0.01) {
      ctx.save();
      ctx.globalCompositeOperation = 'saturation';
      ctx.fillStyle = `rgba(128, 128, 128, ${this.wastedGrayAlpha.toFixed(2)})`;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
      ctx.fillStyle = `rgba(15, 23, 42, ${(this.wastedGrayAlpha * 0.34).toFixed(2)})`;
      ctx.fillRect(0, 0, w, h);
    }
  }

  private inView(x: number, y: number, margin: number): boolean {
    const hw = this.viewW / (2 * this.camZoom) + margin;
    const hh = this.viewH / (2 * this.camZoom) + margin;
    return x > this.camX - hw && x < this.camX + hw && y > this.camY - hh && y < this.camY + hh;
  }

  private drawRoadsAndSidewalks(ctx: CanvasRenderingContext2D): void {
    const rw = this.map.roadWidth;
    const sw = this.map.sidewalkWidth;
    const patterns = getCityPatterns(ctx);

    // Dusty concrete-slab sidewalks (cached pattern)
    ctx.fillStyle = patterns.sidewalk ?? '#c5b8a2';
    for (const pos of ROAD_CENTERS) {
      ctx.fillRect(pos - rw / 2 - sw, 0, rw + sw * 2, WORLD_SIZE);
      ctx.fillRect(0, pos - rw / 2 - sw, WORLD_SIZE, rw + sw * 2);
    }

    // Textured aggregate asphalt (dry/wet cached pattern)
    const roadFill = (this.weather === 'rain' ? patterns.asphaltWet : patterns.asphaltDry) ?? (this.weather === 'rain' ? '#2c3440' : '#353c47');
    ctx.fillStyle = roadFill;
    for (const pos of ROAD_CENTERS) {
      ctx.fillRect(pos - rw / 2, 0, rw, WORLD_SIZE);
      ctx.fillRect(0, pos - rw / 2, WORLD_SIZE, rw);
    }

    // Worn subtle tyre-track bands along lanes + dusty gutter edge
    ctx.fillStyle = this.weather === 'rain' ? 'rgba(12, 16, 24, 0.2)' : 'rgba(18, 22, 28, 0.16)';
    for (const pos of ROAD_CENTERS) {
      // Twin wheel wear bands for left & right lanes
      ctx.fillRect(pos - rw * 0.34, 0, 14, WORLD_SIZE);
      ctx.fillRect(pos - rw * 0.18, 0, 14, WORLD_SIZE);
      ctx.fillRect(pos + rw * 0.1, 0, 14, WORLD_SIZE);
      ctx.fillRect(pos + rw * 0.26, 0, 14, WORLD_SIZE);

      ctx.fillRect(0, pos - rw * 0.34, WORLD_SIZE, 14);
      ctx.fillRect(0, pos - rw * 0.18, WORLD_SIZE, 14);
      ctx.fillRect(0, pos + rw * 0.1, WORLD_SIZE, 14);
      ctx.fillRect(0, pos + rw * 0.26, WORLD_SIZE, 14);
    }

    // Weathered sandy dust drift hugging curb edges
    ctx.fillStyle = 'rgba(184, 158, 120, 0.16)';
    for (const pos of ROAD_CENTERS) {
      ctx.fillRect(pos - rw / 2, 0, 12, WORLD_SIZE);
      ctx.fillRect(pos + rw / 2 - 12, 0, 12, WORLD_SIZE);
      ctx.fillRect(0, pos - rw / 2, WORLD_SIZE, 12);
      ctx.fillRect(0, pos + rw / 2 - 12, WORLD_SIZE, 12);
    }

    // Curb lines (weathered stone edge)
    ctx.strokeStyle = '#9ca3af';
    ctx.lineWidth = 3;
    for (const pos of ROAD_CENTERS) {
      ctx.beginPath();
      ctx.moveTo(pos - rw / 2, 0);
      ctx.lineTo(pos - rw / 2, WORLD_SIZE);
      ctx.moveTo(pos + rw / 2, 0);
      ctx.lineTo(pos + rw / 2, WORLD_SIZE);
      ctx.moveTo(0, pos - rw / 2);
      ctx.lineTo(WORLD_SIZE, pos - rw / 2);
      ctx.moveTo(0, pos + rw / 2);
      ctx.lineTo(WORLD_SIZE, pos + rw / 2);
      ctx.stroke();
    }

    // Slightly weathered yellow center dividers
    ctx.strokeStyle = 'rgba(234, 179, 8, 0.78)';
    ctx.lineWidth = 4;
    ctx.setLineDash([28, 24]);
    for (const pos of ROAD_CENTERS) {
      ctx.beginPath();
      ctx.moveTo(pos, 0);
      ctx.lineTo(pos, WORLD_SIZE);
      ctx.moveTo(0, pos);
      ctx.lineTo(WORLD_SIZE, pos);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // Deterministic tar repair patches, cracks, and oil stains (culled!)
    const lowGfx = this.graphicsQuality === 'low';
    if (!lowGfx) {
      for (const rp of this.cityDecor.patches) {
        if (!this.inView(rp.x, rp.y, 70)) continue;
        ctx.save();
        ctx.translate(rp.x, rp.y);
        ctx.rotate(rp.angle);
        if (rp.kind === 'patch') {
          ctx.fillStyle = rp.shade;
          ctx.globalAlpha = 0.55;
          ctx.fillRect(-rp.w / 2, -rp.h / 2, rp.w, rp.h);
          ctx.strokeStyle = 'rgba(10, 14, 20, 0.5)';
          ctx.lineWidth = 1;
          ctx.strokeRect(-rp.w / 2, -rp.h / 2, rp.w, rp.h);
          ctx.globalAlpha = 1;
        } else if (rp.kind === 'stain') {
          ctx.fillStyle = 'rgba(12, 16, 20, 0.22)';
          ctx.beginPath();
          ctx.ellipse(0, 0, rp.w * 0.48, rp.h * 0.45, 0, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.strokeStyle = 'rgba(12, 15, 20, 0.58)';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(-rp.w * 0.5, 0);
          ctx.lineTo(-rp.w * 0.12, rp.h * 0.28);
          ctx.lineTo(rp.w * 0.2, -rp.h * 0.22);
          ctx.lineTo(rp.w * 0.5, rp.h * 0.15);
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    // Intersections, Stop-Lines, Manholes & Zebra Crossings
    for (const vx of ROAD_CENTERS) {
      for (const hy of ROAD_CENTERS) {
        if (!this.inView(vx, hy, rw)) continue;
        // Clear center box
        ctx.fillStyle = roadFill;
        ctx.fillRect(vx - rw / 2 + 2, hy - rw / 2 + 2, rw - 4, rw - 4);

        // Wet rain sheen reflection inside intersections
        if (this.weather === 'rain') {
          ctx.fillStyle = 'rgba(148, 163, 184, 0.09)';
          ctx.fillRect(vx - rw / 2 + 10, hy - rw / 2 + 10, rw - 20, rw - 20);
        }

        // Intersection manhole cover
        ctx.fillStyle = '#1e293b';
        ctx.beginPath();
        ctx.arc(vx + 22, hy - 18, 8.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#64748b';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.fillStyle = '#334155';
        ctx.fillRect(vx + 17, hy - 19, 10, 2);

        // Crisp worn white stop-lines before zebra crossings
        ctx.fillStyle = 'rgba(241, 245, 249, 0.56)';
        ctx.fillRect(vx - rw / 2 + 6, hy - rw / 2 - 30, rw / 2 - 12, 4);
        ctx.fillRect(vx + 6, hy + rw / 2 + 26, rw / 2 - 12, 4);
        ctx.fillRect(vx - rw / 2 - 30, hy + 6, 4, rw / 2 - 12);
        ctx.fillRect(vx + rw / 2 + 26, hy - rw / 2 + 6, 4, rw / 2 - 12);

        // Slightly worn zebra stripes on all 4 approaches
        ctx.fillStyle = 'rgba(241, 245, 249, 0.72)';
        for (let s = -rw / 2 + 16; s <= rw / 2 - 22; s += 20) {
          ctx.fillRect(vx + s, hy - rw / 2 - 24, 11, 20);
          ctx.fillRect(vx + s, hy + rw / 2 + 4, 11, 20);
          ctx.fillRect(vx - rw / 2 - 24, hy + s, 20, 11);
          ctx.fillRect(vx + rw / 2 + 4, hy + s, 20, 11);
        }
      }
    }

    // Subtle rain sheen streaks along asphalt lanes
    if (this.weather === 'rain') {
      ctx.fillStyle = 'rgba(186, 230, 253, 0.06)';
      for (const pos of ROAD_CENTERS) {
        ctx.fillRect(pos - rw * 0.25, 0, rw * 0.5, WORLD_SIZE);
        ctx.fillRect(0, pos - rw * 0.25, WORLD_SIZE, rw * 0.5);
      }
    }
  }

  private drawStreetPropsAndAnimals(ctx: CanvasRenderingContext2D): void {
    const lowGfx = this.graphicsQuality === 'low';
    for (const p of this.cityDecor.props) {
      if (lowGfx && p.kind === 'poster_board') continue;
      if (!this.inView(p.x, p.y, 48)) continue;
      drawStreetProp(ctx, p, this.timeElapsed);
    }
    for (const a of this.cityDecor.animals) {
      if (!this.inView(a.x, a.y, 40)) continue;
      drawStreetAnimal(ctx, a, this.timeElapsed);
    }
  }

  private drawOverheadPolesAndWires(ctx: CanvasRenderingContext2D): void {
    if (this.graphicsQuality === 'low') return;
    // Sagging overhead electric wires (subtle translucent so never obscure gameplay!)
    ctx.save();
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.36)';
    ctx.lineWidth = 1.2;
    for (const w of this.cityDecor.wires) {
      const mx = (w.x1 + w.x2) * 0.5;
      const my = (w.y1 + w.y2) * 0.5;
      if (!this.inView(mx, my, Math.max(Math.abs(w.x2 - w.x1), Math.abs(w.y2 - w.y1)) * 0.55 + 40)) continue;
      const isVert = Math.abs(w.y2 - w.y1) > Math.abs(w.x2 - w.x1);
      for (let i = 0; i < w.count; i++) {
        const off = (i - (w.count - 1) * 0.5) * 6;
        ctx.beginPath();
        if (isVert) {
          ctx.moveTo(w.x1 + off, w.y1);
          ctx.quadraticCurveTo(mx + off + w.sag, my + 4, w.x2 + off, w.y2);
        } else {
          ctx.moveTo(w.x1, w.y1 + off);
          ctx.quadraticCurveTo(mx + 4, my + off + w.sag, w.x2, w.y2 + off);
        }
        ctx.stroke();
      }
    }
    ctx.restore();

    // Concrete electric poles with cross-arms
    for (const pole of this.cityDecor.poles) {
      if (!this.inView(pole.x, pole.y, 30)) continue;
      // Pole shadow
      ctx.strokeStyle = 'rgba(0,0,0,0.22)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(pole.x, pole.y);
      ctx.lineTo(pole.x + 12, pole.y + 14);
      ctx.stroke();
      // Crossbar
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      if (pole.axis === 'v') {
        ctx.moveTo(pole.x - 10, pole.y);
        ctx.lineTo(pole.x + 10, pole.y);
      } else {
        ctx.moveTo(pole.x, pole.y - 10);
        ctx.lineTo(pole.x, pole.y + 10);
      }
      ctx.stroke();
      // Pole cap
      ctx.fillStyle = '#64748b';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(pole.x, pole.y, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  private drawSpeedBreakers(ctx: CanvasRenderingContext2D): void {
    for (const sb of this.map.speedBreakers) {
      if (!this.inView(sb.x + sb.w / 2, sb.y + sb.h / 2, 120)) continue;
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(sb.x, sb.y, sb.w, sb.h);
      ctx.fillStyle = '#facc15';
      if (sb.orientation === 'v') {
        for (let y = sb.y + 4; y < sb.y + sb.h - 6; y += 22) {
          ctx.fillRect(sb.x + 2, y, sb.w - 4, 10);
        }
      } else {
        for (let x = sb.x + 4; x < sb.x + sb.w - 6; x += 22) {
          ctx.fillRect(x, sb.y + 2, 10, sb.h - 4);
        }
      }
    }
  }

  private drawPark(ctx: CanvasRenderingContext2D): void {
    const pk = this.map.park;
    const patterns = getCityPatterns(ctx);

    // Textured lush park grass (cached tileable canvas)
    ctx.fillStyle = patterns.grass ?? '#3a7d3c';
    ctx.fillRect(pk.x, pk.y, pk.w, pk.h);

    // Subtle shaded border hedge rim around park perimeter
    ctx.strokeStyle = 'rgba(20, 56, 22, 0.52)';
    ctx.lineWidth = 10;
    ctx.strokeRect(pk.x + 5, pk.y + 5, pk.w - 10, pk.h - 10);

    // Natural dirt paths, curved trails, pebbles & scattered park litter
    drawParkDetails(ctx, pk, this.graphicsQuality === 'low');

    // Fountain cast shadow + beveled stone rim
    ctx.fillStyle = 'rgba(9, 13, 22, 0.34)';
    ctx.beginPath();
    ctx.arc(pk.fountainX + 6, pk.fountainY + 7, pk.fountainR + 12, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#cbd5e1';
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(pk.fountainX, pk.fountainY, pk.fountainR + 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Inner stone rim shadow & deep water
    ctx.fillStyle = '#0369a1';
    ctx.beginPath();
    ctx.arc(pk.fountainX, pk.fountainY, pk.fountainR, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0ea5e9';
    ctx.beginPath();
    ctx.arc(pk.fountainX + 2, pk.fountainY + 2, pk.fountainR - 5, 0, Math.PI * 2);
    ctx.fill();

    // Animated water ripples
    const pulse = (Math.sin(this.timeElapsed * 3.5) + 1) * 0.5;
    ctx.strokeStyle = 'rgba(224,242,254,0.58)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(pk.fountainX, pk.fountainY, 16 + pulse * 26, 0, Math.PI * 2);
    ctx.stroke();

    // Center stone nozzle pedestal
    ctx.fillStyle = '#94a3b8';
    ctx.beginPath();
    ctx.arc(pk.fountainX, pk.fountainY, 9, 0, Math.PI * 2);
    ctx.fill();

    // Park label
    ctx.fillStyle = 'rgba(255,255,255,0.44)';
    ctx.font = 'bold 20px "Barlow Condensed", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('CENTRAL PARK', pk.fountainX, pk.y + 44);
  }

  private drawLake(ctx: CanvasRenderingContext2D): void {
    const lk = this.map.lake;
    if (!this.inView(lk.cx, lk.cy, Math.max(lk.w, lk.h))) return;
    const patterns = getCityPatterns(ctx);
    // Textured park lawn base
    ctx.fillStyle = patterns.grass ?? '#3a7d3c';
    ctx.fillRect(lk.x, lk.y, lk.w, lk.h);
    // Soft wet mud edge & sandy rim
    ctx.fillStyle = 'rgba(120, 92, 58, 0.45)';
    ctx.beginPath();
    ctx.ellipse(lk.cx, lk.cy, lk.rx + 28, lk.ry + 28, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#d4be8e';
    ctx.beginPath();
    ctx.ellipse(lk.cx, lk.cy, lk.rx + 18, lk.ry + 18, 0, 0, Math.PI * 2);
    ctx.fill();
    // Outer shallow water
    ctx.fillStyle = '#0284c7';
    ctx.beginPath();
    ctx.ellipse(lk.cx, lk.cy, lk.rx, lk.ry, 0, 0, Math.PI * 2);
    ctx.fill();
    // Deep water core
    ctx.fillStyle = '#0369a1';
    ctx.beginPath();
    ctx.ellipse(lk.cx, lk.cy, lk.rx * 0.72, lk.ry * 0.72, 0, 0, Math.PI * 2);
    ctx.fill();
    // Animated shimmer ripples
    const wave = (Math.sin(this.timeElapsed * 2.2) + 1) * 0.5;
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.35)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(lk.cx, lk.cy, lk.rx * (0.35 + wave * 0.25), lk.ry * (0.35 + wave * 0.25), 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.font = 'bold 18px "Barlow Condensed", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('LAKEFRONT PARK', lk.cx, lk.y + 34);
  }

  private drawStadium(ctx: CanvasRenderingContext2D): void {
    const st = this.map.stadium;
    if (!this.inView(st.cx, st.cy, Math.max(st.w, st.h))) return;
    // Outer concrete concourse
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(st.x, st.y, st.w, st.h);
    // Lush green cricket maidan oval
    ctx.fillStyle = '#15803d';
    ctx.beginPath();
    ctx.ellipse(st.cx, st.cy, st.rx, st.ry, 0, 0, Math.PI * 2);
    ctx.fill();
    // Mowed inner grass ring
    ctx.fillStyle = '#16a34a';
    ctx.beginPath();
    ctx.ellipse(st.cx, st.cy, st.rx * 0.78, st.ry * 0.78, 0, 0, Math.PI * 2);
    ctx.fill();
    // White boundary rope
    ctx.strokeStyle = 'rgba(248, 250, 252, 0.9)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(st.cx, st.cy, st.rx - 10, st.ry - 10, 0, 0, Math.PI * 2);
    ctx.stroke();
    // 30-yard dashed circle
    ctx.setLineDash([8, 8]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(st.cx, st.cy, st.rx * 0.48, st.ry * 0.48, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    // Brown center cricket pitch + creases
    ctx.fillStyle = '#d6b98b';
    ctx.fillRect(st.cx - 46, st.cy - 14, 92, 28);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.strokeRect(st.cx - 38, st.cy - 11, 8, 22);
    ctx.strokeRect(st.cx + 30, st.cy - 11, 8, 22);
    // Stumps
    ctx.fillStyle = '#facc15';
    ctx.fillRect(st.cx - 34, st.cy - 5, 2, 10);
    ctx.fillRect(st.cx + 32, st.cy - 5, 2, 10);
  }

  private drawAirport(ctx: CanvasRenderingContext2D): void {
    const ap = this.map.airport;
    if (!this.inView(ap.x + ap.w / 2, ap.y + ap.h / 2, ap.w * 0.7)) return;

    // Airport grass apron around runway
    ctx.fillStyle = '#4d7c0f';
    ctx.fillRect(ap.x, ap.y, ap.w, ap.h);

    // Asphalt runway surface
    ctx.fillStyle = this.weather === 'rain' ? '#1e293b' : '#27303d';
    ctx.fillRect(ap.runwayX, ap.runwayY, ap.runwayW, ap.runwayH);
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 4;
    ctx.strokeRect(ap.runwayX + 4, ap.runwayY + 4, ap.runwayW - 8, ap.runwayH - 8);

    // White centerline dashes
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 5;
    ctx.setLineDash([36, 26]);
    ctx.beginPath();
    ctx.moveTo(ap.runwayX + 120, ap.runwayY + ap.runwayH / 2);
    ctx.lineTo(ap.runwayX + ap.runwayW - 120, ap.runwayY + ap.runwayH / 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Threshold piano-key bars at both ends
    ctx.fillStyle = '#f8fafc';
    for (let y = ap.runwayY + 18; y < ap.runwayY + ap.runwayH - 22; y += 22) {
      ctx.fillRect(ap.runwayX + 14, y, 42, 12);
      ctx.fillRect(ap.runwayX + ap.runwayW - 56, y, 42, 12);
    }

    // 09 / 27 runway numbers
    ctx.save();
    ctx.fillStyle = 'rgba(248, 250, 252, 0.9)';
    ctx.font = 'bold 46px "Barlow Condensed", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.save();
    ctx.translate(ap.runwayX + 100, ap.runwayY + ap.runwayH / 2);
    ctx.rotate(Math.PI / 2);
    ctx.fillText('09', 0, 0);
    ctx.restore();
    ctx.save();
    ctx.translate(ap.runwayX + ap.runwayW - 100, ap.runwayY + ap.runwayH / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText('27', 0, 0);
    ctx.restore();
    ctx.restore();

    // Glowing runway edge lights at night/rain
    if (this.weather === 'night' || this.weather === 'rain') {
      ctx.fillStyle = '#38bdf8';
      for (let x = ap.runwayX + 40; x < ap.runwayX + ap.runwayW - 30; x += 90) {
        ctx.beginPath();
        ctx.arc(x, ap.runwayY + 8, 4, 0, Math.PI * 2);
        ctx.arc(x, ap.runwayY + ap.runwayH - 8, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Supercar parking pad highlight on airport apron
    const sc = ap.supercarSpawn;
    ctx.strokeStyle = '#06b6d4';
    ctx.lineWidth = 3;
    ctx.strokeRect(sc.x - 56, sc.y - 34, 112, 68);

    // Airport Helipad H circle for Desi Chopper
    const hp = ap.heliPad;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
    ctx.beginPath();
    ctx.arc(hp.x, hp.y, 58, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 52px "Barlow Condensed", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('H', hp.x, hp.y + 2);
  }

  private drawBenches(ctx: CanvasRenderingContext2D): void {
    for (const bn of this.map.benches) {
      if (!this.inView(bn.x, bn.y, 40)) continue;
      ctx.save();
      ctx.translate(bn.x, bn.y);
      ctx.rotate(bn.angle);
      ctx.fillStyle = 'rgba(0,0,0,0.24)';
      ctx.fillRect(-16, -4, 34, 12);
      ctx.fillStyle = '#78350f';
      ctx.fillRect(-17, -6, 34, 10);
      ctx.fillStyle = '#a16207';
      ctx.fillRect(-16, -5, 32, 3);
      ctx.fillRect(-16, 0, 32, 3);
      ctx.restore();
    }
  }

  private drawRainSplashes(ctx: CanvasRenderingContext2D): void {
    if (this.weather !== 'rain' || this.rainSplashes.length === 0) return;
    ctx.lineWidth = 1.5;
    for (const sp of this.rainSplashes) {
      ctx.strokeStyle = `rgba(224, 242, 254, ${Math.max(0, sp.alpha).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, sp.r, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  private drawPetrolLot(ctx: CanvasRenderingContext2D, pc: { x: number; y: number }, label: string): void {
    if (!this.inView(pc.x, pc.y, 260)) return;
    ctx.fillStyle = '#64748b';
    ctx.fillRect(pc.x - 210, pc.y - 165, 420, 290);
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 4;
    ctx.setLineDash([12, 10]);
    ctx.strokeRect(pc.x - 196, pc.y - 150, 392, 260);
    ctx.setLineDash([]);

    ctx.fillStyle = 'rgba(250, 204, 21, 0.85)';
    ctx.font = 'bold 16px "Barlow Condensed", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`DANGER: ${label}`, pc.x - 40, pc.y + 98);
  }

  private drawRamps(ctx: CanvasRenderingContext2D): void {
    for (const r of this.map.ramps) {
      const cx = r.x + r.w / 2;
      const cy = r.y + r.h / 2;
      if (!this.inView(cx, cy, 80)) continue;

      const isVertical = Math.abs(Math.sin(r.angle)) > 0.5;
      const drawW = isVertical ? r.h : r.w;
      const drawH = isVertical ? r.w : r.h;

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(r.angle);

      // Shadow
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.fillRect(-drawW / 2 + 4, -drawH / 2 + 6, drawW, drawH);

      // Ramp body gradient
      const grad = ctx.createLinearGradient(-drawW / 2, 0, drawW / 2, 0);
      grad.addColorStop(0, '#9a3412');
      grad.addColorStop(1, '#facc15');
      ctx.fillStyle = grad;
      ctx.fillRect(-drawW / 2, -drawH / 2, drawW, drawH);

      // Chevron boost arrows
      ctx.strokeStyle = '#111827';
      ctx.lineWidth = 5;
      for (const offset of [-22, 2, 26]) {
        ctx.beginPath();
        ctx.moveTo(offset - 10, -18);
        ctx.lineTo(offset + 8, 0);
        ctx.lineTo(offset - 10, 18);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  private drawSkidMarks(ctx: CanvasRenderingContext2D): void {
    for (const sm of this.skidMarks) {
      if (!this.inView(sm.x1, sm.y1, 40)) continue;
      ctx.strokeStyle = `rgba(15, 23, 42, ${sm.alpha.toFixed(2)})`;
      ctx.lineWidth = sm.width;
      ctx.beginPath();
      ctx.moveTo(sm.x1, sm.y1);
      ctx.lineTo(sm.x2, sm.y2);
      ctx.stroke();
    }
  }

  private drawCashPickups(ctx: CanvasRenderingContext2D): void {
    for (const c of this.cashPickups) {
      const bob = Math.sin(c.bobPhase) * 3;
      ctx.save();
      ctx.translate(c.x, c.y + bob);
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.fillRect(-10, -5 + 6, 22, 14);
      ctx.fillStyle = '#16a34a';
      ctx.strokeStyle = '#bbf7d0';
      ctx.lineWidth = 2;
      ctx.fillRect(-11, -7, 22, 14);
      ctx.strokeRect(-11, -7, 22, 14);
      ctx.fillStyle = '#fef08a';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('₹', 0, 0);
      ctx.restore();
    }
  }

  private drawFuelBarrels(ctx: CanvasRenderingContext2D): void {
    for (const b of this.map.barrels) {
      if (!b.alive) {
        // Scorch mark on ground while respawning
        ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.radius + 8, 0, Math.PI * 2);
        ctx.fill();
        continue;
      }

      const blink = b.fuseTimer > 0 && Math.floor(this.timeElapsed * 20) % 2 === 0;
      // Shadow
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath();
      ctx.arc(b.x + 4, b.y + 5, b.radius, 0, Math.PI * 2);
      ctx.fill();

      // Red tank body
      ctx.fillStyle = blink ? '#fef08a' : '#dc2626';
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#7f1d1d';
      ctx.lineWidth = 3;
      ctx.stroke();

      // Hazard cap
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(b.x, b.y, 6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawBuildings(ctx: CanvasRenderingContext2D): void {
    const halfW = this.viewW / (2 * this.camZoom) + 110;
    const halfH = this.viewH / (2 * this.camZoom) + 110;
    const isNight = this.weather === 'night';

    // Cull & sort back-to-front by distance from camera so tall 2.5D roofs overlap correctly
    const visible = this.map.buildings.filter(
      (b) =>
        b.x + b.w >= this.camX - halfW &&
        b.x <= this.camX + halfW &&
        b.y + b.h >= this.camY - halfH &&
        b.y <= this.camY + halfH
    );
    visible.sort((a, b) => {
      const da = (a.x + a.w * 0.5 - this.camX) ** 2 + (a.y + a.h * 0.5 - this.camY) ** 2;
      const db = (b.x + b.w * 0.5 - this.camX) ** 2 + (b.y + b.h * 0.5 - this.camY) ** 2;
      return db - da;
    });

    const shadeHex = (hex: string, factor: number): string => {
      const h = hex.replace('#', '');
      if (h.length !== 6) return hex;
      const r = Math.min(255, Math.max(0, Math.round(parseInt(h.slice(0, 2), 16) * factor)));
      const g = Math.min(255, Math.max(0, Math.round(parseInt(h.slice(2, 4), 16) * factor)));
      const b = Math.min(255, Math.max(0, Math.round(parseInt(h.slice(4, 6), 16) * factor)));
      return `rgb(${r},${g},${b})`;
    };

    const drawSideWindows = (
      x1: number,
      y1: number,
      x2: number,
      y2: number,
      tx1: number,
      ty1: number,
      tx2: number,
      ty2: number,
      bId: string,
      cols: number,
      rows: number
    ) => {
      for (let r = 0; r < rows; r++) {
        const v0 = 0.18 + (r / rows) * 0.68;
        const v1 = v0 + 0.42 / rows;
        for (let c = 0; c < cols; c++) {
          const u0 = 0.08 + (c / cols) * 0.84;
          const u1 = u0 + 0.46 / cols;
          const hash = (bId.charCodeAt(0) * 13 + r * 7 + c * 11) % 5;
          const lit = isNight ? hash !== 0 : hash === 0;
          ctx.fillStyle = isNight
            ? lit
              ? 'rgba(254, 240, 138, 0.92)'
              : 'rgba(15, 23, 42, 0.72)'
            : lit
              ? 'rgba(186, 230, 253, 0.55)'
              : 'rgba(15, 23, 42, 0.42)';

          const ax = x1 + (x2 - x1) * u0 + (tx1 + (tx2 - tx1) * u0 - (x1 + (x2 - x1) * u0)) * v0;
          const ay = y1 + (y2 - y1) * u0 + (ty1 + (ty2 - ty1) * u0 - (y1 + (y2 - y1) * u0)) * v0;
          const bx = x1 + (x2 - x1) * u1 + (tx1 + (tx2 - tx1) * u1 - (x1 + (x2 - x1) * u1)) * v0;
          const by = y1 + (y2 - y1) * u1 + (ty1 + (ty2 - ty1) * u1 - (y1 + (y2 - y1) * u1)) * v0;
          const cx = x1 + (x2 - x1) * u1 + (tx1 + (tx2 - tx1) * u1 - (x1 + (x2 - x1) * u1)) * v1;
          const cy = y1 + (y2 - y1) * u1 + (ty1 + (ty2 - ty1) * u1 - (y1 + (y2 - y1) * u1)) * v1;
          const dx = x1 + (x2 - x1) * u0 + (tx1 + (tx2 - tx1) * u0 - (x1 + (x2 - x1) * u0)) * v1;
          const dy = y1 + (y2 - y1) * u0 + (ty1 + (ty2 - ty1) * u0 - (y1 + (y2 - y1) * u0)) * v1;

          ctx.beginPath();
          ctx.moveTo(ax, ay);
          ctx.lineTo(bx, by);
          ctx.lineTo(cx, cy);
          ctx.lineTo(dx, dy);
          ctx.closePath();
          ctx.fill();
        }
      }
    };

    for (const b of visible) {
      const cx = b.x + b.w * 0.5;
      const cy = b.y + b.h * 0.5;
      const depth = b.height * 0.044;
      const ox = this.clamp((cx - this.camX) * depth, -62, 62);
      const oy = this.clamp((cy - this.camY) * depth, -62, 62);

      const rx = b.x + ox;
      const ry = b.y + oy;

      // Multi-layered grounded cast shadow for stronger building depth
      const shOffX = 12 + b.height * 4.5;
      const shOffY = 14 + b.height * 5;
      ctx.fillStyle = 'rgba(9, 13, 22, 0.16)';
      ctx.fillRect(b.x + shOffX + 7, b.y + shOffY + 8, b.w, b.h);
      ctx.fillStyle = 'rgba(9, 13, 22, 0.3)';
      ctx.fillRect(b.x + shOffX, b.y + shOffY, b.w, b.h);

      // Draw 3D extruded side walls that face the camera
      const wallDark = shadeHex(b.color, 0.62);
      const wallMid = shadeHex(b.color, 0.78);
      const rows = b.kind === 'kiosk' || b.kind === 'petrol_canopy' ? 1 : Math.min(3, Math.max(1, Math.round(b.height)));

      // Left wall visible when roof offsets right
      if (ox > 0.5) {
        ctx.fillStyle = wallDark;
        ctx.beginPath();
        ctx.moveTo(b.x, b.y);
        ctx.lineTo(rx, ry);
        ctx.lineTo(rx, ry + b.h);
        ctx.lineTo(b.x, b.y + b.h);
        ctx.closePath();
        ctx.fill();
        drawSideWindows(b.x, b.y, b.x, b.y + b.h, rx, ry, rx, ry + b.h, b.id, Math.max(2, Math.floor(b.h / 65)), rows);
      }
      // Right wall visible when roof offsets left
      if (ox < -0.5) {
        ctx.fillStyle = wallDark;
        ctx.beginPath();
        ctx.moveTo(b.x + b.w, b.y);
        ctx.lineTo(rx + b.w, ry);
        ctx.lineTo(rx + b.w, ry + b.h);
        ctx.lineTo(b.x + b.w, b.y + b.h);
        ctx.closePath();
        ctx.fill();
        drawSideWindows(b.x + b.w, b.y, b.x + b.w, b.y + b.h, rx + b.w, ry, rx + b.w, ry + b.h, b.id, Math.max(2, Math.floor(b.h / 65)), rows);
      }
      // Top wall visible when roof offsets down
      if (oy > 0.5) {
        ctx.fillStyle = wallMid;
        ctx.beginPath();
        ctx.moveTo(b.x, b.y);
        ctx.lineTo(b.x + b.w, b.y);
        ctx.lineTo(rx + b.w, ry);
        ctx.lineTo(rx, ry);
        ctx.closePath();
        ctx.fill();
        drawSideWindows(b.x, b.y, b.x + b.w, b.y, rx, ry, rx + b.w, ry, b.id, Math.max(2, Math.floor(b.w / 68)), rows);
      }
      // Bottom wall visible when roof offsets up
      if (oy < -0.5) {
        ctx.fillStyle = wallMid;
        ctx.beginPath();
        ctx.moveTo(b.x, b.y + b.h);
        ctx.lineTo(b.x + b.w, b.y + b.h);
        ctx.lineTo(rx + b.w, ry + b.h);
        ctx.lineTo(rx, ry + b.h);
        ctx.closePath();
        ctx.fill();
        drawSideWindows(b.x, b.y + b.h, b.x + b.w, b.y + b.h, rx, ry + b.h, rx + b.w, ry + b.h, b.id, Math.max(2, Math.floor(b.w / 68)), rows);
      }

      // Roof outer parapet / railing wall with beveled 3D coping edge
      ctx.fillStyle = b.color;
      ctx.fillRect(rx, ry, b.w, b.h);

      // Sunlit top-left coping highlight & shadowed bottom-right rim on outer parapet
      ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.fillRect(rx, ry, b.w, 3);
      ctx.fillRect(rx, ry, 3, b.h);
      ctx.fillStyle = 'rgba(9, 13, 22, 0.38)';
      ctx.fillRect(rx, ry + b.h - 3, b.w, 3);
      ctx.fillRect(rx + b.w - 3, ry, 3, b.h);

      // Crisp dark outer roof edge outline
      ctx.strokeStyle = 'rgba(9, 13, 22, 0.65)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(rx + 0.5, ry + 0.5, b.w - 1, b.h - 1);

      // Roof inner surface + varied Indian roof clutter + deep AO wall shadows
      ctx.fillStyle = b.roofColor;
      ctx.fillRect(rx + 10, ry + 10, b.w - 20, b.h - 20);
      drawDetailedRoof(ctx, b, rx, ry, this.timeElapsed, this.graphicsQuality === 'low');

      // Parapet railing / trim border + sharp recessed inner wall edge
      ctx.strokeStyle = b.trimColor;
      ctx.lineWidth = 3.5;
      ctx.strokeRect(rx + 10, ry + 10, b.w - 20, b.h - 20);
      ctx.strokeStyle = 'rgba(9, 13, 22, 0.48)';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(rx + 11.5, ry + 11.5, b.w - 23, b.h - 23);

      // Subtle stadium stand seating lines
      if (b.kind === 'stadium_stand') {
        ctx.strokeStyle = 'rgba(30, 58, 138, 0.35)';
        ctx.lineWidth = 2;
        if (b.w > b.h) {
          for (let y = ry + 20; y < ry + b.h - 14; y += 10) {
            ctx.beginPath();
            ctx.moveTo(rx + 14, y);
            ctx.lineTo(rx + b.w - 14, y);
            ctx.stroke();
          }
        } else {
          for (let x = rx + 20; x < rx + b.w - 14; x += 10) {
            ctx.beginPath();
            ctx.moveTo(x, ry + 14);
            ctx.lineTo(x, ry + b.h - 14);
            ctx.stroke();
          }
        }
      }

      // Rooftop AC unit with crisp cast shadow & bevel
      if (b.hasAc && b.w > 90 && b.h > 90) {
        ctx.fillStyle = 'rgba(9, 13, 22, 0.42)';
        ctx.fillRect(rx + 28, ry + 29, 24, 18);
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(rx + 24, ry + 24, 24, 18);
        ctx.fillStyle = 'rgba(255,255,255,0.28)';
        ctx.fillRect(rx + 25, ry + 25, 22, 2.5);
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 1.2;
        ctx.strokeRect(rx + 24, ry + 24, 24, 18);
        ctx.fillStyle = '#334155';
        ctx.beginPath();
        ctx.arc(rx + 36, ry + 33, 6, 0, Math.PI * 2);
        ctx.fill();
      }

      // Special landmark rooftop details
      const rcx = rx + b.w * 0.5;
      const rcy = ry + b.h * 0.5 - 10;
      if (b.kind === 'hospital') {
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(rcx - 12, rcy - 34, 24, 68);
        ctx.fillRect(rcx - 34, rcy - 12, 68, 24);
      } else if (b.kind === 'police_station') {
        ctx.fillStyle = '#1d4ed8';
        ctx.beginPath();
        ctx.arc(rcx, rcy, 34, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 4;
        ctx.stroke();
        ctx.fillStyle = '#f8fafc';
        ctx.font = 'bold 34px "Barlow Condensed", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('P', rcx, rcy + 2);
      } else if (b.kind === 'atc_tower') {
        // Spinning ATC radar bar + beacon
        ctx.fillStyle = '#1e293b';
        ctx.beginPath();
        ctx.arc(rcx, rcy + 10, 32, 0, Math.PI * 2);
        ctx.fill();
        ctx.save();
        ctx.translate(rcx, rcy + 10);
        ctx.rotate(this.timeElapsed * 1.4);
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(-26, -3, 52, 6);
        ctx.restore();
        ctx.fillStyle = Math.sin(this.timeElapsed * 6) > 0 ? '#ef4444' : '#7f1d1d';
        ctx.beginPath();
        ctx.arc(rcx, rcy + 10, 6, 0, Math.PI * 2);
        ctx.fill();
      }

      // Authentic painted Hindi signboard for mapped shops/landmarks, else English label
      if (b.label && HINDI_SIGN_MAP[b.label]) {
        drawHindiSignboard(ctx, b, rx, ry);
      } else if (b.label) {
        ctx.fillStyle = b.kind === 'petrol_canopy' ? '#b91c1c' : b.kind === 'atc_tower' ? '#f8fafc' : '#0f172a';
        ctx.font = 'bold 16px "Barlow Condensed", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(b.label, rx + b.w / 2, ry + b.h - 24);
      }
    }
  }

  private drawTrees(ctx: CanvasRenderingContext2D): void {
    for (let i = 0; i < this.map.trees.length; i++) {
      const t = this.map.trees[i];
      if (!this.inView(t.x, t.y, t.r + 28)) continue;
      const spr = getTreeSprite(t.shade, i);
      const drawSize = t.r * 2.95;
      const half = drawSize * 0.5;
      ctx.drawImage(spr.canvas, t.x - half, t.y - half, drawSize, drawSize);
    }
  }

  private drawPlayer(ctx: CanvasRenderingContext2D): void {
    const p = this.player;
    const speed = Math.hypot(p.vx, p.vy);
    const moving = Math.min(1, speed / 90);
    // +40% bigger on screen than previous 1.32 scale (collision radius stays untouched!)
    const visualScale = 1.85 * (1 + p.jumpZ * 0.007);

    // Subtle soft ground locator ring framing feet so hero pops cleanly
    if (!p.godMode) {
      const pulse = 29 + Math.sin(this.timeElapsed * 4.2) * 2;
      ctx.save();
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.45)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, pulse, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Broad-shouldered cached soft shadow rotated to match player facing
    const sh = getSoftShadowSprite(32, 46, 14);
    const shScale = Math.max(0.68, 1 - p.jumpZ * 0.005);
    ctx.save();
    ctx.translate(p.x + 6 + p.jumpZ * 0.3, p.y + 8 + p.jumpZ * 0.3);
    ctx.rotate(p.angle);
    ctx.scale(shScale, shScale);
    ctx.drawImage(sh.canvas, -sh.ox, -sh.oy, sh.w, sh.h);
    ctx.restore();

    ctx.save();
    ctx.translate(p.x, p.y - p.jumpZ * 0.5);
    ctx.scale(visualScale, visualScale);

    // God mode golden aura
    if (p.godMode) {
      const glow = 19 + Math.sin(this.timeElapsed * 8) * 3;
      const grad = ctx.createRadialGradient(0, 0, 5, 0, 0, glow + 9);
      grad.addColorStop(0, 'rgba(250, 204, 21, 0.55)');
      grad.addColorStop(1, 'rgba(250, 204, 21, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, glow + 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(0, 0, glow, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.rotate(p.angle);

    const stride = Math.sin(p.walkCycle) * 7.2 * moving;
    const armSwing = Math.sin(p.walkCycle) * 4.8 * moving;
    const twist = Math.sin(p.walkCycle) * 0.08 * moving;
    const flash = p.hitFlash > 0;
    const outfit = this.getCurrentOutfit();
    const skinTone = flash ? '#ffffff' : outfit.skinTone;
    const skinDark = flash ? '#ffffff' : outfit.skinDark;
    const jacketMain = flash ? '#ffffff' : outfit.jacketMain;
    const jacketDark = flash ? '#e2e8f0' : outfit.jacketDark;
    const jacketLight = flash ? '#ffffff' : outfit.jacketLight;

    // 1. CLEARLY SEPARATED LEGS & SNEAKERS (striding outside the narrow waist/chest!)
    const drawLegAndShoe = (side: -1 | 1, stepX: number) => {
      const ly = side * 5.8;
      // Jeans thigh/knee stretching from hip to shoe
      ctx.fillStyle = flash ? '#e2e8f0' : outfit.pants;
      ctx.strokeStyle = '#090d16';
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.roundRect(Math.min(0, stepX) - 3.2, ly - 2.9, Math.abs(stepX) + 6.4, 5.8, 2.5);
      ctx.fill();
      ctx.stroke();
      // Denim crease line
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
      ctx.lineWidth = 0.6;
      ctx.beginPath();
      ctx.moveTo(stepX - 1, ly);
      ctx.lineTo(stepX + 2, ly);
      ctx.stroke();
      // High-top white & red Desi sneaker peeking clearly out
      const sx = stepX + (stepX >= 0 ? 1.5 : -2);
      ctx.fillStyle = '#f8fafc';
      ctx.strokeStyle = '#090d16';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.roundRect(sx - 2.6, ly - 2.6, 7.6, 5.2, 2.2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = outfit.shoeAccent;
      ctx.fillRect(sx + 1.4, ly - 2.1, 2.2, 4.2);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(sx - 1.2, ly - 2.1, 1.4, 4.2);
    };
    // Back leg behind torso first, front leg second
    if (stride >= 0) {
      drawLegAndShoe(-1, -stride);
      drawLegAndShoe(1, stride);
    } else {
      drawLegAndShoe(1, stride);
      drawLegAndShoe(-1, -stride);
    }

    // Subtle human shoulder counter-twist when walking
    ctx.rotate(twist);

    // 2. CLEARLY DEFINED ARMS (shoulder sleeves -> elbows -> bare forearms -> fists!)
    // Left arm swinging naturally outside left shoulder
    const lx = -armSwing * 0.7;
    ctx.fillStyle = jacketDark;
    ctx.strokeStyle = '#090d16';
    ctx.lineWidth = 0.9;
    // Upper sleeve from shoulder out to elbow
    ctx.beginPath();
    ctx.roundRect(lx - 3.6, -13.8, 7.2, 5.6, 2.6);
    ctx.fill();
    ctx.stroke();
    // Bare brown forearm extending forward from elbow
    ctx.fillStyle = skinTone;
    ctx.beginPath();
    ctx.roundRect(lx + 1.2, -13.5, 6.2, 3.8, 1.8);
    ctx.fill();
    ctx.stroke();
    // Clenched fist
    ctx.beginPath();
    ctx.arc(lx + 7.2, -11.6, 2.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Right arm extended forward gripping weapon (with punch recoil animation!)
    const punchOffset = p.punchAnim > 0 ? Math.sin(p.punchAnim * 18) * 7.5 : 0;
    const rx = 2.4 + punchOffset + armSwing * 0.18;
    // Upper right sleeve
    ctx.fillStyle = jacketDark;
    ctx.beginPath();
    ctx.roundRect(rx - 4.2, 8.2, 7.8, 5.6, 2.6);
    ctx.fill();
    ctx.stroke();
    // Forearm reaching toward weapon grip
    ctx.fillStyle = skinTone;
    ctx.beginPath();
    ctx.roundRect(rx + 1.6, 9.2, 6.8, 3.8, 1.8);
    ctx.fill();
    ctx.stroke();
    // Right hand
    ctx.beginPath();
    ctx.arc(rx + 8.4, 10.6, 2.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 3. Detailed weapon held clearly out in front
    ctx.save();
    ctx.translate(rx + 8.6, 9.8);
    if (p.weapon === 'pistol') {
      ctx.fillStyle = '#334155';
      ctx.strokeStyle = '#090d16';
      ctx.lineWidth = 0.7;
      ctx.fillRect(0, -1.5, 10.5, 3);
      ctx.strokeRect(0, -1.5, 10.5, 3);
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(2, -0.9, 6, 1.1);
    } else if (p.weapon === 'shotgun') {
      ctx.fillStyle = '#78350f';
      ctx.strokeStyle = '#1c1917';
      ctx.lineWidth = 0.7;
      ctx.fillRect(-5, -1.7, 12, 3.4);
      ctx.strokeRect(-5, -1.7, 12, 3.4);
      ctx.fillStyle = '#64748b';
      ctx.fillRect(5.5, -1.8, 11.5, 3.6);
      ctx.strokeRect(5.5, -1.8, 11.5, 3.6);
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(6, -1.1, 10.5, 0.9);
      ctx.fillRect(6, 0.25, 10.5, 0.9);
    } else if (p.weapon === 'hmg') {
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.arc(3.5, 2.8, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(-3.5, -2.2, 21, 4.4);
      ctx.strokeRect(-3.5, -2.2, 21, 4.4);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(1.5, 1.2, 3.5, 1.1);
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(15, -1.2, 5, 2.4);
    } else if (p.weapon === 'laser') {
      ctx.fillStyle = '#1e293b';
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.roundRect(-2, -2.2, 16.5, 4.4, 1.6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(3.5, -1.2, 8.5, 2.4);
      ctx.fillStyle = '#e0f2fe';
      ctx.fillRect(12.5, -0.9, 3.8, 1.8);
    }
    ctx.restore();

    // 4. BROAD FLAT SHOULDERS & JACKET CHEST (trapezoid — zero-gradient fast shading)
    ctx.fillStyle = jacketMain;
    ctx.strokeStyle = '#090d16';
    ctx.lineWidth = 1.15;
    ctx.beginPath();
    ctx.moveTo(-4.8, -10.8);
    ctx.quadraticCurveTo(0, -12.6, 4.4, -10.2);
    ctx.lineTo(5.6, -5.2);
    ctx.lineTo(5.6, 5.2);
    ctx.lineTo(4.4, 10.2);
    ctx.quadraticCurveTo(0, 12.6, -4.8, 10.8);
    ctx.quadraticCurveTo(-6.2, 0, -4.8, -10.8);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = jacketLight;
    ctx.fillRect(-3.6, -10.4, 7.2, 4.6);
    ctx.fillStyle = jacketDark;
    ctx.fillRect(-3.6, 5.8, 7.2, 4.6);
    ctx.stroke();

    // Shoulder pads / crisp gold Desi trim along lapels & collar
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.moveTo(2.4, -3.5);
    ctx.lineTo(5.6, -3);
    ctx.lineTo(5.6, 3);
    ctx.lineTo(2.4, 3.5);
    ctx.closePath();
    ctx.fill();
    // Outfit accent collar & shoulder stitching
    ctx.strokeStyle = outfit.trim;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(-3.2, -10.5);
    ctx.lineTo(2.6, -10.2);
    ctx.moveTo(-3.2, 10.5);
    ctx.lineTo(2.6, 10.2);
    ctx.moveTo(-2.6, -5.4);
    ctx.lineTo(4.2, -3.6);
    ctx.moveTo(-2.6, 5.4);
    ctx.lineTo(4.2, 3.6);
    ctx.stroke();

    // 5. DISTINCT FORWARD NECK & SMALLER SCULPTED OVAL HEAD (shoulders visibly flank both sides!)
    ctx.fillStyle = skinDark;
    ctx.fillRect(0.2, -2.5, 4.2, 5);

    // Ears
    ctx.fillStyle = skinDark;
    ctx.beginPath();
    ctx.ellipse(0.8, -5.5, 1.3, 1.8, 0, 0, Math.PI * 2);
    ctx.ellipse(0.8, 5.5, 1.3, 1.8, 0, 0, Math.PI * 2);
    ctx.fill();

    // Head (noticeably smaller than 25px-wide shoulders so human silhouette reads instantly!)
    ctx.fillStyle = flash ? '#ffffff' : skinTone;
    ctx.strokeStyle = '#090d16';
    ctx.lineWidth = 0.95;
    ctx.beginPath();
    ctx.ellipse(1.2, 0, 5.8, 5.1, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    if (!flash) {
      ctx.fillStyle = '#e0a96d';
      ctx.beginPath();
      ctx.ellipse(2.6, -1.6, 2.3, 1.8, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Trimmed beard jawline
    ctx.fillStyle = 'rgba(15, 23, 42, 0.52)';
    ctx.beginPath();
    ctx.ellipse(2.2, 0, 4.9, 4.5, 0, -Math.PI * 0.36, Math.PI * 0.36);
    ctx.fill();

    // Swept thick dark hair with highlight
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.ellipse(0.1, 0, 5.6, 5.0, 0, Math.PI * 0.42, Math.PI * 1.58);
    ctx.quadraticCurveTo(3.4, -3.6, 2.2, -4.6);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(148, 163, 184, 0.28)';
    ctx.beginPath();
    ctx.ellipse(-1.2, -1.5, 2.6, 1.2, -0.3, 0, Math.PI * 2);
    ctx.fill();

    // Classic aviator shades with diagonal glint
    ctx.fillStyle = '#090d16';
    ctx.strokeStyle = outfit.glassesFrame;
    ctx.lineWidth = 0.55;
    ctx.beginPath();
    ctx.roundRect(4.3, -3.9, 2.5, 3.2, 0.9);
    ctx.roundRect(4.3, 0.7, 2.5, 3.2, 0.9);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = 0.65;
    ctx.beginPath();
    ctx.moveTo(4.8, -3.4);
    ctx.lineTo(5.9, -1.6);
    ctx.moveTo(4.8, 1.2);
    ctx.lineTo(5.9, 3.0);
    ctx.stroke();

    ctx.restore();
  }

  private drawNPC(ctx: CanvasRenderingContext2D, n: NPC): void {
    const speed = Math.hypot(n.vx, n.vy);
    const moving = Math.min(1, speed / 70);
    const seed = hashString(n.id);
    const flash = n.hitFlash > 0;

    // Pulsing mission target ring for Target Elimination enemies
    if (n.missionTarget) {
      const pulse = 0.5 + 0.5 * Math.sin(this.timeElapsed * 9);
      ctx.save();
      ctx.strokeStyle = '#ef4444';
      ctx.globalAlpha = 0.85 - pulse * 0.35;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(n.x, n.y, 18 + pulse * 6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Soft cached elliptical ground shadow
    const sh = getSoftShadowSprite(22, 16, 8);
    ctx.drawImage(sh.canvas, n.x + 3 - sh.ox, n.y + 4.5 - sh.oy, sh.w, sh.h);

    ctx.save();
    ctx.translate(n.x, n.y);
    ctx.rotate(n.angle);

    const stride = Math.sin(n.walkCycle) * 4.8 * moving;
    const armSwing = Math.sin(n.walkCycle) * 3.2 * moving;
    const shirt = flash ? '#ffffff' : n.shirtColor;
    const shirtDark = flash ? '#e2e8f0' : shadeColor(n.shirtColor, 0.68);
    const skin = flash ? '#ffffff' : n.skinColor;
    const skinDark = flash ? '#f8fafc' : shadeColor(n.skinColor, 0.78);

    // Animated stepping legs & shoes
    const shoeColor = n.role === 'cop' ? '#090d16' : seed % 2 === 0 ? '#1e293b' : '#451a03';
    const pantColor = n.role === 'cop' ? '#b08968' : n.role === 'gang' ? '#1e293b' : seed % 3 === 0 ? '#1e3a5f' : '#334155';
    const drawNpcFoot = (fx: number, fy: number) => {
      ctx.fillStyle = pantColor;
      ctx.beginPath();
      ctx.ellipse(fx - 1, fy, 3.6, 2.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = shoeColor;
      ctx.beginPath();
      ctx.roundRect(fx - 0.5, fy - 2, 5.2, 4, 1.8);
      ctx.fill();
    };
    drawNpcFoot(-stride, -4.6);
    drawNpcFoot(stride, 4.6);

    // Left arm + hand
    ctx.fillStyle = n.role === 'cop' ? '#c2a06c' : shirtDark;
    ctx.strokeStyle = '#090d16';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.ellipse(-armSwing * 0.75, -9, 5, 3.1, -0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.arc(-armSwing * 0.75 + 3.6, -8.8, 2.4, 0, Math.PI * 2);
    ctx.fill();

    // Right arm + hand (holding weapon for cop/gang)
    const rx = n.role === 'cop' || n.role === 'gang' ? 2.5 : armSwing * 0.75;
    ctx.fillStyle = n.role === 'cop' ? '#c2a06c' : shirtDark;
    ctx.beginPath();
    ctx.ellipse(rx, 8.8, 5.2, 3.1, 0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.arc(rx + 4, 8.2, 2.4, 0, Math.PI * 2);
    ctx.fill();

    // Weapon for cops & rival gang members
    if (n.role === 'cop' || n.role === 'gang') {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(rx + 5, 6.2, n.role === 'gang' ? 12.5 : 11, 3.2);
      ctx.fillStyle = '#64748b';
      ctx.fillRect(rx + 9, 6.8, 6, 1.4);
    }

    // Torso with fast zero-gradient top-lit shading
    const tColor = n.role === 'cop' ? '#d4b483' : shirt;
    ctx.fillStyle = flash ? '#ffffff' : tColor;
    ctx.strokeStyle = '#090d16';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.ellipse(0, 0, 8, 10.6, 0, 0, Math.PI * 2);
    ctx.fill();
    if (!flash) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
      ctx.beginPath();
      ctx.ellipse(-1.4, -4.4, 4.6, 3.2, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.stroke();

    // Role torso details
    if (n.role === 'cop') {
      // Navy epaulettes & shiny brass badge
      ctx.fillStyle = '#1e3a8a';
      ctx.fillRect(-2.5, -9.8, 5, 2.8);
      ctx.fillRect(-2.5, 7, 5, 2.8);
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(4.2, -3.6, 1.6, 0, Math.PI * 2);
      ctx.fill();
    } else if (n.role === 'civilian' && seed % 4 === 0) {
      // Subtle traditional dupatta/scarf draped across shoulder
      ctx.fillStyle = shadeColor(shirt, 1.38);
      ctx.globalAlpha = 0.85;
      ctx.fillRect(-5.5, -9.5, 4.2, 19);
      ctx.globalAlpha = 1;
    }

    // Ears
    ctx.fillStyle = skinDark;
    ctx.beginPath();
    ctx.arc(-0.5, -6.5, 1.6, 0, Math.PI * 2);
    ctx.arc(-0.5, 6.5, 1.6, 0, Math.PI * 2);
    ctx.fill();

    // Head with fast zero-gradient highlight
    ctx.fillStyle = flash ? '#ffffff' : skin;
    ctx.strokeStyle = '#090d16';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.arc(0.4, 0, 6.5, 0, Math.PI * 2);
    ctx.fill();
    if (!flash) {
      ctx.fillStyle = 'rgba(255, 240, 210, 0.22)';
      ctx.beginPath();
      ctx.arc(1.8, -1.8, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.stroke();

    // Distinct Headgear & Hair
    if (n.role === 'cop') {
      // Navy peaked police cap with gold emblem & dark brim visor
      ctx.fillStyle = '#090d16';
      ctx.beginPath();
      ctx.ellipse(5.4, 0, 3.6, 5.2, 0, -Math.PI * 0.5, Math.PI * 0.5);
      ctx.fill();
      ctx.fillStyle = '#1e3a8a';
      ctx.strokeStyle = '#090d16';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.arc(-0.6, 0, 6.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#facc15';
      ctx.fillRect(3.2, -2, 2.4, 4);
    } else if (n.role === 'gang') {
      const turf = this.turfs.find((t) => t.id === n.gangId);
      const bColor = turf?.bandanaColor ?? '#f97316';
      const sway = Math.sin(this.timeElapsed * 7 + (seed % 10)) * 1.4;
      ctx.fillStyle = '#111827';
      ctx.beginPath();
      ctx.arc(-1.2, 0, 6.4, Math.PI * 0.45, Math.PI * 1.55);
      ctx.fill();
      // Signature gang bandana strip + flowing animated knot tails
      ctx.fillStyle = bColor;
      ctx.strokeStyle = '#090d16';
      ctx.lineWidth = 0.7;
      ctx.fillRect(-3.6, -6.9, 5.2, 13.8);
      ctx.strokeRect(-3.6, -6.9, 5.2, 13.8);
      ctx.beginPath();
      ctx.moveTo(-3.6, -1.6);
      ctx.lineTo(-10.5, -3.4 + sway);
      ctx.lineTo(-9.5, -0.5 + sway);
      ctx.lineTo(-3.6, -0.2);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-3.6, 0.8);
      ctx.lineTo(-10, 2.8 + sway * 0.8);
      ctx.lineTo(-9.2, 4.4 + sway * 0.8);
      ctx.lineTo(-3.6, 2.4);
      ctx.closePath();
      ctx.fill();
    } else if (seed % 9 === 0) {
      // Classic Indian turban / pagdi for extra street variety
      const pagdiColors = ['#ea580c', '#dc2626', '#facc15', '#f8fafc', '#0d9488'];
      const pCol = pagdiColors[seed % pagdiColors.length];
      ctx.fillStyle = pCol;
      ctx.strokeStyle = '#090d16';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.ellipse(-0.2, 0, 7.6, 7.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = shadeColor(pCol, 0.72);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-4, -5);
      ctx.quadraticCurveTo(2, 0, -4, 5);
      ctx.stroke();
    } else if (seed % 5 === 0) {
      // Hair bun style
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(-1, 0, 6.2, Math.PI * 0.48, Math.PI * 1.52);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(-6.4, 0, 3.1, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Classic dark hair with subtle oil sheen
      ctx.fillStyle = '#111827';
      ctx.beginPath();
      ctx.arc(-1.2, 0, 6.3, Math.PI * 0.46, Math.PI * 1.54);
      ctx.fill();
      ctx.fillStyle = 'rgba(148,163,184,0.22)';
      ctx.beginPath();
      ctx.ellipse(-2.5, -1.8, 2.8, 1.3, -0.25, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();

    // Tiny health bar over damaged gang members
    if (n.role === 'gang' && n.hp < n.maxHp) {
      const pct = Math.max(0, n.hp / n.maxHp);
      ctx.fillStyle = 'rgba(15,23,42,0.78)';
      ctx.fillRect(n.x - 12, n.y - 22, 24, 4);
      ctx.fillStyle = n.hostile ? '#ef4444' : '#f97316';
      ctx.fillRect(n.x - 12, n.y - 22, 24 * pct, 4);
    }
  }

  private drawTurfZones(ctx: CanvasRenderingContext2D): void {
    for (const t of this.turfs) {
      ctx.save();
      if (t.captured) {
        ctx.fillStyle = 'rgba(34, 197, 94, 0.1)';
        ctx.strokeStyle = 'rgba(34, 197, 94, 0.72)';
      } else {
        ctx.fillStyle = t.id === 'bazaar_boys' ? 'rgba(249, 115, 22, 0.08)' : 'rgba(168, 85, 247, 0.08)';
        ctx.strokeStyle = t.bandanaColor;
      }
      ctx.fillRect(t.x, t.y, t.w, t.h);
      ctx.lineWidth = 4;
      ctx.setLineDash([18, 12]);
      ctx.strokeRect(t.x + 2, t.y + 2, t.w - 4, t.h - 4);
      ctx.setLineDash([]);
      ctx.font = 'bold 18px "Barlow Condensed", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillStyle = t.captured ? 'rgba(74, 222, 128, 0.85)' : t.bandanaColor;
      ctx.fillText(
        t.captured ? `${t.name.toUpperCase()} · CAPTURED` : `${t.name.toUpperCase()} TURF (${t.remainingMembers})`,
        t.x + 14,
        t.y + 24
      );
      ctx.restore();
    }
  }

  private drawVehicle(ctx: CanvasRenderingContext2D, v: Vehicle): void {
    const scale = 1 + v.jumpZ * 0.0085;
    const hw = v.length / 2;
    const hh = v.width / 2;
    const hpRatio = v.hp / Math.max(1, v.maxHp);
    const damageTier: 0 | 1 | 2 = hpRatio >= 0.78 ? 0 : hpRatio >= 0.45 ? 1 : 2;
    const shadowRadius = v.type === 'auto' ? 12 : v.type === 'supercar' ? 12 : v.type === 'bike' ? 8 : v.type === 'truck' ? 6 : 9;

    // Flashing mission target ring under Car Chase getaway vehicle
    if (v.missionTarget) {
      const pulse = 0.5 + 0.5 * Math.sin(this.timeElapsed * 10);
      ctx.save();
      ctx.strokeStyle = '#ef4444';
      ctx.globalAlpha = 0.85 - pulse * 0.3;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(v.x, v.y, Math.max(v.width, v.length) * 0.62 + pulse * 8, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Cached layered soft ground shadow (zero shadowBlur cost!)
    const shadowLen = v.type === 'helicopter' ? v.length * 0.78 : v.length;
    const shadowWid = v.type === 'helicopter' ? v.width * 0.85 : v.width;
    const sh = getSoftShadowSprite(shadowLen, shadowWid, shadowRadius);
    ctx.save();
    ctx.translate(v.x + 6 + v.jumpZ * 0.35, v.y + 8 + v.jumpZ * 0.35);
    ctx.rotate(v.angle);
    if (v.jumpZ > 0) {
      const s = Math.max(0.76, 1 - v.jumpZ * 0.004);
      ctx.scale(s, s);
    }
    ctx.drawImage(sh.canvas, -sh.ox, -sh.oy, sh.w, sh.h);
    ctx.restore();

    ctx.save();
    ctx.translate(v.x, v.y - v.jumpZ * 0.5);
    ctx.rotate(v.angle);
    ctx.scale(scale, scale);

    // Custom Neon Underglow (zero-blur layered glow for smooth 60fps on Android!)
    if (v.neonEnabled && v.type !== 'bike' && v.type !== 'tank' && v.type !== 'helicopter') {
      const neon = v.neonColor || '#06b6d4';
      ctx.save();
      ctx.strokeStyle = neon;
      ctx.globalAlpha = 0.22;
      ctx.lineWidth = 13;
      ctx.beginPath();
      ctx.roundRect(-hw, -hh, v.length, v.width, 10);
      ctx.stroke();
      ctx.globalAlpha = 0.45;
      ctx.lineWidth = 6.5;
      ctx.stroke();
      ctx.globalAlpha = 0.9;
      ctx.lineWidth = 2.6;
      ctx.stroke();
      ctx.restore();
    }

    // Nitro exhaust flames when boosting!
    if (v.boostTimer > 0 && v.driver === 'player' && v.type !== 'helicopter') {
      const flameLen = 14 + Math.random() * 14;
      const pipeY = v.type === 'bike' ? 6.8 : hh - 11;
      const drawFlame = (fy: number) => {
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.moveTo(-hw, fy - 3);
        ctx.lineTo(-hw - flameLen, fy);
        ctx.lineTo(-hw, fy + 3);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#facc15';
        ctx.beginPath();
        ctx.moveTo(-hw, fy - 1.6);
        ctx.lineTo(-hw - flameLen * 0.55, fy);
        ctx.lineTo(-hw, fy + 1.6);
        ctx.closePath();
        ctx.fill();
      };
      if (v.type === 'bike') {
        drawFlame(pipeY);
      } else {
        drawFlame(-pipeY);
        drawFlame(pipeY);
      }
    }

    // Blit cached hand-crafted vehicle sprite
    const sprite = getVehicleSprite(v.type, v.color, v.length, v.width, damageTier, v.id);
    ctx.drawImage(sprite.canvas, -sprite.ox, -sprite.oy, sprite.w, sprite.h);

    // Dynamic overlays per vehicle type
    if (v.type === 'tank') {
      // Rotating cached cast-steel turret & cannon barrel
      const tur = getTankTurretSprite(damageTier);
      ctx.save();
      ctx.rotate(v.turretAngle - v.angle);
      ctx.drawImage(tur.canvas, -tur.ox, -tur.oy, tur.w, tur.h);
      ctx.restore();
    } else if (v.type === 'helicopter') {
      // Spinning tail rotor blip
      const tailSpin = Math.sin(this.rotorAngle * 2.2);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
      ctx.fillRect(-hw + 1, -19.5 - tailSpin * 3, 2.5, 8);
      // Cached motion-blur rotor disc + crisp spinning main blades
      const blur = getRotorBlurSprite();
      ctx.save();
      ctx.translate(8, 0);
      ctx.drawImage(blur.canvas, -blur.ox, -blur.oy, blur.w, blur.h);
      ctx.rotate(this.rotorAngle);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
      ctx.fillRect(-52, -3.2, 104, 6.4);
      ctx.fillRect(-3.2, -52, 6.4, 104);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(-52, -3.2, 9.5, 6.4);
      ctx.fillRect(42.5, -3.2, 9.5, 6.4);
      ctx.fillRect(-3.2, -52, 6.4, 9.5);
      ctx.fillRect(-3.2, 42.5, 6.4, 9.5);
      ctx.fillStyle = '#cbd5e1';
      ctx.strokeStyle = '#090d16';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(0, 0, 5.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    } else if (v.type === 'bike' && v.driver !== 'none') {
      // Detailed top-down rider leaning forward gripping handlebars
      const isPlayer = v.driver === 'player';
      const lean = Math.min(1.5, Math.abs(v.speed) / 420);
      const bikeOutfit = this.getCurrentOutfit();
      const jacket = isPlayer ? bikeOutfit.jacketMain : shadeColor('#334155', 0.9 + (hashString(v.id) % 5) * 0.14);
      // Boots straddling fuel tank
      ctx.fillStyle = '#18181b';
      ctx.fillRect(-6, -8.5, 7, 3.2);
      ctx.fillRect(-6, 5.3, 7, 3.2);
      // Arms reaching onto chrome grips
      ctx.strokeStyle = jacket;
      ctx.lineWidth = 4.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, -7.2);
      ctx.lineTo(10.5, -9.2);
      ctx.moveTo(0, 7.2);
      ctx.lineTo(10.5, 9.2);
      ctx.stroke();
      // Hands gripping bars
      ctx.fillStyle = isPlayer ? bikeOutfit.skinTone : '#c68642';
      ctx.beginPath();
      ctx.arc(10.8, -9.4, 2.2, 0, Math.PI * 2);
      ctx.arc(10.8, 9.4, 2.2, 0, Math.PI * 2);
      ctx.fill();
      // Broad-shouldered torso jacket (not a round disc — easy to spot on bike!)
      ctx.fillStyle = jacket;
      ctx.strokeStyle = isPlayer ? bikeOutfit.trim : '#090d16';
      ctx.lineWidth = isPlayer ? 1.5 : 1;
      ctx.beginPath();
      ctx.roundRect(-6.5 + lean, isPlayer ? -11 : -9, 10.5, isPlayer ? 22 : 18, 4);
      ctx.fill();
      ctx.stroke();
      // Distinct smaller head / helmet
      if (isPlayer) {
        ctx.fillStyle = '#c68642';
        ctx.strokeStyle = '#090d16';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.ellipse(0.5 + lean, 0, 5.8, 5.1, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.ellipse(-0.6 + lean, 0, 5.6, 5.0, 0, Math.PI * 0.44, Math.PI * 1.56);
        ctx.fill();
        // Aviators
        ctx.fillStyle = '#090d16';
        ctx.fillRect(3.8 + lean, -3.7, 2.4, 3);
        ctx.fillRect(3.8 + lean, 0.7, 2.4, 3);
      } else {
        ctx.fillStyle = '#1e293b';
        ctx.strokeStyle = '#090d16';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.ellipse(0.5 + lean, 0, 5.6, 5.1, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = 'rgba(224,242,254,0.35)';
        ctx.fillRect(3 + lean, -3, 2, 6);
      }
    } else {
      // Dynamic flashing Police Siren Bar bulbs (zero-blur additive halo for Android FPS!)
      if (v.type === 'police') {
        const redOn = Math.sin(v.sirenPhase) > 0;
        ctx.fillStyle = redOn ? 'rgba(255, 59, 48, 0.34)' : 'rgba(56, 189, 248, 0.34)';
        ctx.beginPath();
        ctx.arc(-1, redOn ? -5.7 : 5.7, 11.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = redOn ? '#ff3b30' : '#7f1d1d';
        ctx.beginPath();
        ctx.roundRect(-4.2, -10.2, 6.5, 9, 1.5);
        ctx.fill();
        ctx.fillStyle = redOn ? '#1e3a8a' : '#38bdf8';
        ctx.beginPath();
        ctx.roundRect(-4.2, 1.2, 6.5, 9, 1.5);
        ctx.fill();
      }

      // Bright glowing brake lights when braking (zero-blur halo)
      if (v.braking) {
        ctx.fillStyle = 'rgba(239, 68, 68, 0.32)';
        ctx.fillRect(-hw - 5.5, -hh + 0.8, 9, 12.6);
        ctx.fillRect(-hw - 5.5, hh - 13.4, 9, 12.6);
        ctx.fillStyle = '#ff4d4f';
        ctx.fillRect(-hw - 2, -hh + 3.2, 4.5, 8.2);
        ctx.fillRect(-hw - 2, hh - 11.4, 4.5, 8.2);
      }

      // Subtle glowing headlight flare during active driving
      if (v.driver !== 'none' && v.type !== 'auto') {
        ctx.fillStyle = 'rgba(254, 249, 195, 0.22)';
        ctx.beginPath();
        ctx.arc(hw + 0.5, -hh + 7.5, 4.2, 0, Math.PI * 2);
        ctx.arc(hw + 0.5, hh - 7.5, 4.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();

    // Subtle vehicle health bar when damaged
    if (v.hp < v.maxHp * 0.9 && v.driver === 'player') {
      const bw = 46;
      const ratio = Math.max(0, v.hp / v.maxHp);
      ctx.fillStyle = 'rgba(0,0,0,0.72)';
      ctx.fillRect(v.x - bw / 2, v.y - hh - 20 - v.jumpZ * 0.5, bw, 5);
      ctx.fillStyle = ratio > 0.5 ? '#22c55e' : ratio > 0.25 ? '#f59e0b' : '#ef4444';
      ctx.fillRect(v.x - bw / 2, v.y - hh - 20 - v.jumpZ * 0.5, bw * ratio, 5);
    }
  }

  private drawProjectiles(ctx: CanvasRenderingContext2D): void {
    for (const pr of this.projectiles) {
      ctx.save();
      ctx.translate(pr.x, pr.y);
      ctx.rotate(pr.angle);
      if (pr.kind === 'laser') {
        ctx.fillStyle = 'rgba(56, 189, 248, 0.32)';
        ctx.fillRect(-19, -5.2, 38, 10.4);
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(-16, -2.5, 32, 5);
        ctx.fillStyle = '#e0f2fe';
        ctx.fillRect(-12, -1, 24, 2);
      } else if (pr.kind === 'cannon') {
        ctx.fillStyle = '#facc15';
        ctx.beginPath();
        ctx.ellipse(0, 0, 10, 5, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (pr.kind === 'rocket') {
        ctx.fillStyle = '#f97316';
        ctx.fillRect(-9, -3.5, 18, 7);
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(5, -2.5, 6, 5);
      } else {
        ctx.fillStyle = pr.color;
        ctx.fillRect(-6, -2, 12, 4);
      }
      ctx.restore();
    }
  }

  private drawParticles(ctx: CanvasRenderingContext2D): void {
    for (const pt of this.particles) {
      if (!this.inView(pt.x, pt.y, pt.size + 20)) continue;
      const a = Math.max(0, (pt.life / pt.maxLife) * pt.alpha);
      ctx.save();
      ctx.globalAlpha = a;
      if (pt.kind === 'ring') {
        ctx.strokeStyle = pt.color;
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  private drawFloatingTexts(ctx: CanvasRenderingContext2D): void {
    for (const ft of this.floatingTexts) {
      const a = Math.max(0, Math.min(1, ft.life / ft.maxLife));
      ctx.save();
      ctx.globalAlpha = a;
      ctx.font = `bold ${ft.size}px "Barlow Condensed", sans-serif`;
      ctx.textAlign = 'center';
      ctx.strokeStyle = 'rgba(0,0,0,0.85)';
      ctx.lineWidth = 4;
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }
  }

  private drawNightLighting(ctx: CanvasRenderingContext2D, sxShake: number, syShake: number, zoom: number): void {
    const lctx = this.lightCtx;
    const lw = this.lightCanvas.width;
    const lh = this.lightCanvas.height;
    const scaleX = lw / this.viewW;
    const scaleY = lh / this.viewH;

    const toScreenX = (wx: number) => this.viewW / 2 + sxShake + (wx - this.camX) * zoom;
    const toScreenY = (wy: number) => this.viewH / 2 + syShake + (wy - this.camY) * zoom;

    lctx.globalCompositeOperation = 'source-over';
    lctx.fillStyle = 'rgba(7, 13, 28, 0.78)';
    lctx.fillRect(0, 0, lw, lh);

    // Punch out warm lights using destination-out
    lctx.globalCompositeOperation = 'destination-out';

    const punchRadial = (wx: number, wy: number, r: number, strength = 1) => {
      const x = toScreenX(wx) * scaleX;
      const y = toScreenY(wy) * scaleY;
      const sr = r * zoom * scaleX;
      if (x < -sr || x > lw + sr || y < -sr || y > lh + sr) return;
      const g = lctx.createRadialGradient(x, y, 2, x, y, sr);
      g.addColorStop(0, `rgba(0,0,0,${strength})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      lctx.fillStyle = g;
      lctx.beginPath();
      lctx.arc(x, y, sr, 0, Math.PI * 2);
      lctx.fill();
    };

    // Streetlights
    for (const sl of this.map.streetLights) {
      punchRadial(sl.x, sl.y, 185, 0.88);
    }

    // Player visibility halo
    punchRadial(this.player.x, this.player.y, this.player.godMode ? 260 : 155, 0.96);

    // Vehicle headlight cones
    for (const v of this.vehicles) {
      if (!v.alive || !this.inView(v.x, v.y, 290)) continue;
      const hx = v.x + Math.cos(v.angle) * (v.length / 2);
      const hy = v.y + Math.sin(v.angle) * (v.length / 2);
      const lx = toScreenX(hx) * scaleX;
      const ly = toScreenY(hy) * scaleY;
      lctx.save();
      lctx.translate(lx, ly);
      lctx.rotate(v.angle);
      const coneLen = (v.driver === 'player' ? 280 : 190) * zoom * scaleX;
      const coneGrad = lctx.createLinearGradient(0, 0, coneLen, 0);
      coneGrad.addColorStop(0, 'rgba(0,0,0,0.96)');
      coneGrad.addColorStop(1, 'rgba(0,0,0,0)');
      lctx.fillStyle = coneGrad;
      lctx.beginPath();
      lctx.moveTo(0, -10 * zoom * scaleY);
      lctx.lineTo(coneLen, -78 * zoom * scaleY);
      lctx.lineTo(coneLen, 78 * zoom * scaleY);
      lctx.lineTo(0, 10 * zoom * scaleY);
      lctx.closePath();
      lctx.fill();
      lctx.restore();
    }

    // Explosions & muzzle flashes illuminate the night
    for (const pt of this.particles) {
      if (pt.kind === 'circle' || pt.kind === 'muzzle') {
        punchRadial(pt.x, pt.y, pt.size * 3.8, 0.92);
      }
    }

    ctx.drawImage(this.lightCanvas, 0, 0, this.viewW, this.viewH);

    // Warm headlight beams & colorful red/blue police siren blooms on top
    for (const v of this.vehicles) {
      if (!v.alive || !this.inView(v.x, v.y, 220)) continue;
      if (v.driver === 'player' || v.driver === 'police' || v.driver === 'traffic') {
        const hx = toScreenX(v.x + Math.cos(v.angle) * (v.length / 2));
        const hy = toScreenY(v.y + Math.sin(v.angle) * (v.length / 2));
        ctx.save();
        ctx.translate(hx, hy);
        ctx.rotate(v.angle);
        const beamLen = (v.driver === 'player' ? 190 : 120) * zoom;
        const beam = ctx.createLinearGradient(0, 0, beamLen, 0);
        beam.addColorStop(0, 'rgba(254, 240, 138, 0.28)');
        beam.addColorStop(1, 'rgba(254, 240, 138, 0)');
        ctx.fillStyle = beam;
        ctx.beginPath();
        ctx.moveTo(0, -8 * zoom);
        ctx.lineTo(beamLen, -48 * zoom);
        ctx.lineTo(beamLen, 48 * zoom);
        ctx.lineTo(0, 8 * zoom);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      if (v.type === 'police') {
        const redOn = Math.sin(v.sirenPhase) > 0;
        const px = toScreenX(v.x);
        const py = toScreenY(v.y);
        const radius = 78 * zoom;
        const grad = ctx.createRadialGradient(px, py, 2, px, py, radius);
        grad.addColorStop(0, redOn ? 'rgba(239, 68, 68, 0.52)' : 'rgba(59, 130, 246, 0.52)');
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(px, py, radius, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  private drawRainHeadlightBeams(ctx: CanvasRenderingContext2D, sxShake: number, syShake: number, zoom: number): void {
    const toScreenX = (wx: number) => this.viewW / 2 + sxShake + (wx - this.camX) * zoom;
    const toScreenY = (wy: number) => this.viewH / 2 + syShake + (wy - this.camY) * zoom;
    for (const v of this.vehicles) {
      if (!v.alive || !this.inView(v.x, v.y, 220)) continue;
      if (v.driver === 'player' || v.driver === 'police' || v.driver === 'traffic') {
        const hx = toScreenX(v.x + Math.cos(v.angle) * (v.length / 2));
        const hy = toScreenY(v.y + Math.sin(v.angle) * (v.length / 2));
        ctx.save();
        ctx.translate(hx, hy);
        ctx.rotate(v.angle);
        const beamLen = (v.driver === 'player' ? 165 : 105) * zoom;
        const beam = ctx.createLinearGradient(0, 0, beamLen, 0);
        beam.addColorStop(0, 'rgba(254, 240, 138, 0.22)');
        beam.addColorStop(1, 'rgba(254, 240, 138, 0)');
        ctx.fillStyle = beam;
        ctx.beginPath();
        ctx.moveTo(0, -7 * zoom);
        ctx.lineTo(beamLen, -42 * zoom);
        ctx.lineTo(beamLen, 42 * zoom);
        ctx.lineTo(0, 7 * zoom);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      if (v.type === 'police') {
        const redOn = Math.sin(v.sirenPhase) > 0;
        const px = toScreenX(v.x);
        const py = toScreenY(v.y);
        const radius = 64 * zoom;
        const grad = ctx.createRadialGradient(px, py, 2, px, py, radius);
        grad.addColorStop(0, redOn ? 'rgba(239, 68, 68, 0.34)' : 'rgba(59, 130, 246, 0.34)');
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(px, py, radius, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  private drawRain(ctx: CanvasRenderingContext2D): void {
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.48)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    const activeDrops = this.graphicsQuality === 'low' ? MAX_RAIN_LOW : MAX_RAIN_HIGH;
    for (let i = 0; i < activeDrops && i < this.rainDrops.length; i++) {
      const d = this.rainDrops[i];
      ctx.moveTo(d.x, d.y);
      ctx.lineTo(d.x - d.len * 0.25, d.y + d.len);
    }
    ctx.stroke();
  }

  // --- GTA 5 PLAYER-CENTERED TACTICAL MINI-MAP RADAR ---
  private renderMinimap(): void {
    if (!this.minimapCanvas || !this.minimapCtx) return;
    const ctx = this.minimapCtx;
    const mw = this.minimapCanvas.width;
    const mh = this.minimapCanvas.height;
    // Show ~2200px world radius horizontally so local streets, police cones & roadblocks read sharply
    const scale = mw / 2600;
    const cx = mw * 0.5;
    const cy = mh * 0.5;
    const ox = this.player.x;
    const oy = this.player.y;
    const toX = (wx: number) => cx + (wx - ox) * scale;
    const toY = (wy: number) => cy + (wy - oy) * scale;

    ctx.fillStyle = '#0d1420';
    ctx.fillRect(0, 0, mw, mh);

    // Subtle city boundary block backdrop
    ctx.fillStyle = '#182233';
    ctx.fillRect(toX(0), toY(0), WORLD_SIZE * scale, WORLD_SIZE * scale);

    // Central Park
    const pk = this.map.park;
    ctx.fillStyle = '#166534';
    ctx.fillRect(toX(pk.x), toY(pk.y), pk.w * scale, pk.h * scale);

    // Cricket Stadium oval
    const st = this.map.stadium;
    ctx.fillStyle = '#15803d';
    ctx.beginPath();
    ctx.ellipse(toX(st.cx), toY(st.cy), st.rx * scale, st.ry * scale, 0, 0, Math.PI * 2);
    ctx.fill();

    // Lakefront Park water oval
    const lk = this.map.lake;
    ctx.fillStyle = '#0369a1';
    ctx.beginPath();
    ctx.ellipse(toX(lk.cx), toY(lk.cy), lk.rx * scale, lk.ry * scale, 0, 0, Math.PI * 2);
    ctx.fill();

    // Desi Airport tarmac runway strip
    const ap = this.map.airport;
    ctx.fillStyle = '#475569';
    ctx.fillRect(toX(ap.runwayX), toY(ap.runwayY), ap.runwayW * scale, Math.max(4, ap.runwayH * scale));

    // Roads (6x6 grid)
    ctx.fillStyle = '#64748b';
    const rw = ROAD_WIDTH * scale;
    for (const pos of ROAD_CENTERS) {
      ctx.fillRect(toX(pos - ROAD_WIDTH / 2), 0, rw, mh);
      ctx.fillRect(0, toY(pos - ROAD_WIDTH / 2), mw, rw);
    }

    // Rival / Captured Gang Turf overlays on radar
    for (const t of this.turfs) {
      ctx.fillStyle = t.captured
        ? 'rgba(34, 197, 94, 0.28)'
        : t.id === 'bazaar_boys'
          ? 'rgba(249, 115, 22, 0.28)'
          : 'rgba(168, 85, 247, 0.28)';
      ctx.fillRect(toX(t.x), toY(t.y), t.w * scale, t.h * scale);
      ctx.strokeStyle = t.captured ? '#22c55e' : t.bandanaColor;
      ctx.lineWidth = 1;
      ctx.strokeRect(toX(t.x), toY(t.y), t.w * scale, t.h * scale);
    }

    // Stunt Ramps (amber squares)
    ctx.fillStyle = '#facc15';
    for (const r of this.map.ramps) {
      const rx = toX(r.x + r.w / 2);
      const ry = toY(r.y + r.h / 2);
      if (rx < -4 || rx > mw + 4 || ry < -4 || ry > mh + 4) continue;
      ctx.fillRect(rx - 2, ry - 2, 4, 4);
    }

    // Police HQ badge
    const pq = this.map.policeSpawn;
    ctx.fillStyle = '#2563eb';
    ctx.beginPath();
    ctx.arc(toX(pq.x), toY(pq.y), 4, 0, Math.PI * 2);
    ctx.fill();

    // Hospital marker (sky-blue cross)
    const hs = this.map.hospitalSpawn;
    const hx = toX(hs.x);
    const hy = toY(hs.y);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(hx - 1.3, hy - 4, 2.6, 8);
    ctx.fillRect(hx - 4, hy - 1.3, 8, 2.6);

    // Petrol Pump markers
    for (const pc of [this.map.petrolCenter, this.map.petrolCenter2]) {
      ctx.fillStyle = '#ef4444';
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(toX(pc.x), toY(pc.y), 3.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // GTA 5 Flashing Red/Blue Police Vision Circles on Radar when Wanted!
    if (this.wantedStars > 0) {
      const visionR = POLICE_VISION_RADIUS * scale;
      const flashRed = Math.sin(this.timeElapsed * 12) > 0;
      ctx.fillStyle = flashRed ? 'rgba(239, 68, 68, 0.22)' : 'rgba(59, 130, 246, 0.22)';
      ctx.strokeStyle = flashRed ? 'rgba(248, 113, 113, 0.65)' : 'rgba(96, 165, 250, 0.65)';
      ctx.lineWidth = 1;
      for (const v of this.vehicles) {
        if (!v.alive || v.driver !== 'police') continue;
        ctx.beginPath();
        ctx.arc(toX(v.x), toY(v.y), visionR, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      for (const n of this.npcs) {
        if (!n.alive || n.role !== 'cop') continue;
        ctx.beginPath();
        ctx.arc(toX(n.x), toY(n.y), visionR * 0.85, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Police Roadblock barricade blips
    ctx.fillStyle = '#f97316';
    for (const rb of this.roadblocks) {
      if (!rb.alive) continue;
      ctx.fillRect(toX(rb.x) - 3, toY(rb.y) - 1.5, 6, 3);
    }

    // Vehicles
    for (const v of this.vehicles) {
      if (!v.alive || v.driver === 'player') continue;
      const vx = toX(v.x);
      const vy = toY(v.y);
      if (vx < -6 || vx > mw + 6 || vy < -6 || vy > mh + 6) continue;
      if (v.missionTarget) {
        ctx.fillStyle = Math.sin(this.timeElapsed * 12) > 0 ? '#ef4444' : '#fef08a';
        ctx.beginPath();
        ctx.arc(vx, vy, 4.2, 0, Math.PI * 2);
        ctx.fill();
      } else if (v.driver === 'police') {
        ctx.fillStyle = Math.sin(this.timeElapsed * 14) > 0 ? '#ef4444' : '#3b82f6';
        ctx.beginPath();
        ctx.moveTo(vx, vy - 4.2);
        ctx.lineTo(vx + 3.8, vy);
        ctx.lineTo(vx, vy + 4.2);
        ctx.lineTo(vx - 3.8, vy);
        ctx.closePath();
        ctx.fill();
      } else if (v.type === 'tank') {
        ctx.fillStyle = '#a3e635';
        ctx.fillRect(vx - 2.6, vy - 2.6, 5.2, 5.2);
      } else {
        ctx.fillStyle = 'rgba(226,232,240,0.6)';
        ctx.fillRect(vx - 1.4, vy - 1.4, 2.8, 2.8);
      }
    }

    // Cops & Mission Targets on foot
    for (const n of this.npcs) {
      if (!n.alive) continue;
      const nx = toX(n.x);
      const ny = toY(n.y);
      if (nx < -5 || nx > mw + 5 || ny < -5 || ny > mh + 5) continue;
      if (n.missionTarget) {
        ctx.fillStyle = Math.sin(this.timeElapsed * 10) > 0 ? '#ef4444' : '#fef08a';
        ctx.beginPath();
        ctx.arc(nx, ny, 3.2, 0, Math.PI * 2);
        ctx.fill();
      } else if (n.role === 'cop') {
        ctx.fillStyle = '#f87171';
        ctx.fillRect(nx - 1.8, ny - 1.8, 3.6, 3.6);
      }
    }

    // GPS Waypoint pin clamped smoothly to radar edge so player always sees direction
    if (this.waypoint) {
      const wx = Math.max(6, Math.min(mw - 6, toX(this.waypoint.x)));
      const wy = Math.max(6, Math.min(mh - 6, toY(this.waypoint.y)));
      const pulse = 3.5 + Math.sin(this.timeElapsed * 8) * 1.4;
      ctx.fillStyle = this.waypoint.isMission ? '#facc15' : '#22d3ee';
      ctx.beginPath();
      ctx.arc(wx, wy, pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.1;
      ctx.stroke();
    }

    // Player directional arrow fixed cleanly at radar center
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(this.player.angle);
    ctx.fillStyle = '#f8fafc';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(7.5, 0);
    ctx.lineTo(-4.8, -4.8);
    ctx.lineTo(-2.4, 0);
    ctx.lineTo(-4.8, 4.8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  private drawGpsOverlay(ctx: CanvasRenderingContext2D): void {
    if (!this.waypoint || this.mode !== 'PLAYING') return;
    const wp = this.waypoint;
    const color = wp.isMission ? '#facc15' : '#22d3ee';

    // Pulsing ground beacon at waypoint
    if (this.inView(wp.x, wp.y, 120)) {
      const pulse = (Math.sin(this.timeElapsed * 5) + 1) * 0.5;
      ctx.save();
      ctx.strokeStyle = color;
      ctx.globalAlpha = 0.78 - pulse * 0.45;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(wp.x, wp.y, 26 + pulse * 34, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(wp.x, wp.y, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = 'bold 15px "Barlow Condensed", sans-serif';
      ctx.textAlign = 'center';
      ctx.strokeStyle = 'rgba(0,0,0,0.85)';
      ctx.lineWidth = 4;
      ctx.strokeText(wp.label.toUpperCase(), wp.x, wp.y - 24);
      ctx.fillText(wp.label.toUpperCase(), wp.x, wp.y - 24);
      ctx.restore();
    }

    // Glowing directional GPS arrow orbiting the player
    const dx = wp.x - this.player.x;
    const dy = wp.y - this.player.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 110) {
      const ang = Math.atan2(dy, dx);
      const orbitR = this.player.vehicleId ? 76 : 52;
      const ax = this.player.x + Math.cos(ang) * orbitR;
      const ay = this.player.y + Math.sin(ang) * orbitR;
      ctx.save();
      ctx.translate(ax, ay);
      ctx.rotate(ang);
      ctx.fillStyle = color;
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(14, 0);
      ctx.lineTo(-9, -8);
      ctx.lineTo(-5, 0);
      ctx.lineTo(-9, 8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }
}
