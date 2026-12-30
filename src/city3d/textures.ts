import * as THREE from 'three';

export interface PbrTextureSet {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  aoMap: THREE.CanvasTexture;
  emissiveMap?: THREE.CanvasTexture;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not initialize 2D canvas context');
  return [canvas, ctx];
}

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1,
  maxAnisotropy = 4
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.needsUpdate = true;
  return tex;
}

function finalizeLinearTexture(
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1,
  maxAnisotropy = 4
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Derives a seamless tangent-space normal map from a grayscale height buffer (0..1).
 */
function buildNormalMapFromHeight(
  height: Float32Array,
  w: number,
  h: number,
  strength: number,
  repeatX: number,
  repeatY: number,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(w, h);
  const img = ctx.createImageData(w, h);
  const data = img.data;

  const sample = (x: number, y: number): number => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return height[wy * w + wx];
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      // Sobel gradient on tiled height field
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dx = (tr + 2 * r + br) - (tl + 2 * l + bl);
      const dy = (bl + 2 * b + br) - (tl + 2 * t + tr);

      let nx = -dx * strength;
      let ny = -dy * strength;
      let nz = 1.0;
      const invLen = 1 / Math.hypot(nx, ny, nz);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;

      const idx = (y * w + x) * 4;
      data[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return finalizeLinearTexture(canvas, repeatX, repeatY, maxAnisotropy);
}

/**
 * Generates a realistic golden-hour Indian gradient sky dome texture with
 * soft hazy horizon melt, warm sun scattering, and wispy high clouds.
 */
export function createSkyDomeTexture(maxAnisotropy = 2): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(1024, 512);
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, '#1e4f8a');
  grad.addColorStop(0.24, '#3e7ab5');
  grad.addColorStop(0.42, '#78aad4');
  grad.addColorStop(0.51, '#c9d7e0');
  grad.addColorStop(0.58, '#e8cfa9');
  grad.addColorStop(0.66, '#e2b586');
  grad.addColorStop(0.76, '#c7a582');
  grad.addColorStop(1.0, '#8d7a66');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 512);

  // Subtle dusty horizon glow band right along equator
  const hazeGrad = ctx.createLinearGradient(0, 225, 0, 325);
  hazeGrad.addColorStop(0, 'rgba(244, 214, 178, 0)');
  hazeGrad.addColorStop(0.45, 'rgba(246, 207, 160, 0.38)');
  hazeGrad.addColorStop(0.75, 'rgba(232, 186, 140, 0.32)');
  hazeGrad.addColorStop(1, 'rgba(210, 174, 138, 0)');
  ctx.fillStyle = hazeGrad;
  ctx.fillRect(0, 225, 1024, 100);

  // Warm golden-hour solar disc + atmospheric Mie scattering halo
  const sunX = 720;
  const sunY = 236;
  const outerHalo = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, 210);
  outerHalo.addColorStop(0, 'rgba(255, 248, 224, 0.92)');
  outerHalo.addColorStop(0.14, 'rgba(255, 224, 168, 0.65)');
  outerHalo.addColorStop(0.38, 'rgba(252, 189, 126, 0.28)');
  outerHalo.addColorStop(1, 'rgba(248, 175, 118, 0)');
  ctx.fillStyle = outerHalo;
  ctx.beginPath();
  ctx.arc(sunX, sunY, 210, 0, Math.PI * 2);
  ctx.fill();

  const innerSun = ctx.createRadialGradient(sunX, sunY, 2, sunX, sunY, 22);
  innerSun.addColorStop(0, 'rgba(255, 255, 244, 1)');
  innerSun.addColorStop(0.6, 'rgba(255, 240, 200, 0.85)');
  innerSun.addColorStop(1, 'rgba(255, 218, 152, 0)');
  ctx.fillStyle = innerSun;
  ctx.beginPath();
  ctx.arc(sunX, sunY, 22, 0, Math.PI * 2);
  ctx.fill();

  // Layered wispy clouds with cool tops & warm golden undersides
  const rand = seededRand(8123);
  for (let i = 0; i < 28; i++) {
    const cx = rand() * 1024;
    const cy = 96 + rand() * 138;
    const rx = 38 + rand() * 88;
    const ry = 7 + rand() * 14;
    const nearSun = Math.max(0, 1 - Math.abs(cx - sunX) / 280);

    // Warm sunlit under-edge
    ctx.fillStyle = `rgba(${Math.round(244 + nearSun * 11)}, ${Math.round(216 + nearSun * 14)}, ${Math.round(190 - nearSun * 10)}, ${0.18 + rand() * 0.16})`;
    ctx.beginPath();
    ctx.ellipse(cx, cy + ry * 0.28, rx * 0.92, ry * 0.72, 0, 0, Math.PI * 2);
    ctx.fill();

    // Soft bright cloud body
    const topGrad = ctx.createLinearGradient(cx, cy - ry, cx, cy + ry);
    topGrad.addColorStop(0, `rgba(255, 250, 242, ${0.26 + rand() * 0.2})`);
    topGrad.addColorStop(1, 'rgba(218, 212, 206, 0.04)');
    ctx.fillStyle = topGrad;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  return finalizeTexture(canvas, 1, 1, maxAnisotropy);
}

/**
 * Generates clean, smooth, matte dark-grey asphalt PBR texture set
 * (roughness ~0.90-0.94, subtle aggregate noise, soft lane wear)
 * with crisp anti-aliased yellow centerline dashes and white shoulder lines.
 */
