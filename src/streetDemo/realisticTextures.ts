import * as THREE from 'three';

export interface PbrTextureSet {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
}

// Deterministic pseudo-random helper so textures look consistent and never flicker
function makeRng(seed: number) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  isColor: boolean
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 4;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Weathered dusty asphalt road with oil stains, fine cracks, tire wear, and faded lane markings
 */
export function createAsphaltPbrSet(): PbrTextureSet {
  const size = 512;
  const rng = makeRng(104729);

  const albedoC = document.createElement('canvas');
  const roughC = document.createElement('canvas');
  const bumpC = document.createElement('canvas');
  albedoC.width = roughC.width = bumpC.width = size;
  albedoC.height = roughC.height = bumpC.height = size;

  const aCtx = albedoC.getContext('2d')!;
  const rCtx = roughC.getContext('2d')!;
  const bCtx = bumpC.getContext('2d')!;

  // Muted warm-charcoal asphalt base
  aCtx.fillStyle = '#4a4b4c';
  aCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#d4d4d4'; // ~0.83 matte roughness
  rCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  // Subtle dusty edge wear along road shoulders
  const leftDust = aCtx.createLinearGradient(0, 0, size * 0.24, 0);
  leftDust.addColorStop(0, 'rgba(138, 121, 98, 0.55)');
  leftDust.addColorStop(1, 'rgba(138, 121, 98, 0)');
  aCtx.fillStyle = leftDust;
  aCtx.fillRect(0, 0, size * 0.24, size);

  const rightDust = aCtx.createLinearGradient(size, 0, size * 0.76, 0);
  rightDust.addColorStop(0, 'rgba(138, 121, 98, 0.55)');
  rightDust.addColorStop(1, 'rgba(138, 121, 98, 0)');
  aCtx.fillStyle = rightDust;
  aCtx.fillRect(size * 0.76, 0, size * 0.24, size);

  // Aggregate mineral speckles
  for (let i = 0; i < 6500; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const w = 1 + rng() * 2.2;
    const shade = 55 + Math.floor(rng() * 48);
    aCtx.fillStyle = `rgba(${shade},${shade - 2},${shade - 4},0.35)`;
    aCtx.fillRect(x, y, w, w);

    const bVal = 90 + Math.floor(rng() * 80);
    bCtx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
    bCtx.fillRect(x, y, w, w);
  }

  // Dark tire tracks (slightly smoother roughness!)
  for (const tx of [size * 0.28, size * 0.36, size * 0.64, size * 0.72]) {
    aCtx.fillStyle = 'rgba(32, 32, 34, 0.24)';
    aCtx.fillRect(tx - 10, 0, 20, size);
    rCtx.fillStyle = 'rgba(145, 145, 145, 0.55)';
    rCtx.fillRect(tx - 10, 0, 20, size);
  }

  // Oil drips & dark grime patches
  for (let i = 0; i < 16; i++) {
    const ox = size * (0.2 + rng() * 0.6);
    const oy = rng() * size;
    const rad = 10 + rng() * 28;
    const g = aCtx.createRadialGradient(ox, oy, 1, ox, oy, rad);
    g.addColorStop(0, 'rgba(26, 25, 24, 0.42)');
    g.addColorStop(1, 'rgba(26, 25, 24, 0)');
    aCtx.fillStyle = g;
    aCtx.beginPath();
    aCtx.arc(ox, oy, rad, 0, Math.PI * 2);
    aCtx.fill();

    // Oil patches are slightly shinier
    const rg = rCtx.createRadialGradient(ox, oy, 1, ox, oy, rad);
    rg.addColorStop(0, 'rgba(95, 95, 95, 0.6)');
    rg.addColorStop(1, 'rgba(95, 95, 95, 0)');
    rCtx.fillStyle = rg;
    rCtx.beginPath();
    rCtx.arc(ox, oy, rad, 0, Math.PI * 2);
    rCtx.fill();
  }

  // Thin weathered cracks
  aCtx.strokeStyle = 'rgba(24, 24, 24, 0.55)';
  bCtx.strokeStyle = '#383838';
  for (let i = 0; i < 9; i++) {
    let cx = rng() * size;
    let cy = rng() * size;
    aCtx.lineWidth = 1 + rng() * 1.1;
    bCtx.lineWidth = 1.6;
    aCtx.beginPath();
    bCtx.beginPath();
    aCtx.moveTo(cx, cy);
    bCtx.moveTo(cx, cy);
    for (let s = 0; s < 6; s++) {
      cx += (rng() - 0.5) * 34;
      cy += 12 + rng() * 22;
      aCtx.lineTo(cx, cy);
      bCtx.lineTo(cx, cy);
    }
    aCtx.stroke();
    bCtx.stroke();
  }

  // Faded weathered center lane dashes
  aCtx.fillStyle = 'rgba(205, 198, 178, 0.52)';
  for (let y = 24; y < size; y += 128) {
    aCtx.fillRect(size * 0.5 - 5, y, 10, 62);
    // Wear cutouts in painted dash
    for (let k = 0; k < 25; k++) {
      aCtx.fillStyle = 'rgba(74, 75, 76, 0.45)';
      aCtx.fillRect(size * 0.5 - 5 + rng() * 10, y + rng() * 62, 2 + rng() * 4, 2 + rng() * 5);
    }
    aCtx.fillStyle = 'rgba(205, 198, 178, 0.52)';
  }

  return {
    map: finalizeTexture(albedoC, 1, 6, true),
    roughnessMap: finalizeTexture(roughC, 1, 6, false),
    bumpMap: finalizeTexture(bumpC, 1, 6, false),
  };
}

