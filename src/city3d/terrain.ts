import * as THREE from 'three';

/**
 * Deterministic 2D value noise + FBM + ridge noise used for hydraulic erosion terrain.
 */
function hash2(ix: number, iz: number): number {
  const n = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function smoothNoise(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);

  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

function fbm(x: number, z: number, octaves = 5): number {
  let val = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    val += smoothNoise(x * freq, z * freq) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.04;
  }
  return val / norm;
}

function ridgeFbm(x: number, z: number, octaves = 4): number {
  let val = 0;
  let amp = 0.55;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    const n = 1 - Math.abs(smoothNoise(x * freq, z * freq) * 2 - 1);
    val += n * n * amp;
    norm += amp;
    amp *= 0.48;
    freq *= 2.1;
  }
  return val / norm;
}

/**
 * Generates a heightmap outside the playable city basin (r > 192m) and runs
 * simulated droplet-based hydraulic erosion to carve ridges, gullies, and slopes.
 */
class ErodedHeightfield {
  public readonly size = 129;
  public readonly worldSpan = 1360; // -680m to +680m
  public readonly heights: Float32Array;
  private readonly halfSpan: number;
  private readonly cellSize: number;

  constructor() {
    this.halfSpan = this.worldSpan * 0.5;
    this.cellSize = this.worldSpan / (this.size - 1);
    this.heights = new Float32Array(this.size * this.size);
    this.generateBaseHeightmap();
    this.runHydraulicErosion(11500);
  }

  private basinMask(wx: number, wz: number): number {
    // Keep playable city, river, military base, airport & villa completely flat (y = 0)
    const r = Math.hypot(wx, wz);
    const cityBox = Math.max(Math.abs(wx) - 192, Math.abs(wz) - 192);
    const riverCorridor = Math.abs(wx - 69) < 32 && wz < -160 ? Math.min(1, (Math.abs(wz) - 190) / 140) : 1;
    const distOut = Math.max(r - 208, cityBox);
    if (distOut <= 0) return 0;
    const t = Math.min(1, distOut / 195);
    return t * t * (3 - 2 * t) * Math.max(0.18, riverCorridor);
  }

  private generateBaseHeightmap(): void {
    const N = this.size;
    for (let gz = 0; gz < N; gz++) {
      const wz = (gz / (N - 1)) * this.worldSpan - this.halfSpan;
      for (let gx = 0; gx < N; gx++) {
        const wx = (gx / (N - 1)) * this.worldSpan - this.halfSpan;
        const mask = this.basinMask(wx, wz);
        if (mask <= 0.0001) {
          this.heights[gz * N + gx] = -0.35;
          continue;
        }
        const nx = wx * 0.0042 + 7.3;
        const nz = wz * 0.0042 + 13.1;
        const base = fbm(nx, nz, 5);
        const ridge = ridgeFbm(nx * 1.15 + 2.1, nz * 1.15 - 1.4, 4);
        // Stronger mountain peaks on North/West/East ridges behind Military Base & City
        const azBoost = 0.72 + 0.52 * (0.5 + 0.5 * Math.sin(Math.atan2(wz, wx) * 2.0 + 0.9));
        const h = (base * 34 + ridge * 78) * mask * azBoost;
        this.heights[gz * N + gx] = Math.max(-0.35, h - 2.0 * (1 - mask));
      }
    }
  }

  private sampleHeightAndGrad(fx: number, fz: number): { h: number; gx: number; gz: number } {
    const N = this.size;
    const x0 = Math.max(0, Math.min(N - 2, Math.floor(fx)));
    const z0 = Math.max(0, Math.min(N - 2, Math.floor(fz)));
    const tx = fx - x0;
    const tz = fz - z0;
    const h00 = this.heights[z0 * N + x0];
    const h10 = this.heights[z0 * N + x0 + 1];
    const h01 = this.heights[(z0 + 1) * N + x0];
    const h11 = this.heights[(z0 + 1) * N + x0 + 1];
    const gx = (h10 - h00) * (1 - tz) + (h11 - h01) * tz;
    const gz = (h01 - h00) * (1 - tx) + (h11 - h10) * tx;
    const h = h00 * (1 - tx) * (1 - tz) + h10 * tx * (1 - tz) + h01 * (1 - tx) * tz + h11 * tx * tz;
    return { h, gx, gz };
  }