export function createRoadPbrSet(
  maxAnisotropy = 4,
  repeatX = 1,
  repeatY = 1
): PbrTextureSet {
  const S = 512;
  const [albedoC, aCtx] = makeCanvas(S, S);
  const [roughC, rCtx] = makeCanvas(S, S);
  const [bumpC, bCtx] = makeCanvas(S, S);
  const height = new Float32Array(S * S);
  const rand = seededRand(4021);

  // Smooth matte dark-grey asphalt base (natural daylight tone, never pitch black)
  aCtx.fillStyle = '#474c54';
  aCtx.fillRect(0, 0, S, S);
  rCtx.fillStyle = 'rgb(232,232,232)'; // ~0.91 uniform matte asphalt
  rCtx.fillRect(0, 0, S, S);
  bCtx.fillStyle = 'rgb(128,128,128)';
  bCtx.fillRect(0, 0, S, S);

  // Very gentle macro tonal variation (broad smooth patches, zero blotchy artifacts)
  for (let i = 0; i < 24; i++) {
    const x = rand() * S;
    const y = rand() * S;
    const rad = 60 + rand() * 110;
    const dark = rand() > 0.5;
    const ag = aCtx.createRadialGradient(x, y, 4, x, y, rad);
    ag.addColorStop(0, dark ? 'rgba(54,58,66,0.16)' : 'rgba(92,98,108,0.12)');
    ag.addColorStop(1, 'rgba(71,76,84,0)');
    aCtx.fillStyle = ag;
    aCtx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }

  // Soft subtle longitudinal lane wear (matte, NOT shiny wet tracks!)
  for (const lx of [122, 390]) {
    const tw = 64;
    const tg = aCtx.createLinearGradient(lx - tw, 0, lx + tw, 0);
    tg.addColorStop(0, 'rgba(44,48,54,0)');
    tg.addColorStop(0.5, 'rgba(44,48,54,0.14)');
    tg.addColorStop(1, 'rgba(44,48,54,0)');
    aCtx.fillStyle = tg;
    aCtx.fillRect(lx - tw, 0, tw * 2, S);

    // Keep roughness matte (0.86..0.92) so sun doesn't create harsh plastic sheen
    const trg = rCtx.createLinearGradient(lx - tw, 0, lx + tw, 0);
    trg.addColorStop(0, 'rgba(232,232,232,0)');
    trg.addColorStop(0.5, 'rgba(220,220,220,0.45)');
    trg.addColorStop(1, 'rgba(232,232,232,0)');
    rCtx.fillStyle = trg;
    rCtx.fillRect(lx - tw, 0, tw * 2, S);
  }

  // Subtle dusty concrete kerb fade along road shoulders
  for (const side of [0, 1]) {
    const x0 = side === 0 ? 0 : S - 36;
    const x1 = side === 0 ? 36 : S;
    const dg = aCtx.createLinearGradient(x0, 0, x1, 0);
    dg.addColorStop(side === 0 ? 0 : 1, 'rgba(138,132,122,0.22)');
    dg.addColorStop(side === 0 ? 1 : 0, 'rgba(138,132,122,0)');
    aCtx.fillStyle = dg;
    aCtx.fillRect(Math.min(x0, x1), 0, 36, S);
  }

  // Subtle, smooth micro-grain (no coarse pixelated speckle!)
  const aImg = aCtx.getImageData(0, 0, S, S);
  const rImg = rCtx.getImageData(0, 0, S, S);
  const bImg = bCtx.getImageData(0, 0, S, S);
  const ad = aImg.data;
  const rd = rImg.data;
  const bd = bImg.data;

  for (let i = 0; i < S * S; i++) {
    const idx = i * 4;
    const grain = (rand() - 0.5) * 9;
    ad[idx] = Math.min(255, Math.max(0, ad[idx] + grain));
    ad[idx + 1] = Math.min(255, Math.max(0, ad[idx + 1] + grain));
    ad[idx + 2] = Math.min(255, Math.max(0, ad[idx + 2] + grain));

    // Keep roughness cleanly matte (222..242 -> 0.87..0.95)
    const rVal = Math.min(242, Math.max(222, rd[idx] + (rand() - 0.5) * 8));
    rd[idx] = rd[idx + 1] = rd[idx + 2] = rVal;

    const bVal = Math.min(255, Math.max(0, 128 + grain * 0.9));
    bd[idx] = bd[idx + 1] = bd[idx + 2] = bVal;
    height[i] = bVal / 255;
  }
  aCtx.putImageData(aImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);

  // Crisp, clean white outer shoulder stripes
  aCtx.fillStyle = '#e5e7eb';
  aCtx.fillRect(18, 0, 9, S);
  aCtx.fillRect(S - 27, 0, 9, S);

  // Crisp, clean golden-yellow dashed centerline (zero noisy chipping flecks!)
  aCtx.fillStyle = '#f5c542';
  for (let y = 18; y < S; y += 128) {
    aCtx.fillRect(S * 0.5 - 6, y, 12, 72);
  }

  // Build matching AO canvas (subtle crevice darkening along kerb edges)
  const [aoC, aoCtx] = makeCanvas(S, S);
  aoCtx.fillStyle = 'rgb(255,255,255)';
  aoCtx.fillRect(0, 0, S, S);
  const aoL = aoCtx.createLinearGradient(0, 0, 48, 0);
  aoL.addColorStop(0, 'rgba(115,115,115,0.72)');
  aoL.addColorStop(1, 'rgba(255,255,255,0)');
  aoCtx.fillStyle = aoL;
  aoCtx.fillRect(0, 0, 48, S);
  const aoR = aoCtx.createLinearGradient(S - 48, 0, S, 0);
  aoR.addColorStop(0, 'rgba(255,255,255,0)');
  aoR.addColorStop(1, 'rgba(115,115,115,0.72)');
  aoCtx.fillStyle = aoR;
  aoCtx.fillRect(S - 48, 0, 48, S);

  return {
    map: finalizeTexture(albedoC, repeatX, repeatY, maxAnisotropy),
    roughnessMap: finalizeLinearTexture(roughC, repeatX, repeatY, maxAnisotropy),
    bumpMap: finalizeLinearTexture(bumpC, repeatX, repeatY, maxAnisotropy),
    normalMap: buildNormalMapFromHeight(height, S, S, 0.55, repeatX, repeatY, maxAnisotropy),
    aoMap: finalizeLinearTexture(aoC, repeatX, repeatY, maxAnisotropy),
  };
}

/**
 * Generates weathered Indian sandstone sidewalk paver PBR texture set
 * with dusty mortar joints, tonal variation, grit, and matching normal/roughness maps.
 */
