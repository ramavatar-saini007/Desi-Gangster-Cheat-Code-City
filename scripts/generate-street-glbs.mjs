import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';

// Lightweight FileReader polyfill for Node binary GLB export
if (typeof globalThis.FileReader === 'undefined') {
  globalThis.FileReader = class FileReaderPolyfill {
    onloadend = null;
    onerror = null;
    result = null;
    readAsArrayBuffer(blob) {
      blob.arrayBuffer().then(
        (buf) => {
          this.result = buf;
          if (this.onloadend) this.onloadend({ target: this });
        },
        (err) => {
          if (this.onerror) this.onerror(err);
        }
      );
    }
    readAsDataURL(blob) {
      blob.arrayBuffer().then(
        (buf) => {
          const b64 = Buffer.from(buf).toString('base64');
          this.result = `data:${blob.type || 'application/octet-stream'};base64,${b64}`;
          if (this.onloadend) this.onloadend({ target: this });
        },
        (err) => {
          if (this.onerror) this.onerror(err);
        }
      );
    }
  };
}

const OUT_DIR = path.resolve(process.cwd(), 'public/models');
fs.mkdirSync(OUT_DIR, { recursive: true });

function stdMat(color, roughness = 0.72, metalness = 0.05) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

function addPart(parent, name, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.name = name;
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function makeWheel(name, radius, width, isRearAuto = false) {
  const g = new THREE.Group();
  g.name = name;
  const tireMat = stdMat(0x232528, 0.9, 0.04);
  const rimMat = stdMat(isRearAuto ? 0x5c6066 : 0xa6adb5, 0.34, 0.82);
  const hubMat = stdMat(0x3a3e44, 0.45, 0.7);
  addPart(g, `${name}_Tire`, new THREE.CylinderGeometry(radius, radius, width, 24), tireMat, 0, 0, 0, 0, 0, Math.PI / 2);
  addPart(g, `${name}_Rim`, new THREE.CylinderGeometry(radius * 0.62, radius * 0.62, width + 0.014, 16), rimMat, 0, 0, 0, 0, 0, Math.PI / 2);
  addPart(g, `${name}_Hub`, new THREE.CylinderGeometry(radius * 0.24, radius * 0.24, width + 0.028, 12), hubMat, 0, 0, 0, 0, 0, Math.PI / 2);
  // Subtle wheel lug/spoke cross
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    addPart(
      g,
      `${name}_Spoke${i}`,
      new THREE.BoxGeometry(width + 0.02, radius * 0.56, radius * 0.1),
      rimMat,
      0,
      Math.cos(a) * radius * 0.26,
      Math.sin(a) * radius * 0.26,
      a,
      0,
      0
    );
  }
  return g;
}

/**
 * 1) Realistic muted Indian Sedan Car (facing +Z, wheels flush at y = 0)
 */
