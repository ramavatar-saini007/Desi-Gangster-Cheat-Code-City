import * as THREE from 'three';

export interface InteriorMappingUniforms {
  uNightFactor: { value: number };
  uTime: { value: number };
  uRoomDensity: { value: THREE.Vector2 };
  uLightCoverage: { value: number };
  uSunDir: { value: THREE.Vector3 };
  uFogColor: { value: THREE.Color };
  uFogDensity: { value: number };
  uOpaqueFrame: { value: number };
  uGlassAlpha: { value: number };
  uFrameColor: { value: THREE.Color };
  [uniform: string]: THREE.IUniform<unknown>;
}

export interface InteriorMappingOptions {
  cols: number;
  rows: number;
  lightCoverage?: number;
  opaqueFrame?: boolean;
  glassAlpha?: number;
  frameColor?: number;
}

/**
 * Lightweight analytical Ray-Box Interior Mapping ShaderMaterial.
 * Renders convincing 3D parallax rooms (floor, ceiling, side walls, back wall,
 * ceiling lamp hotspot, curtains/blinds, and per-room warm/cool ON/OFF lights)
 * behind building windows with ZERO extra interior 3D geometry.
 *
 * Compatible with WebGL1 & WebGL2 on Android WebView (no fwidth/dFdx/300es).
 * Automatically supports THREE.InstancedMesh via Three.js USE_INSTANCING define.
 */