export function createSidewalkPbrSet(
  maxAnisotropy = 4,
  repeatX = 2,
  repeatY = 2
): PbrTextureSet {
  const S = 512;
  const [albedoC, aCtx] = makeCanvas(S, S);
  const [roughC, rCtx] = makeCanvas(S, S);
  const [bumpC, bCtx] = makeCanvas(S, S);
  const height = new Float32Array(S * S);
  const rand = seededRand(6187);

  // Dusty mortar base
  aCtx.fillStyle = '#8b7e6b';
  aCtx.fillRect(0, 0, S, S);
  rCtx.fillStyle = 'rgb(244,244,244)';
  rCtx.fillRect(0, 0, S, S);
  bCtx.fillStyle = 'rgb(52,52,52)';
  bCtx.fillRect(0, 0, S, S);

  const tile = 64;
  for (let row = 0; row < S / tile; row++) {
    const offset = row % 2 === 0 ? 0 : tile * 0.5;
    for (let col = -1; col <= S / tile; col++) {
      const tx = col * tile + offset;
      const ty = row * tile;
      const tone = Math.round((rand() - 0.5) * 18);
      const r = 188 + tone;
      const g = 175 + tone;
      const b = 152 + tone;
      aCtx.fillStyle = `rgb(${r},${g},${b})`;
      aCtx.fillRect(tx + 2, ty + 2, tile - 4, tile - 4);

      // Slight grime border along joints
      aCtx.strokeStyle = 'rgba(92,80,64,0.32)';
      aCtx.lineWidth = 2;
      aCtx.strokeRect(tx + 3, ty + 3, tile - 6, tile - 6);

      // Slightly smoother paver top than mortar joint
      const rShade = 205 + Math.round((rand() - 0.5) * 26);
      rCtx.fillStyle = `rgb(${rShade},${rShade},${rShade})`;
      rCtx.fillRect(tx + 2, ty + 2, tile - 4, tile - 4);

      // Elevated tile body for strong joint normal bevel
      const bShade = 172 + Math.round((rand() - 0.5) * 18);
      bCtx.fillStyle = `rgb(${bShade},${bShade},${bShade})`;
      bCtx.fillRect(tx + 3, ty + 3, tile - 6, tile - 6);
    }
  }

  // Subtle surface scuffing & dust patches
  for (let i = 0; i < 24; i++) {
    const x = rand() * S;
    const y = rand() * S;
    const rad = 22 + rand() * 54;
    const g = aCtx.createRadialGradient(x, y, 2, x, y, rad);
    g.addColorStop(0, rand() > 0.5 ? 'rgba(130,114,92,0.22)' : 'rgba(218,208,188,0.16)');
    g.addColorStop(1, 'rgba(188,175,152,0)');
    aCtx.fillStyle = g;
    aCtx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }

  // Granite / sandstone grit grain
  const aImg = aCtx.getImageData(0, 0, S, S);
  const bImg = bCtx.getImageData(0, 0, S, S);
  for (let i = 0; i < S * S; i++) {
    const idx = i * 4;
    const grit = (rand() - 0.5) * 18;
    aImg.data[idx] = Math.min(255, Math.max(0, aImg.data[idx] + grit));
    aImg.data[idx + 1] = Math.min(255, Math.max(0, aImg.data[idx + 1] + grit));
    aImg.data[idx + 2] = Math.min(255, Math.max(0, aImg.data[idx + 2] + grit));
    const bv = Math.min(255, Math.max(0, bImg.data[idx] + grit * 0.9));
    bImg.data[idx] = bImg.data[idx + 1] = bImg.data[idx + 2] = bv;
    height[i] = bv / 255;
  }
  aCtx.putImageData(aImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);

  // Mortar crevice Ambient Occlusion map
  const [aoC, aoCtx] = makeCanvas(S, S);
  aoCtx.fillStyle = 'rgb(112,112,112)';
  aoCtx.fillRect(0, 0, S, S);
  for (let row = 0; row < S / tile; row++) {
    const offset = row % 2 === 0 ? 0 : tile * 0.5;
    for (let col = -1; col <= S / tile; col++) {
      const tx = col * tile + offset;
      const ty = row * tile;
      aoCtx.fillStyle = 'rgb(246,246,246)';
      aoCtx.fillRect(tx + 3, ty + 3, tile - 6, tile - 6);
    }
  }

  return {
    map: finalizeTexture(albedoC, repeatX, repeatY, maxAnisotropy),
    roughnessMap: finalizeLinearTexture(roughC, repeatX, repeatY, maxAnisotropy),
    bumpMap: finalizeLinearTexture(bumpC, repeatX, repeatY, maxAnisotropy),
    normalMap: buildNormalMapFromHeight(height, S, S, 2.4, repeatX, repeatY, maxAnisotropy),
    aoMap: finalizeLinearTexture(aoC, repeatX, repeatY, maxAnisotropy),
  };
}

/**
 * Generates dusty urban ground/earth PBR texture set beyond city roads.
 */
export function createOuterGroundPbrSet(
  maxAnisotropy = 4,
  repeatX = 30,
  repeatY = 30
): PbrTextureSet {
  const S = 256;
  const [albedoC, aCtx] = makeCanvas(S, S);
  const [roughC, rCtx] = makeCanvas(S, S);
  const [bumpC, bCtx] = makeCanvas(S, S);
  const height = new Float32Array(S * S);
  const rand = seededRand(9043);

  aCtx.fillStyle = '#aa9c82';
  aCtx.fillRect(0, 0, S, S);
  rCtx.fillStyle = 'rgb(242,242,242)';
  rCtx.fillRect(0, 0, S, S);
  bCtx.fillStyle = 'rgb(128,128,128)';
  bCtx.fillRect(0, 0, S, S);

  for (let i = 0; i < 42; i++) {
    const x = rand() * S;
    const y = rand() * S;
    const rad = 18 + rand() * 44;
    const g = aCtx.createRadialGradient(x, y, 2, x, y, rad);
    g.addColorStop(0, rand() > 0.45 ? 'rgba(136,120,94,0.34)' : 'rgba(186,174,148,0.28)');
    g.addColorStop(1, 'rgba(170,156,130,0)');
    aCtx.fillStyle = g;
    aCtx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }

  const aImg = aCtx.getImageData(0, 0, S, S);
  const bImg = bCtx.getImageData(0, 0, S, S);
  for (let i = 0; i < S * S; i++) {
    const idx = i * 4;
    const grain = (rand() - 0.5) * 28;
    const pebble = rand() > 0.985 ? (rand() > 0.5 ? 28 : -24) : 0;
    const d = grain + pebble;
    aImg.data[idx] = Math.min(255, Math.max(0, aImg.data[idx] + d * 0.72));
    aImg.data[idx + 1] = Math.min(255, Math.max(0, aImg.data[idx + 1] + d * 0.68));
    aImg.data[idx + 2] = Math.min(255, Math.max(0, aImg.data[idx + 2] + d * 0.62));
    const bv = Math.min(255, Math.max(0, bImg.data[idx] + d * 1.4));
    bImg.data[idx] = bImg.data[idx + 1] = bImg.data[idx + 2] = bv;
    height[i] = bv / 255;
  }
  aCtx.putImageData(aImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);

  const [aoC, aoCtx] = makeCanvas(S, S);
  aoCtx.fillStyle = 'rgb(242,242,242)';
  aoCtx.fillRect(0, 0, S, S);
  for (let i = 0; i < 24; i++) {
    const x = rand() * S;
    const y = rand() * S;
    const rad = 14 + rand() * 34;
    const g = aoCtx.createRadialGradient(x, y, 2, x, y, rad);
    g.addColorStop(0, 'rgba(148,148,148,0.4)');
    g.addColorStop(1, 'rgba(242,242,242,0)');
    aoCtx.fillStyle = g;
    aoCtx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }

  return {
    map: finalizeTexture(albedoC, repeatX, repeatY, maxAnisotropy),
    roughnessMap: finalizeLinearTexture(roughC, repeatX, repeatY, maxAnisotropy),
    bumpMap: finalizeLinearTexture(bumpC, repeatX, repeatY, maxAnisotropy),
    normalMap: buildNormalMapFromHeight(height, S, S, 1.8, repeatX, repeatY, maxAnisotropy),
    aoMap: finalizeLinearTexture(aoC, repeatX, repeatY, maxAnisotropy),
  };
}