function buildSedanCar() {
  const root = new THREE.Group();
  root.name = 'RealisticSedan';

  const paint = stdMat(0x6e7880, 0.34, 0.55); // muted slate-silver
  const lowerTrim = stdMat(0x2d3034, 0.78, 0.12);
  const chrome = stdMat(0xbec4ca, 0.22, 0.9);
  const glass = stdMat(0x1f2b33, 0.09, 0.45);
  const interior = stdMat(0x2c2825, 0.92, 0.02);
  const lampFront = new THREE.MeshStandardMaterial({
    color: 0xf4eee0,
    emissive: 0xffe4b5,
    emissiveIntensity: 0.45,
    roughness: 0.18,
    metalness: 0.25,
  });
  const lampRear = new THREE.MeshStandardMaterial({
    color: 0x7a2323,
    emissive: 0x8f1d1d,
    emissiveIntensity: 0.3,
    roughness: 0.28,
    metalness: 0.2,
  });

  // Lower body profile via beveled ExtrudeGeometry (along Z)
  const profile = new THREE.Shape();
  profile.moveTo(-2.12, 0.28);
  profile.lineTo(-2.12, 0.76);
  profile.quadraticCurveTo(-2.06, 0.94, -1.8, 0.98);
  profile.lineTo(-1.26, 1.02);
  profile.quadraticCurveTo(-0.88, 1.44, -0.58, 1.47);
  profile.lineTo(0.55, 1.47);
  profile.quadraticCurveTo(0.95, 1.44, 1.32, 0.99);
  profile.lineTo(1.88, 0.91);
  profile.quadraticCurveTo(2.12, 0.84, 2.15, 0.62);
  profile.lineTo(2.15, 0.28);
  profile.closePath();

  const bodyGeo = new THREE.ExtrudeGeometry(profile, {
    depth: 1.66,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.06,
    bevelSegments: 3,
  });
  // Rotate so side profile aligns with Y-Z, width centered on X
  bodyGeo.translate(0, 0, -0.83);
  bodyGeo.rotateY(-Math.PI / 2);
  addPart(root, 'CarBody', bodyGeo, paint);

  // Dark underbody skirt & bumpers
  addPart(root, 'Underbody', new THREE.BoxGeometry(1.74, 0.16, 4.18), lowerTrim, 0, 0.28, 0.0);
  addPart(root, 'FrontBumper', new THREE.BoxGeometry(1.78, 0.24, 0.26), lowerTrim, 0, 0.36, 2.12);
  addPart(root, 'RearBumper', new THREE.BoxGeometry(1.78, 0.24, 0.28), lowerTrim, 0, 0.38, -2.1);

  // Recessed dark tinted cabin windows
  addPart(root, 'Windshield', new THREE.BoxGeometry(1.56, 0.44, 0.06), glass, 0, 1.24, 1.0, -0.62, 0, 0);
  addPart(root, 'RearWindow', new THREE.BoxGeometry(1.54, 0.42, 0.06), glass, 0, 1.23, -1.03, 0.66, 0, 0);
  addPart(root, 'SideGlassL', new THREE.BoxGeometry(0.05, 0.38, 1.62), glass, 0.83, 1.22, -0.02);
  addPart(root, 'SideGlassR', new THREE.BoxGeometry(0.05, 0.38, 1.62), glass, -0.83, 1.22, -0.02);
  addPart(root, 'BPillarL', new THREE.BoxGeometry(0.06, 0.4, 0.09), lowerTrim, 0.835, 1.22, 0.02);
  addPart(root, 'BPillarR', new THREE.BoxGeometry(0.06, 0.4, 0.09), lowerTrim, -0.835, 1.22, 0.02);
  addPart(root, 'DashboardPeek', new THREE.BoxGeometry(1.4, 0.2, 0.4), interior, 0, 1.03, 0.72);

  // Side mirrors & handles
  addPart(root, 'MirrorL', new THREE.BoxGeometry(0.2, 0.11, 0.14), paint, 0.94, 1.02, 0.62);
  addPart(root, 'MirrorR', new THREE.BoxGeometry(0.2, 0.11, 0.14), paint, -0.94, 1.02, 0.62);
  addPart(root, 'HandleFL', new THREE.BoxGeometry(0.04, 0.035, 0.16), chrome, 0.895, 0.86, 0.22);
  addPart(root, 'HandleRL', new THREE.BoxGeometry(0.04, 0.035, 0.16), chrome, 0.895, 0.86, -0.58);
  addPart(root, 'HandleFR', new THREE.BoxGeometry(0.04, 0.035, 0.16), chrome, -0.895, 0.86, 0.22);
  addPart(root, 'HandleRR', new THREE.BoxGeometry(0.04, 0.035, 0.16), chrome, -0.895, 0.86, -0.58);

  // Front grille, badge strip, headlights, number plate
  addPart(root, 'Grille', new THREE.BoxGeometry(0.92, 0.22, 0.06), lowerTrim, 0, 0.64, 2.18);
  addPart(root, 'GrilleBar', new THREE.BoxGeometry(0.88, 0.035, 0.08), chrome, 0, 0.67, 2.18);
  addPart(root, 'HeadlightL', new THREE.BoxGeometry(0.32, 0.14, 0.08), lampFront, 0.64, 0.71, 2.15);
  addPart(root, 'HeadlightR', new THREE.BoxGeometry(0.32, 0.14, 0.08), lampFront, -0.64, 0.71, 2.15);
  addPart(root, 'PlateFront', new THREE.BoxGeometry(0.46, 0.11, 0.03), stdMat(0xd8d2c3, 0.65, 0.1), 0, 0.37, 2.26);
  addPart(root, 'PlateRear', new THREE.BoxGeometry(0.46, 0.11, 0.03), stdMat(0xd8d2c3, 0.65, 0.1), 0, 0.42, -2.25);

  // Rear taillamps & exhaust
  addPart(root, 'TaillightL', new THREE.BoxGeometry(0.34, 0.14, 0.08), lampRear, 0.64, 0.78, -2.14);
  addPart(root, 'TaillightR', new THREE.BoxGeometry(0.34, 0.14, 0.08), lampRear, -0.64, 0.78, -2.14);
  addPart(root, 'Exhaust', new THREE.CylinderGeometry(0.04, 0.04, 0.24, 10), chrome, -0.52, 0.22, -2.18, Math.PI / 2, 0, 0);

  // 4 alloy wheels resting cleanly at y = 0
  const wr = 0.33;
  const wheelCoords = [
    ['WheelFL', 0.86, wr, 1.32],
    ['WheelFR', -0.86, wr, 1.32],
    ['WheelRL', 0.86, wr, -1.3],
    ['WheelRR', -0.86, wr, -1.3],
  ];
  for (const [name, wx, wy, wz] of wheelCoords) {
    const w = makeWheel(name, wr, 0.24, false);
    w.position.set(wx, wy, wz);
    root.add(w);
  }
  return root;
}