/**
 * Cracked concrete sidewalk slabs with dust in joints and subtle damp stains
 */
export function createSidewalkPbrSet(): PbrTextureSet {
  const size = 256;
  const rng = makeRng(22911);

  const albedoC = document.createElement('canvas');
  const roughC = document.createElement('canvas');
  const bumpC = document.createElement('canvas');
  albedoC.width = roughC.width = bumpC.width = size;
  albedoC.height = roughC.height = bumpC.height = size;

  const aCtx = albedoC.getContext('2d')!;
  const rCtx = roughC.getContext('2d')!;
  const bCtx = bumpC.getContext('2d')!;

  aCtx.fillStyle = '#928a7f';
  aCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#e0e0e0';
  rCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#888888';
  bCtx.fillRect(0, 0, size, size);

  // Slab joints (4×4 grid)
  const step = size / 4;
  for (let gx = 0; gx < 4; gx++) {
    for (let gy = 0; gy < 4; gy++) {
      const tint = Math.floor((rng() - 0.5) * 18);
      aCtx.fillStyle = `rgb(${144 + tint}, ${136 + tint}, ${125 + tint})`;
      aCtx.fillRect(gx * step + 2, gy * step + 2, step - 4, step - 4);
      aCtx.strokeStyle = 'rgba(66, 60, 52, 0.72)';
      aCtx.lineWidth = 2;
      aCtx.strokeRect(gx * step, gy * step, step, step);
      bCtx.strokeStyle = '#303030';
      bCtx.lineWidth = 3;
      bCtx.strokeRect(gx * step, gy * step, step, step);
    }
  }

  // Fine sand & grime stains
  for (let i = 0; i < 1800; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const d = Math.floor(rng() * 40);
    aCtx.fillStyle = `rgba(${110 + d},${98 + d},${82 + d},0.28)`;
    aCtx.fillRect(x, y, 2, 2);
  }
  for (let i = 0; i < 8; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 14 + rng() * 28;
    const g = aCtx.createRadialGradient(x, y, 1, x, y, r);
    g.addColorStop(0, 'rgba(62, 56, 48, 0.3)');
    g.addColorStop(1, 'rgba(62, 56, 48, 0)');
    aCtx.fillStyle = g;
    aCtx.beginPath();
    aCtx.arc(x, y, r, 0, Math.PI * 2);
    aCtx.fill();
  }

  return {
    map: finalizeTexture(albedoC, 2, 16, true),
    roughnessMap: finalizeTexture(roughC, 2, 16, false),
    bumpMap: finalizeTexture(bumpC, 2, 16, false),
  };
}

/**
 * Dry dusty roadside ground / soil with small gravel and muted dry grass patches
 */