  private runHydraulicErosion(droplets: number): void {
    const N = this.size;
    let seed = 918273;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    const inertia = 0.25;
    const gravity = 4.0;
    const evaporate = 0.02;
    const erodeSpeed = 0.28;
    const depositSpeed = 0.24;
    const capacityFactor = 5.5;
    const minSlope = 0.012;

    for (let d = 0; d < droplets; d++) {
      let px = 4 + rand() * (N - 9);
      let pz = 4 + rand() * (N - 9);
      let dirX = 0;
      let dirZ = 0;
      let speed = 1;
      let water = 1;
      let sediment = 0;

      for (let step = 0; step < 34; step++) {
        const ix = Math.floor(px);
        const iz = Math.floor(pz);
        if (ix < 2 || ix >= N - 2 || iz < 2 || iz >= N - 2) break;

        const wx = (px / (N - 1)) * this.worldSpan - this.halfSpan;
        const wz = (pz / (N - 1)) * this.worldSpan - this.halfSpan;
        const mask = this.basinMask(wx, wz);
        if (mask <= 0.08) break;

        const cur = this.sampleHeightAndGrad(px, pz);
        dirX = dirX * inertia - cur.gx * (1 - inertia);
        dirZ = dirZ * inertia - cur.gz * (1 - inertia);
        const len = Math.hypot(dirX, dirZ);
        if (len < 0.0001) {
          const ang = rand() * Math.PI * 2;
          dirX = Math.cos(ang);
          dirZ = Math.sin(ang);
        } else {
          dirX /= len;
          dirZ /= len;
        }

        const nx = px + dirX;
        const nz = pz + dirZ;
        if (nx < 2 || nx >= N - 2 || nz < 2 || nz >= N - 2) break;

        const nextH = this.sampleHeightAndGrad(nx, nz).h;
        const deltaH = nextH - cur.h;
        const cap = Math.max(-deltaH, minSlope) * speed * water * capacityFactor;

        if (sediment > cap || deltaH > 0) {
          const deposit = deltaH > 0 ? Math.min(deltaH, sediment) : (sediment - cap) * depositSpeed;
          sediment -= deposit;
          const idx = iz * N + ix;
          const tx = px - ix;
          const tz = pz - iz;
          this.heights[idx] += deposit * (1 - tx) * (1 - tz);
          this.heights[idx + 1] += deposit * tx * (1 - tz);
          this.heights[idx + N] += deposit * (1 - tx) * tz;
          this.heights[idx + N + 1] += deposit * tx * tz;
        } else {
          const erode = Math.min((cap - sediment) * erodeSpeed, -deltaH) * mask;
          sediment += erode;
          const idx = iz * N + ix;
          const tx = px - ix;
          const tz = pz - iz;
          this.heights[idx] -= erode * (1 - tx) * (1 - tz);
          this.heights[idx + 1] -= erode * tx * (1 - tz);
          this.heights[idx + N] -= erode * (1 - tx) * tz;
          this.heights[idx + N + 1] -= erode * tx * tz;
        }

        speed = Math.sqrt(Math.max(0.05, speed * speed + deltaH * gravity));
        water *= 1 - evaporate;
        px = nx;
        pz = nz;
      }
    }
  }

  public sampleWorldHeight(wx: number, wz: number): number {
    const fx = ((wx + this.halfSpan) / this.worldSpan) * (this.size - 1);
    const fz = ((wz + this.halfSpan) / this.worldSpan) * (this.size - 1);
    return this.sampleHeightAndGrad(
      Math.max(0, Math.min(this.size - 1.001, fx)),
      Math.max(0, Math.min(this.size - 1.001, fz))
    ).h;
  }

  public sampleWorldNormal(wx: number, wz: number): THREE.Vector3 {
    const eps = this.cellSize * 0.7;
    const hL = this.sampleWorldHeight(wx - eps, wz);
    const hR = this.sampleWorldHeight(wx + eps, wz);
    const hD = this.sampleWorldHeight(wx, wz - eps);
    const hU = this.sampleWorldHeight(wx, wz + eps);
    return new THREE.Vector3(hL - hR, 2 * eps, hD - hU).normalize();
  }
}

/**
 * Texture Splatting color blending by height and slope angle:
 * valley grass -> pine/forest ground -> steep exposed granite rock -> high snow peaks.
 */