/**
 * 2) Realistic muted Indian 3-Wheeler Auto Rickshaw (facing +Z, wheels flush at y = 0)
 */
function buildAutoRickshaw() {
  const root = new THREE.Group();
  root.name = 'RealisticAutoRickshaw';

  const oliveGreen = stdMat(0x2f5438, 0.48, 0.28); // muted weathered green
  const ochreTop = stdMat(0xb89643, 0.56, 0.12);   // faded mustard/ochre upper band
  const canvasRoof = stdMat(0x2b2d2f, 0.94, 0.02); // matte black rexine canopy
  const darkSteel = stdMat(0x303338, 0.62, 0.65);
  const seatVinyl = stdMat(0x3d3028, 0.82, 0.05);
  const glass = stdMat(0x243038, 0.12, 0.38);
  const headlight = new THREE.MeshStandardMaterial({
    color: 0xf4eee0,
    emissive: 0xffdea0,
    emissiveIntensity: 0.4,
    roughness: 0.2,
  });

  // Chassis base
  addPart(root, 'Chassis', new THREE.BoxGeometry(1.24, 0.14, 2.38), darkSteel, 0, 0.28, -0.04);

  // Rear passenger tub (green lower + ochre waist)
  addPart(root, 'RearLowerTub', new THREE.BoxGeometry(1.3, 0.52, 1.48), oliveGreen, 0, 0.58, -0.45);
  addPart(root, 'RearMidBand', new THREE.BoxGeometry(1.32, 0.24, 1.44), ochreTop, 0, 0.94, -0.46);
  addPart(root, 'RearBackPanel', new THREE.BoxGeometry(1.28, 0.52, 0.12), oliveGreen, 0, 1.24, -1.16);
  addPart(root, 'RearSeat', new THREE.BoxGeometry(1.16, 0.18, 0.46), seatVinyl, 0, 0.72, -0.82);
  addPart(root, 'RearBackrest', new THREE.BoxGeometry(1.16, 0.42, 0.14), seatVinyl, 0, 1.0, -1.04);

  // Front tapered cowl + mudguard
  addPart(root, 'FrontCowl', new THREE.BoxGeometry(0.96, 0.58, 0.58), oliveGreen, 0, 0.66, 0.84);
  addPart(root, 'FrontCowlUpper', new THREE.BoxGeometry(0.94, 0.22, 0.54), ochreTop, 0, 1.04, 0.8);
  addPart(root, 'FrontMudguard', new THREE.CylinderGeometry(0.28, 0.28, 0.28, 16, 1, false, 0, Math.PI), ochreTop, 0, 0.34, 1.02, 0, 0, Math.PI / 2);
  addPart(root, 'DriverSeat', new THREE.BoxGeometry(0.56, 0.16, 0.44), seatVinyl, 0, 0.7, 0.28);
  addPart(root, 'Handlebar', new THREE.CylinderGeometry(0.025, 0.025, 0.66, 8), darkSteel, 0, 0.96, 0.62, 0, 0, Math.PI / 2);

  // Windshield frame + pillars
  addPart(root, 'WindshieldGlass', new THREE.BoxGeometry(0.98, 0.48, 0.05), glass, 0, 1.38, 0.72, -0.14, 0, 0);
  addPart(root, 'PillarFL', new THREE.CylinderGeometry(0.025, 0.025, 0.72, 8), darkSteel, 0.54, 1.36, 0.66, -0.1, 0, 0);
  addPart(root, 'PillarFR', new THREE.CylinderGeometry(0.025, 0.025, 0.72, 8), darkSteel, -0.54, 1.36, 0.66, -0.1, 0, 0);
  addPart(root, 'PillarRL', new THREE.CylinderGeometry(0.025, 0.025, 0.76, 8), darkSteel, 0.6, 1.38, -1.12);
  addPart(root, 'PillarRR', new THREE.CylinderGeometry(0.025, 0.025, 0.76, 8), darkSteel, -0.6, 1.38, -1.12);
  addPart(root, 'PillarMidL', new THREE.CylinderGeometry(0.02, 0.02, 0.64, 8), darkSteel, 0.61, 1.34, -0.22);
  addPart(root, 'PillarMidR', new THREE.CylinderGeometry(0.02, 0.02, 0.64, 8), darkSteel, -0.61, 1.34, -0.22);

  // Curved matte canvas roof canopy
  addPart(root, 'CanopyRoof', new THREE.BoxGeometry(1.28, 0.12, 1.94), canvasRoof, 0, 1.72, -0.24);
  addPart(root, 'CanopyArch', new THREE.CylinderGeometry(0.64, 0.64, 1.92, 14, 1, false, 0, Math.PI), canvasRoof, 0, 1.66, -0.24, Math.PI / 2, 0, 0);

  // Headlight, bumper, side mirrors, tail lamps
  addPart(root, 'HeadlightL', new THREE.CylinderGeometry(0.09, 0.09, 0.08, 12), headlight, 0.34, 0.72, 1.13, Math.PI / 2, 0, 0);
  addPart(root, 'HeadlightR', new THREE.CylinderGeometry(0.09, 0.09, 0.08, 12), headlight, -0.34, 0.72, 1.13, Math.PI / 2, 0, 0);
  addPart(root, 'FrontBumper', new THREE.CylinderGeometry(0.03, 0.03, 1.16, 10), darkSteel, 0, 0.35, 1.16, 0, 0, Math.PI / 2);
  addPart(root, 'RearBumper', new THREE.BoxGeometry(1.26, 0.1, 0.1), darkSteel, 0, 0.36, -1.24);
  addPart(root, 'MirrorL', new THREE.BoxGeometry(0.14, 0.08, 0.06), darkSteel, 0.64, 1.24, 0.68);
  addPart(root, 'MirrorR', new THREE.BoxGeometry(0.14, 0.08, 0.06), darkSteel, -0.64, 1.24, 0.68);
  addPart(root, 'TailL', new THREE.BoxGeometry(0.14, 0.09, 0.05), stdMat(0x882424, 0.35, 0.2), 0.44, 0.54, -1.21);
  addPart(root, 'TailR', new THREE.BoxGeometry(0.14, 0.09, 0.05), stdMat(0x882424, 0.35, 0.2), -0.44, 0.54, -1.21);

  // 3 wheels flush at y = 0
  const r = 0.23;
  const wF = makeWheel('WheelFront', r, 0.15, true);
  wF.position.set(0, r, 1.0);
  root.add(wF);
  const wRL = makeWheel('WheelRL', r, 0.15, true);
  wRL.position.set(0.6, r, -0.82);
  root.add(wRL);
  const wRR = makeWheel('WheelRR', r, 0.15, true);
  wRR.position.set(-0.6, r, -0.82);
  root.add(wRR);

  return root;
}