/**
 * Generates weathered concrete base pad PBR texture set so downtown pads never look flat.
 */
export function createConcretePbrSet(
  maxAnisotropy = 4,
  repeatX = 12,
  repeatY = 14
): PbrTextureSet {
  const S = 256;
  const [albedoC, aCtx] = makeCanvas(S, S);
  const [roughC, rCtx] = makeCanvas(S, S);
  const [bumpC, bCtx] = makeCanvas(S, S);
  const height = new Float32Array(S * S);
  const rand = seededRand(2719);

  aCtx.fillStyle = '#3d3f44';
  aCtx.fillRect(0, 0, S, S);
  rCtx.fillStyle = 'rgb(225,225,225)';
  rCtx.fillRect(0, 0, S, S);
  bCtx.fillStyle = 'rgb(128,128,128)';
  bCtx.fillRect(0, 0, S, S);

  for (let i = 0; i < 28; i++) {
    const x = rand() * S;
    const y = rand() * S;
    const rad = 18 + rand() * 48;
    const dark = rand() > 0.5;
    const g = aCtx.createRadialGradient(x, y, 2, x, y, rad);
    g.addColorStop(0, dark ? 'rgba(26,27,30,0.3)' : 'rgba(92,94,98,0.2)');
    g.addColorStop(1, 'rgba(61,63,68,0)');
    aCtx.fillStyle = g;
    aCtx.fillRect(x - rad, y - rad, rad * 2, rad * 2);

    const rg = rCtx.createRadialGradient(x, y, 2, x, y, rad);
    rg.addColorStop(0, dark ? 'rgba(175,175,175,0.35)' : 'rgba(244,244,244,0.25)');
    rg.addColorStop(1, 'rgba(225,225,225,0)');
    rCtx.fillStyle = rg;
    rCtx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }

  const aImg = aCtx.getImageData(0, 0, S, S);
  const bImg = bCtx.getImageData(0, 0, S, S);
  for (let i = 0; i < S * S; i++) {
    const idx = i * 4;
    const g = (rand() - 0.5) * 20;
    aImg.data[idx] = Math.min(255, Math.max(0, aImg.data[idx] + g * 0.8));
    aImg.data[idx + 1] = Math.min(255, Math.max(0, aImg.data[idx + 1] + g * 0.8));
    aImg.data[idx + 2] = Math.min(255, Math.max(0, aImg.data[idx + 2] + g * 0.8));
    const bv = Math.min(255, Math.max(0, bImg.data[idx] + g * 1.4));
    bImg.data[idx] = bImg.data[idx + 1] = bImg.data[idx + 2] = bv;
    height[i] = bv / 255;
  }
  aCtx.putImageData(aImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);

  const [aoC, aoCtx] = makeCanvas(S, S);
  aoCtx.fillStyle = 'rgb(245,245,245)';
  aoCtx.fillRect(0, 0, S, S);
  aoCtx.strokeStyle = 'rgba(120,120,120,0.45)';
  aoCtx.lineWidth = 3;
  aoCtx.strokeRect(2, 2, S - 4, S - 4);
  aoCtx.beginPath();
  aoCtx.moveTo(S * 0.5, 0);
  aoCtx.lineTo(S * 0.5, S);
  aoCtx.moveTo(0, S * 0.5);
  aoCtx.lineTo(S, S * 0.5);
  aoCtx.stroke();

  return {
    map: finalizeTexture(albedoC, repeatX, repeatY, maxAnisotropy),
    roughnessMap: finalizeLinearTexture(roughC, repeatX, repeatY, maxAnisotropy),
    bumpMap: finalizeLinearTexture(bumpC, repeatX, repeatY, maxAnisotropy),
    normalMap: buildNormalMapFromHeight(height, S, S, 1.5, repeatX, repeatY, maxAnisotropy),
    aoMap: finalizeLinearTexture(aoC, repeatX, repeatY, maxAnisotropy),
  };
}

/**
 * Legacy helper kept for compatibility — returns albedo road texture.
 */
export function createRoadTexture(maxAnisotropy = 4): THREE.CanvasTexture {
  const set = createRoadPbrSet(maxAnisotropy, 1, 1);
  set.roughnessMap.dispose();
  set.bumpMap.dispose();
  set.normalMap.dispose();
  set.aoMap.dispose();
  return set.map;
}

/**
 * Legacy helper kept for compatibility — returns albedo sidewalk texture.
 */
export function createSidewalkTexture(maxAnisotropy = 4): THREE.CanvasTexture {
  const set = createSidewalkPbrSet(maxAnisotropy, 1, 1);
  set.roughnessMap.dispose();
  set.bumpMap.dispose();
  set.normalMap.dispose();
  set.aoMap.dispose();
  return set.map;
}

/**
 * Legacy helper kept for compatibility — returns albedo outer ground texture.
 */
export function createOuterGroundTexture(maxAnisotropy = 4): THREE.CanvasTexture {
  const set = createOuterGroundPbrSet(maxAnisotropy, 28, 28);
  set.roughnessMap.dispose();
  set.bumpMap.dispose();
  set.normalMap.dispose();
  set.aoMap.dispose();
  return set.map;
}

/**
 * Soft radial ground contact shadow texture.
 */
export function createContactShadowTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128, 128);
  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
  grad.addColorStop(0, 'rgba(18, 16, 14, 0.58)');
  grad.addColorStop(0.55, 'rgba(18, 16, 14, 0.25)');
  grad.addColorStop(1, 'rgba(18, 16, 14, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export interface BuildingPalette {
  wall: string;
  trim: string;
  awningA: string;
  awningB: string;
  shop: string;
  signText: string;
}

// Restrained sun-baked natural Indian urban palettes (never neon/candy cartoon tones)
export const INDIAN_BUILDING_PALETTES: BuildingPalette[] = [
  { wall: '#c9a684', trim: '#8a5136', awningA: '#993e32', awningB: '#e8decb', shop: '#312c28', signText: 'CHAI CORNER' },
  { wall: '#cbbca8', trim: '#844b40', awningA: '#286b63', awningB: '#e4dfd3', shop: '#2b3230', signText: 'DESI MART' },
  { wall: '#8fa9a5', trim: '#385d5a', awningA: '#b57b2a', awningB: '#e8e0cf', shop: '#2a2d33', signText: 'AUTO WORKS' },
  { wall: '#ccb47b', trim: '#8e5e26', awningA: '#822b38', awningB: '#e8dcc0', shop: '#322924', signText: 'DHABA 24H' },
  { wall: '#ba9289', trim: '#703d37', awningA: '#2d5285', awningB: '#dfe3e6', shop: '#292b33', signText: 'MOBILE ZONE' },
  { wall: '#b0b8a2', trim: '#536647', awningA: '#a34d28', awningB: '#e6dfd0', shop: '#2e312a', signText: 'BAZAAR' },
];

