import { hashString, shadeColor } from './spriteCache';
import { CityMapData, Building } from './types';

function makeRng(seed: number): () => number {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export interface RoadPatch {
  x: number;
  y: number;
  w: number;
  h: number;
  angle: number;
  kind: 'patch' | 'crack' | 'stain';
  shade: string;
}

export interface StreetProp {
  x: number;
  y: number;
  angle: number;
  kind: 'chai_stall' | 'garbage' | 'poster_board' | 'crate_stack' | 'flower_garland';
  seed: number;
}

export interface ElectricPole {
  x: number;
  y: number;
  axis: 'v' | 'h';
  roadPos: number;
  side: -1 | 1;
}

export interface StreetWire {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  sag: number;
  count: number;
}

export interface StreetAnimal {
  id: number;
  kind: 'cow' | 'dog';
  x: number;
  y: number;
  angle: number;
  baseColor: string;
  spotColor: string | null;
  resting: boolean;
  phase: number;
  scale: number;
}

export interface CityDecor {
  patches: RoadPatch[];
  props: StreetProp[];
  poles: ElectricPole[];
  wires: StreetWire[];
  animals: StreetAnimal[];
}

// Hindi signboard mapping matched cleanly to existing building labels
export const HINDI_SIGN_MAP: Record<string, { hi: string; bg: string; fg: string; border: string }> = {
  'CHAI CORNER': { hi: 'चाय कॉर्नर', bg: '#7c2d12', fg: '#fef08a', border: '#facc15' },
  'SHARMA PLAZA': { hi: 'शर्मा प्लाज़ा', bg: '#134e4a', fg: '#fef9c3', border: '#2dd4bf' },
  'DHABA SQUARE': { hi: 'ढाबा चौक', bg: '#881337', fg: '#fde68a', border: '#fb7185' },
  'SWEET SHOP': { hi: 'मिठाई भंडार', bg: '#b45309', fg: '#ffffff', border: '#fde047' },
  'CINEMA HALL': { hi: 'सिनेमा हॉल', bg: '#4c1d95', fg: '#fef08a', border: '#f472b6' },
  'SAREE EMPORIUM': { hi: 'साड़ी एम्पोरियम', bg: '#9d174d', fg: '#fef08a', border: '#facc15' },
  'AUTO GARAGE': { hi: 'ऑटो गैराज', bg: '#1e3a8a', fg: '#fde047', border: '#ef4444' },
  'SUBZI MANDI': { hi: 'सब्जी मंडी', bg: '#14532d', fg: '#fef08a', border: '#4ade80' },
  'SPICE STALLS': { hi: 'मसाला बाज़ार', bg: '#9a3412', fg: '#fef3c7', border: '#fb923c' },
  'FRUIT MARKET': { hi: 'फल मंडी', bg: '#3f6212', fg: '#fef08a', border: '#a3e635' },
  'JUICE BAR': { hi: 'जूस बार', bg: '#0f766e', fg: '#ffffff', border: '#facc15' },
  'COLD STORE': { hi: 'कोल्ड स्टोर', bg: '#0369a1', fg: '#e0f2fe', border: '#7dd3fc' },
  'CITY BANK': { hi: 'सिटी बैंक', bg: '#1e3a8a', fg: '#ffffff', border: '#facc15' },
  'GRAND ARCADE': { hi: 'ग्रैंड आर्केड', bg: '#0f172a', fg: '#fde047', border: '#38bdf8' },
  'METRO TOWER': { hi: 'मेट्रो टावर', bg: '#1e293b', fg: '#f8fafc', border: '#f59e0b' },
  'DESI PETROL PUMP': { hi: 'देसी पेट्रोल पंप', bg: '#b91c1c', fg: '#fef08a', border: '#ffffff' },
  'CITY HOSPITAL': { hi: 'सिटी अस्पताल', bg: '#f8fafc', fg: '#dc2626', border: '#dc2626' },
  'POLICE HQ': { hi: 'पुलिस मुख्यालय', bg: '#1e3a8a', fg: '#fef08a', border: '#dc2626' },
  'LOCKUP': { hi: 'थाना लॉकअप', bg: '#1e293b', fg: '#fbbf24', border: '#ef4444' },
};

// Cached tileable surface patterns
interface CachedPatterns {
  asphaltDry: CanvasPattern | null;
  asphaltWet: CanvasPattern | null;
  sidewalk: CanvasPattern | null;
  earth: CanvasPattern | null;
  earthNight: CanvasPattern | null;
  grass: CanvasPattern | null;
}

let patternsCache: CachedPatterns | null = null;
const treeSpriteCache = new Map<string, { canvas: HTMLCanvasElement; ox: number; oy: number; size: number }>();

function makeAsphaltTile(wet: boolean): HTMLCanvasElement {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const rng = makeRng(wet ? 8811 : 4421);

  ctx.fillStyle = wet ? '#28303b' : '#353c47';
  ctx.fillRect(0, 0, size, size);

  // Subtle aggregate mineral grain & dust speckles
  for (let i = 0; i < 1450; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const s = rng() < 0.85 ? 1.2 : 2.1;
    const bright = rng() > 0.52;
    ctx.fillStyle = bright
      ? wet
        ? `rgba(186,204,224,${0.03 + rng() * 0.06})`
        : `rgba(214,206,192,${0.03 + rng() * 0.07})`
      : `rgba(15,19,26,${0.06 + rng() * 0.1})`;
    ctx.fillRect(x, y, s, s);
  }

  // Faint weathered tar patches inside tile
  for (let i = 0; i < 4; i++) {
    const px = rng() * size;
    const py = rng() * size;
    const pw = 18 + rng() * 34;
    const ph = 10 + rng() * 22;
    ctx.fillStyle = wet ? 'rgba(18, 22, 29, 0.25)' : 'rgba(30, 34, 42, 0.22)';
    ctx.fillRect(px, py, pw, ph);
  }

  // Fine hairline asphalt crack lines
  ctx.strokeStyle = 'rgba(12, 16, 22, 0.42)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 4; i++) {
    let cx = rng() * size;
    let cy = rng() * size;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    for (let s = 0; s < 5; s++) {
      cx += (rng() - 0.5) * 26;
      cy += (rng() - 0.5) * 26;
      ctx.lineTo(cx, cy);
    }
    ctx.stroke();
  }

  return c;
}