/**
 * 3) Articulated Walking Human Character with embedded glTF AnimationClip ("Walk")
 */
function buildWalkingCharacter() {
  const root = new THREE.Group();
  root.name = 'WalkingCharacter';

  const skin = stdMat(0x9f7454, 0.72, 0.02);
  const shirt = stdMat(0x52616b, 0.88, 0.02); // muted dusty blue-gray cotton shirt
  const trousers = stdMat(0x3a3d42, 0.9, 0.02); // worn charcoal denim
  const hair = stdMat(0x211d1a, 0.85, 0.03);
  const shoe = stdMat(0x262320, 0.74, 0.08);
  const belt = stdMat(0x36281d, 0.65, 0.15);

  // Hips / Pelvis pivot (y = 0.92 above ground)
  const hips = new THREE.Group();
  hips.name = 'Hips';
  hips.position.set(0, 0.92, 0);
  root.add(hips);

  addPart(hips, 'Pelvis', new THREE.BoxGeometry(0.32, 0.16, 0.2), trousers, 0, 0.0, 0);
  addPart(hips, 'Belt', new THREE.BoxGeometry(0.33, 0.045, 0.21), belt, 0, 0.08, 0);

  // Torso
  const torso = new THREE.Group();
  torso.name = 'Torso';
  torso.position.set(0, 0.08, 0);
  hips.add(torso);
  addPart(torso, 'Chest', new THREE.BoxGeometry(0.37, 0.48, 0.22), shirt, 0, 0.25, 0);
  addPart(torso, 'Collar', new THREE.CylinderGeometry(0.085, 0.1, 0.07, 12), shirt, 0, 0.5, 0);
  addPart(torso, 'Neck', new THREE.CylinderGeometry(0.06, 0.065, 0.1, 10), skin, 0, 0.55, 0);

  // Head
  const head = new THREE.Group();
  head.name = 'Head';
  head.position.set(0, 0.6, 0);
  torso.add(head);
  addPart(head, 'Skull', new THREE.SphereGeometry(0.115, 16, 14), skin, 0, 0.11, 0.0);
  addPart(head, 'HairCap', new THREE.SphereGeometry(0.12, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.56), hair, 0, 0.125, -0.01);
  addPart(head, 'Nose', new THREE.BoxGeometry(0.032, 0.05, 0.04), skin, 0, 0.1, 0.112);

  // Arms
  function makeArm(side, xOffset) {
    const upper = new THREE.Group();
    upper.name = `${side}Arm`;
    upper.position.set(xOffset, 0.45, 0);
    torso.add(upper);
    addPart(upper, `${side}Shoulder`, new THREE.SphereGeometry(0.065, 10, 10), shirt, 0, 0, 0);
    addPart(upper, `${side}UpperArm`, new THREE.CylinderGeometry(0.052, 0.046, 0.28, 10), shirt, 0, -0.14, 0);
    const fore = new THREE.Group();
    fore.name = `${side}ForeArm`;
    fore.position.set(0, -0.28, 0);
    upper.add(fore);
    addPart(fore, `${side}LowerArm`, new THREE.CylinderGeometry(0.044, 0.036, 0.26, 10), skin, 0, -0.13, 0);
    addPart(fore, `${side}Hand`, new THREE.BoxGeometry(0.05, 0.08, 0.07), skin, 0, -0.28, 0.01);
    return { upper, fore };
  }
  const leftArm = makeArm('Left', 0.23);
  const rightArm = makeArm('Right', -0.23);

  // Legs
  function makeLeg(side, xOffset) {
    const thigh = new THREE.Group();
    thigh.name = `${side}Leg`;
    thigh.position.set(xOffset, -0.04, 0);
    hips.add(thigh);
    addPart(thigh, `${side}Thigh`, new THREE.CylinderGeometry(0.078, 0.064, 0.44, 10), trousers, 0, -0.22, 0);
    const shin = new THREE.Group();
    shin.name = `${side}Shin`;
    shin.position.set(0, -0.44, 0);
    thigh.add(shin);
    addPart(shin, `${side}Calf`, new THREE.CylinderGeometry(0.062, 0.05, 0.4, 10), trousers, 0, -0.2, 0);
    addPart(shin, `${side}Shoe`, new THREE.BoxGeometry(0.11, 0.09, 0.24), shoe, 0, -0.4, 0.05);
    return { thigh, shin };
  }
  const leftLeg = makeLeg('Left', 0.095);
  const rightLeg = makeLeg('Right', -0.095);

  // Build smooth 1.0s cyclic Walk AnimationClip
  const times = [0, 0.25, 0.5, 0.75, 1.0];
  const qX = (deg) => {
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), (deg * Math.PI) / 180);
    return [q.x, q.y, q.z, q.w];
  };
  const tracks = [
    new THREE.VectorKeyframeTrack('Hips.position', times, [
      0, 0.92, 0,
      0, 0.95, 0,
      0, 0.92, 0,
      0, 0.95, 0,
      0, 0.92, 0,
    ]),
    new THREE.QuaternionKeyframeTrack('LeftLeg.quaternion', times, [
      ...qX(-28), ...qX(0), ...qX(28), ...qX(0), ...qX(-28),
    ]),
    new THREE.QuaternionKeyframeTrack('RightLeg.quaternion', times, [
      ...qX(28), ...qX(0), ...qX(-28), ...qX(0), ...qX(28),
    ]),
    new THREE.QuaternionKeyframeTrack('LeftShin.quaternion', times, [
      ...qX(8), ...qX(32), ...qX(6), ...qX(4), ...qX(8),
    ]),
    new THREE.QuaternionKeyframeTrack('RightShin.quaternion', times, [
      ...qX(6), ...qX(4), ...qX(8), ...qX(32), ...qX(6),
    ]),
    new THREE.QuaternionKeyframeTrack('LeftArm.quaternion', times, [
      ...qX(24), ...qX(0), ...qX(-22), ...qX(0), ...qX(24),
    ]),
    new THREE.QuaternionKeyframeTrack('RightArm.quaternion', times, [
      ...qX(-22), ...qX(0), ...qX(24), ...qX(0), ...qX(-22),
    ]),
    new THREE.QuaternionKeyframeTrack('LeftForeArm.quaternion', times, [
      ...qX(-16), ...qX(-22), ...qX(-34), ...qX(-20), ...qX(-16),
    ]),
    new THREE.QuaternionKeyframeTrack('RightForeArm.quaternion', times, [
      ...qX(-34), ...qX(-20), ...qX(-16), ...qX(-22), ...qX(-34),
    ]),
  ];
  const walkClip = new THREE.AnimationClip('Walk', 1.0, tracks);

  return { root, animations: [walkClip] };
}