/**
 * Generates a realistic Indian building facade PBR set: sun-baked stucco grain,
 * water-stain streaks below parapet, glossy reflective window panes (low roughness),
 * corrugated shutter ridges (bump/normal), and matte plaster walls.
 */
export function createBuildingPbrSet(
  palette: BuildingPalette,
  floors: number,
  maxAnisotropy = 4
): PbrTextureSet {
  const S = 512;
  const [albedoC, aCtx] = makeCanvas(S, S);
  const [roughC, rCtx] = makeCanvas(S, S);
  const [bumpC, bCtx] = makeCanvas(S, S);
  const height = new Float32Array(S * S);
  const rand = seededRand(
    floors * 997 + palette.signText.charCodeAt(0) * 131 + palette.wall.charCodeAt(2) * 37
  );

  // Main painted stucco wall (matte roughness ~0.9)
  aCtx.fillStyle = palette.wall;
  aCtx.fillRect(0, 0, S, S);
  rCtx.fillStyle = 'rgb(232,232,232)';
  rCtx.fillRect(0, 0, S, S);
  bCtx.fillStyle = 'rgb(148,148,148)';
  bCtx.fillRect(0, 0, S, S);

  // Plaster mottling & damp weathering streaks from roof parapet
  for (let i = 0; i < 42; i++) {
    const x = rand() * S;
    const y = rand() * S;
    const rad = 24 + rand() * 68;
    const g = aCtx.createRadialGradient(x, y, 2, x, y, rad);
    g.addColorStop(0, rand() > 0.5 ? 'rgba(255,248,236,0.08)' : 'rgba(48,36,24,0.12)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    aCtx.fillStyle = g;
    aCtx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  for (let i = 0; i < 36; i++) {
    const sx = rand() * S;
    const sh = 42 + rand() * 140;
    const sg = aCtx.createLinearGradient(sx, 24, sx, 24 + sh);
    sg.addColorStop(0, 'rgba(54,44,34,0.22)');
    sg.addColorStop(1, 'rgba(54,44,34,0)');
    aCtx.fillStyle = sg;
    aCtx.fillRect(sx, 24, 3 + rand() * 7, sh);
  }

  // Top parapet band
  aCtx.fillStyle = palette.trim;
  aCtx.fillRect(0, 0, S, 28);
  bCtx.fillStyle = 'rgb(208,208,208)';
  bCtx.fillRect(0, 0, S, 28);
  aCtx.fillStyle = 'rgba(255,248,236,0.16)';
  aCtx.fillRect(0, 28, S, 6);

  // Ground-floor shopfront fascia & signboard
  const shopTop = 388;
  aCtx.fillStyle = palette.trim;
  aCtx.fillRect(0, shopTop - 44, S, 44);
  bCtx.fillStyle = 'rgb(192,192,192)';
  bCtx.fillRect(0, shopTop - 44, S, 44);

  aCtx.fillStyle = '#1f242b';
  aCtx.fillRect(44, shopTop - 38, 424, 32);
  aCtx.strokeStyle = '#c89b42';
  aCtx.lineWidth = 3;
  aCtx.strokeRect(44, shopTop - 38, 424, 32);
  aCtx.fillStyle = '#ead8a2';
  aCtx.font = 'bold 20px sans-serif';
  aCtx.textAlign = 'center';
  aCtx.textBaseline = 'middle';
  aCtx.fillText(palette.signText, 256, shopTop - 22);
  rCtx.fillStyle = 'rgb(110,110,110)'; // slightly glossy painted sign
  rCtx.fillRect(44, shopTop - 38, 424, 32);

  // Corrugated metal shop shutters
  aCtx.fillStyle = palette.shop;
  aCtx.fillRect(28, shopTop, 212, 124);
  aCtx.fillRect(272, shopTop, 212, 124);
  rCtx.fillStyle = 'rgb(148,148,148)'; // metallic semi-gloss shutter
  rCtx.fillRect(28, shopTop, 212, 124);
  rCtx.fillRect(272, shopTop, 212, 124);
  bCtx.fillStyle = 'rgb(96,96,96)';
  bCtx.fillRect(28, shopTop, 212, 124);
  bCtx.fillRect(272, shopTop, 212, 124);

  for (let y = shopTop + 10; y < S; y += 10) {
    aCtx.strokeStyle = 'rgba(255,255,255,0.09)';
    aCtx.lineWidth = 2;
    aCtx.beginPath();
    aCtx.moveTo(28, y);
    aCtx.lineTo(240, y);
    aCtx.moveTo(272, y);
    aCtx.lineTo(484, y);
    aCtx.stroke();

    bCtx.strokeStyle = 'rgb(168,168,168)';
    bCtx.lineWidth = 3;
    bCtx.beginPath();
    bCtx.moveTo(28, y);
    bCtx.lineTo(240, y);
    bCtx.moveTo(272, y);
    bCtx.lineTo(484, y);
    bCtx.stroke();
  }

  // Upper floor windows & concrete lintels
  const usableHeight = shopTop - 64;
  const rows = Math.max(2, Math.min(5, floors));
  const rowH = usableHeight / rows;
  const cols = 4;
  const colW = S / cols;

  for (let r = 0; r < rows; r++) {
    const wy = 48 + r * rowH + rowH * 0.2;
    const wh = Math.min(56, rowH * 0.56);

    aCtx.fillStyle = 'rgba(255,248,236,0.14)';
    aCtx.fillRect(0, 48 + r * rowH, S, 6);
    bCtx.fillStyle = 'rgb(188,188,188)';
    bCtx.fillRect(0, 48 + r * rowH, S, 6);

    for (let c = 0; c < cols; c++) {
      const wx = c * colW + 28;
      const ww = colW - 56;

      // Recessed dark window frame
      aCtx.fillStyle = '#252e38';
      aCtx.fillRect(wx - 4, wy - 4, ww + 8, wh + 8);
      bCtx.fillStyle = 'rgb(52,52,52)';
      bCtx.fillRect(wx - 4, wy - 4, ww + 8, wh + 8);

      // Subtle sky-tinted glass (smooth low roughness so environment light glints!)
      const lit = (r * 3 + c * 5) % 5 === 0;
      const wg = aCtx.createLinearGradient(wx, wy, wx, wy + wh);
      if (lit) {
        wg.addColorStop(0, '#c8a66e');
        wg.addColorStop(1, '#7c643f');
      } else {
        wg.addColorStop(0, '#4d6f8a');
        wg.addColorStop(1, '#26394a');
      }
      aCtx.fillStyle = wg;
      aCtx.fillRect(wx, wy, ww, wh);

      // Low roughness glass!
      rCtx.fillStyle = 'rgb(34,34,34)'; // ~0.13 glossy window glass!
      rCtx.fillRect(wx, wy, ww, wh);
      bCtx.fillStyle = 'rgb(40,40,40)';
      bCtx.fillRect(wx, wy, ww, wh);

      // Mullion cross & raised concrete sill
      aCtx.fillStyle = palette.trim;
      aCtx.fillRect(wx + ww * 0.5 - 2, wy, 4, wh);
      aCtx.fillRect(wx - 6, wy + wh + 4, ww + 12, 8);
      rCtx.fillStyle = 'rgb(220,220,220)';
      rCtx.fillRect(wx + ww * 0.5 - 2, wy, 4, wh);
      bCtx.fillStyle = 'rgb(218,218,218)';
      bCtx.fillRect(wx - 6, wy + wh + 4, ww + 12, 8);
    }
  }

  // Fine stucco surface grain
  const aImg = aCtx.getImageData(0, 0, S, S);
  const bImg = bCtx.getImageData(0, 0, S, S);
  for (let i = 0; i < S * S; i++) {
    const idx = i * 4;
    const g = (rand() - 0.5) * 14;
    aImg.data[idx] = Math.min(255, Math.max(0, aImg.data[idx] + g * 0.7));
    aImg.data[idx + 1] = Math.min(255, Math.max(0, aImg.data[idx + 1] + g * 0.7));
    aImg.data[idx + 2] = Math.min(255, Math.max(0, aImg.data[idx + 2] + g * 0.7));
    const bv = Math.min(255, Math.max(0, bImg.data[idx] + g * 1.1));
    bImg.data[idx] = bImg.data[idx + 1] = bImg.data[idx + 2] = bv;
    height[i] = bv / 255;
  }
  aCtx.putImageData(aImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);

  // Facade Ambient Occlusion map: deep shade under parapet, inside window recesses, and at ground contact
  const [aoC, aoCtx] = makeCanvas(S, S);
  aoCtx.fillStyle = 'rgb(252,252,252)';
  aoCtx.fillRect(0, 0, S, S);
  // Under-parapet ambient shadow
  const parapetAo = aoCtx.createLinearGradient(0, 26, 0, 74);
  parapetAo.addColorStop(0, 'rgba(92,92,92,0.72)');
  parapetAo.addColorStop(1, 'rgba(255,255,255,0)');
  aoCtx.fillStyle = parapetAo;
  aoCtx.fillRect(0, 26, S, 48);
  // Under-shop-fascia shadow
  const shopAo = aoCtx.createLinearGradient(0, shopTop, 0, shopTop + 34);
  shopAo.addColorStop(0, 'rgba(72,72,72,0.78)');
  shopAo.addColorStop(1, 'rgba(255,255,255,0)');
  aoCtx.fillStyle = shopAo;
  aoCtx.fillRect(0, shopTop, S, 34);
  // Ground-contact bounce darkening
  const groundAo = aoCtx.createLinearGradient(0, S - 46, 0, S);
  groundAo.addColorStop(0, 'rgba(255,255,255,0)');
  groundAo.addColorStop(1, 'rgba(110,110,110,0.65)');
  aoCtx.fillStyle = groundAo;
  aoCtx.fillRect(0, S - 46, S, 46);
  // Recessed window perimeter AO
  for (let r = 0; r < rows; r++) {
    const wy = 48 + r * rowH + rowH * 0.2;
    const wh = Math.min(56, rowH * 0.56);
    for (let c = 0; c < cols; c++) {
      const wx = c * colW + 28;
      const ww = colW - 56;
      aoCtx.strokeStyle = 'rgba(110,110,110,0.62)';
      aoCtx.lineWidth = 10;
      aoCtx.strokeRect(wx - 2, wy - 2, ww + 4, wh + 4);
    }
  }

  // Warm night-time emissive window & signboard glow map (zero glow on stucco walls!)
  const [emC, emCtx] = makeCanvas(S, S);
  emCtx.fillStyle = '#000000';
  emCtx.fillRect(0, 0, S, S);
  // Subtle warm shop signboard glow
  emCtx.fillStyle = '#ffcf70';
  emCtx.fillRect(54, shopTop - 32, 404, 20);
  // Lit apartment/office windows (natural checkerboard randomness)
  for (let r = 0; r < rows; r++) {
    const wy = 48 + r * rowH + rowH * 0.2;
    const wh = Math.min(56, rowH * 0.56);
    for (let c = 0; c < cols; c++) {
      const wx = c * colW + 28;
      const ww = colW - 56;
      if ((r * 3 + c * 5) % 5 === 0 || (r + c * 2) % 7 === 1) {
        const wg = emCtx.createLinearGradient(wx, wy, wx, wy + wh);
        wg.addColorStop(0, '#ffd88a');
        wg.addColorStop(1, '#c98a38');
        emCtx.fillStyle = wg;
        emCtx.fillRect(wx + 2, wy + 2, ww - 4, wh - 4);
      }
    }
  }

  return {
    map: finalizeTexture(albedoC, 1, 1, maxAnisotropy),
    roughnessMap: finalizeLinearTexture(roughC, 1, 1, maxAnisotropy),
    bumpMap: finalizeLinearTexture(bumpC, 1, 1, maxAnisotropy),
    normalMap: buildNormalMapFromHeight(height, S, S, 2.0, 1, 1, maxAnisotropy),
    aoMap: finalizeLinearTexture(aoC, 1, 1, maxAnisotropy),
    emissiveMap: finalizeTexture(emC, 1, 1, maxAnisotropy),
  };
}

/**
 * Legacy helper kept for compatibility — returns albedo building facade texture.
 */
export function createBuildingFacadeTexture(
  palette: BuildingPalette,
  floors: number,
  maxAnisotropy = 4
): THREE.CanvasTexture {
  const set = createBuildingPbrSet(palette, floors, maxAnisotropy);
  set.roughnessMap.dispose();
  set.bumpMap.dispose();
  set.normalMap.dispose();
  set.aoMap.dispose();
  set.emissiveMap?.dispose();
  return set.map;
}

/**
 * Generates weathered striped awning texture for Indian shopfronts.
 */
export function createAwningTexture(colorA: string, colorB: string): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128, 64);
  const stripeW = 16;
  for (let x = 0; x < 128; x += stripeW) {
    ctx.fillStyle = (x / stripeW) % 2 === 0 ? colorA : colorB;
    ctx.fillRect(x, 0, stripeW, 64);
  }
  // Subtle fabric dust/fading gradient
  const grad = ctx.createLinearGradient(0, 0, 0, 64);
  grad.addColorStop(0, 'rgba(30,24,18,0.18)');
  grad.addColorStop(0.5, 'rgba(255,250,240,0.06)');
  grad.addColorStop(1, 'rgba(30,24,18,0.22)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 64);
  return finalizeTexture(canvas, 2, 1, 2);
}

/**
 * Natural muted park grass PBR texture set with sunlit dry patches, soil AO, and blade grain.
 */
export function createParkGrassPbrSet(maxAnisotropy = 4): PbrTextureSet {
  const S = 256;
  const [albedoC, aCtx] = makeCanvas(S, S);
  const [roughC, rCtx] = makeCanvas(S, S);
  const [bumpC, bCtx] = makeCanvas(S, S);
  const [aoC, aoCtx] = makeCanvas(S, S);
  const height = new Float32Array(S * S);
  const rand = seededRand(5113);

  aCtx.fillStyle = '#537640';
  aCtx.fillRect(0, 0, S, S);
  rCtx.fillStyle = 'rgb(238,238,238)';
  rCtx.fillRect(0, 0, S, S);
  bCtx.fillStyle = 'rgb(128,128,128)';
  bCtx.fillRect(0, 0, S, S);
  aoCtx.fillStyle = 'rgb(236,236,236)';
  aoCtx.fillRect(0, 0, S, S);

  for (let i = 0; i < 650; i++) {
    const x = rand() * S;
    const y = rand() * S;
    const w = 3 + rand() * 5;
    const h = 3 + rand() * 7;
    const bright = rand() > 0.45;
    aCtx.fillStyle = bright ? 'rgba(104,142,72,0.34)' : 'rgba(58,82,42,0.34)';
    aCtx.fillRect(x, y, w, h);
    bCtx.fillStyle = bright ? 'rgb(168,168,168)' : 'rgb(96,96,96)';
    bCtx.fillRect(x, y, w, h);
    aoCtx.fillStyle = bright ? 'rgb(246,246,246)' : 'rgb(176,176,176)';
    aoCtx.fillRect(x, y, w, h);
  }
  const bImg = bCtx.getImageData(0, 0, S, S);
  for (let i = 0; i < S * S; i++) height[i] = bImg.data[i * 4] / 255;

  return {
    map: finalizeTexture(albedoC, 3, 3, maxAnisotropy),
    roughnessMap: finalizeLinearTexture(roughC, 3, 3, maxAnisotropy),
    bumpMap: finalizeLinearTexture(bumpC, 3, 3, maxAnisotropy),
    normalMap: buildNormalMapFromHeight(height, S, S, 1.35, 3, 3, maxAnisotropy),
    aoMap: finalizeLinearTexture(aoC, 3, 3, maxAnisotropy),
  };
}

/**
 * Legacy helper kept for compatibility — returns albedo park grass texture.
 */
export function createParkGrassTexture(maxAnisotropy = 4): THREE.CanvasTexture {
  const set = createParkGrassPbrSet(maxAnisotropy);
  set.roughnessMap.dispose();
  set.bumpMap.dispose();
  set.normalMap.dispose();
  set.aoMap.dispose();
  return set.map;
}

/**
 * Soft circular glowing dust mote sprite for floating ambient atmospheric dust particles.
 */
export function createDustMoteTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(64, 64);
  const grad = ctx.createRadialGradient(32, 32, 1, 32, 32, 30);
  grad.addColorStop(0.0, 'rgba(255, 248, 226, 0.92)');
  grad.addColorStop(0.32, 'rgba(248, 228, 186, 0.42)');
  grad.addColorStop(0.7, 'rgba(235, 210, 165, 0.12)');
  grad.addColorStop(1.0, 'rgba(235, 210, 165, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Soft fading vertical gradient texture for volumetric sun shafts & subtle street-lamp light rays.
 */
export function createLightShaftTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128, 256);
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, 'rgba(255, 242, 200, 0.55)');
  grad.addColorStop(0.28, 'rgba(255, 232, 175, 0.24)');
  grad.addColorStop(0.72, 'rgba(255, 220, 150, 0.06)');
  grad.addColorStop(1.0, 'rgba(255, 220, 150, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 256);

  // Soft lateral Gaussian fade so edges never look sharp or triangular
  ctx.globalCompositeOperation = 'destination-in';
  const sideGrad = ctx.createLinearGradient(0, 0, 128, 0);
  sideGrad.addColorStop(0.0, 'rgba(255,255,255,0)');
  sideGrad.addColorStop(0.28, 'rgba(255,255,255,0.65)');
  sideGrad.addColorStop(0.5, 'rgba(255,255,255,1)');
  sideGrad.addColorStop(0.72, 'rgba(255,255,255,0.65)');
  sideGrad.addColorStop(1.0, 'rgba(255,255,255,0)');
  ctx.fillStyle = sideGrad;
  ctx.fillRect(0, 0, 128, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates weathered corrugated concrete/steel wall PBR set with AO/normal/roughness
 * for Military Base walls, hangars, factories, shipping containers, and airport buildings.
 */
export function createIndustrialWallPbrSet(
  maxAnisotropy = 4,
  repeatX = 2,
  repeatY = 1
): PbrTextureSet {
  const S = 256;
  const [albedoC, aCtx] = makeCanvas(S, S);
  const [roughC, rCtx] = makeCanvas(S, S);
  const [bumpC, bCtx] = makeCanvas(S, S);
  const [aoC, aoCtx] = makeCanvas(S, S);
  const height = new Float32Array(S * S);
  const rand = seededRand(3371);

  aCtx.fillStyle = '#cfcfc9';
  aCtx.fillRect(0, 0, S, S);
  rCtx.fillStyle = 'rgb(212,212,212)';
  rCtx.fillRect(0, 0, S, S);
  bCtx.fillStyle = 'rgb(128,128,128)';
  bCtx.fillRect(0, 0, S, S);
  aoCtx.fillStyle = 'rgb(248,248,248)';
  aoCtx.fillRect(0, 0, S, S);

  // Subtle vertical panel ribs
  for (let x = 0; x < S; x += 32) {
    aCtx.fillStyle = 'rgba(0,0,0,0.06)';
    aCtx.fillRect(x, 0, 4, S);
    aCtx.fillStyle = 'rgba(255,255,255,0.05)';
    aCtx.fillRect(x + 4, 0, 3, S);
    bCtx.fillStyle = 'rgb(88,88,88)';
    bCtx.fillRect(x, 0, 4, S);
    bCtx.fillStyle = 'rgb(168,168,168)';
    bCtx.fillRect(x + 4, 0, 12, S);
    aoCtx.fillStyle = 'rgb(165,165,165)';
    aoCtx.fillRect(x, 0, 4, S);
  }

  // Ground-edge grime & AO
  const grime = aCtx.createLinearGradient(0, S - 64, 0, S);
  grime.addColorStop(0, 'rgba(62,56,46,0)');
  grime.addColorStop(1, 'rgba(62,56,46,0.34)');
  aCtx.fillStyle = grime;
  aCtx.fillRect(0, S - 64, S, 64);

  const bottomAo = aoCtx.createLinearGradient(0, S - 56, 0, S);
  bottomAo.addColorStop(0, 'rgba(248,248,248,0)');
  bottomAo.addColorStop(1, 'rgba(110,110,110,0.72)');
  aoCtx.fillStyle = bottomAo;
  aoCtx.fillRect(0, S - 56, S, 56);

  const aImg = aCtx.getImageData(0, 0, S, S);
  const bImg = bCtx.getImageData(0, 0, S, S);
  for (let i = 0; i < S * S; i++) {
    const idx = i * 4;
    const g = (rand() - 0.5) * 16;
    aImg.data[idx] = Math.min(255, Math.max(0, aImg.data[idx] + g * 0.65));
    aImg.data[idx + 1] = Math.min(255, Math.max(0, aImg.data[idx + 1] + g * 0.65));
    aImg.data[idx + 2] = Math.min(255, Math.max(0, aImg.data[idx + 2] + g * 0.65));
    const bv = Math.min(255, Math.max(0, bImg.data[idx] + g * 0.9));
    bImg.data[idx] = bImg.data[idx + 1] = bImg.data[idx + 2] = bv;
    height[i] = bv / 255;
  }
  aCtx.putImageData(aImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);

  return {
    map: finalizeTexture(albedoC, repeatX, repeatY, maxAnisotropy),
    roughnessMap: finalizeLinearTexture(roughC, repeatX, repeatY, maxAnisotropy),
    bumpMap: finalizeLinearTexture(bumpC, repeatX, repeatY, maxAnisotropy),
    normalMap: buildNormalMapFromHeight(height, S, S, 1.4, repeatX, repeatY, maxAnisotropy),
    aoMap: finalizeLinearTexture(aoC, repeatX, repeatY, maxAnisotropy),
  };
}

/**
 * Smooth translucent alpha-faded texture for Fighter Jet supersonic Mach vapor cone.
 */
export function createVaporConeTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128, 128);
  const grad = ctx.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 0.0)');
  grad.addColorStop(0.18, 'rgba(235, 246, 255, 0.85)');
  grad.addColorStop(0.55, 'rgba(220, 238, 255, 0.35)');
  grad.addColorStop(1.0, 'rgba(220, 238, 255, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Soft multi-lobed radial puff texture for volumetric smoke clouds (explosions,
 * tire burnout, collisions, and jet engine exhaust/vapor trails).
 */