export function createGroundDustPbrSet(): PbrTextureSet {
  const size = 256;
  const rng = makeRng(99371);

  const albedoC = document.createElement('canvas');
  const roughC = document.createElement('canvas');
  const bumpC = document.createElement('canvas');
  albedoC.width = roughC.width = bumpC.width = size;
  albedoC.height = roughC.height = bumpC.height = size;

  const aCtx = albedoC.getContext('2d')!;
  const rCtx = roughC.getContext('2d')!;
  const bCtx = bumpC.getContext('2d')!;

  aCtx.fillStyle = '#7e715e';
  aCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#ececec';
  rCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  // Subtle muted soil patches
  for (let i = 0; i < 36; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 16 + rng() * 44;
    const g = aCtx.createRadialGradient(x, y, 2, x, y, r);
    const col = rng() < 0.3 ? '86, 92, 66' : rng() < 0.65 ? '102, 88, 70' : '142, 128, 108';
    g.addColorStop(0, `rgba(${col}, 0.28)`);
    g.addColorStop(1, `rgba(${col}, 0)`);
    aCtx.fillStyle = g;
    aCtx.beginPath();
    aCtx.arc(x, y, r, 0, Math.PI * 2);
    aCtx.fill();
  }

  for (let i = 0; i < 2400; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const s = 1 + rng() * 2.5;
    const c = 80 + Math.floor(rng() * 55);
    aCtx.fillStyle = `rgba(${c + 12}, ${c + 2}, ${c - 10}, 0.35)`;
    aCtx.fillRect(x, y, s, s);
    bCtx.fillStyle = `rgb(${c},${c},${c})`;
    bCtx.fillRect(x, y, s, s);
  }

  return {
    map: finalizeTexture(albedoC, 18, 18, true),
    roughnessMap: finalizeTexture(roughC, 18, 18, false),
    bumpMap: finalizeTexture(bumpC, 18, 18, false),
  };
}

/**
 * Weathered plaster wall map (water streaks, lower damp grime, faint peeling texture)
 * Used softly on building main wall meshes to remove flat plastic CGI look.
 */
export function createWeatheredWallTexture(baseHex: string, seed: number): THREE.CanvasTexture {
  const size = 256;
  const rng = makeRng(seed);
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  // Subtle vertical rainwater streaks from top
  for (let i = 0; i < 26; i++) {
    const x = rng() * size;
    const len = 30 + rng() * 140;
    const g = ctx.createLinearGradient(0, 0, 0, len);
    g.addColorStop(0, 'rgba(42, 38, 33, 0.24)');
    g.addColorStop(1, 'rgba(42, 38, 33, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(x, 0, 4 + rng() * 10, len);
  }

  // Rising dampness & dust near bottom plinth
  const damp = ctx.createLinearGradient(0, size * 0.65, 0, size);
  damp.addColorStop(0, 'rgba(46, 41, 35, 0)');
  damp.addColorStop(1, 'rgba(46, 41, 35, 0.36)');
  ctx.fillStyle = damp;
  ctx.fillRect(0, size * 0.65, size, size * 0.35);

  // Plaster grit & faint scuff specks
  for (let i = 0; i < 1600; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const alpha = 0.04 + rng() * 0.09;
    ctx.fillStyle = rng() < 0.5 ? `rgba(255,248,236,${alpha})` : `rgba(38,32,26,${alpha})`;
    ctx.fillRect(x, y, 2 + rng() * 3, 2 + rng() * 3);
  }

  return finalizeTexture(c, 1, 1, true);
}

/**
 * Natural hazy afternoon sky dome (muted pale slate-blue -> warm dusty horizon)
 */
export function createNaturalSkyTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  const g = ctx.createLinearGradient(0, 0, 0, c.height);
  g.addColorStop(0.0, '#6a7f91'); // muted slate zenith
  g.addColorStop(0.32, '#99a8b2');
  g.addColorStop(0.54, '#c7c1b3'); // hazy dusty horizon
  g.addColorStop(0.68, '#b5a894');
  g.addColorStop(1.0, '#857968');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, c.width, c.height);

  // Very soft low-contrast sun bloom haze
  const sx = c.width * 0.28;
  const sy = c.height * 0.36;
  const sun = ctx.createRadialGradient(sx, sy, 6, sx, sy, 92);
  sun.addColorStop(0, 'rgba(248, 236, 208, 0.55)');
  sun.addColorStop(0.45, 'rgba(232, 214, 184, 0.2)');
  sun.addColorStop(1, 'rgba(232, 214, 184, 0)');
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, c.width, c.height);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}
