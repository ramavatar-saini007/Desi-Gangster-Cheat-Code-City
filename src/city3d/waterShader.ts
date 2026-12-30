import * as THREE from 'three';

export interface WaterShaderUniforms {
  uTime: { value: number };
  uSunDir: { value: THREE.Vector3 };
  uSunColor: { value: THREE.Color };
  uSkyColor: { value: THREE.Color };
  uDeepColor: { value: THREE.Color };
  uShallowColor: { value: THREE.Color };
  uFogColor: { value: THREE.Color };
  uFogDensity: { value: number };
  uDetail: { value: number };
  [uniform: string]: THREE.IUniform<unknown>;
}

/**
 * Lightweight animated river water ShaderMaterial with scrolling dual-wave
 * procedural normals, Fresnel sky/mountain reflection, solar specular glint,
 * embankment shore foam, and scene FogExp2 integration.
 * Optimized for Android WebView (0 texture lookups, pure fast ALU).
 */
export function createAnimatedWaterMaterial(): {
  material: THREE.ShaderMaterial;
  uniforms: WaterShaderUniforms;
} {
  const uniforms: WaterShaderUniforms = {
    uTime: { value: 0 },
    uSunDir: { value: new THREE.Vector3(0.6, 0.55, 0.45).normalize() },
    uSunColor: { value: new THREE.Color(0xffdfa6) },
    uSkyColor: { value: new THREE.Color(0x9bc4ea) },
    uDeepColor: { value: new THREE.Color(0x134254) },
    uShallowColor: { value: new THREE.Color(0x28788a) },
    uFogColor: { value: new THREE.Color(0xd8c3a8) },
    uFogDensity: { value: 0.0029 },
    uDetail: { value: 1.0 },
  };

  const vertexShader = /* glsl */ `
    uniform float uTime;
    uniform float uDetail;
    varying vec2 vUv;
    varying vec3 vWorldPos;

    void main() {
      vUv = uv;
      vec3 p = position;
      // Gentle physical swell displacement along plane normal (local Z before -PI/2 X rot)
      float swell = sin(p.y * 0.14 + uTime * 1.45) * 0.08 + cos(p.x * 0.28 - uTime * 1.1) * 0.05;
      p.z += swell * (0.35 + 0.65 * uDetail);
      vec4 wp = modelMatrix * vec4(p, 1.0);
      vWorldPos = wp.xyz;
      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  `;

  const fragmentShader = /* glsl */ `
    uniform float uTime;
    uniform vec3 uSunDir;
    uniform vec3 uSunColor;
    uniform vec3 uSkyColor;
    uniform vec3 uDeepColor;
    uniform vec3 uShallowColor;
    uniform vec3 uFogColor;
    uniform float uFogDensity;
    uniform float uDetail;

    varying vec2 vUv;
    varying vec3 vWorldPos;

    // Fast scrolling dual-octave ripple height function (flows along +Z river axis)
    float waveHeight(vec2 p, float t) {
      float w1 = sin(p.x * 0.65 + p.y * 0.35 + t * 1.85) * 0.5;
      float w2 = cos(p.x * 1.15 - p.y * 0.72 + t * 2.35) * 0.35;
      float w3 = sin(p.x * 2.2 + p.y * 1.9 + t * 3.1) * 0.2 * uDetail;
      float w4 = cos(-p.x * 3.1 + p.y * 2.4 - t * 2.75) * 0.12 * uDetail;
      return (w1 + w2 + w3 + w4) * 0.065;
    }

    void main() {
      vec2 flowUv = vWorldPos.xz * vec2(0.55, 0.42) + vec2(0.0, -uTime * 0.65);

      // Finite-difference scrolling normal perturbation
      float e = 0.22;
      float hC = waveHeight(flowUv, uTime);
      float hX = waveHeight(flowUv + vec2(e, 0.0), uTime);
      float hZ = waveHeight(flowUv + vec2(0.0, e), uTime);
      vec3 n = normalize(vec3((hC - hX) * 2.8, 1.0, (hC - hZ) * 2.8));

      vec3 viewDir = normalize(cameraPosition - vWorldPos);
      vec3 sunDir = normalize(uSunDir);

      // Shallow turquoise edge near embankments (vUv.x near 0 or 1)
      float edgeDist = min(vUv.x, 1.0 - vUv.x);
      float shallowMix = smoothstep(0.24, 0.0, edgeDist);
      vec3 waterBase = mix(uDeepColor, uShallowColor, shallowMix);

      // Fresnel sky & distant mountain horizon reflection
      float ndv = clamp(dot(n, viewDir), 0.0, 1.0);
      float fresnel = pow(1.0 - ndv, 3.2);
      vec3 refl = reflect(-viewDir, n);
      float horizonGlow = smoothstep(-0.08, 0.42, refl.y);
      vec3 mountainSilhouette = mix(vec3(0.26, 0.34, 0.42), uSkyColor, horizonGlow);
      vec3 col = mix(waterBase, mountainSilhouette, clamp(0.18 + fresnel * 0.72, 0.0, 0.88));

      // Crisp sunlight sparkle specular reflection
      vec3 halfVec = normalize(sunDir + viewDir);
      float spec = pow(max(dot(n, halfVec), 0.0), mix(42.0, 96.0, uDetail));
      col += uSunColor * spec * (0.65 + 0.35 * uDetail);

      // Subtle animated white foam along river embankments
      float foamWave = 0.5 + 0.5 * sin(vWorldPos.z * 0.48 - uTime * 2.4 + vWorldPos.x * 0.8);
      float foam = smoothstep(0.085, 0.015, edgeDist + (foamWave - 0.5) * 0.028);
      col = mix(col, vec3(0.84, 0.90, 0.92), foam * 0.52);

      // Distance FogExp2 blend
      float dist = length(vWorldPos - cameraPosition);
      float fogAmt = 1.0 - exp(-pow(dist * uFogDensity, 2.0));
      col = mix(col, uFogColor, clamp(fogAmt, 0.0, 0.92));

      gl_FragColor = vec4(col, 0.94);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `;

  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader,
    fragmentShader,
    transparent: true,
    depthWrite: true,
  });

  return { material, uniforms };
}