/**
 * 4) Building 1: Ground-floor Bazaar Shop + Upper Residence (muted sandstone/plaster)
 */
function buildShopBuilding() {
  const root = new THREE.Group();
  root.name = 'BuildingShop';

  const wallMat = stdMat(0xb5a38b, 0.92, 0.02); // weathered sandy plaster
  const plinthMat = stdMat(0x5c574f, 0.96, 0.02);
  const shutterMat = stdMat(0x5a6168, 0.62, 0.68);
  const trimMat = stdMat(0x8e8273, 0.9, 0.03);
  const railMat = stdMat(0x2f3338, 0.52, 0.72);
  const glassMat = stdMat(0x263138, 0.16, 0.35);
  const acMat = stdMat(0xc4bfb5, 0.75, 0.18);

  // Main mass (width 11, height 8.2, depth 8.5)
  addPart(root, 'Plinth', new THREE.BoxGeometry(11.3, 0.6, 8.8), plinthMat, 0, 0.3, 0);
  addPart(root, 'MainWall', new THREE.BoxGeometry(11.0, 7.6, 8.4), wallMat, 0, 4.4, 0);
  addPart(root, 'AwningSlab', new THREE.BoxGeometry(11.4, 0.24, 1.5), trimMat, 0, 3.65, 4.65);
  addPart(root, 'SignFascia', new THREE.BoxGeometry(10.2, 0.9, 0.18), stdMat(0x4b5c58, 0.85, 0.05), 0, 4.25, 4.28);
  addPart(root, 'RoofParapet', new THREE.BoxGeometry(11.2, 0.85, 8.6), trimMat, 0, 8.55, 0);
  addPart(root, 'WaterTank', new THREE.CylinderGeometry(0.65, 0.65, 1.3, 14), stdMat(0x3a3e42, 0.65, 0.12), -3.2, 9.6, -1.5);

  // 3 Roll-up shop shutters
  for (const sx of [-3.3, 0, 3.3]) {
    addPart(root, `Shutter_${sx}`, new THREE.BoxGeometry(2.55, 2.75, 0.14), shutterMat, sx, 1.98, 4.21);
    addPart(root, `ShutterBox_${sx}`, new THREE.BoxGeometry(2.65, 0.28, 0.28), railMat, sx, 3.38, 4.28);
  }

  // Upper floor balcony + windows + AC units
  addPart(root, 'BalconyFloor', new THREE.BoxGeometry(10.4, 0.2, 1.15), trimMat, 0, 5.05, 4.62);
  addPart(root, 'BalconyRailTop', new THREE.BoxGeometry(10.4, 0.08, 0.08), railMat, 0, 6.02, 5.15);
  for (let i = -5; i <= 5; i++) {
    addPart(root, `Baluster_${i}`, new THREE.BoxGeometry(0.05, 0.92, 0.05), railMat, i * 1.0, 5.56, 5.15);
  }
  for (const wx of [-3.0, 0.0, 3.0]) {
    addPart(root, `WinFrame_${wx}`, new THREE.BoxGeometry(1.55, 1.55, 0.16), trimMat, wx, 6.45, 4.2);
    addPart(root, `WinGlass_${wx}`, new THREE.BoxGeometry(1.3, 1.3, 0.18), glassMat, wx, 6.45, 4.21);
    addPart(root, `Chajja_${wx}`, new THREE.BoxGeometry(1.85, 0.14, 0.65), trimMat, wx, 7.3, 4.5);
  }
  addPart(root, 'AcUnit1', new THREE.BoxGeometry(0.75, 0.52, 0.34), acMat, -4.6, 6.2, 4.35);
  addPart(root, 'AcUnit2', new THREE.BoxGeometry(0.75, 0.52, 0.34), acMat, 4.6, 6.2, 4.35);

  return root;
}

