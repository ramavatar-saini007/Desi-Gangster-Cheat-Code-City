import { VehicleType } from './types';

export interface CachedSprite {
  canvas: HTMLCanvasElement;
  ox: number; // draw origin X offset from center (canvas.width / 2)
  oy: number; // draw origin Y offset from center (canvas.height / 2)
  w: number;  // logical CSS pixel width
  h: number;  // logical CSS pixel height
}

// Deterministic hash so dents, scratches, and roof details never flicker
export function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function makeRng(seed: number): () => number {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function clamp(n: number, min: number, max: number): number {
  return n < min ? min : n > max ? max : n;
}

function parseHex(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    return [r, g, b];
  }
  if (clean.length === 6) {
    return [
      parseInt(clean.slice(0, 2), 16),
      parseInt(clean.slice(2, 4), 16),
      parseInt(clean.slice(4, 6), 16),
    ];
  }
  return [128, 128, 128];
}

export function shadeColor(hex: string, factor: number): string {
  const [r, g, b] = parseHex(hex);
  const f = (c: number) => clamp(Math.round(c * factor), 0, 255);
  return `rgb(${f(r)},${f(g)},${f(b)})`;
}

export function mixColors(hexA: string, hexB: string, t: number): string {
  const [r1, g1, b1] = parseHex(hexA);
  const [r2, g2, b2] = parseHex(hexB);
  const r = Math.round(r1 + (r2 - r1) * t);
  const g = Math.round(g1 + (g2 - g1) * t);
  const b = Math.round(b1 + (b2 - b1) * t);
  return `rgb(${r},${g},${b})`;
}

// Render scale for crisp sprites on high-DPI phones without wasting RAM
const SPRITE_SCALE = 2;

const MAX_VEHICLE_CACHE = 72;
const MAX_SHADOW_CACHE = 32;

const vehicleCache = new Map<string, CachedSprite>();
const shadowCache = new Map<string, CachedSprite>();
const turretCache = new Map<number, CachedSprite>();
let rotorBlurCache: CachedSprite | null = null;

function createOffscreen(logicalW: number, logicalH: number): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
} {
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(logicalW * SPRITE_SCALE);
  canvas.height = Math.ceil(logicalH * SPRITE_SCALE);
  const ctx = canvas.getContext('2d')!;
  ctx.scale(SPRITE_SCALE, SPRITE_SCALE);
  return { canvas, ctx };
}

function lruSet(map: Map<string, CachedSprite>, key: string, value: CachedSprite, limit: number): void {
  if (map.has(key)) map.delete(key);
  map.set(key, value);
  if (map.size > limit) {
    const oldest = map.keys().next().value;
    if (oldest !== undefined) map.delete(oldest);
  }
}

export function getSoftShadowSprite(length: number, width: number, radius: number): CachedSprite {
  const l = Math.round(length);
  const w = Math.round(width);
  const r = Math.round(radius);
  const key = `${l}x${w}r${r}`;
  const hit = shadowCache.get(key);
  if (hit) return hit;

  const pad = 16;
  const cw = l + pad * 2;
  const ch = w + pad * 2;
  const { canvas, ctx } = createOffscreen(cw, ch);
  ctx.translate(cw / 2, ch / 2);

  // Layered soft shadow (zero shadowBlur dependency for crisp 60fps on all devices)
  const layers = [
    { grow: 9, alpha: 0.045 },
    { grow: 6, alpha: 0.065 },
    { grow: 3.5, alpha: 0.095 },
    { grow: 1.5, alpha: 0.13 },
    { grow: -1, alpha: 0.18 },
  ];
  for (const layer of layers) {
    const lw = Math.max(4, l + layer.grow * 2);
    const lh = Math.max(4, w + layer.grow * 2);
    ctx.fillStyle = `rgba(10, 12, 16, ${layer.alpha})`;
    ctx.beginPath();
    ctx.roundRect(-lw / 2, -lh / 2, lw, lh, Math.max(2, r + layer.grow * 0.6));
    ctx.fill();
  }

  const sprite: CachedSprite = { canvas, ox: cw / 2, oy: ch / 2, w: cw, h: ch };
  lruSet(shadowCache, key, sprite, MAX_SHADOW_CACHE);
  return sprite;
}

function drawTyre(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  len: number,
  wid: number,
  treadColor = '#262b33'
): void {
  ctx.save();
  ctx.translate(x, y);
  // Rubber body
  ctx.fillStyle = '#0c0f14';
  ctx.beginPath();
  ctx.roundRect(-len / 2, -wid / 2, len, wid, Math.min(2.2, wid / 2.2));
  ctx.fill();
  // Tread notches
  ctx.fillStyle = treadColor;
  const step = 3.6;
  for (let tx = -len / 2 + 2; tx < len / 2 - 2; tx += step) {
    ctx.fillRect(tx, -wid / 2 + 0.6, 1.5, wid - 1.2);
  }
  // Rim edge glint
  ctx.fillStyle = 'rgba(203, 213, 225, 0.25)';
  ctx.fillRect(-len * 0.28, -wid * 0.16, len * 0.56, wid * 0.32);
  ctx.restore();
}