function makeSidewalkTile(): HTMLCanvasElement {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const rng = makeRng(7719);

  // Dusty sandstone base
  ctx.fillStyle = '#c5b8a2';
  ctx.fillRect(0, 0, size, size);

  // Concrete paving slab grid with slight tint variation
  const tile = 32;
  for (let y = 0; y < size; y += tile) {
    for (let x = 0; x < size; x += tile) {
      const shade = 0.93 + rng() * 0.13;
      ctx.fillStyle = shadeColor('#c8baa3', shade);
      ctx.fillRect(x + 1, y + 1, tile - 2, tile - 2);

      // Subtle dust puddle in random corners
      if (rng() > 0.6) {
        ctx.fillStyle = `rgba(154, 123, 86, ${0.12 + rng() * 0.12})`;
        ctx.beginPath();
        ctx.arc(x + rng() * tile, y + rng() * tile, 4 + rng() * 7, 0, Math.PI * 2);
        ctx.fill();
      }
      // Slab mortar line
      ctx.strokeStyle = 'rgba(72, 62, 48, 0.28)';
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 0.5, y + 0.5, tile - 1, tile - 1);
    }
  }

  // Grit dust specks
  for (let i = 0; i < 220; i++) {
    ctx.fillStyle = rng() > 0.45 ? 'rgba(92,74,52,0.12)' : 'rgba(255,248,232,0.14)';
    ctx.fillRect(rng() * size, rng() * size, 1.4, 1.4);
  }
  return c;
}