export function createSmokePuffTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128, 128);
  ctx.clearRect(0, 0, 128, 128);
  const lobes = [
    { x: 64, y: 64, r: 54, a: 0.48 },
    { x: 46, y: 58, r: 34, a: 0.32 },
    { x: 80, y: 56, r: 36, a: 0.3 },
    { x: 62, y: 44, r: 32, a: 0.28 },
    { x: 66, y: 78, r: 30, a: 0.22 },
  ];
  for (const l of lobes) {
    const g = ctx.createRadialGradient(l.x, l.y, 2, l.x, l.y, l.r);
    g.addColorStop(0.0, `rgba(242, 240, 236, ${l.a})`);
    g.addColorStop(0.55, `rgba(218, 214, 208, ${l.a * 0.55})`);
    g.addColorStop(1.0, 'rgba(200, 198, 194, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Procedural flag/banner textures for GPU vertex-animated wind cloth simulation.
 */
export function createFlagBannerTexture(
  kind: 'tricolor' | 'military' | 'bazaar'
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 128);
  if (kind === 'tricolor') {
    ctx.fillStyle = '#e67e22';
    ctx.fillRect(0, 0, 256, 43);
    ctx.fillStyle = '#f4f4f1';
    ctx.fillRect(0, 43, 256, 42);
    ctx.fillStyle = '#1b8a46';
    ctx.fillRect(0, 85, 256, 43);
    // Subtle Ashoka Chakra wheel in center
    ctx.strokeStyle = '#1c3e8a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(128, 64, 15, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(128, 64);
      ctx.lineTo(128 + Math.cos(a) * 14, 64 + Math.sin(a) * 14);
      ctx.stroke();
    }
  } else if (kind === 'military') {
    ctx.fillStyle = '#3f4f38';
    ctx.fillRect(0, 0, 256, 128);
    ctx.fillStyle = '#b45309';
    ctx.fillRect(0, 10, 256, 14);
    ctx.fillRect(0, 104, 256, 14);
    ctx.fillStyle = '#fde68a';
    ctx.beginPath();
    ctx.moveTo(128, 30);
    ctx.lineTo(148, 86);
    ctx.lineTo(100, 52);
    ctx.lineTo(156, 52);
    ctx.lineTo(108, 86);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.fillStyle = '#b91c1c';
    ctx.fillRect(0, 0, 256, 128);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(0, 0, 256, 16);
    ctx.fillRect(0, 112, 256, 16);
    ctx.fillStyle = '#fef3c7';
    ctx.font = 'bold 34px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('BAZAAR', 128, 64);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates crisp glowing Indian street signboard texture (map + emissiveMap)
 * for HOTEL, CAFE, DOSA, CHAI, and RADIO rooftop/corner neon boards.
 */
export function createNeonSignTexture(
  label: string,
  bgHex: string,
  glowHex: string,
  borderHex: string
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 96);

  // Dark weathered metal housing plate
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 256, 96);

  // Subtle horizontal tube backing lines
  ctx.fillStyle = 'rgba(255,255,255,0.05)';
  for (let y = 12; y < 96; y += 14) {
    ctx.fillRect(8, y, 240, 2);
  }

  // Glowing outer neon border tube
  ctx.save();
  ctx.strokeStyle = borderHex;
  ctx.lineWidth = 5;
  ctx.shadowColor = borderHex;
  ctx.shadowBlur = 12;
  ctx.strokeRect(8, 8, 240, 80);
  ctx.restore();

  // Inner subtle trim
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(14, 14, 228, 68);

  // Crisp glowing neon lettering
  ctx.save();
  ctx.font = '900 46px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = glowHex;
  ctx.shadowBlur = 18;
  ctx.fillStyle = glowHex;
  ctx.fillText(label, 128, 50);
  ctx.shadowBlur = 6;
  ctx.fillStyle = '#fffdf6';
  ctx.fillText(label, 128, 50);
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