function drawSideMirror(ctx: CanvasRenderingContext2D, x: number, y: number, side: -1 | 1, color: string): void {
  ctx.save();
  ctx.translate(x, y);
  // Stalk
  ctx.fillStyle = '#111827';
  ctx.fillRect(-1.5, side > 0 ? 0 : -4, 3, 4);
  // Housing
  ctx.fillStyle = shadeColor(color, 0.85);
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.ellipse(0, side * 4.5, 2.8, 1.9, side * 0.25, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawWiper(ctx: CanvasRenderingContext2D, x: number, y: number, len: number, angle: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.88)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(-len, 0);
  ctx.stroke();
  ctx.restore();
}

function drawGlassReflection(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  crackedTier: number,
  rng: () => number
): void {
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.clip();

  // Deep tinted sky gradient
  const grad = ctx.createLinearGradient(x, y, x + w, y + h);
  grad.addColorStop(0, '#0b1420');
  grad.addColorStop(0.32, '#1e354d');
  grad.addColorStop(0.6, '#142436');
  grad.addColorStop(1, '#09111a');
  ctx.fillStyle = grad;
  ctx.fillRect(x, y, w, h);

  // Diagonal sky glint bands
  ctx.fillStyle = 'rgba(224, 242, 254, 0.26)';
  ctx.beginPath();
  ctx.moveTo(x + w * 0.1, y);
  ctx.lineTo(x + w * 0.48, y);
  ctx.lineTo(x + w * 0.16, y + h);
  ctx.lineTo(x - w * 0.12, y + h);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = 'rgba(186, 230, 253, 0.14)';
  ctx.beginPath();
  ctx.moveTo(x + w * 0.62, y);
  ctx.lineTo(x + w * 0.78, y);
  ctx.lineTo(x + w * 0.46, y + h);
  ctx.lineTo(x + w * 0.34, y + h);
  ctx.closePath();
  ctx.fill();

  // Windshield cracks when damaged
  if (crackedTier >= 1) {
    const cx = x + w * (0.28 + rng() * 0.44);
    const cy = y + h * (0.25 + rng() * 0.5);
    const rays = crackedTier === 2 ? 7 : 4;
    ctx.strokeStyle = crackedTier === 2 ? 'rgba(241, 245, 249, 0.68)' : 'rgba(226, 232, 240, 0.46)';
    ctx.lineWidth = crackedTier === 2 ? 0.9 : 0.65;
    for (let i = 0; i < rays; i++) {
      const a = (i / rays) * Math.PI * 2 + rng() * 0.5;
      const rl = (crackedTier === 2 ? 9 : 5) + rng() * 8;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(a) * rl * 0.55, cy + Math.sin(a) * rl * 0.55);
      ctx.lineTo(cx + Math.cos(a + 0.18) * rl, cy + Math.sin(a + 0.18) * rl);
      ctx.stroke();
    }
    if (crackedTier === 2) {
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.35)';
      ctx.beginPath();
      ctx.arc(cx, cy, 4, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  ctx.restore();

  // Subtle rubber gasket border
  ctx.strokeStyle = '#090d16';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.stroke();
}

function drawDamageOverlay(
  ctx: CanvasRenderingContext2D,
  length: number,
  width: number,
  damageTier: number,
  rng: () => number
): void {
  if (damageTier <= 0) return;
  const hw = length / 2;
  const hh = width / 2;

  ctx.save();
  // Clip slightly inside silhouette so soot doesn't float off vehicle
  ctx.beginPath();
  ctx.roundRect(-hw + 0.5, -hh + 0.5, length - 1, width - 1, 7);
  ctx.clip();

  // Metallic paint scrapes
  const scrapeCount = damageTier === 2 ? 8 : 4;
  for (let i = 0; i < scrapeCount; i++) {
    const sx = (rng() - 0.5) * (length * 0.85);
    const sy = (rng() < 0.5 ? -1 : 1) * (hh * (0.55 + rng() * 0.38));
    const sl = 6 + rng() * 14;
    const sa = (rng() - 0.5) * 0.45;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(sa);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(203, 213, 225, 0.45)' : 'rgba(51, 65, 85, 0.55)';
    ctx.fillRect(-sl / 2, -0.8, sl, 1.5);
    ctx.restore();
  }

  // Soft dents (dark crescent + crisp bright lip)
  const dentCount = damageTier === 2 ? 4 : 2;
  for (let i = 0; i < dentCount; i++) {
    const dx = i === 0 ? hw * (0.62 + rng() * 0.25) : (rng() - 0.5) * length * 0.72;
    const dy = (rng() < 0.5 ? -1 : 1) * hh * (0.58 + rng() * 0.28);
    const dr = 3.5 + rng() * 3.5;
    const grad = ctx.createRadialGradient(dx - 1, dy - 1, 0.5, dx, dy, dr * 1.4);
    grad.addColorStop(0, 'rgba(9, 13, 22, 0.55)');
    grad.addColorStop(0.65, 'rgba(15, 23, 42, 0.25)');
    grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(dx, dy, dr * 1.4, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.arc(dx + 0.8, dy + 0.8, dr * 0.7, 0.3, Math.PI * 1.1);
    ctx.stroke();
  }

  // Heavy damage: scorch/soot patches & bent front crumple shading
  if (damageTier === 2) {
    const sootCount = 3;
    for (let i = 0; i < sootCount; i++) {
      const sx = hw * 0.45 + (rng() - 0.5) * 28;
      const sy = (rng() - 0.5) * width * 0.75;
      const sr = 9 + rng() * 11;
      const g = ctx.createRadialGradient(sx, sy, 1, sx, sy, sr);
      g.addColorStop(0, 'rgba(15, 12, 10, 0.62)');
      g.addColorStop(0.55, 'rgba(30, 22, 18, 0.34)');
      g.addColorStop(1, 'rgba(30, 22, 18, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
    }
    // Exposed rust/primer blotch
    ctx.fillStyle = 'rgba(124, 45, 18, 0.38)';
    ctx.beginPath();
    ctx.ellipse(hw * 0.74, (rng() - 0.5) * width * 0.5, 6, 3.5, 0.4, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawMetallicBodyBase(
  ctx: CanvasRenderingContext2D,
  hw: number,
  hh: number,
  length: number,
  width: number,
  r: number,
  color: string
): void {
  // Rich top-lit metallic paint gradient across width (y axis)
  const bodyGrad = ctx.createLinearGradient(0, -hh, 0, hh);
  bodyGrad.addColorStop(0, shadeColor(color, 1.24));
  bodyGrad.addColorStop(0.18, shadeColor(color, 1.08));
  bodyGrad.addColorStop(0.5, color);
  bodyGrad.addColorStop(0.84, shadeColor(color, 0.8));
  bodyGrad.addColorStop(1, shadeColor(color, 0.62));

  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.roundRect(-hw, -hh, length, width, r);
  ctx.fill();

  // Subtle front-to-back shading depth
  const longGrad = ctx.createLinearGradient(-hw, 0, hw, 0);
  longGrad.addColorStop(0, 'rgba(0,0,0,0.2)');
  longGrad.addColorStop(0.35, 'rgba(255,255,255,0.06)');
  longGrad.addColorStop(0.75, 'rgba(255,255,255,0.09)');
  longGrad.addColorStop(1, 'rgba(0,0,0,0.16)');
  ctx.fillStyle = longGrad;
  ctx.beginPath();
  ctx.roundRect(-hw, -hh, length, width, r);
  ctx.fill();

  // Crisp dark edge outline
  ctx.strokeStyle = '#090d16';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(-hw, -hh, length, width, r);
  ctx.stroke();

  // Specular side shoulder crease highlights
  ctx.strokeStyle = 'rgba(255,255,255,0.24)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-hw + r, -hh + 2.2);
  ctx.lineTo(hw - r, -hh + 2.2);
  ctx.stroke();
}

function drawBikeSprite(
  ctx: CanvasRenderingContext2D,
  length: number,
  width: number,
  color: string,
  damageTier: number,
  rng: () => number
): void {
  const hw = length / 2;
  // Rear & front knobby rubber tyres
  drawTyre(ctx, -hw + 7, 0, 14, 7.5, '#1e242c');
  drawTyre(ctx, hw - 7, 0, 13, 6.5, '#1e242c');

  // Dual chrome exhaust pipes with heat shields
  const exGrad = ctx.createLinearGradient(-hw + 1, 5, -hw + 22, 8);
  exGrad.addColorStop(0, '#64748b');
  exGrad.addColorStop(0.5, '#e2e8f0');
  exGrad.addColorStop(1, '#94a3b8');
  ctx.fillStyle = exGrad;
  ctx.beginPath();
  ctx.roundRect(-hw - 1, 5.2, 23, 3.4, 1.5);
  ctx.fill();
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(-hw - 1.5, 5.6, 2, 2.6);

  // Rear mudguard + tiny red brake lamp
  ctx.fillStyle = shadeColor(color, 0.78);
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(-hw + 1, -4.5, 11, 9, 4);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(-hw + 1, -2.5, 2.4, 5);

  // Engine casing with cooling fins
  ctx.fillStyle = '#475569';
  ctx.fillRect(-1, -5.8, 12, 11.6);
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 0.7;
  for (let fx = 0.5; fx < 10; fx += 2.2) {
    ctx.beginPath();
    ctx.moveTo(fx, -5.2);
    ctx.lineTo(fx, 5.2);
    ctx.stroke();
  }

  // Ribbed black leather saddle
  const seatGrad = ctx.createLinearGradient(0, -5, 0, 5);
  seatGrad.addColorStop(0, '#27272a');
  seatGrad.addColorStop(0.5, '#18181b');
  seatGrad.addColorStop(1, '#09090b');
  ctx.fillStyle = seatGrad;
  ctx.beginPath();
  ctx.roundRect(-13.5, -4.8, 15, 9.6, 4);
  ctx.fill();
  ctx.strokeStyle = '#3f3f46';
  ctx.lineWidth = 0.7;
  for (let sx = -10.5; sx < 0; sx += 3.2) {
    ctx.beginPath();
    ctx.moveTo(sx, -4.2);
    ctx.lineTo(sx, 4.2);
    ctx.stroke();
  }

  // Classic teardrop fuel tank (Bullet/Splendor style)
  const tankGrad = ctx.createLinearGradient(0, -6.5, 0, 6.5);
  tankGrad.addColorStop(0, shadeColor(color, 1.32));
  tankGrad.addColorStop(0.42, color);
  tankGrad.addColorStop(1, shadeColor(color, 0.58));
  ctx.fillStyle = tankGrad;
  ctx.strokeStyle = '#090d16';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.ellipse(5.5, 0, 9.5, 6.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Gold tank pinstripe + knee pad grips
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.ellipse(5.5, 0, 7.6, 4.6, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.28)';
  ctx.beginPath();
  ctx.ellipse(6.5, -2.5, 4.5, 1.5, -0.15, 0, Math.PI * 2);
  ctx.fill();
  // Fuel cap
  ctx.fillStyle = '#e2e8f0';
  ctx.beginPath();
  ctx.arc(6.5, 0, 1.8, 0, Math.PI * 2);
  ctx.fill();

  // Front chrome fender
  ctx.fillStyle = '#cbd5e1';
  ctx.beginPath();
  ctx.roundRect(hw - 12, -3.6, 9, 7.2, 3);
  ctx.fill();

  // Wide chrome handlebars + rubber grips + round mirrors
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(11, -9.8);
  ctx.lineTo(13, -3.5);
  ctx.lineTo(13, 3.5);
  ctx.lineTo(11, 9.8);
  ctx.stroke();
  // Black grips
  ctx.strokeStyle = '#09090b';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(10.6, -11.4);
  ctx.lineTo(11.4, -8.2);
  ctx.moveTo(10.6, 11.4);
  ctx.lineTo(11.4, 8.2);
  ctx.stroke();
  // Round chrome rear-view mirrors
  ctx.fillStyle = '#94a3b8';
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  ctx.arc(13.5, -12.2, 2.2, 0, Math.PI * 2);
  ctx.arc(13.5, 12.2, 2.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Classic round headlight chrome bezel + lens
  ctx.fillStyle = '#e2e8f0';
  ctx.beginPath();
  ctx.ellipse(hw - 4.5, 0, 3.4, 4.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fef9c3';
  ctx.beginPath();
  ctx.ellipse(hw - 3.6, 0, 2.1, 3.2, 0, 0, Math.PI * 2);
  ctx.fill();

  if (damageTier > 0) {
    drawDamageOverlay(ctx, length, width, damageTier, rng);
  }
}

function drawAutoSprite(
  ctx: CanvasRenderingContext2D,
  length: number,
  width: number,
  color: string,
  damageTier: number,
  rng: () => number
): void {
  const hw = length / 2;
  const hh = width / 2;

  // 3 rubber tyres (front single peeking under nose cowl, twin rear)
  drawTyre(ctx, hw - 8, 0, 12, 6.5);
  drawTyre(ctx, -hw + 9, -hh + 0.5, 12, 5.5);
  drawTyre(ctx, -hw + 9, hh - 0.5, 12, 5.5);

  // Rear black bumper bar
  ctx.fillStyle = '#18181b';
  ctx.beginPath();
  ctx.roundRect(-hw - 1.5, -hh + 2, 4, width - 4, 2);
  ctx.fill();

  // Iconic lower yellow-and-black auto body shell
  drawMetallicBodyBase(ctx, hw, hh, length, width, 11, color);

  // Yellow curved front nose cowl
  const noseGrad = ctx.createLinearGradient(0, -hh + 3, 0, hh - 3);
  noseGrad.addColorStop(0, '#fde047');
  noseGrad.addColorStop(0.5, '#facc15');
  noseGrad.addColorStop(1, '#ca8a04');
  ctx.fillStyle = noseGrad;
  ctx.beginPath();
  ctx.roundRect(hw - 18, -hh + 3, 17, width - 6, 8);
  ctx.fill();

  // Front windshield glass curved frame
  drawGlassReflection(ctx, hw - 14.5, -hh + 5, 7.5, width - 10, 3, damageTier, rng);
  drawWiper(ctx, hw - 13.5, 1, 6, 0.35);

  // Iconic classic green canvas canopy roof with ribbed sewn seams
  const roofGrad = ctx.createLinearGradient(0, -hh + 2, 0, hh - 2);
  roofGrad.addColorStop(0, '#22c55e');
  roofGrad.addColorStop(0.28, '#16a34a');
  roofGrad.addColorStop(0.75, '#15803d');
  roofGrad.addColorStop(1, '#14532d');
  ctx.fillStyle = roofGrad;
  ctx.strokeStyle = '#052e16';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(-hw + 2, -hh + 2.2, length - 19, width - 4.4, 7.5);
  ctx.fill();
  ctx.stroke();

  // Canvas hoop ribs across roof
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.25)';
  ctx.lineWidth = 1.3;
  for (let rx = -hw + 11; rx < hw - 18; rx += 9.5) {
    ctx.beginPath();
    ctx.moveTo(rx, -hh + 3);
    ctx.lineTo(rx, hh - 3);
    ctx.stroke();
  }
  // Sun highlight strip along canvas top
  ctx.fillStyle = 'rgba(220, 252, 231, 0.16)';
  ctx.fillRect(-hw + 6, -hh + 5, length - 28, 5);

  // Tiny "AUTO" meter crest / brass roof bars
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-hw + 3.5, -hh + 5.5);
  ctx.lineTo(-hw + 3.5, hh - 5.5);
  ctx.stroke();

  // Rear small window slit
  drawGlassReflection(ctx, -hw + 2.5, -8, 3.2, 16, 1.2, damageTier >= 2 ? 1 : 0, rng);

  // Side steel grab bars
  drawSideMirror(ctx, hw - 11, -hh + 2, -1, '#18181b');
  drawSideMirror(ctx, hw - 11, hh - 2, 1, '#18181b');

  // Front single iconic round center headlight + amber indicators
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.arc(hw - 1.8, 0, 4.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fef08a';
  ctx.beginPath();
  ctx.arc(hw - 1.4, 0, 2.9, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f97316';
  ctx.fillRect(hw - 2.6, -hh + 5.5, 2.2, 4);
  ctx.fillRect(hw - 2.6, hh - 9.5, 2.2, 4);

  // Twin rear red taillights
  ctx.fillStyle = '#991b1b';
  ctx.fillRect(-hw - 0.8, -hh + 5, 2.5, 5.5);
  ctx.fillRect(-hw - 0.8, hh - 10.5, 2.5, 5.5);

  drawDamageOverlay(ctx, length, width, damageTier, rng);
}

function drawSedanOrHatchSprite(
  ctx: CanvasRenderingContext2D,
  length: number,
  width: number,
  color: string,
  isHatch: boolean,
  damageTier: number,
  variant: number,
  rng: () => number
): void {
  const hw = length / 2;
  const hh = width / 2;

  // 4 realistic rubber tyres with tread
  drawTyre(ctx, hw - 14.5, -hh - 0.2, 14.5, 5.8);
  drawTyre(ctx, hw - 14.5, hh + 0.2, 14.5, 5.8);
  drawTyre(ctx, -hw + 14.5, -hh - 0.2, 14.5, 5.8);
  drawTyre(ctx, -hw + 14.5, hh + 0.2, 14.5, 5.8);

  // Front & rear bumpers (subtle molded plastic/chrome)
  ctx.fillStyle = '#1f2937';
  ctx.beginPath();
  ctx.roundRect(hw - 5.5, -hh + 2, 7, width - 4, 4);
  ctx.roundRect(-hw - 1.5, -hh + 2.5, 6, width - 5, 3.5);
  ctx.fill();

  // Body paint shell
  drawMetallicBodyBase(ctx, hw, hh, length, width, isHatch ? 9.5 : 8.5, color);

  // Hood sculpted creases & radiator vent
  ctx.strokeStyle = 'rgba(0,0,0,0.22)';
  ctx.lineWidth = 0.9;
  const hoodStart = hw - (isHatch ? 19 : 23);
  ctx.beginPath();
  ctx.moveTo(hoodStart, -hh + 7);
  ctx.lineTo(hw - 5, -hh + 9);
  ctx.moveTo(hoodStart, hh - 7);
  ctx.lineTo(hw - 5, hh - 9);
  ctx.stroke();

  // Subtle hood sheen highlight
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.beginPath();
  ctx.roundRect(hoodStart + 2, -hh + 9, hw - hoodStart - 9, width - 18, 4);
  ctx.fill();

  // Door seam lines & chrome door handles
  ctx.strokeStyle = 'rgba(0,0,0,0.26)';
  ctx.lineWidth = 0.85;
  ctx.beginPath();
  ctx.moveTo(-2, -hh + 1.5);
  ctx.lineTo(-2, -hh + 6);
  ctx.moveTo(-2, hh - 1.5);
  ctx.lineTo(-2, hh - 6);
  ctx.stroke();
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(-5, -hh + 1.2, 3.5, 1.2);
  ctx.fillRect(-5, hh - 2.4, 3.5, 1.2);
  ctx.fillRect(5, -hh + 1.2, 3.5, 1.2);
  ctx.fillRect(5, hh - 2.4, 3.5, 1.2);

  // Side mirrors
  drawSideMirror(ctx, hoodStart - 1.5, -hh + 1, -1, color);
  drawSideMirror(ctx, hoodStart - 1.5, hh - 1, 1, color);

  // Windshield (front) & Rear glass
  const wsX = hoodStart - 11;
  const rwX = isHatch ? -hw + 5.5 : -hw + 11.5;
  const rwW = isHatch ? 7.5 : 8.5;
  drawGlassReflection(ctx, wsX, -hh + 4.2, 12, width - 8.4, 3.5, damageTier, rng);
  drawGlassReflection(ctx, rwX, -hh + 4.8, rwW, width - 9.6, 2.5, damageTier >= 2 ? 1 : 0, rng);

  // Windshield wipers
  drawWiper(ctx, wsX + 1.2, -5.5, 9, 0.25);
  drawWiper(ctx, wsX + 1.2, 5.5, 9, 0.28);

  // Sculpted shaded roof panel
  const roofX = rwX + rwW - 0.5;
  const roofW = wsX - roofX + 0.5;
  const roofGrad = ctx.createLinearGradient(0, -hh + 4.2, 0, hh - 4.2);
  roofGrad.addColorStop(0, shadeColor(color, 1.28));
  roofGrad.addColorStop(0.35, shadeColor(color, 1.1));
  roofGrad.addColorStop(0.78, shadeColor(color, 0.9));
  roofGrad.addColorStop(1, shadeColor(color, 0.72));
  ctx.fillStyle = roofGrad;
  ctx.strokeStyle = 'rgba(0,0,0,0.38)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(roofX, -hh + 4.4, roofW, width - 8.8, 3);
  ctx.fill();
  ctx.stroke();

  // Variant roof details (sunroof or roof rails or crisp clean roof)
  if (variant === 1 && !isHatch) {
    // Tinted sunroof panel
    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(roofX + roofW * 0.42, -hh + 9, roofW * 0.36, width - 18, 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(186,230,253,0.22)';
    ctx.fillRect(roofX + roofW * 0.46, -hh + 10.5, 3, width - 21);
  } else if (variant === 2 && isHatch) {
    // Compact chrome roof rails
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(roofX + 3, -hh + 6.5);
    ctx.lineTo(roofX + roofW - 3, -hh + 6.5);
    ctx.moveTo(roofX + 3, hh - 6.5);
    ctx.lineTo(roofX + roofW - 3, hh - 6.5);
    ctx.stroke();
  }

  // Subtle roof whip antenna
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(roofX + 3, 0);
  ctx.lineTo(roofX - 5, 0);
  ctx.stroke();

  // License plate strips
  ctx.fillStyle = '#fef9c3';
  ctx.fillRect(hw - 1.2, -5.5, 1.5, 11);
  ctx.fillRect(-hw - 0.3, -5.5, 1.5, 11);

  // Recessed glass headlight lenses
  ctx.fillStyle = '#fef08a';
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  ctx.roundRect(hw - 4, -hh + 3.8, 3.8, 7.5, 1.5);
  ctx.roundRect(hw - 4, hh - 11.3, 3.8, 7.5, 1.5);
  ctx.fill();
  ctx.stroke();

  // Rear taillights
  ctx.fillStyle = '#991b1b';
  ctx.beginPath();
  ctx.roundRect(-hw + 0.2, -hh + 3.8, 2.8, 7.2, 1);
  ctx.roundRect(-hw + 0.2, hh - 11, 2.8, 7.2, 1);
  ctx.fill();

  drawDamageOverlay(ctx, length, width, damageTier, rng);
}

function drawSuvOrPoliceSprite(
  ctx: CanvasRenderingContext2D,
  length: number,
  width: number,
  color: string,
  isPolice: boolean,
  damageTier: number,
  variant: number,
  rng: () => number
): void {
  const hw = length / 2;
  const hh = width / 2;

  // Heavy chunky off-road tyres
  drawTyre(ctx, hw - 17, -hh - 1, 17, 7, '#272f3b');
  drawTyre(ctx, hw - 17, hh + 1, 17, 7, '#272f3b');
  drawTyre(ctx, -hw + 16, -hh - 1, 17, 7, '#272f3b');
  drawTyre(ctx, -hw + 16, hh + 1, 17, 7, '#272f3b');

  // Heavy front steel bullbar bumper
  ctx.fillStyle = '#18181b';
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(hw - 4, -hh + 1.5, 7.5, width - 3, 3);
  ctx.fill();
  ctx.stroke();
  // Bullbar twin fog lamps
  ctx.fillStyle = '#fde047';
  ctx.beginPath();
  ctx.arc(hw + 2.5, -7.5, 1.8, 0, Math.PI * 2);
  ctx.arc(hw + 2.5, 7.5, 1.8, 0, Math.PI * 2);
  ctx.fill();

  // Rear full-size spare tyre mounted on tailgate
  ctx.fillStyle = '#090d16';
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(-hw - 6.5, -9.5, 7.5, 19, 2.5);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = isPolice ? '#1e3a8a' : '#334155';
  ctx.fillRect(-hw - 5.2, -5.5, 3, 11);

  // Side running boards
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(-hw + 22, -hh - 1.8, length - 44, 2.5);
  ctx.fillRect(-hw + 22, hh - 0.7, length - 44, 2.5);

  // Main squared SUV body
  drawMetallicBodyBase(ctx, hw, hh, length, width, 6.5, color);

  if (isPolice) {
    // Classic Indian Police navy-blue & red accent livery bands
    ctx.fillStyle = '#1e3a8a';
    ctx.fillRect(-hw + 2, -hh + 1.5, length - 4, 4.5);
    ctx.fillRect(-hw + 2, hh - 6, length - 4, 4.5);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(-hw + 4, -hh + 6, length - 8, 2.2);
    ctx.fillRect(-hw + 4, hh - 8.2, length - 8, 2.2);
    // Hood emblem
    ctx.fillStyle = '#1e3a8a';
    ctx.font = 'bold 8px "Barlow Condensed", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('POLICE', hw - 13, 0);
  } else {
    // Bonnet power dome & twin cooling scoops (Thar/Scorpio vibe)
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.roundRect(hw - 23, -10, 17, 20, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#090d16';
    ctx.fillRect(hw - 19, -5.5, 6, 11);
    // Bonnet side latches
    ctx.fillStyle = '#475569';
    ctx.fillRect(hw - 9, -hh + 4.5, 3, 2);
    ctx.fillRect(hw - 9, hh - 6.5, 3, 2);
  }

  // Side mirrors
  drawSideMirror(ctx, hw - 24, -hh + 0.5, -1, '#111827');
  drawSideMirror(ctx, hw - 24, hh - 0.5, 1, '#111827');

  // Steep front windshield + rear tailgate glass
  drawGlassReflection(ctx, hw - 32.5, -hh + 4.5, 10.5, width - 9, 2.5, damageTier, rng);
  drawWiper(ctx, hw - 31.5, -6, 8, 0.25);
  drawWiper(ctx, hw - 31.5, 6, 8, 0.28);
  drawGlassReflection(ctx, -hw + 3.5, -hh + 5.5, 5.5, width - 11, 1.8, damageTier >= 2 ? 1 : 0, rng);

  // Shaded hardtop roof panel
  const roofX = -hw + 9.5;
  const roofW = length - 42;
  const roofColor = isPolice ? '#1e3a8a' : shadeColor(color, 1.35);
  const roofGrad = ctx.createLinearGradient(0, -hh + 4, 0, hh - 4);
  roofGrad.addColorStop(0, shadeColor(roofColor, 1.18));
  roofGrad.addColorStop(0.5, roofColor);
  roofGrad.addColorStop(1, shadeColor(roofColor, 0.72));
  ctx.fillStyle = roofGrad;
  ctx.strokeStyle = '#090d16';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(roofX, -hh + 4.2, roofW, width - 8.4, 3);
  ctx.fill();
  ctx.stroke();

  // Longitudinal stiffening ribs on SUV roof
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 1.1;
  for (let ry = -hh + 9; ry <= hh - 9; ry += 6.5) {
    ctx.beginPath();
    ctx.moveTo(roofX + 4, ry);
    ctx.lineTo(roofX + roofW - 4, ry);
    ctx.stroke();
  }

  if (isPolice) {
    // Roof siren lightbar housing (actual flashing bulbs overlaid dynamically!)
    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(-5.5, -11.5, 9, 23, 2.5);
    ctx.fill();
    ctx.stroke();
    // Long whip antenna on rear corner
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-hw + 12, -hh + 7);
    ctx.lineTo(-hw - 4, -hh + 4);
    ctx.stroke();
  } else if (variant >= 1) {
    // Rugged roof cargo rack with crossbars
    ctx.strokeStyle = '#090d16';
    ctx.lineWidth = 2;
    ctx.strokeRect(roofX + 3, -hh + 6, roofW - 8, width - 12);
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 1.2;
    for (let cx = roofX + 8; cx < roofX + roofW - 8; cx += 9) {
      ctx.beginPath();
      ctx.moveTo(cx, -hh + 6.5);
      ctx.lineTo(cx, hh - 6.5);
      ctx.stroke();
    }
    if (variant === 2) {
      // Strapped duffel bag / cargo crate
      ctx.fillStyle = '#78350f';
      ctx.strokeStyle = '#292524';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(roofX + 6, -8, 14, 16, 2.5);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#facc15';
      ctx.beginPath();
      ctx.moveTo(roofX + 10, -8);
      ctx.lineTo(roofX + 10, 8);
      ctx.moveTo(roofX + 16, -8);
      ctx.lineTo(roofX + 16, 8);
      ctx.stroke();
    }
  }

  // Front headlights
  ctx.fillStyle = '#fef08a';
  ctx.beginPath();
  ctx.roundRect(hw - 4.2, -hh + 4.2, 3.8, 7.2, 1.5);
  ctx.roundRect(hw - 4.2, hh - 11.4, 3.8, 7.2, 1.5);
  ctx.fill();

  // Rear vertical taillights
  ctx.fillStyle = '#991b1b';
  ctx.fillRect(-hw + 0.5, -hh + 4.2, 2.8, 7.2);
  ctx.fillRect(-hw + 0.5, hh - 11.4, 2.8, 7.2);

  drawDamageOverlay(ctx, length, width, damageTier, rng);
}

function drawSupercarSprite(
  ctx: CanvasRenderingContext2D,
  length: number,
  width: number,
  color: string,
  damageTier: number,
  rng: () => number
): void {
  const hw = length / 2;
  const hh = width / 2;

  // Wide low-profile racing slicks
  drawTyre(ctx, hw - 17, -hh + 0.2, 16, 6.2, '#1f2937');
  drawTyre(ctx, hw - 17, hh - 0.2, 16, 6.2, '#1f2937');
  drawTyre(ctx, -hw + 16, -hh + 0.5, 18, 7.2, '#1f2937');
  drawTyre(ctx, -hw + 16, hh - 0.5, 18, 7.2, '#1f2937');

  // Carbon-fiber front splitter protruding slightly
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.roundRect(hw - 5, -hh + 3, 7.5, width - 6, 4);
  ctx.fill();

  // Sleek tapered sculpted body shell
  drawMetallicBodyBase(ctx, hw, hh, length, width, 12, color);

  // Twin racing stripes with crisp white pinlines
  ctx.fillStyle = 'rgba(248, 250, 252, 0.9)';
  ctx.fillRect(-hw + 4, -5.2, length - 9, 3.6);
  ctx.fillRect(-hw + 4, 1.6, length - 9, 3.6);

  // Sculpted side air intake vents
  ctx.fillStyle = '#090d16';
  ctx.beginPath();
  ctx.moveTo(-4, -hh + 1.5);
  ctx.lineTo(10, -hh + 3.2);
  ctx.lineTo(-4, -hh + 5.2);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-4, hh - 1.5);
  ctx.lineTo(10, hh - 3.2);
  ctx.lineTo(-4, hh - 5.2);
  ctx.closePath();
  ctx.fill();

  // Side aero wing mirrors
  drawSideMirror(ctx, 13, -hh + 1, -1, color);
  drawSideMirror(ctx, 13, hh - 1, 1, color);

  // Panoramic curved cockpit glass pod
  drawGlassReflection(ctx, -hw + 17, -hh + 5.8, 41, width - 11.6, 8, damageTier, rng);

  // Mid-mounted engine bay louvers under clear glass
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(-hw + 18, -hh + 8.5, 11, width - 17);
  ctx.strokeStyle = '#ef4444';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-hw + 20, -4.5);
  ctx.lineTo(-hw + 27, -4.5);
  ctx.moveTo(-hw + 20, 4.5);
  ctx.lineTo(-hw + 27, 4.5);
  ctx.stroke();

  // Metallic canopy roof inset with center crease
  const rGrad = ctx.createLinearGradient(0, -hh + 7.5, 0, hh - 7.5);
  rGrad.addColorStop(0, shadeColor(color, 1.3));
  rGrad.addColorStop(0.5, color);
  rGrad.addColorStop(1, shadeColor(color, 0.72));
  ctx.fillStyle = rGrad;
  ctx.beginPath();
  ctx.roundRect(-8.5, -hh + 7.8, 17, width - 15.6, 4);
  ctx.fill();
  ctx.fillStyle = 'rgba(248,250,252,0.85)';
  ctx.fillRect(-8.5, -5.2, 17, 3.6);
  ctx.fillRect(-8.5, 1.6, 17, 3.6);

  // Aggressive carbon-fiber rear GT wing spoiler with endplates
  ctx.fillStyle = '#0f172a';
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.roundRect(-hw + 0.5, -hh + 1.2, 8, width - 2.4, 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = shadeColor(color, 1.15);
  ctx.fillRect(-hw + 0.2, -hh + 0.8, 9, 2.2);
  ctx.fillRect(-hw + 0.2, hh - 3, 9, 2.2);

  // Razor-sharp angled LED headlamps
  ctx.fillStyle = '#e0f2fe';
  ctx.beginPath();
  ctx.moveTo(hw - 10, -hh + 5.5);
  ctx.lineTo(hw - 2, -hh + 4.5);
  ctx.lineTo(hw - 3, -hh + 10.5);
  ctx.lineTo(hw - 8, -hh + 9);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(hw - 10, hh - 5.5);
  ctx.lineTo(hw - 2, hh - 4.5);
  ctx.lineTo(hw - 3, hh - 10.5);
  ctx.lineTo(hw - 8, hh - 9);
  ctx.closePath();
  ctx.fill();

  // Rear diffuser strip
  ctx.fillStyle = '#7f1d1d';
  ctx.fillRect(-hw - 0.5, -hh + 5, 2.6, 9);
  ctx.fillRect(-hw - 0.5, hh - 14, 2.6, 9);

  drawDamageOverlay(ctx, length, width, damageTier, rng);
}

function drawTruckSprite(
  ctx: CanvasRenderingContext2D,
  length: number,
  width: number,
  color: string,
  damageTier: number,
  rng: () => number
): void {
  const hw = length / 2;
  const hh = width / 2;

  // 6 heavy commercial tyres (dual rear axles + front steerable axle)
  drawTyre(ctx, hw - 20, -hh - 1.5, 19, 7.5, '#272f3b');
  drawTyre(ctx, hw - 20, hh + 1.5, 19, 7.5, '#272f3b');
  drawTyre(ctx, -hw + 14, -hh - 1.5, 19, 8, '#272f3b');
  drawTyre(ctx, -hw + 14, hh + 1.5, 19, 8, '#272f3b');
  drawTyre(ctx, -hw + 37, -hh - 1.5, 19, 8, '#272f3b');
  drawTyre(ctx, -hw + 37, hh + 1.5, 19, 8, '#272f3b');

  // Heavy painted chassis rails
  drawMetallicBodyBase(ctx, hw, hh, length, width, 5.5, color);

  // Rear wooden cargo deck with authentic hand-painted Desi Truck Art!
  const bedX = -hw + 2.5;
  const bedW = length - 35;
  const bedH = width - 5;

  // Base weathered wood border frame
  ctx.fillStyle = '#78350f';
  ctx.strokeStyle = '#1c1917';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(bedX, -bedH / 2, bedW, bedH, 3);
  ctx.fill();
  ctx.stroke();

  // Deep teal/emerald tarp cover with subtle fabric creases
  const tarpGrad = ctx.createLinearGradient(bedX, -bedH / 2, bedX, bedH / 2);
  tarpGrad.addColorStop(0, '#0f766e');
  tarpGrad.addColorStop(0.26, '#14b8a6');
  tarpGrad.addColorStop(0.55, '#0d9488');
  tarpGrad.addColorStop(0.85, '#115e59');
  tarpGrad.addColorStop(1, '#042f2e');
  ctx.fillStyle = tarpGrad;
  ctx.fillRect(bedX + 3.5, -bedH / 2 + 3.5, bedW - 7, bedH - 7);

  // Painted truck-art decorative marigold & magenta stripes
  ctx.fillStyle = '#facc15';
  ctx.fillRect(bedX + 5, -bedH / 2 + 5, bedW - 10, 4.2);
  ctx.fillRect(bedX + 5, bedH / 2 - 9.2, bedW - 10, 4.2);
  ctx.fillStyle = '#f97316';
  ctx.fillRect(bedX + 5, -bedH / 2 + 9.2, bedW - 10, 2.8);
  ctx.fillRect(bedX + 5, bedH / 2 - 12, bedW - 10, 2.8);

  // Rope lashings crisscrossing tarp
  ctx.strokeStyle = 'rgba(254, 243, 199, 0.42)';
  ctx.lineWidth = 1.1;
  for (let rx = bedX + 13; rx < bedX + bedW - 8; rx += 16) {
    ctx.beginPath();
    ctx.moveTo(rx, -bedH / 2 + 2);
    ctx.lineTo(rx + 6, bedH / 2 - 2);
    ctx.moveTo(rx + 6, -bedH / 2 + 2);
    ctx.lineTo(rx, bedH / 2 - 2);
    ctx.stroke();
  }

  // Painted scalloped lotus corner accents
  ctx.fillStyle = '#ec4899';
  for (const cx of [bedX + 8.5, bedX + bedW - 8.5]) {
    for (const cy of [-bedH / 2 + 8, bedH / 2 - 8]) {
      ctx.beginPath();
      ctx.arc(cx, cy, 2.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(cx, cy, 1.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ec4899';
    }
  }

  // Hand-painted classic lettering banner
  ctx.fillStyle = 'rgba(15, 23, 42, 0.65)';
  ctx.beginPath();
  ctx.roundRect(bedX + bedW / 2 - 31, -8, 62, 16, 3);
  ctx.fill();
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = '#fef08a';
  ctx.font = 'bold 9.5px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('HORN OK PLEASE', bedX + bedW / 2, 0.5);

  // Ornate Decorated Front Cab
  const cabX = hw - 30.5;
  const cabGrad = ctx.createLinearGradient(0, -hh + 3, 0, hh - 3);
  cabGrad.addColorStop(0, shadeColor(color, 1.28));
  cabGrad.addColorStop(0.5, color);
  cabGrad.addColorStop(1, shadeColor(color, 0.72));
  ctx.fillStyle = cabGrad;
  ctx.strokeStyle = '#1c1917';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(cabX, -hh + 3, 25, width - 6, 4.5);
  ctx.fill();
  ctx.stroke();

  // Iconic ornate painted crimson/gold Taj crown above cab windshield
  ctx.fillStyle = '#b91c1c';
  ctx.beginPath();
  ctx.roundRect(cabX + 2, -hh + 5.5, 13.5, width - 11, 3);
  ctx.fill();
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.fillStyle = '#fef08a';
  ctx.beginPath();
  ctx.arc(cabX + 8.5, 0, 3.2, 0, Math.PI * 2);
  ctx.fill();

  // Wide split commercial windshield with glare & twin wipers
  drawGlassReflection(ctx, hw - 13.5, -hh + 5, 7.8, width / 2 - 6, 1.8, damageTier, rng);
  drawGlassReflection(ctx, hw - 13.5, 1, 7.8, width / 2 - 6, 1.8, damageTier >= 2 ? 1 : 0, rng);
  drawWiper(ctx, hw - 12.2, -11, 7, 0.25);
  drawWiper(ctx, hw - 12.2, 11, 7, -0.25);

  // Extended commercial side mirrors on brackets
  drawSideMirror(ctx, hw - 13, -hh + 0.5, -1, '#1e293b');
  drawSideMirror(ctx, hw - 13, hh - 0.5, 1, '#1e293b');

  // Heavy painted steel front bumper with hazard stripes
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.roundRect(hw - 4.5, -hh + 1.5, 7, width - 3, 2.5);
  ctx.fill();
  ctx.fillStyle = '#facc15';
  ctx.fillRect(hw - 2, -hh + 8, 2.6, 8);
  ctx.fillRect(hw - 2, hh - 16, 2.6, 8);

  // Twin circular headlamps
  ctx.fillStyle = '#fef08a';
  ctx.beginPath();
  ctx.arc(hw - 2.2, -hh + 7.5, 3, 0, Math.PI * 2);
  ctx.arc(hw - 2.2, hh - 7.5, 3, 0, Math.PI * 2);
  ctx.fill();

  // Rear taillights
  ctx.fillStyle = '#b91c1c';
  ctx.fillRect(-hw + 0.5, -hh + 6, 2.5, 8);
  ctx.fillRect(-hw + 0.5, hh - 14, 2.5, 8);

  drawDamageOverlay(ctx, length, width, damageTier, rng);
}

function drawTankHullSprite(
  ctx: CanvasRenderingContext2D,
  length: number,
  width: number,
  damageTier: number,
  rng: () => number
): void {
  const hw = length / 2;
  const hh = width / 2;

  // Heavy caterpillar steel tracks with individual tread links
  for (const ty of [-hh, hh - 13.5]) {
    const tGrad = ctx.createLinearGradient(0, ty, 0, ty + 13.5);
    tGrad.addColorStop(0, '#111827');
    tGrad.addColorStop(0.5, '#334155');
    tGrad.addColorStop(1, '#090d16');
    ctx.fillStyle = tGrad;
    ctx.fillRect(-hw, ty, length, 13.5);
    ctx.strokeStyle = '#020617';
    ctx.lineWidth = 1.1;
    ctx.strokeRect(-hw, ty, length, 13.5);
    // Individual track grouser bars
    ctx.fillStyle = '#1e293b';
    for (let tx = -hw + 3; tx < hw - 2; tx += 6) {
      ctx.fillRect(tx, ty + 1, 2.6, 11.5);
    }
    // End drive sprocket glint
    ctx.fillStyle = '#64748b';
    ctx.fillRect(-hw + 1, ty + 3, 3, 7.5);
    ctx.fillRect(hw - 4, ty + 3, 3, 7.5);
  }

  // Armored sloped olive-drab steel hull
  const hullGrad = ctx.createLinearGradient(0, -hh + 10, 0, hh - 10);
  hullGrad.addColorStop(0, '#5a6d43');
  hullGrad.addColorStop(0.22, '#4d5d38');
  hullGrad.addColorStop(0.75, '#364226');
  hullGrad.addColorStop(1, '#26301b');
  ctx.fillStyle = hullGrad;
  ctx.strokeStyle = '#0f1709';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(-hw + 3, -hh + 10, length - 6, width - 20, 5);
  ctx.fill();
  ctx.stroke();

  // Sloped front glacis armor plate highlight
  ctx.fillStyle = 'rgba(217, 249, 157, 0.14)';
  ctx.beginPath();
  ctx.roundRect(hw - 20, -hh + 12.5, 14, width - 25, 2.5);
  ctx.fill();

  // Rear engine deck vents & twin exhaust louvers
  ctx.fillStyle = '#1f2916';
  ctx.fillRect(-hw + 8, -hh + 14, 17, 11);
  ctx.fillRect(-hw + 8, hh - 25, 17, 11);
  ctx.strokeStyle = '#4d5d38';
  ctx.lineWidth = 1;
  for (let vx = -hw + 10; vx < -hw + 24; vx += 3) {
    ctx.beginPath();
    ctx.moveTo(vx, -hh + 15);
    ctx.lineTo(vx, -hh + 24);
    ctx.moveTo(vx, hh - 24);
    ctx.lineTo(vx, hh - 15);
    ctx.stroke();
  }

  // Armor rivets & side skirt plates
  ctx.fillStyle = '#a3b18a';
  for (let rx = -hw + 10; rx <= hw - 10; rx += 12) {
    ctx.beginPath();
    ctx.arc(rx, -hh + 12.2, 1, 0, Math.PI * 2);
    ctx.arc(rx, hh - 12.2, 1, 0, Math.PI * 2);
    ctx.fill();
  }

  // Front tow hooks & armored headlamps
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(hw - 5, -13, 3.5, 3);
  ctx.fillRect(hw - 5, 10, 3.5, 3);
  ctx.fillStyle = '#fef08a';
  ctx.fillRect(hw - 5.5, -hh + 14.5, 3, 4.5);
  ctx.fillRect(hw - 5.5, hh - 19, 3, 4.5);

  // Subtle tactical chevron markings
  ctx.fillStyle = '#facc15';
  ctx.fillRect(hw - 12, -hh + 12.5, 4, 5);
  ctx.fillRect(hw - 12, hh - 17.5, 4, 5);

  drawDamageOverlay(ctx, length - 6, width - 20, damageTier, rng);
}

export function getTankTurretSprite(damageTier: number): CachedSprite {
  const hit = turretCache.get(damageTier);
  if (hit) return hit;

  const cw = 128;
  const ch = 68;
  const { canvas, ctx } = createOffscreen(cw, ch);
  ctx.translate(42, ch / 2); // pivot center slightly left so long cannon barrel fits cleanly!

  // Main tapered heavy cannon barrel with fume extractor & muzzle brake
  const barrelGrad = ctx.createLinearGradient(0, -5, 0, 5);
  barrelGrad.addColorStop(0, '#7c8f5e');
  barrelGrad.addColorStop(0.5, '#4d5d38');
  barrelGrad.addColorStop(1, '#27311a');
  ctx.fillStyle = barrelGrad;
  ctx.strokeStyle = '#0f1709';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(10, -4.2, 48, 8.4, 2);
  ctx.fill();
  ctx.stroke();

  // Bore evacuator (fume extractor bulge)
  ctx.fillStyle = '#5a6d43';
  ctx.fillRect(26, -5.6, 12, 11.2);
  ctx.strokeRect(26, -5.6, 12, 11.2);

  // Muzzle brake cap
  ctx.fillStyle = '#1f2916';
  ctx.fillRect(54, -5.2, 5.5, 10.4);
  ctx.fillStyle = '#020617';
  ctx.fillRect(58, -3.2, 2.5, 6.4);

  // Rear bustle stowage rack
  ctx.strokeStyle = '#1a2e05';
  ctx.lineWidth = 1.4;
  ctx.fillStyle = '#364226';
  ctx.fillRect(-26, -12, 10, 24);
  ctx.strokeRect(-26, -12, 10, 24);

  // Cast steel domed turret
  const turGrad = ctx.createRadialGradient(-4, -5, 3, 0, 0, 22);
  turGrad.addColorStop(0, '#7c8f5e');
  turGrad.addColorStop(0.55, '#55673d');
  turGrad.addColorStop(1, '#2b361e');
  ctx.fillStyle = turGrad;
  ctx.strokeStyle = '#0f1709';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.ellipse(-1, 0, 20.5, 18.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Gun mantlet armor shield
  ctx.fillStyle = '#3f4f2f';
  ctx.beginPath();
  ctx.roundRect(12, -9.5, 8.5, 19, 3);
  ctx.fill();
  ctx.stroke();

  // Commander cupola hatch & periscope
  ctx.fillStyle = '#364226';
  ctx.strokeStyle = '#0f1709';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(-5, -5.5, 6.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#facc15';
  ctx.beginPath();
  ctx.arc(-5, -5.5, 2, 0, Math.PI * 2);
  ctx.fill();

  // Loader hatch
  ctx.fillStyle = '#4d5d38';
  ctx.beginPath();
  ctx.arc(-4, 6.5, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Radio whip antenna
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-18, -11);
  ctx.lineTo(-34, -19);
  ctx.stroke();

  if (damageTier === 2) {
    ctx.fillStyle = 'rgba(15, 12, 10, 0.45)';
    ctx.beginPath();
    ctx.arc(8, 3, 9, 0, Math.PI * 2);
    ctx.fill();
  }

  const sprite: CachedSprite = { canvas, ox: 42, oy: ch / 2, w: cw, h: ch };
  turretCache.set(damageTier, sprite);
  return sprite;
}

function drawHelicopterSprite(
  ctx: CanvasRenderingContext2D,
  length: number,
  width: number,
  color: string,
  damageTier: number,
  rng: () => number
): void {
  const hw = length / 2;
  const hh = width / 2;

  // Heavy steel landing skids + cross struts
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 4.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-22, -hh + 5);
  ctx.lineTo(30, -hh + 5);
  ctx.moveTo(-22, hh - 5);
  ctx.lineTo(30, hh - 5);
  ctx.stroke();
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-16, -hh + 5);
  ctx.lineTo(-10, -hh + 13);
  ctx.moveTo(14, -hh + 5);
  ctx.lineTo(14, -hh + 13);
  ctx.moveTo(-16, hh - 5);
  ctx.lineTo(-10, hh - 13);
  ctx.moveTo(14, hh - 5);
  ctx.lineTo(14, hh - 13);
  ctx.stroke();

  // Stub wings / weapon hardpoints + twin side machine gun pods
  ctx.fillStyle = shadeColor(color, 0.72);
  ctx.strokeStyle = '#090d16';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(8, -hh + 1, 14, width - 2, 3);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(15, -hh - 1.5, 22, 4.5);
  ctx.fillRect(15, hh - 3, 22, 4.5);
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(34, -hh - 0.5, 4, 2.5);
  ctx.fillRect(34, hh - 2, 4, 2.5);

  // Tapered tail boom with riveted panel seams
  const tailGrad = ctx.createLinearGradient(0, -6, 0, 6);
  tailGrad.addColorStop(0, shadeColor(color, 1.25));
  tailGrad.addColorStop(0.5, color);
  tailGrad.addColorStop(1, shadeColor(color, 0.65));
  ctx.fillStyle = tailGrad;
  ctx.strokeStyle = '#090d16';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-hw, -3.2);
  ctx.lineTo(-10, -7.2);
  ctx.lineTo(-10, 7.2);
  ctx.lineTo(-hw, 3.2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Safety hazard stripes on tail boom
  ctx.fillStyle = '#facc15';
  ctx.fillRect(-hw + 9, -4.4, 5, 8.8);
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(-hw + 14, -4.6, 3.5, 9.2);

  // Tail horizontal stabilizer fins
  ctx.fillStyle = shadeColor(color, 0.88);
  ctx.beginPath();
  ctx.roundRect(-hw - 1, -15, 9.5, 30, 3);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#facc15';
  ctx.fillRect(-hw + 0.5, -15, 6.5, 4.5);
  ctx.fillRect(-hw + 0.5, 10.5, 6.5, 4.5);

  // Tail rotor hub
  ctx.fillStyle = '#cbd5e1';
  ctx.beginPath();
  ctx.arc(-hw + 2.5, -15.5, 3.2, 0, Math.PI * 2);
  ctx.fill();

  // Teardrop shaded main fuselage pod
  const fuseGrad = ctx.createRadialGradient(14, -6, 3, 12, 0, 36);
  fuseGrad.addColorStop(0, shadeColor(color, 1.38));
  fuseGrad.addColorStop(0.55, color);
  fuseGrad.addColorStop(1, shadeColor(color, 0.58));
  ctx.fillStyle = fuseGrad;
  ctx.strokeStyle = '#090d16';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.ellipse(12, 0, 33, 18.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Curved panoramic cockpit glass canopy with bright specular glare
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(25, 0, 16.5, 13.5, 0, -Math.PI * 0.54, Math.PI * 0.54);
  ctx.closePath();
  ctx.clip();
  const cGrad = ctx.createLinearGradient(14, -12, 40, 12);
  cGrad.addColorStop(0, '#0ea5e9');
  cGrad.addColorStop(0.4, '#0c4a6e');
  cGrad.addColorStop(1, '#082f49');
  ctx.fillStyle = cGrad;
  ctx.fillRect(10, -16, 34, 32);
  ctx.fillStyle = 'rgba(224,242,254,0.42)';
  ctx.beginPath();
  ctx.ellipse(28, -5.5, 8.5, 3.8, 0.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // Canopy structural struts
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.ellipse(25, 0, 16.5, 13.5, 0, -Math.PI * 0.54, Math.PI * 0.54);
  ctx.moveTo(25, -13);
  ctx.lineTo(25, 13);
  ctx.stroke();

  // Upper turbine housing & exhaust cowls
  ctx.fillStyle = '#1e293b';
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(-9, -8.5, 22, 17, 5);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#090d16';
  ctx.beginPath();
  ctx.ellipse(-9, -5.5, 3.5, 2.5, 0, 0, Math.PI * 2);
  ctx.ellipse(-9, 5.5, 3.5, 2.5, 0, 0, Math.PI * 2);
  ctx.fill();

  drawDamageOverlay(ctx, 64, 36, damageTier, rng);
}

export function getRotorBlurSprite(): CachedSprite {
  if (rotorBlurCache) return rotorBlurCache;
  const size = 120;
  const { canvas, ctx } = createOffscreen(size, size);
  const cx = size / 2;
  const cy = size / 2;
  const r = 54;

  // Soft translucent motion-blur disc
  const grad = ctx.createRadialGradient(cx, cy, 8, cx, cy, r);
  grad.addColorStop(0, 'rgba(15, 23, 42, 0.08)');
  grad.addColorStop(0.76, 'rgba(30, 41, 59, 0.14)');
  grad.addColorStop(0.92, 'rgba(250, 204, 21, 0.16)');
  grad.addColorStop(1, 'rgba(250, 204, 21, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();

  // Subtle concentric blur arcs
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.2)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, r - 6, 0.2, 1.3);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, r - 6, 3.3, 4.4);
  ctx.stroke();

  rotorBlurCache = { canvas, ox: cx, oy: cy, w: size, h: size };
  return rotorBlurCache;
}

export function getVehicleSprite(
  type: VehicleType,
  color: string,
  length: number,
  width: number,
  damageTier: 0 | 1 | 2,
  seedId: string
): CachedSprite {
  const variant = hashString(seedId) % 3;
  // Share sprite cache cleanly across identical type/color/damage/variant combos
  const key = `${type}|${color}|${length}x${width}|d${damageTier}|v${variant}`;
  const hit = vehicleCache.get(key);
  if (hit) return hit;

  const padX = type === 'tank' ? 16 : 16;
  const padY = type === 'helicopter' ? 14 : 16;
  const cw = length + padX * 2;
  const ch = width + padY * 2;
  const { canvas, ctx } = createOffscreen(cw, ch);
  ctx.translate(cw / 2, ch / 2);

  const rng = makeRng(hashString(`${type}_${variant}_d${damageTier}`));

  if (type === 'bike') {
    drawBikeSprite(ctx, length, width, color, damageTier, rng);
  } else if (type === 'auto') {
    drawAutoSprite(ctx, length, width, color, damageTier, rng);
  } else if (type === 'sedan') {
    drawSedanOrHatchSprite(ctx, length, width, color, false, damageTier, variant, rng);
  } else if (type === 'hatchback') {
    drawSedanOrHatchSprite(ctx, length, width, color, true, damageTier, variant, rng);
  } else if (type === 'suv') {
    drawSuvOrPoliceSprite(ctx, length, width, color, false, damageTier, variant, rng);
  } else if (type === 'police') {
    drawSuvOrPoliceSprite(ctx, length, width, color, true, damageTier, variant, rng);
  } else if (type === 'supercar') {
    drawSupercarSprite(ctx, length, width, color, damageTier, rng);
  } else if (type === 'truck') {
    drawTruckSprite(ctx, length, width, color, damageTier, rng);
  } else if (type === 'tank') {
    drawTankHullSprite(ctx, length, width, damageTier, rng);
  } else if (type === 'helicopter') {
    drawHelicopterSprite(ctx, length, width, color, damageTier, rng);
  }

  const sprite: CachedSprite = { canvas, ox: cw / 2, oy: ch / 2, w: cw, h: ch };
  lruSet(vehicleCache, key, sprite, MAX_VEHICLE_CACHE);
  return sprite;
}