/**
 * 5) Building 2: 4-Storey Muted Terracotta Apartment Block
 */
function buildApartmentBuilding() {
  const root = new THREE.Group();
  root.name = 'BuildingApartment';

  const wallMat = stdMat(0x9b7e6b, 0.92, 0.02); // muted weathered terracotta/clay
  const trimMat = stdMat(0xb8afa3, 0.9, 0.02);
  const plinthMat = stdMat(0x524b45, 0.95, 0.02);
  const glassMat = stdMat(0x212c33, 0.14, 0.4);
  const railMat = stdMat(0x32363b, 0.55, 0.72);

  addPart(root, 'Plinth', new THREE.BoxGeometry(12.4, 0.7, 9.6), plinthMat, 0, 0.35, 0);
  addPart(root, 'MainWall', new THREE.BoxGeometry(12.0, 14.0, 9.2), wallMat, 0, 7.7, 0);
  addPart(root, 'StairTower', new THREE.BoxGeometry(3.2, 2.2, 3.6), trimMat, 0, 15.8, -1.6);
  addPart(root, 'Parapet', new THREE.BoxGeometry(12.3, 0.9, 9.5), trimMat, 0, 15.05, 0);
  addPart(root, 'WaterTank1', new THREE.CylinderGeometry(0.72, 0.72, 1.4, 14), stdMat(0x323538, 0.68, 0.1), 3.6, 15.9, -2.0);
  addPart(root, 'WaterTank2', new THREE.CylinderGeometry(0.62, 0.62, 1.2, 14), stdMat(0x464a4f, 0.68, 0.1), 2.1, 15.8, -2.0);

  // 4 floors of balconies & shaded windows
  for (let f = 0; f < 4; f++) {
    const fy = 2.6 + f * 3.35;
    addPart(root, `Ledge_${f}`, new THREE.BoxGeometry(12.3, 0.22, 9.5), trimMat, 0, fy - 1.15, 0);
    for (const bx of [-3.6, 3.6]) {
      addPart(root, `Balc_${f}_${bx}`, new THREE.BoxGeometry(3.2, 0.18, 1.2), trimMat, bx, fy - 1.1, 5.1);
      addPart(root, `Rail_${f}_${bx}`, new THREE.BoxGeometry(3.2, 0.85, 0.08), railMat, bx, fy - 0.62, 5.65);
      addPart(root, `Win_${f}_${bx}`, new THREE.BoxGeometry(1.75, 1.85, 0.16), glassMat, bx, fy, 4.62);
      addPart(root, `Shade_${f}_${bx}`, new THREE.BoxGeometry(2.2, 0.12, 0.68), trimMat, bx, fy + 1.0, 4.92);
    }
    // Center stairwell vertical window slot
    addPart(root, `StairWin_${f}`, new THREE.BoxGeometry(1.1, 1.6, 0.14), glassMat, 0, fy + 0.1, 4.62);
  }
  return root;
}