function makeEarthTile(night: boolean): HTMLCanvasElement {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const rng = makeRng(night ? 9201 : 3309);

  ctx.fillStyle = night ? '#1b202b' : '#d2c2a3';
  ctx.fillRect(0, 0, size, size);

  // Broad warm dusty soil patches
  for (let i = 0; i < 28; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 18 + rng() * 34;
    ctx.fillStyle = night
      ? rng() > 0.5
        ? 'rgba(38,44,58,0.32)'
        : 'rgba(18,22,30,0.28)'
      : rng() > 0.5
        ? 'rgba(186,162,126,0.25)'
        : 'rgba(229,215,187,0.25)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Fine sand grain & dry grass tufts
  for (let i = 0; i < 650; i++) {
    ctx.fillStyle = night ? 'rgba(100,116,139,0.08)' : 'rgba(120,96,64,0.12)';
    ctx.fillRect(rng() * size, rng() * size, 1.5, 1.5);
  }
  if (!night) {
    for (let i = 0; i < 18; i++) {
      ctx.fillStyle = 'rgba(101, 128, 68, 0.22)';
      const x = rng() * size;
      const y = rng() * size;
      ctx.beginPath();
      ctx.arc(x, y, 2 + rng() * 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  return c;
}

function makeGrassTile(): HTMLCanvasElement {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const rng = makeRng(5523);

  // Natural muted park lawn base (less neon/flat!)
  ctx.fillStyle = '#3a7d3c';
  ctx.fillRect(0, 0, size, size);

  // Soft mottled patches of lush green, dry golden grass & worn soil
  for (let i = 0; i < 42; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 12 + rng() * 28;
    const pick = rng();
    ctx.fillStyle =
      pick < 0.42
        ? 'rgba(72, 148, 62, 0.28)'
        : pick < 0.72
          ? 'rgba(38, 92, 42, 0.26)'
          : pick < 0.9
            ? 'rgba(134, 142, 68, 0.22)'
            : 'rgba(138, 114, 78, 0.22)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Fine grass blade strokes & specks
  for (let i = 0; i < 950; i++) {
    const gx = rng() * size;
    const gy = rng() * size;
    ctx.fillStyle =
      rng() > 0.5
        ? `rgba(116, 184, 84, ${0.14 + rng() * 0.16})`
        : `rgba(26, 66, 28, ${0.16 + rng() * 0.18})`;
    ctx.fillRect(gx, gy, rng() < 0.7 ? 1.3 : 2.2, rng() < 0.5 ? 2.4 : 1.4);
  }

  // Tiny wildflower / dry clover specks
  for (let i = 0; i < 24; i++) {
    ctx.fillStyle = rng() > 0.4 ? 'rgba(254, 240, 138, 0.26)' : 'rgba(248, 250, 252, 0.24)';
    ctx.beginPath();
    ctx.arc(rng() * size, rng() * size, 1.2 + rng() * 0.8, 0, Math.PI * 2);
    ctx.fill();
  }
  return c;
}

export function getCityPatterns(ctx: CanvasRenderingContext2D): CachedPatterns {
  if (patternsCache) return patternsCache;
  patternsCache = {
    asphaltDry: ctx.createPattern(makeAsphaltTile(false), 'repeat'),
    asphaltWet: ctx.createPattern(makeAsphaltTile(true), 'repeat'),
    sidewalk: ctx.createPattern(makeSidewalkTile(), 'repeat'),
    earth: ctx.createPattern(makeEarthTile(false), 'repeat'),
    earthNight: ctx.createPattern(makeEarthTile(true), 'repeat'),
    grass: ctx.createPattern(makeGrassTile(), 'repeat'),
  };
  return patternsCache;
}

// Draw natural dirt paths, worn soil patches, pebbles, and subtle park litter
export function drawParkDetails(
  ctx: CanvasRenderingContext2D,
  pk: { x: number; y: number; w: number; h: number; fountainX: number; fountainY: number; fountainR: number },
  lowGfx: boolean
): void {
  const rng = makeRng(hashString(`park_${pk.x}_${pk.y}`));

  // Worn sandy dirt cross-paths with soft organic borders
  const drawDirtStrip = (x: number, y: number, w: number, h: number) => {
    ctx.fillStyle = 'rgba(138, 108, 72, 0.55)';
    ctx.fillRect(x - 6, y - 6, w + 12, h + 12);
    ctx.fillStyle = '#c4a97d';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = 'rgba(168, 136, 94, 0.42)';
    ctx.fillRect(x + 4, y + 4, Math.max(0, w - 8), Math.max(0, h - 8));
  };
  drawDirtStrip(pk.fountainX - 24, pk.y, 48, pk.h);
  drawDirtStrip(pk.x, pk.fountainY - 24, pk.w, 48);

  // Subtle curved shortcut dirt trails cutting diagonally across park corners
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(130, 100, 64, 0.48)';
  ctx.lineWidth = 28;
  ctx.beginPath();
  ctx.moveTo(pk.x + 28, pk.y + 34);
  ctx.quadraticCurveTo(pk.fountainX - 90, pk.fountainY - 60, pk.fountainX - 58, pk.fountainY - 58);
  ctx.moveTo(pk.x + pk.w - 30, pk.y + pk.h - 32);
  ctx.quadraticCurveTo(pk.fountainX + 95, pk.fountainY + 75, pk.fountainX + 60, pk.fountainY + 58);
  ctx.stroke();
  ctx.strokeStyle = '#c2a77b';
  ctx.lineWidth = 18;
  ctx.stroke();
  ctx.restore();

  // Dusty circular dirt plaza around fountain
  ctx.fillStyle = 'rgba(138, 108, 72, 0.52)';
  ctx.beginPath();
  ctx.arc(pk.fountainX, pk.fountainY, pk.fountainR + 36, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#cbb38a';
  ctx.beginPath();
  ctx.arc(pk.fountainX, pk.fountainY, pk.fountainR + 28, 0, Math.PI * 2);
  ctx.fill();

  if (lowGfx) return;

  // Worn earth patches on the lawn where people sit
  for (let i = 0; i < 8; i++) {
    const px = pk.x + 48 + rng() * (pk.w - 96);
    const py = pk.y + 48 + rng() * (pk.h - 96);
    if (Math.hypot(px - pk.fountainX, py - pk.fountainY) < pk.fountainR + 55) continue;
    ctx.fillStyle = 'rgba(142, 114, 72, 0.32)';
    ctx.beginPath();
    ctx.ellipse(px, py, 16 + rng() * 18, 10 + rng() * 14, rng() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  // Scattered path pebbles
  ctx.fillStyle = 'rgba(87, 76, 60, 0.36)';
  for (let i = 0; i < 42; i++) {
    const onH = rng() > 0.5;
    const x = onH ? pk.x + 12 + rng() * (pk.w - 24) : pk.fountainX + (rng() - 0.5) * 44;
    const y = onH ? pk.fountainY + (rng() - 0.5) * 44 : pk.y + 12 + rng() * (pk.h - 24);
    ctx.beginPath();
    ctx.arc(x, y, 1.3 + rng() * 1.4, 0, Math.PI * 2);
    ctx.fill();
  }

  // Realistic light park litter (fallen dry leaves, snack wrappers, paper cups, scraps)
  const litterColors = ['#f8fafc', '#f97316', '#38bdf8', '#facc15', '#ec4899'];
  for (let i = 0; i < 24; i++) {
    const lx = pk.x + 28 + rng() * (pk.w - 56);
    const ly = pk.y + 28 + rng() * (pk.h - 56);
    if (Math.hypot(lx - pk.fountainX, ly - pk.fountainY) < pk.fountainR + 14) continue;
    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(rng() * Math.PI * 2);
    if (i % 3 === 0) {
      // Fallen dry brown/yellow leaf
      ctx.fillStyle = i % 2 === 0 ? '#854d0e' : '#a16207';
      ctx.beginPath();
      ctx.ellipse(0, 0, 3.6, 1.7, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (i % 3 === 1) {
      // Discarded snack wrapper / plastic scrap
      ctx.fillStyle = litterColors[i % litterColors.length];
      ctx.globalAlpha = 0.78;
      ctx.fillRect(-3.2, -2, 6.4, 4);
      ctx.globalAlpha = 1;
    } else {
      // Crushed paper cup
      ctx.fillStyle = '#e5e7eb';
      ctx.strokeStyle = 'rgba(15,23,42,0.4)';
      ctx.lineWidth = 0.5;
      ctx.beginPath();
      ctx.arc(0, 0, 2.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }
}

// Irregular layered tree canopy sprites (cached — 5 variants per shade!)
export function getTreeSprite(shade: string, variantIdx: number): {
  canvas: HTMLCanvasElement;
  ox: number;
  oy: number;
  size: number;
} {
  const v = ((variantIdx % 5) + 5) % 5;
  const key = `${shade}|v${v}`;
  const hit = treeSpriteCache.get(key);
  if (hit) return hit;

  const size = 96;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const rng = makeRng(hashString(key) + 17);
  const cx = size / 2;
  const cy = size / 2;
  const baseR = 30;

  // Soft irregular leaf shadow underneath
  ctx.fillStyle = 'rgba(15, 23, 12, 0.28)';
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + rng() * 0.4;
    const d = 6 + rng() * 8;
    ctx.beginPath();
    ctx.arc(cx + 6 + Math.cos(a) * d, cy + 7 + Math.sin(a) * d, 13 + rng() * 7, 0, Math.PI * 2);
    ctx.fill();
  }

  // Dark deep underside boughs
  ctx.fillStyle = shadeColor(shade, 0.62);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + rng() * 0.5;
    const d = 9 + rng() * 10;
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, 13 + rng() * 6, 0, Math.PI * 2);
    ctx.fill();
  }

  // Mid-tone irregular organic canopy clusters (never a perfect circle!)
  const midCount = 9;
  for (let i = 0; i < midCount; i++) {
    const a = (i / midCount) * Math.PI * 2 + rng() * 0.55;
    const d = rng() * (baseR * 0.58);
    ctx.fillStyle = i % 2 === 0 ? shade : shadeColor(shade, 1.12);
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, 11 + rng() * 8, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle top-left sunlit crown leaves
  for (let i = 0; i < 7; i++) {
    const a = Math.PI * 0.75 + rng() * Math.PI * 1.15;
    const d = 4 + rng() * 15;
    ctx.fillStyle = shadeColor(shade, 1.32 + rng() * 0.14);
    ctx.globalAlpha = 0.72;
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * d - 3, cy + Math.sin(a) * d - 3, 6 + rng() * 6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Variant 4 = Gulmohar / Bougainvillea blossoms accent!
  if (v === 4) {
    ctx.fillStyle = '#ea580c';
    for (let i = 0; i < 12; i++) {
      const a = rng() * Math.PI * 2;
      const d = rng() * 21;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, 2.2 + rng() * 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#fb923c';
    for (let i = 0; i < 6; i++) {
      const a = rng() * Math.PI * 2;
      const d = rng() * 17;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // Tiny dark branch peek & fine leaf speckles
    ctx.fillStyle = 'rgba(20, 40, 18, 0.28)';
    for (let i = 0; i < 14; i++) {
      const a = rng() * Math.PI * 2;
      const d = rng() * 22;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, 1.5 + rng() * 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const entry = { canvas: c, ox: cx, oy: cy, size };
  treeSpriteCache.set(key, entry);
  return entry;
}

// Generate deterministic authentic Desi street props, electric poles, wires, cracks & animals once on load
export function buildCityDecor(map: CityMapData, roadCenters: number[]): CityDecor {
  const rng = makeRng(202607);
  const patches: RoadPatch[] = [];
  const props: StreetProp[] = [];
  const poles: ElectricPole[] = [];
  const wires: StreetWire[] = [];
  const animals: StreetAnimal[] = [];
  const rw = map.roadWidth;
  const sw = map.sidewalkWidth;

  // 1. Road cracks, tar repair patches, and oil stains along avenues
  for (const pos of roadCenters) {
    // Vertical avenue patches
    for (let y = 140; y < map.height - 140; y += 260 + Math.floor(rng() * 190)) {
      const kind = rng() < 0.48 ? 'patch' : rng() < 0.8 ? 'crack' : 'stain';
      patches.push({
        x: pos + (rng() - 0.5) * (rw - 48),
        y,
        w: kind === 'patch' ? 28 + rng() * 44 : 18 + rng() * 30,
        h: kind === 'patch' ? 18 + rng() * 32 : 10 + rng() * 20,
        angle: kind === 'crack' ? (rng() - 0.5) * Math.PI : (rng() - 0.5) * 0.08,
        kind,
        shade: kind === 'patch' ? (rng() > 0.5 ? '#262c35' : '#1f252e') : 'rgba(15,19,25,0.45)',
      });
    }
    // Horizontal avenue patches
    for (let x = 140; x < map.width - 140; x += 260 + Math.floor(rng() * 190)) {
      const kind = rng() < 0.48 ? 'patch' : rng() < 0.8 ? 'crack' : 'stain';
      patches.push({
        x,
        y: pos + (rng() - 0.5) * (rw - 48),
        w: kind === 'patch' ? 24 + rng() * 42 : 18 + rng() * 30,
        h: kind === 'patch' ? 16 + rng() * 30 : 10 + rng() * 20,
        angle: kind === 'crack' ? (rng() - 0.5) * Math.PI : (rng() - 0.5) * 0.08,
        kind,
        shade: kind === 'patch' ? (rng() > 0.5 ? '#262c35' : '#1f252e') : 'rgba(15,19,25,0.45)',
      });
    }
  }

  // 2. Electric poles with sagging overhead catenary wires along sidewalks
  const poleOffset = rw / 2 + sw * 0.42;
  for (const pos of roadCenters) {
    // Only pole stretches between intersections
    for (let i = 0; i < roadCenters.length - 1; i++) {
      const start = roadCenters[i] + rw / 2 + 52;
      const end = roadCenters[i + 1] - rw / 2 - 52;
      if (end - start < 240) continue;

      const side = (i % 2 === 0 ? -1 : 1) as -1 | 1;
      const px = pos + side * poleOffset;
      const count = 3;
      const step = (end - start) / (count - 1);
      let prev: ElectricPole | null = null;
      for (let k = 0; k < count; k++) {
        const py = start + k * step;
        const p: ElectricPole = { x: px, y: py, axis: 'v', roadPos: pos, side };
        poles.push(p);
        if (prev) {
          wires.push({ x1: prev.x, y1: prev.y, x2: p.x, y2: p.y, sag: 12 + rng() * 10, count: 2 + (k % 2) });
        }
        prev = p;
      }

      // Occasional horizontal stretch wires too
      if (rng() > 0.45) {
        const hSide = (i % 2 === 0 ? 1 : -1) as -1 | 1;
        const py = pos + hSide * poleOffset;
        let prevH: ElectricPole | null = null;
        for (let k = 0; k < 3; k++) {
          const hx = start + k * step;
          const p: ElectricPole = { x: hx, y: py, axis: 'h', roadPos: pos, side: hSide };
          poles.push(p);
          if (prevH) {
            wires.push({ x1: prevH.x, y1: prevH.y, x2: p.x, y2: p.y, sag: 11 + rng() * 9, count: 2 });
          }
          prevH = p;
        }
      }
    }
  }

  // 3. Chai stalls, garbage piles, posters & wooden crates placed organically next to shops/houses
  for (const b of map.buildings) {
    if (b.kind === 'stadium_stand' || b.kind === 'atc_tower' || b.kind === 'petrol_canopy') continue;
    const bHash = hashString(b.id);
    // Chai stall near shops, kiosks, apartments
    if ((b.kind === 'shop' || b.kind === 'kiosk' || (b.kind === 'apartment' && bHash % 3 === 0)) && b.w > 140) {
      props.push({
        x: b.x + 28 + (bHash % Math.max(40, Math.floor(b.w - 60))),
        y: b.y + b.h + 15,
        angle: 0,
        kind: 'chai_stall',
        seed: bHash,
      });
    }
    // Roadside garbage cluster near building corner
    if (bHash % 2 === 0) {
      const cornerRight = bHash % 4 === 0;
      props.push({
        x: cornerRight ? b.x + b.w - 14 : b.x + 14,
        y: b.y + b.h + 12,
        angle: rng() * Math.PI * 2,
        kind: 'garbage',
        seed: bHash + 11,
      });
    }
    // Stacked crates/sacks outside shops/warehouses
    if (b.kind === 'shop' || b.kind === 'warehouse') {
      props.push({
        x: b.x + b.w + 13,
        y: b.y + 32 + (bHash % Math.max(25, Math.floor(b.h - 50))),
        angle: (rng() - 0.5) * 0.35,
        kind: 'crate_stack',
        seed: bHash + 33,
      });
    }
    // Colorful weathered wall poster strip at ground edge
    if (b.w > 160 && bHash % 3 !== 1) {
      props.push({
        x: b.x + b.w * 0.5 + (rng() - 0.5) * (b.w * 0.4),
        y: b.y + b.h + 3,
        angle: 0,
        kind: 'poster_board',
        seed: bHash + 55,
      });
    }
  }

  // 4. Stray Cows & Indie Street Dogs (peaceful ambient street life — no collision!)
  const cowPalettes: Array<[string, string | null]> = [
    ['#f5efe6', '#d6c7b2'],
    ['#efe9df', '#7c4a2d'],
    ['#b47b4e', '#f5efe6'],
    ['#d8d2c7', null],
    ['#7c4a2d', '#e5dcd0'],
  ];
  const dogPalettes: Array<[string, string | null]> = [
    ['#c68b59', '#f1e3d3'],
    ['#9e6f47', null],
    ['#d6c4ae', '#6b4f3a'],
    ['#3d352e', '#b08968'],
  ];

  // Scatter cows near roadsides/sidewalks and bazaar corners (avoiding center of fast lanes!)
  for (let i = 0; i < 20; i++) {
    const pos = roadCenters[Math.floor(rng() * roadCenters.length)];
    const side = rng() < 0.5 ? -1 : 1;
    const isVert = rng() < 0.5;
    const along = 480 + rng() * (map.width - 960);
    // Keep clear of intersections
    const nearInter = roadCenters.some((rc) => Math.abs(along - rc) < 150);
    if (nearInter) continue;
    const pal = cowPalettes[i % cowPalettes.length];
    const x = isVert ? pos + side * (rw / 2 - 2 + (rng() - 0.5) * 18) : along;
    const y = isVert ? along : pos + side * (rw / 2 - 2 + (rng() - 0.5) * 18);
    animals.push({
      id: i,
      kind: 'cow',
      x,
      y,
      angle: rng() * Math.PI * 2,
      baseColor: pal[0],
      spotColor: pal[1],
      resting: rng() < 0.45,
      phase: rng() * Math.PI * 2,
      scale: 0.92 + rng() * 0.2,
    });
  }

  // Scatter Indie dogs near chai stalls, park & building corners
  for (let i = 0; i < 24; i++) {
    const refProp = props[Math.floor(rng() * Math.max(1, props.length))];
    const pal = dogPalettes[i % dogPalettes.length];
    const x = refProp ? refProp.x + (rng() - 0.5) * 48 : map.park.fountainX + (rng() - 0.5) * 320;
    const y = refProp ? refProp.y + 12 + rng() * 18 : map.park.fountainY + (rng() - 0.5) * 260;
    animals.push({
      id: 100 + i,
      kind: 'dog',
      x,
      y,
      angle: rng() * Math.PI * 2,
      baseColor: pal[0],
      spotColor: pal[1],
      resting: rng() < 0.55,
      phase: rng() * Math.PI * 2,
      scale: 0.85 + rng() * 0.28,
    });
  }

  return { patches, props, poles, wires, animals };
}

// Draw varied authentic Indian roof details (water tanks, clothes lines, tin ridges, clay tiles, tarps, dishes)
export function drawDetailedRoof(
  ctx: CanvasRenderingContext2D,
  b: Building,
  rx: number,
  ry: number,
  timeElapsed: number,
  lowGfx: boolean
): void {
  const seed = hashString(b.id);
  const roofVariant = seed % 5;

  // Inner roof surface texture depending on building type/seed
  if (b.kind === 'warehouse' || (b.kind === 'kiosk' && roofVariant % 2 === 0)) {
    // Corrugated weathered metal/asbestos sheet roof
    ctx.fillStyle = shadeColor(b.roofColor, 0.86);
    ctx.fillRect(rx + 9, ry + 9, b.w - 18, b.h - 18);
    ctx.strokeStyle = 'rgba(30, 41, 59, 0.22)';
    ctx.lineWidth = 2;
    for (let y = ry + 14; y < ry + b.h - 12; y += 9) {
      ctx.beginPath();
      ctx.moveTo(rx + 10, y);
      ctx.lineTo(rx + b.w - 10, y);
      ctx.stroke();
    }
    // Rust streak patch
    if (seed % 2 === 0) {
      ctx.fillStyle = 'rgba(154, 52, 18, 0.16)';
      ctx.fillRect(rx + 18, ry + 14, b.w * 0.28, b.h - 28);
    }
  } else if (b.kind === 'villa' || (b.kind === 'house' && roofVariant === 2)) {
    // Terracotta / clay tile pitched roof with center ridge line (zero-gradient fast path)
    ctx.fillStyle = '#c2410c';
    ctx.fillRect(rx + 8, ry + 8, b.w - 16, b.h / 2 - 8);
    ctx.fillStyle = '#e05b16';
    ctx.fillRect(rx + 8, ry + Math.max(8, b.h * 0.28), b.w - 16, Math.max(0, b.h / 2 - b.h * 0.28));
    ctx.fillStyle = '#9a3412';
    ctx.fillRect(rx + 8, ry + b.h / 2, b.w - 16, b.h / 2 - 8);
    ctx.fillStyle = '#b43b10';
    ctx.fillRect(rx + 8, ry + b.h / 2, b.w - 16, Math.max(0, b.h * 0.22));
    // Subtle tile rows
    ctx.strokeStyle = 'rgba(67, 20, 7, 0.26)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let y = ry + 16; y < ry + b.h - 12; y += 12) {
      ctx.moveTo(rx + 10, y);
      ctx.lineTo(rx + b.w - 10, y);
    }
    ctx.stroke();
    // Ridge beam
    ctx.fillStyle = '#fef3c7';
    ctx.fillRect(rx + 8, ry + b.h / 2 - 2.5, b.w - 16, 5);
  } else if (b.kind !== 'stadium_stand' && b.kind !== 'petrol_canopy') {
    // Weathered concrete terrace with subtle monsoon damp stains & cracks
    const tint = 0.92 + (roofVariant * 0.03);
    ctx.fillStyle = shadeColor(b.roofColor, tint);
    ctx.fillRect(rx + 10, ry + 10, b.w - 20, b.h - 20);

    if (!lowGfx) {
      // Soft damp monsoon staining
      ctx.fillStyle = 'rgba(71, 68, 60, 0.11)';
      ctx.beginPath();
      ctx.ellipse(rx + 36 + (seed % 40), ry + 38 + ((seed >> 3) % 36), 34, 22, 0.4, 0, Math.PI * 2);
      ctx.fill();
      if (b.w > 180) {
        ctx.fillStyle = 'rgba(56, 62, 54, 0.09)';
        ctx.beginPath();
        ctx.ellipse(rx + b.w - 54, ry + b.h - 46, 28, 18, -0.3, 0, Math.PI * 2);
        ctx.fill();
      }
      // Subtle expansion joints
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.08)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(rx + b.w * 0.5, ry + 12);
      ctx.lineTo(rx + b.w * 0.5, ry + b.h - 12);
      ctx.stroke();
    }

    // Blue plastic tarpaulin corner patch on older houses/shops
    if ((b.kind === 'house' || b.kind === 'shop') && roofVariant === 3 && b.w > 130 && b.h > 110) {
      ctx.fillStyle = 'rgba(3, 105, 161, 0.78)';
      ctx.strokeStyle = 'rgba(12, 74, 110, 0.9)';
      ctx.lineWidth = 1.2;
      ctx.fillRect(rx + 16, ry + b.h - 62, 68, 44);
      ctx.strokeRect(rx + 16, ry + b.h - 62, 68, 44);
      ctx.strokeStyle = 'rgba(186, 230, 253, 0.25)';
      ctx.beginPath();
      ctx.moveTo(rx + 20, ry + b.h - 56);
      ctx.lineTo(rx + 78, ry + b.h - 22);
      ctx.stroke();
    }

    // Two-step inner parapet ambient-occlusion shadow strips (zero gradient allocation!)
    ctx.fillStyle = 'rgba(9, 13, 22, 0.26)';
    ctx.fillRect(rx + 10, ry + 10, b.w - 20, 7);
    ctx.fillRect(rx + 10, ry + 10, 7, b.h - 20);
    ctx.fillStyle = 'rgba(9, 13, 22, 0.12)';
    ctx.fillRect(rx + 10, ry + 17, b.w - 20, 9);
    ctx.fillRect(rx + 17, ry + 10, 9, b.h - 20);
    ctx.fillStyle = 'rgba(9, 13, 22, 0.14)';
    ctx.fillRect(rx + 10, ry + b.h - 17, b.w - 20, 7);
    ctx.fillRect(rx + b.w - 17, ry + 10, 7, b.h - 20);
  }

  // Solar panel array on select apartments/hospital/villas
  if (!lowGfx && (b.kind === 'hospital' || b.kind === 'villa' || (b.kind === 'apartment' && roofVariant === 4)) && b.w > 180 && b.h > 150) {
    const sx = rx + 26;
    const sy = ry + b.h - 58;
    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 3; i++) {
      const px = sx + i * 26;
      ctx.fillRect(px, sy, 22, 32);
      ctx.strokeRect(px, sy, 22, 32);
      ctx.fillStyle = '#1e3a8a';
      ctx.fillRect(px + 2, sy + 2, 18, 28);
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.35)';
      ctx.beginPath();
      ctx.moveTo(px + 2, sy + 16);
      ctx.lineTo(px + 20, sy + 16);
      ctx.stroke();
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = '#94a3b8';
    }
  }

  // Rooftop stair-well shack (mumty) on residential/apartment buildings
  if (!lowGfx && (b.kind === 'apartment' || b.kind === 'house') && b.w > 165 && b.h > 160 && roofVariant !== 2) {
    const mx = rx + b.w * 0.5 - 24;
    const my = ry + 18;
    // Stronger cast shadow down-right
    ctx.fillStyle = 'rgba(9, 13, 22, 0.42)';
    ctx.fillRect(mx + 8, my + 9, 48, 36);
    ctx.fillStyle = shadeColor(b.color, 1.08);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.4;
    ctx.fillRect(mx, my, 48, 36);
    ctx.strokeRect(mx, my, 48, 36);
    // Beveled sunlit top/left lip & shaded bottom/right lip
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(mx + 1, my + 1, 46, 3);
    ctx.fillRect(mx + 1, my + 1, 3, 34);
    ctx.fillStyle = 'rgba(9,13,22,0.28)';
    ctx.fillRect(mx + 1, my + 32, 46, 3);
    ctx.fillRect(mx + 44, my + 1, 3, 34);
  }

  // Sintex-style rooftop water tanks (single or twin, black or blue!)
  if (b.hasWaterTank && b.w > 90 && b.h > 90) {
    const tx = rx + b.w - 34;
    const ty = ry + 34;
    const tankCount = b.w > 260 && seed % 2 === 0 ? 2 : 1;
    for (let i = 0; i < tankCount; i++) {
      const cx = tx - i * 30;
      const isBlue = (seed + i) % 3 === 0;
      // Stronger angled ground shadow on roof terrace
      ctx.fillStyle = 'rgba(9,13,22,0.44)';
      ctx.beginPath();
      ctx.arc(cx + 5.5, ty + 6.5, 14, 0, Math.PI * 2);
      ctx.fill();
      // Ribbed cylinder tank
      ctx.fillStyle = isBlue ? '#0284c7' : '#111827';
      ctx.strokeStyle = isBlue ? '#7dd3fc' : '#475569';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(cx, ty, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Sunlit crescent rim highlight
      ctx.strokeStyle = 'rgba(255,255,255,0.28)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(cx, ty, 10.2, Math.PI * 0.9, Math.PI * 1.7);
      ctx.stroke();
      // Raised lid cap
      ctx.fillStyle = isBlue ? '#0369a1' : '#334155';
      ctx.beginPath();
      ctx.arc(cx, ty, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Satellite Dish TV antenna
  if (!lowGfx && (b.kind === 'house' || b.kind === 'apartment' || b.kind === 'villa') && seed % 2 === 1 && b.w > 120) {
    const dx = rx + 32;
    const dy = ry + b.h - 32;
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.arc(dx + 3, dy + 3, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e2e8f0';
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(dx, dy, 8.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(dx + 2, dy - 1, 2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Swaying rooftop clothes lines on residential houses & apartments!
  if (!lowGfx && (b.kind === 'house' || b.kind === 'apartment') && b.w > 150 && b.h > 140 && roofVariant !== 2) {
    const lx1 = rx + 24;
    const lx2 = rx + Math.min(b.w - 30, 126);
    const ly = ry + b.h * 0.54;
    const sway = Math.sin(timeElapsed * 2.1 + seed) * 2.5;
    // Rope line
    ctx.strokeStyle = 'rgba(51, 65, 85, 0.72)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(lx1, ly);
    ctx.quadraticCurveTo((lx1 + lx2) / 2, ly + 4 + sway * 0.5, lx2, ly);
    ctx.stroke();
    // Hanging colorful clothes (kurtas, sarees, towels)
    const clothColors = ['#f97316', '#f8fafc', '#ec4899', '#38bdf8', '#facc15', '#22c55e'];
    for (let i = 0; i < 4; i++) {
      const cx = lx1 + 14 + i * 21;
      const col = clothColors[(seed + i) % clothColors.length];
      ctx.fillStyle = col;
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.35)';
      ctx.lineWidth = 0.7;
      ctx.fillRect(cx + sway * 0.25, ly + 1.5, 11 + (i % 2) * 3, 14 + (i % 2) * 4);
      ctx.strokeRect(cx + sway * 0.25, ly + 1.5, 11 + (i % 2) * 3, 14 + (i % 2) * 4);
    }
  }
}

// Draw painted Hindi signboard awning facing the bottom street edge of shops & landmarks
export function drawHindiSignboard(ctx: CanvasRenderingContext2D, b: Building, rx: number, ry: number): void {
  if (!b.label) return;
  const info = HINDI_SIGN_MAP[b.label];
  if (!info) return;

  const sw = Math.min(b.w - 28, Math.max(108, info.hi.length * 14 + 30));
  const sh = 24;
  const sx = rx + b.w / 2 - sw / 2;
  const sy = ry + b.h - sh - 6;

  // Awning shadow
  ctx.fillStyle = 'rgba(0,0,0,0.34)';
  ctx.fillRect(sx + 2, sy + 3, sw, sh);

  // Hand-painted weathered signboard plate
  ctx.fillStyle = info.bg;
  ctx.strokeStyle = info.border;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(sx, sy, sw, sh, 3);
  ctx.fill();
  ctx.stroke();

  // Subtle decorative corner rivets/dots
  ctx.fillStyle = info.border;
  ctx.fillRect(sx + 3, sy + 3, 2.5, 2.5);
  ctx.fillRect(sx + sw - 5.5, sy + 3, 2.5, 2.5);
  ctx.fillRect(sx + 3, sy + sh - 5.5, 2.5, 2.5);
  ctx.fillRect(sx + sw - 5.5, sy + sh - 5.5, 2.5, 2.5);

  ctx.fillStyle = info.fg;
  ctx.font = 'bold 13px "Noto Sans Devanagari", "Barlow Condensed", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(info.hi, sx + sw / 2, sy + sh / 2 + 0.5);
}

// Draw Chai Stalls (Tapri), garbage piles, posters & wooden crates
export function drawStreetProp(ctx: CanvasRenderingContext2D, p: StreetProp, timeElapsed: number): void {
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.angle);

  if (p.kind === 'chai_stall') {
    // Shadow
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.fillRect(-19, -9, 44, 24);
    // Blue/orange plastic tarp canopy roof
    const tarpColor = p.seed % 2 === 0 ? '#0284c7' : '#ea580c';
    ctx.fillStyle = tarpColor;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.2;
    ctx.fillRect(-20, -11, 40, 18);
    ctx.strokeRect(-20, -11, 40, 18);
    // Striped fabric trim
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(-20, 4, 40, 3);
    // Wooden counter edge peeking out
    ctx.fillStyle = '#78350f';
    ctx.fillRect(-18, -9, 36, 5);
    // Tiny steel kettle & stove glow
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.arc(-8, -5, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f97316';
    ctx.globalAlpha = 0.55 + Math.sin(timeElapsed * 7 + p.seed) * 0.25;
    ctx.beginPath();
    ctx.arc(-8, -5, 1.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    // Tiny plastic stools
    for (const stx of [-14, 0, 14]) {
      ctx.fillStyle = stx === 0 ? '#dc2626' : '#1d4ed8';
      ctx.beginPath();
      ctx.arc(stx, 12, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 0.7;
      ctx.stroke();
    }
  } else if (p.kind === 'garbage') {
    const rng = makeRng(p.seed);
    // Dusty grime blotch underneath
    ctx.fillStyle = 'rgba(42, 36, 28, 0.35)';
    ctx.beginPath();
    ctx.ellipse(0, 0, 16, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    // Green/black trash bags & crumpled cardboard/wrappers
    for (let i = 0; i < 4; i++) {
      const gx = (rng() - 0.5) * 18;
      const gy = (rng() - 0.5) * 10;
      ctx.fillStyle = i === 0 ? '#18181b' : i === 1 ? '#1e3a5f' : i === 2 ? '#a16207' : '#e2e8f0';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 0.6;
      ctx.beginPath();
      ctx.arc(gx, gy, i < 2 ? 5.2 : 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    // Stray tiny plastic scraps
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(6, -5, 4, 2.5);
    ctx.fillStyle = '#f87171';
    ctx.fillRect(-8, 4, 3.5, 2.5);
  } else if (p.kind === 'crate_stack') {
    // Wooden mandi crates / spice sacks
    ctx.fillStyle = 'rgba(0,0,0,0.24)';
    ctx.fillRect(-10, -14, 22, 30);
    ctx.fillStyle = '#b45309';
    ctx.strokeStyle = '#451a03';
    ctx.lineWidth = 1;
    ctx.fillRect(-10, -15, 16, 14);
    ctx.strokeRect(-10, -15, 16, 14);
    ctx.fillStyle = '#15803d';
    ctx.fillRect(-7, -12, 10, 8); // greens hint
    ctx.fillStyle = '#d97706';
    ctx.fillRect(-9, 1, 16, 13);
    ctx.strokeRect(-9, 1, 16, 13);
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.arc(-1, 7, 3.5, 0, Math.PI * 2); // tomatoes/chilis hint
    ctx.fill();
  } else if (p.kind === 'poster_board') {
    // Colorful overlapping pasted street posters
    const cols = ['#facc15', '#ec4899', '#38bdf8', '#f97316'];
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = cols[(p.seed + i) % cols.length];
      ctx.strokeStyle = 'rgba(15,23,42,0.5)';
      ctx.lineWidth = 0.6;
      ctx.fillRect(-20 + i * 14, -3, 12, 6);
      ctx.strokeRect(-20 + i * 14, -3, 12, 6);
    }
  }

  ctx.restore();
}

// Draw peaceful stray Desi cows & Indie dogs with subtle tail/head animations
export function drawStreetAnimal(ctx: CanvasRenderingContext2D, a: StreetAnimal, timeElapsed: number): void {
  ctx.save();
  ctx.translate(a.x, a.y);
  ctx.rotate(a.angle);
  ctx.scale(a.scale, a.scale);

  if (a.kind === 'cow') {
    // Soft grounded shadow
    ctx.fillStyle = 'rgba(0,0,0,0.24)';
    ctx.beginPath();
    ctx.ellipse(2, 3.5, 17, 10, 0, 0, Math.PI * 2);
    ctx.fill();

    // Swishing tail
    const wag = Math.sin(timeElapsed * 2.8 + a.phase) * 4;
    ctx.strokeStyle = '#5c4033';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-15, 0);
    ctx.quadraticCurveTo(-21, wag * 0.6, -24, wag);
    ctx.stroke();

    // Legs peeking slightly if standing
    if (!a.resting) {
      ctx.fillStyle = shadeColor(a.baseColor, 0.8);
      ctx.fillRect(-10, -9.5, 4, 3);
      ctx.fillRect(-10, 6.5, 4, 3);
      ctx.fillRect(6, -9.5, 4, 3);
      ctx.fillRect(6, 6.5, 4, 3);
    }

    // Broad cow body with spine ridge shading
    ctx.fillStyle = a.baseColor;
    ctx.strokeStyle = '#292524';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(0, 0, 15.5, 9.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Organic brown/black patch spot
    if (a.spotColor) {
      ctx.fillStyle = a.spotColor;
      ctx.beginPath();
      ctx.ellipse(-4, -2.5, 6.5, 4.5, 0.4, 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle shoulder hump (Zebu / Desi cow silhouette!)
    ctx.fillStyle = shadeColor(a.baseColor, 0.92);
    ctx.beginPath();
    ctx.ellipse(8.5, 0, 4.2, 5.2, 0, 0, Math.PI * 2);
    ctx.fill();

    // Head bobbing gently
    const bob = Math.sin(timeElapsed * 1.4 + a.phase) * 0.08;
    ctx.save();
    ctx.translate(15, 0);
    ctx.rotate(bob);
    // Ears
    ctx.fillStyle = shadeColor(a.baseColor, 0.85);
    ctx.beginPath();
    ctx.ellipse(1, -6.2, 2.2, 3.8, -0.35, 0, Math.PI * 2);
    ctx.ellipse(1, 6.2, 2.2, 3.8, 0.35, 0, Math.PI * 2);
    ctx.fill();
    // Curved small horns
    ctx.strokeStyle = '#57534e';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, -3.5);
    ctx.lineTo(-2.5, -6.8);
    ctx.moveTo(0, 3.5);
    ctx.lineTo(-2.5, 6.8);
    ctx.stroke();
    // Muzzle & head
    ctx.fillStyle = a.baseColor;
    ctx.strokeStyle = '#292524';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.ellipse(3.5, 0, 6.5, 4.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#3f3f46';
    ctx.beginPath();
    ctx.ellipse(8.2, 0, 2, 2.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else {
    // Indie street dog
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.beginPath();
    ctx.ellipse(1.5, 2.5, 9.5, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Wagging curled tail
    const wag = Math.sin(timeElapsed * 5.2 + a.phase) * 3;
    ctx.strokeStyle = a.baseColor;
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-8, 0);
    ctx.quadraticCurveTo(-12, wag, -14, wag * 0.6);
    ctx.stroke();

    // Body (curled up if resting)
    ctx.fillStyle = a.baseColor;
    ctx.strokeStyle = '#1c1917';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.ellipse(0, 0, a.resting ? 7.8 : 9, a.resting ? 5.6 : 4.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (a.spotColor) {
      ctx.fillStyle = a.spotColor;
      ctx.beginPath();
      ctx.ellipse(-2, 1, 3.5, 2.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Pointy Indie ears + snout
    const hx = a.resting ? 5.8 : 8.5;
    ctx.fillStyle = shadeColor(a.baseColor, 0.78);
    ctx.beginPath();
    ctx.moveTo(hx - 1, -3.5);
    ctx.lineTo(hx - 2, -6.2);
    ctx.lineTo(hx + 2, -3.2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(hx - 1, 3.5);
    ctx.lineTo(hx - 2, 6.2);
    ctx.lineTo(hx + 2, 3.2);
    ctx.fill();

    ctx.fillStyle = a.baseColor;
    ctx.beginPath();
    ctx.ellipse(hx + 1.5, 0, 4.2, 3.1, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#09090b';
    ctx.beginPath();
    ctx.arc(hx + 5.2, 0, 1.3, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

// Draw striped steel Police Roadblock barricade with flashing amber warning lamp
export function drawRoadblockBarricade(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  angle: number,
  timeElapsed: number
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);

  // Soft ground shadow
  ctx.fillStyle = 'rgba(0,0,0,0.34)';
  ctx.fillRect(-w / 2 + 4, -h / 2 + 5, w, h);

  // Heavy dark steel frame
  ctx.fillStyle = '#1e293b';
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(-w / 2, -h / 2, w, h, 3);
  ctx.fill();
  ctx.stroke();

  // Diagonal hazard red/white stripes
  const stripeW = 9;
  const count = Math.ceil(w / stripeW);
  for (let i = 0; i < count; i++) {
    const sx = -w / 2 + i * stripeW;
    ctx.fillStyle = i % 2 === 0 ? '#ef4444' : '#f8fafc';
    ctx.fillRect(sx + 1, -h / 2 + 2, Math.min(stripeW - 1, w / 2 - sx - 1), h - 4);
  }

  // Flashing red/blue strobe lamps at each end
  const flash = Math.sin(timeElapsed * 14) > 0;
  ctx.fillStyle = flash ? '#ff3b30' : '#3b82f6';
  ctx.beginPath();
  ctx.arc(-w / 2 + 5, 0, 3.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = flash ? '#3b82f6' : '#ff3b30';
  ctx.beginPath();
  ctx.arc(w / 2 - 5, 0, 3.6, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}
