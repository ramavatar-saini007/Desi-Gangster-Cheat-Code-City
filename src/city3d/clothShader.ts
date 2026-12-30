import * as THREE from 'three';

export interface ClothShaderUniforms {
  uTime: { value: number };
  uWindStrength: { value: number };
  uMap: { value: THREE.Texture };
  uSunDir: { value: THREE.Vector3 };
  uBrightness: { value: number };
  [uniform: string]: THREE.IUniform<unknown>;
}

/**
 * Lightweight GPU vertex-animated cloth ShaderMaterial for flags & bazaar banners.
 * Pins the flagpole edge (uv.x == 0) and applies traveling sin-wave ripples across
 * vertices with subtle fold shading (zero CPU vertex-loop overhead on Android).
 */
export function createWavingClothMaterial(
  map: THREE.Texture,
  windStrength = 1.0
): { material: THREE.ShaderMaterial; uniforms: ClothShaderUniforms } {
  const uniforms: ClothShaderUniforms = {
    uTime: { value: 0 },
    uWindStrength: { value: windStrength },
    uMap: { value: map },
    uSunDir: { value: new THREE.Vector3(0.6, 0.55, 0.45).normalize() },
    uBrightness: { value: 1.0 },
  };

  const vertexShader = /* glsl */ `
    uniform float uTime;
    uniform float uWindStrength;
    varying vec2 vUv;
    varying float vWaveShade;

    void main() {
      vUv = uv;
      vec3 p = position;
      // Pin left edge (uv.x == 0) to the flagpole; increase wave amplitude toward flying tip
      float pin = uv.x * uv.x;
      float w1 = sin(uv.x * 7.5 - uTime * 4.4 + uv.y * 1.9);
      float w2 = cos(uv.x * 13.0 - uTime * 6.1 - uv.y * 3.2) * 0.35;
      float disp = (w1 + w2) * 0.22 * pin * uWindStrength;
      p.z += disp;
      p.y += w1 * 0.045 * pin * uWindStrength;
      vWaveShade = 0.84 + 0.16 * w1 * pin;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
    }
  `;

  const fragmentShader = /* glsl */ `
    uniform sampler2D uMap;
    uniform float uBrightness;
    varying vec2 vUv;
    varying float vWaveShade;

    void main() {
      vec4 tex = texture2D(uMap, vUv);
      vec3 col = tex.rgb * vWaveShade * uBrightness;
      gl_FragColor = vec4(col, tex.a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `;

  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader,
    fragmentShader,
    side: THREE.DoubleSide,
  });

  return { material, uniforms };
}