export function createInteriorMappingMaterial(opts: InteriorMappingOptions): {
  material: THREE.ShaderMaterial;
  uniforms: InteriorMappingUniforms;
} {
  const uniforms: InteriorMappingUniforms = {
    uNightFactor: { value: 0.0 },
    uTime: { value: 0.0 },
    uRoomDensity: { value: new THREE.Vector2(opts.cols, opts.rows) },
    uLightCoverage: { value: opts.lightCoverage ?? 0.52 },
    uSunDir: { value: new THREE.Vector3(0.6, 0.55, 0.45).normalize() },
    uFogColor: { value: new THREE.Color(0xd8c3a8) },
    uFogDensity: { value: 0.0028 },
    uOpaqueFrame: { value: opts.opaqueFrame ? 1.0 : 0.0 },
    uGlassAlpha: { value: opts.glassAlpha ?? 0.92 },
    uFrameColor: { value: new THREE.Color(opts.frameColor ?? 0x2f3a46) },
  };

  const vertexShader = /* glsl */ `
    varying vec2 vUv;
    varying vec3 vWorldPos;
    varying vec3 vWorldNormal;
    varying vec3 vViewTan;
    varying float vSeed;

    void main() {
      vUv = uv;

      vec4 localPos = vec4(position, 1.0);
      vec3 localNormal = normal;
      float seedOffset = 0.0;

      #ifdef USE_INSTANCING
        mat4 worldMat = modelMatrix * instanceMatrix;
        seedOffset = instanceMatrix[3][0] * 0.37 + instanceMatrix[3][2] * 0.53;
      #else
        mat4 worldMat = modelMatrix;
        seedOffset = modelMatrix[3][0] * 0.37 + modelMatrix[3][2] * 0.53;
      #endif

      vec4 wp = worldMat * localPos;
      vec3 wn = normalize(mat3(worldMat) * localNormal);

      // Derive orthonormal tangent frame directly from vertical wall normal (no extra vertex attribute)
      vec3 up = abs(wn.y) > 0.9 ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0);
      vec3 T = normalize(cross(up, wn));
      vec3 B = normalize(cross(wn, T));

      vec3 viewDir = normalize(wp.xyz - cameraPosition);
      // z > 0 looks straight into the recessed room cavity
      vViewTan = vec3(dot(viewDir, T), dot(viewDir, B), dot(viewDir, -wn));
      vWorldPos = wp.xyz;
      vWorldNormal = wn;
      vSeed = seedOffset;

      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  `;

  const fragmentShader = /* glsl */ `
    uniform float uNightFactor;
    uniform float uTime;
    uniform vec2 uRoomDensity;
    uniform float uLightCoverage;
    uniform vec3 uSunDir;
    uniform vec3 uFogColor;
    uniform float uFogDensity;
    uniform float uOpaqueFrame;
    uniform float uGlassAlpha;
    uniform vec3 uFrameColor;

    varying vec2 vUv;
    varying vec3 vWorldPos;
    varying vec3 vWorldNormal;
    varying vec3 vViewTan;
    varying float vSeed;

    float hash21(vec2 p) {
      p = fract(p * vec2(123.34, 456.21));
      p += dot(p, p + 45.32);
      return fract(p.x * p.y);
    }

    void main() {
      // Skip roof & bottom faces completely for transparent overlay sleeves
      if (abs(vWorldNormal.y) > 0.65) {
        if (uOpaqueFrame < 0.5) discard;
        gl_FragColor = vec4(uFrameColor * (0.48 + 0.35 * (1.0 - uNightFactor)), 1.0);
        return;
      }

      vec2 scaledUv = vUv * uRoomDensity;
      vec2 cellId = floor(scaledUv);
      vec2 cellUv = fract(scaledUv);

      // Architectural window frame margin (wider on city walls so plaster columns show between windows)
      float borderX = uOpaqueFrame > 0.5 ? 0.14 : 0.22;
      float borderY = uOpaqueFrame > 0.5 ? 0.16 : 0.20;

      bool inWindow =
        cellUv.x > borderX && cellUv.x < (1.0 - borderX) &&
        cellUv.y > borderY && cellUv.y < (1.0 - borderY);

      if (!inWindow) {
        if (uOpaqueFrame < 0.5) discard;
        // Subtle sunlit spandrel/mullion shade for distant skyscrapers
        float ndl = max(dot(normalize(vWorldNormal), normalize(uSunDir)), 0.0);
        vec3 frameLit = uFrameColor * (0.35 + (1.0 - uNightFactor) * (0.38 + ndl * 0.42));
        float distF = length(vWorldPos - cameraPosition);
        float fogF = 1.0 - exp(-pow(distF * uFogDensity, 2.0));
        gl_FragColor = vec4(mix(frameLit, uFogColor, clamp(fogF, 0.0, 0.94)), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        return;
      }

      // Inner window pane coordinates mapped to [-1, 1]
      vec2 winUv = (cellUv - vec2(borderX, borderY)) / (vec2(1.0) - 2.0 * vec2(borderX, borderY));
      vec2 pXY = winUv * 2.0 - 1.0;

      // Per-room deterministic traits (same room stays consistent across frames & angles)
      float hA = hash21(cellId + vec2(vSeed, vSeed * 0.37));
      float hB = hash21(cellId * 1.7 + vec2(17.3 + vSeed, 9.1));
      float hC = hash21(cellId * 2.3 + vec2(3.7, 29.5 + vSeed));

      // Slight vertical/horizontal room depth variation
      float roomDepth = 1.35 + hB * 0.95;

      // Ray-box intersection inside unit room cube [-1..1, -1..1, 0..roomDepth]
      vec3 rayDir = normalize(vec3(vViewTan.xy, max(0.22, vViewTan.z)));
      float tX = ((rayDir.x > 0.0 ? 1.0 : -1.0) - pXY.x) / (rayDir.x + (rayDir.x >= 0.0 ? 0.0001 : -0.0001));
      float tY = ((rayDir.y > 0.0 ? 1.0 : -1.0) - pXY.y) / (rayDir.y + (rayDir.y >= 0.0 ? 0.0001 : -0.0001));
      float tZ = roomDepth / max(rayDir.z, 0.001);

      float tHit = min(min(tX, tY), tZ);
      vec3 hit = vec3(pXY, 0.0) + rayDir * tHit;
      float depthShade = 1.0 - clamp(hit.z / (roomDepth * 1.3), 0.0, 0.55);

      // Determine surface hit: 0 = side wall, 1 = ceiling, 2 = floor, 3 = back wall
      vec3 roomAlbedo = vec3(0.55);
      float lampGlow = 0.0;

      if (tHit == tY) {
        if (rayDir.y > 0.0) {
          // Ceiling with central glowing tube-light/panel rectangle
          roomAlbedo = vec3(0.76, 0.74, 0.70);
          float cx = abs(hit.x);
          float cz = abs(hit.z - roomDepth * 0.48);
          lampGlow = smoothstep(0.46, 0.14, cx) * smoothstep(0.42, 0.12, cz);
        } else {
          // Darker tiled/wood floor
          float tile = 0.86 + 0.14 * step(0.5, fract(hit.x * 2.0 + hit.z * 2.0));
          roomAlbedo = vec3(0.22, 0.19, 0.16) * tile;
        }
      } else if (tHit == tX) {
        // Left/Right interior plaster walls with corner vertical AO
        roomAlbedo = mix(vec3(0.48, 0.45, 0.42), vec3(0.62, 0.58, 0.54), 0.5 + 0.5 * hit.y);
        // Wall poster / shelf silhouette band
        if (hit.y > -0.35 && hit.y < 0.25 && abs(hit.z - roomDepth * 0.52) < 0.35) {
          roomAlbedo *= 0.68;
        }
      } else {
        // Back wall with gentle gradient, furniture/desk silhouette & vertical curtain edge
        roomAlbedo = mix(vec3(0.40, 0.37, 0.35), vec3(0.58, 0.54, 0.50), 0.5 + 0.5 * hit.y);
        // Lower desk/sofa silhouette
        if (hit.y < -0.25 && abs(hit.x) < 0.62) {
          roomAlbedo *= 0.52;
        }
        // Subtle interior doorway/frame on back wall
        if (abs(hit.x - (hC - 0.5) * 0.7) < 0.28 && hit.y < 0.48) {
          roomAlbedo *= 0.72;
        }
      }

      // Soft ambient corner darkening where walls meet
      float cornerAo = smoothstep(1.04, 0.62, abs(hit.x)) * smoothstep(1.04, 0.62, abs(hit.y));
      roomAlbedo *= (0.48 + 0.52 * cornerAo) * depthShade;

      // Room light color palette: warm amber (homes), cozy peach, or cool office cyan-white
      vec3 warmAmber = vec3(1.0, 0.80, 0.48);
      vec3 cozyPeach = vec3(1.0, 0.66, 0.42);
      vec3 coolOffice = vec3(0.76, 0.89, 1.0);
      vec3 lightColor = hB < 0.45 ? warmAmber : (hB < 0.72 ? coolOffice : cozyPeach);

      // Day-for-night ON/OFF room light switching
      float onThreshold = 1.0 - uLightCoverage;
      float isLit = step(onThreshold, hA);
      // Tiny slow flicker on ~4% of rooms (subtle TV/lamp life without distraction)
      float flicker = hC > 0.96 ? (0.86 + 0.14 * sin(uTime * 3.8 + hA * 25.0)) : 1.0;

      // Daytime: dim cool/warm shaded room behind reflective glass
      float dayStrength = (1.0 - uNightFactor);
      vec3 dayInterior = roomAlbedo * mix(vec3(0.42, 0.48, 0.56), lightColor, 0.18 + isLit * 0.12);

      // Nighttime: lit rooms shine warmly/coolly with ceiling panel hotspot; unlit rooms stay deep navy-dark
      vec3 litNight = roomAlbedo * lightColor * (1.28 + lampGlow * 1.15) * flicker;
      vec3 unlitNight = roomAlbedo * vec3(0.08, 0.12, 0.22);
      vec3 nightInterior = mix(unlitNight, litNight, isLit);

      vec3 interior = mix(dayInterior, nightInterior, smoothstep(0.08, 0.82, uNightFactor));

      // Subtle window blinds on ~28% of rooms
      if (hC < 0.28 && winUv.y > 0.62) {
        float slats = 0.78 + 0.22 * sin(winUv.y * 58.0);
        interior *= slats * 0.75;
      }

      // Subtle center vertical mullion bar
      float mullion = smoothstep(0.045, 0.015, abs(winUv.x - 0.5));
      interior = mix(interior, uFrameColor * (0.28 + dayStrength * 0.35), mullion * 0.85);

      // Exterior Fresnel sky glint on glass surface
      float ndv = clamp(vViewTan.z, 0.0, 1.0);
      float fresnel = pow(1.0 - ndv, 3.0);
      vec3 skyTint = mix(vec3(0.14, 0.22, 0.40), vec3(0.66, 0.80, 0.96), dayStrength);
      vec3 finalColor = mix(interior, skyTint, fresnel * (0.26 + dayStrength * 0.24));

      // Distance fog blend matching scene FogExp2 & Rayleigh sky haze
      float dist = length(vWorldPos - cameraPosition);
      float fogAmt = 1.0 - exp(-pow(dist * uFogDensity, 2.0));
      finalColor = mix(finalColor, uFogColor, clamp(fogAmt, 0.0, 0.92));

      gl_FragColor = vec4(finalColor, uOpaqueFrame > 0.5 ? 1.0 : uGlassAlpha);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `;

  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader,
    fragmentShader,
    transparent: !opts.opaqueFrame,
    depthWrite: Boolean(opts.opaqueFrame),
    polygonOffset: !opts.opaqueFrame,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  return { material, uniforms };
}