function computeSplatColor(h: number, ny: number, noiseVal: number): [number, number, number] {
  // Base natural muted palette (avoid neon saturation)
  const grassR = 0.34 + noiseVal * 0.06, grassG = 0.42 + noiseVal * 0.06, grassB = 0.25 + noiseVal * 0.04;
  const pineR = 0.21 + noiseVal * 0.04, pineG = 0.29 + noiseVal * 0.04, pineB = 0.20 + noiseVal * 0.03;
  const rockR = 0.41 + noiseVal * 0.07, rockG = 0.39 + noiseVal * 0.06, rockB = 0.36 + noiseVal * 0.06;
  const snowR = 0.85, snowG = 0.89, snowB = 0.94;

  // Height blend: grass -> forest -> alpine rock
  const forestT = THREE.MathUtils.smoothstep(h, 6, 26);
  let r = THREE.MathUtils.lerp(grassR, pineR, forestT);
  let g = THREE.MathUtils.lerp(grassG, pineG, forestT);
  let b = THREE.MathUtils.lerp(grassB, pineB, forestT);

  const highRockT = THREE.MathUtils.smoothstep(h, 24, 52);
  r = THREE.MathUtils.lerp(r, rockR, highRockT);
  g = THREE.MathUtils.lerp(g, rockG, highRockT);
  b = THREE.MathUtils.lerp(b, rockB, highRockT);

  // Slope blend: steep cliffs always reveal granite rock
  const slopeRock = THREE.MathUtils.smoothstep(1 - ny, 0.16, 0.34);
  r = THREE.MathUtils.lerp(r, rockR, slopeRock);
  g = THREE.MathUtils.lerp(g, rockG, slopeRock);
  b = THREE.MathUtils.lerp(b, rockB, slopeRock);

  // Snow caps on tall flatter ridges (reduced on vertical cliff faces)
  const snowLine = 54 + (noiseVal - 0.5) * 14;
  const snowT = THREE.MathUtils.smoothstep(h, snowLine, snowLine + 20) * (1 - slopeRock * 0.65);
  r = THREE.MathUtils.lerp(r, snowR, snowT);
  g = THREE.MathUtils.lerp(g, snowG, snowT);
  b = THREE.MathUtils.lerp(b, snowB, snowT);

  return [r, g, b];
}

/**
 * Builds an annular Geometry Clipmap ring between innerR and outerR using
 * eroded heightfield displacement and vertex-color texture splatting.
 */