/**
 * 6) Building 3: Muted Concrete & Brick Commercial Corner Building
 */
function buildOfficeBuilding() {
  const root = new THREE.Group();
  root.name = 'BuildingOffice';

  const concrete = stdMat(0x9ea29e, 0.9, 0.04); // muted warm concrete gray
  const brickBand = stdMat(0x7c5c4f, 0.94, 0.02); // dusty muted brick
  const darkFrame = stdMat(0x2d3238, 0.46, 0.72);
  const glass = stdMat(0x293942, 0.1, 0.55);

  addPart(root, 'Plinth', new THREE.BoxGeometry(10.8, 0.6, 9.2), stdMat(0x4b4e50, 0.95, 0.02), 0, 0.3, 0);
  addPart(root, 'Core', new THREE.BoxGeometry(10.4, 11.4, 8.8), concrete, 0, 6.3, 0);
  addPart(root, 'BrickBase', new THREE.BoxGeometry(10.55, 3.2, 8.95), brickBand, 0, 2.2, 0);

  // Ground portico pillars
  for (const px of [-4.4, -1.5, 1.5, 4.4]) {
    addPart(root, `Col_${px}`, new THREE.BoxGeometry(0.55, 3.4, 0.55), concrete, px, 2.0, 4.75);
  }
  addPart(root, 'PorticoSlab', new THREE.BoxGeometry(10.7, 0.32, 1.35), concrete, 0, 3.8, 4.82);

  // Vertical concrete pilasters + recessed office glass bays
  for (const px of [-4.8, -1.6, 1.6, 4.8]) {
    addPart(root, `Pilaster_${px}`, new THREE.BoxGeometry(0.52, 8.2, 0.35), concrete, px, 7.9, 4.48);
  }
  for (let f = 0; f < 3; f++) {
    const fy = 5.4 + f * 2.55;
    addPart(root, `Band_${f}`, new THREE.BoxGeometry(10.65, 0.36, 9.05), concrete, 0, fy - 1.15, 0);
    for (const wx of [-3.2, 0, 3.2]) {
      addPart(root, `BayFrame_${f}_${wx}`, new THREE.BoxGeometry(2.55, 1.68, 0.14), darkFrame, wx, fy, 4.42);
      addPart(root, `BayGlass_${f}_${wx}`, new THREE.BoxGeometry(2.34, 1.48, 0.16), glass, wx, fy, 4.43);
    }
  }
  addPart(root, 'TopCornice', new THREE.BoxGeometry(10.9, 0.65, 9.3), darkFrame, 0, 12.15, 0);
  addPart(root, 'RooftopRoom', new THREE.BoxGeometry(4.2, 1.8, 3.6), brickBand, -2.0, 13.3, -1.4);

  return root;
}

const exporter = new GLTFExporter();

async function exportGlb(filename, sceneObj, animations = []) {
  const glbBuffer = await new Promise((resolve, reject) => {
    exporter.parse(
      sceneObj,
      (result) => {
        if (result instanceof ArrayBuffer) {
          resolve(Buffer.from(result));
        } else {
          reject(new Error(`Expected ArrayBuffer for ${filename}`));
        }
      },
      (err) => reject(err),
      { binary: true, animations }
    );
  });

  const target = path.join(OUT_DIR, filename);
  fs.writeFileSync(target, glbBuffer);
  console.log(`Generated ${filename}: ${(glbBuffer.length / 1024).toFixed(1)} KB`);
}

await exportGlb('sedan_car.glb', buildSedanCar());
await exportGlb('auto_rickshaw.glb', buildAutoRickshaw());
const walker = buildWalkingCharacter();
await exportGlb('character_walk.glb', walker.root, walker.animations);
await exportGlb('building_shop.glb', buildShopBuilding());
await exportGlb('building_apartment.glb', buildApartmentBuilding());
await exportGlb('building_office.glb', buildOfficeBuilding());
console.log('All 6 local GLB models written to public/models/');