function buildClipmapRingGeometry(
  field: ErodedHeightfield,
  innerR: number,
  outerR: number,
  radialSegs: number,
  angularSegs: number
): THREE.BufferGeometry {
  const verts: number[] = [];
  const colors: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let ir = 0; ir <= radialSegs; ir++) {
    const rt = ir / radialSegs;
    const radius = THREE.MathUtils.lerp(innerR, outerR, rt);
    for (let ia = 0; ia <= angularSegs; ia++) {
      const ang = (ia / angularSegs) * Math.PI * 2;
      const wx = Math.cos(ang) * radius;
      const wz = Math.sin(ang) * radius;
      const h = field.sampleWorldHeight(wx, wz);
      const n = field.sampleWorldNormal(wx, wz);
      const micro = smoothNoise(wx * 0.035, wz * 0.035);
      const [cr, cg, cb] = computeSplatColor(h, n.y, micro);

      verts.push(wx, h - 0.25, wz);
      normals.push(n.x, n.y, n.z);
      colors.push(cr, cg, cb);
      uvs.push(wx * 0.015, wz * 0.015);
    }
  }

  const stride = angularSegs + 1;
  for (let ir = 0; ir < radialSegs; ir++) {
    for (let ia = 0; ia < angularSegs; ia++) {
      const a = ir * stride + ia;
      const b = a + stride;
      const c = a + 1;
      const d = b + 1;
      indices.push(a, c, b, c, d, b);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

export interface ClipmapTerrainSystem {
  group: THREE.Group;
  midRing: THREE.Mesh;
  farRing: THREE.Mesh;
  material: THREE.ShaderMaterial;
  uniforms: {
    uSunDir: { value: THREE.Vector3 };
    uSunColor: { value: THREE.Color };
    uAmbientColor: { value: THREE.Color };
    uRayleighColor: { value: THREE.Color };
    uFogColor: { value: THREE.Color };
    uFogDensity: { value: number };
    uHazeStrength: { value: number };
  };
  dispose: () => void;
}

/**
 * 3-LOD Geometry Clipmap mountain system with simulated Hydraulic Erosion,
 * height/slope Texture Splatting, and Rayleigh Scattering atmospheric depth haze.
 */
export function buildClipmapTerrainSystem(): ClipmapTerrainSystem {
  const field = new ErodedHeightfield();
  const group = new THREE.Group();

  const uniforms = {
    uSunDir: { value: new THREE.Vector3(0.6, 0.55, 0.45).normalize() },
    uSunColor: { value: new THREE.Color(0xffd29a) },
    uAmbientColor: { value: new THREE.Color(0x6b8cb8) },
    uRayleighColor: { value: new THREE.Color(0x6ea8e8) },
    uFogColor: { value: new THREE.Color(0xd8c3a8) },
    uFogDensity: { value: 0.0022 },
    uHazeStrength: { value: 0.55 },
  };

  const material = new THREE.ShaderMaterial({
    vertexColors: true,
    uniforms,
    vertexShader: `
      varying vec3 vColor;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      void main() {
        vColor = color;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uAmbientColor;
      uniform vec3 uRayleighColor;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform float uHazeStrength;
      varying vec3 vColor;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;

      float rockHash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }

      float rockNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        float a = rockHash(i);
        float b = rockHash(i + vec2(1.0, 0.0));
        float c = rockHash(i + vec2(0.0, 1.0));
        float d = rockHash(i + vec2(1.0, 1.0));
        return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
      }

      void main() {
        vec3 n = normalize(vWorldNormal);
        vec3 sunDir = normalize(uSunDir);

        // Procedural rock/strata micro-relief (stronger on steep rocky cliffs)
        float rockMask = clamp((0.84 - n.y) * 3.8, 0.0, 1.0);
        float grain = rockNoise(vWorldPos.xz * 0.14 + vWorldPos.y * 0.22);
        float strata = 0.5 + 0.5 * sin(vWorldPos.y * 0.85 + grain * 2.4);
        vec3 detailAlbedo = vColor * mix(1.0, 0.78 + 0.28 * grain + 0.12 * strata, rockMask * 0.72);

        // Slight normal perturbation for craggy rocky slopes
        n = normalize(n + vec3((grain - 0.5) * 0.26 * rockMask, 0.0, (strata - 0.5) * 0.22 * rockMask));

        float ndl = max(dot(n, sunDir), 0.0);
        float hemi = 0.45 + 0.55 * n.y;
        vec3 lit = detailAlbedo * (uAmbientColor * hemi * 0.85 + uSunColor * ndl * 0.96);

        // Subtle crisp sunlit sheen on high snow caps
        float snowMask = smoothstep(52.0, 82.0, vWorldPos.y) * smoothstep(0.68, 0.88, n.y);
        if (snowMask > 0.01) {
          vec3 vDir = normalize(cameraPosition - vWorldPos);
          float spec = pow(max(dot(n, normalize(sunDir + vDir)), 0.0), 20.0);
          lit += uSunColor * spec * snowMask * 0.28;
        }

        // Rayleigh atmospheric scattering (blue-tinted depth perspective on distant ridges)
        float dist = length(vWorldPos - cameraPosition);
        float rayleigh = 1.0 - exp(-dist * 0.0021 * (0.65 + uHazeStrength * 0.7));
        vec3 scattered = mix(lit, mix(uFogColor, uRayleighColor, 0.58), clamp(rayleigh * uHazeStrength, 0.0, 0.86));

        // Exponential distance fog blend into horizon sky dome
        float fogAmt = 1.0 - exp(-pow(dist * uFogDensity, 2.0));
        vec3 finalCol = mix(scattered, uFogColor, clamp(fogAmt, 0.0, 0.92));

        gl_FragColor = vec4(finalCol, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });

  // Ring 0 (Near high-detail eroded foothills around city & military base)
  const nearGeo = buildClipmapRingGeometry(field, 188, 305, 16, 108);
  const nearRing = new THREE.Mesh(nearGeo, material);
  nearRing.frustumCulled = false;

  // Ring 1 (Mid LOD mountains)
  const midGeo = buildClipmapRingGeometry(field, 296, 465, 10, 72);
  const midRing = new THREE.Mesh(midGeo, material);
  midRing.frustumCulled = false;

  // Ring 2 (Far Horizon peaks)
  const farGeo = buildClipmapRingGeometry(field, 452, 665, 6, 48);
  const farRing = new THREE.Mesh(farGeo, material);
  farRing.frustumCulled = false;

  group.add(nearRing, midRing, farRing);

  return {
    group,
    midRing,
    farRing,
    material,
    uniforms,
    dispose: () => {
      nearGeo.dispose();
      midGeo.dispose();
      farGeo.dispose();
      material.dispose();
    },
  };
}
