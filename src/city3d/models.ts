import * as THREE from 'three';
import type { Weapon3DId } from '../story';
import type { PlayerFbxClipKey } from './glbCache';

export type PlayerAnimState =
  | 'idle'
  | 'walk'
  | 'run'
  | 'aim'
  | 'fire'
  | 'reload'
  | 'jump'
  | 'death'
  | 'strafeLeft'
  | 'strafeRight'
  | 'crouch'
  | 'hit'
  | 'melee'
  | 'enterCar'
  | 'exitCar'
  | 'rightTurn';

export type PlayerBoneKey =
  | 'hips'
  | 'spine'
  | 'head'
  | 'leftArm'
  | 'rightArm'
  | 'leftForearm'
  | 'rightForearm'
  | 'leftLeg'
  | 'rightLeg'
  | 'leftShin'
  | 'rightShin';

export interface BonePoseBinding {
  bone: THREE.Object3D;
  restLocalQuat: THREE.Quaternion;
  parentRestWorldQuat: THREE.Quaternion;
  parentRestWorldQuatInv: THREE.Quaternion;
}

const _boneDeltaTmp = new THREE.Quaternion();

/**
 * Applies a rotation delta specified in character-root/model space (+X pitch, +Y yaw, +Z roll)
 * onto an arbitrary rigged bone regardless of its Blender/Mixamo rest roll orientation.
 */
export function applyBoneModelDelta(
  binding: BonePoseBinding,
  modelDeltaQuat: THREE.Quaternion
): void {
  _boneDeltaTmp
    .copy(binding.parentRestWorldQuatInv)
    .multiply(modelDeltaQuat)
    .multiply(binding.parentRestWorldQuat)
    .multiply(binding.restLocalQuat);
  binding.bone.quaternion.copy(_boneDeltaTmp);
}

export interface PlayerRig {
  root: THREE.Group;
  body: THREE.Group;
  hips: THREE.Object3D;
  spine: THREE.Object3D;
  head: THREE.Object3D;
  leftLeg: THREE.Object3D;
  rightLeg: THREE.Object3D;
  leftShin: THREE.Object3D;
  rightShin: THREE.Object3D;
  leftArm: THREE.Object3D;
  rightArm: THREE.Object3D;
  leftForearm: THREE.Object3D;
  rightForearm: THREE.Object3D;
  rightHand?: THREE.Object3D;
  hipsRestY: number;
  isGlbRig?: boolean;
  isMixamoRig?: boolean;
  mixamoHolder?: THREE.Group;
  boneBindings?: Partial<Record<PlayerBoneKey, BonePoseBinding>>;
  weaponSocket: THREE.Group;
  weaponModels: Partial<Record<Weapon3DId, THREE.Group>>;
  weaponMuzzles: Partial<Record<Weapon3DId, THREE.Vector3>>;
  muzzleOffset: THREE.Vector3;
  shadow: THREE.Mesh;
}

/**
 * Ensures the equipped 3D weapon socket is mounted directly on the character's
 * rightHand (or rightForearm fallback), shows only the active weapon mesh, and
 * hides the socket cleanly when unarmed.
 */
export function attachWeaponToRightHand(rig: PlayerRig, weaponId: Weapon3DId): void {
  const handParent = rig.rightHand ?? rig.rightForearm;
  if (handParent && rig.weaponSocket.parent !== handParent) {
    handParent.add(rig.weaponSocket);
  }
  const armed = weaponId !== 'unarmed';
  for (const k of Object.keys(rig.weaponModels) as Weapon3DId[]) {
    const m = rig.weaponModels[k];
    if (m) m.visible = armed && k === weaponId;
  }
  rig.weaponSocket.visible = armed;
}

export interface VehicleRig {
  root: THREE.Group;
  body: THREE.Group;
  wheels: THREE.Object3D[];
  rider?: THREE.Group;
  turret?: THREE.Group;
  mainRotor?: THREE.Group;
  tailRotor?: THREE.Group;
  sirenRed?: THREE.Mesh;
  sirenBlue?: THREE.Mesh;
  headlightCone?: THREE.Object3D;
  afterburnerGroup?: THREE.Group;
  shockDiamonds?: THREE.Mesh[];
  vaporCone?: THREE.Mesh;
  wingtipL?: THREE.Vector3;
  wingtipR?: THREE.Vector3;
  doorL?: THREE.Group;
  doorR?: THREE.Group;
  muzzleOffset: THREE.Vector3;
  halfW: number;
  halfL: number;
}

function makeContactShadow(
  shadowTex: THREE.CanvasTexture,
  width: number,
  depth: number
): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(width, depth);
  const mat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.03;
  return mesh;
}

const _heroTexCache: Partial<Record<'jacket' | 'denim' | 'tee', THREE.CanvasTexture>> = {};
function getHeroFabricTexture(kind: 'jacket' | 'denim' | 'tee'): THREE.CanvasTexture {
  if (_heroTexCache[kind]) return _heroTexCache[kind]!;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  if (kind === 'jacket') {
    ctx.fillStyle = '#363c48';
    ctx.fillRect(0, 0, 128, 128);
    // Subtle quilted matte fabric grain & seam stripes
    for (let y = 0; y < 128; y += 16) {
      ctx.fillStyle = 'rgba(0,0,0,0.16)';
      ctx.fillRect(0, y, 128, 2);
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      ctx.fillRect(0, y + 2, 128, 1);
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.05)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 160; i++) {
      const x = (i * 47) % 128;
      const y = (i * 83) % 128;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.06)';
      ctx.fillRect(x, y, 3, 2);
    }
  } else if (kind === 'denim') {
    ctx.fillStyle = '#3b6296';
    ctx.fillRect(0, 0, 128, 128);
    for (let i = -128; i < 256; i += 4) {
      ctx.strokeStyle = i % 8 === 0 ? 'rgba(255,255,255,0.07)' : 'rgba(10,20,40,0.12)';
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + 128, 128);
      ctx.stroke();
    }
    // Subtle faded thigh highlight
    const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
    g.addColorStop(0, 'rgba(180,210,255,0.16)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  } else {
    ctx.fillStyle = '#d93f32';
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = 'rgba(255,245,230,0.14)';
    ctx.fillRect(0, 48, 128, 14);
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    ctx.fillRect(0, 62, 128, 4);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.userData.isSharedHeroTex = true;
  _heroTexCache[kind] = tex;
  return tex;
}

/**
 * Adds a sculpted wheel-arch flare around each car wheel so vehicles look curved, never boxy.
 */
function addWheelArch(
  parent: THREE.Object3D,
  x: number,
  y: number,
  z: number,
  radius: number,
  tube: number,
  mat: THREE.Material
): void {
  const arch = new THREE.Mesh(
    new THREE.TorusGeometry(radius, tube, 10, 18, Math.PI),
    mat
  );
  arch.rotation.y = Math.PI / 2;
  arch.position.set(x, y, z);
  parent.add(arch);
}

/**
 * Creates a front-hinged articulated car door pivot extending backward along -Z.
 * Rotating doorL.rotation.y = +theta swings outward to -X;
 * rotating doorR.rotation.y = -theta swings outward to +X.
 */
function createHingedDoor(
  hingeX: number,
  hingeY: number,
  hingeZ: number,
  doorLen: number,
  doorH: number,
  side: -1 | 1,
  paintMat: THREE.Material,
  glassMat: THREE.Material,
  trimMat: THREE.Material,
  includeGlass = true
): THREE.Group {
  const pivot = new THREE.Group();
  pivot.position.set(hingeX, hingeY, hingeZ);

  const panelShape = new THREE.Shape();
  panelShape.moveTo(0, -doorH * 0.5);
  panelShape.quadraticCurveTo(-doorLen * 0.5, -doorH * 0.53, -doorLen, -doorH * 0.48);
  panelShape.quadraticCurveTo(-doorLen - 0.02, 0, -doorLen + 0.02, doorH * 0.46);
  panelShape.quadraticCurveTo(-doorLen * 0.48, doorH * 0.52, 0, doorH * 0.48);
  panelShape.closePath();

  const panelGeo = new THREE.ExtrudeGeometry(panelShape, {
    depth: 0.045,
    bevelEnabled: true,
    bevelThickness: 0.018,
    bevelSize: 0.015,
    bevelSegments: 2,
  });
  // Rotate -PI/2 so shape (x, y, z) -> (-z, y, x): -doorLen extends backward along -Z
  panelGeo.rotateY(-Math.PI * 0.5);
  panelGeo.translate(side === -1 ? 0.02 : 0.025, 0, 0);

  const panel = new THREE.Mesh(panelGeo, paintMat);
  panel.userData.isDoorPaint = true;
  pivot.add(panel);

  if (includeGlass) {
    const winH = doorH * 0.58;
    const winShape = new THREE.Shape();
    winShape.moveTo(-0.08, doorH * 0.46);
    winShape.lineTo(-doorLen + 0.08, doorH * 0.46);
    winShape.lineTo(-doorLen + 0.14, doorH * 0.46 + winH);
    winShape.quadraticCurveTo(-doorLen * 0.48, doorH * 0.48 + winH, -0.26, doorH * 0.46 + winH - 0.02);
    winShape.closePath();
    const winGeo = new THREE.ExtrudeGeometry(winShape, { depth: 0.022, bevelEnabled: false });
    winGeo.rotateY(-Math.PI * 0.5);
    winGeo.translate(side * 0.004, 0, 0);
    const winMesh = new THREE.Mesh(winGeo, glassMat);
    pivot.add(winMesh);

    const frameTop = new THREE.Mesh(new THREE.CapsuleGeometry(0.016, doorLen * 0.68, 3, 6), trimMat);
    frameTop.rotation.x = Math.PI * 0.5;
    frameTop.position.set(side * 0.006, doorH * 0.46 + winH, -doorLen * 0.52);
    pivot.add(frameTop);
  }

  // Sleek outer door handle near rear latch edge
  const handle = new THREE.Mesh(new THREE.CapsuleGeometry(0.018, 0.13, 3, 6), trimMat);
  handle.rotation.x = Math.PI * 0.5;
  handle.position.set(side * 0.056, doorH * 0.24, -doorLen + 0.2);
  pivot.add(handle);

  return pivot;
}

/**
 * Minimal invisible hero rig anchor carrying contact shadow, weapon socket, and
 * joint placeholders until the real SkinnedMesh GLB (character-large.glb) attaches.
 * Zero boxy/capsule mannequin geometry is created.
 */
export function buildPlayerModel(shadowTex: THREE.CanvasTexture): PlayerRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const shadow = makeContactShadow(shadowTex, 1.35, 1.35);
  root.add(shadow);

  // Invisible joint hierarchy anchors (replaced immediately when character-large.glb loads)
  const hips = new THREE.Group();
  hips.position.set(0, 0.92, 0);
  body.add(hips);

  const leftLeg = new THREE.Group();
  leftLeg.position.set(0.145, -0.02, 0);
  const leftShin = new THREE.Group();
  leftShin.position.set(0, -0.4, 0);
  leftLeg.add(leftShin);

  const rightLeg = new THREE.Group();
  rightLeg.position.set(-0.145, -0.02, 0);
  const rightShin = new THREE.Group();
  rightShin.position.set(0, -0.4, 0);
  rightLeg.add(rightShin);
  hips.add(leftLeg, rightLeg);

  const spine = new THREE.Group();
  spine.position.set(0, 0.08, 0);
  hips.add(spine);

  const head = new THREE.Group();
  head.position.set(0, 0.6, 0);
  spine.add(head);

  // Detailed multi-part procedural 3D weapons mounted in right hand socket
  const buildWeaponModel3D = (
    id: Exclude<Weapon3DId, 'unarmed'>
  ): { group: THREE.Group; muzzleLocal: THREE.Vector3 } => {
    const g = new THREE.Group();
    const steelMat = new THREE.MeshStandardMaterial({
      color: 0x262c34,
      roughness: 0.28,
      metalness: 0.88,
      envMapIntensity: 1.25,
    });
    const chromeMat = new THREE.MeshStandardMaterial({
      color: 0xbfc7d1,
      roughness: 0.18,
      metalness: 0.94,
      envMapIntensity: 1.35,
    });
    const polymerMat = new THREE.MeshStandardMaterial({
      color: 0x161a20,
      roughness: 0.82,
      metalness: 0.08,
    });
    const woodMat = new THREE.MeshStandardMaterial({
      color: 0x7b4522,
      roughness: 0.72,
      metalness: 0.05,
    });
    const oliveMat = new THREE.MeshStandardMaterial({
      color: 0x4b573b,
      roughness: 0.68,
      metalness: 0.25,
    });
    const lensMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      roughness: 0.08,
      metalness: 0.9,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.28,
    });

    let muzzleLocal = new THREE.Vector3(0, 0.06, 0.34);

    if (id === 'pistol') {
      const grip = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.12, 0.066), polymerMat);
      grip.position.set(0, -0.05, 0);
      grip.rotation.x = 0.2;
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.036, 0.22), steelMat);
      frame.position.set(0, 0.015, 0.06);
      const slide = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.052, 0.25), steelMat);
      slide.position.set(0, 0.052, 0.075);
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.09, 10), chromeMat);
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(0, 0.052, 0.22);
      const sight = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.016, 0.018), chromeMat);
      sight.position.set(0, 0.084, 0.185);
      const guard = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.028, 0.065), polymerMat);
      guard.position.set(0, -0.01, 0.065);
      g.add(grip, frame, slide, barrel, sight, guard);
      muzzleLocal = new THREE.Vector3(0, 0.052, 0.27);
    } else if (id === 'smg') {
      const grip = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.125, 0.064), polymerMat);
      grip.position.set(0, -0.05, 0.0);
      const mag = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.18, 0.046), steelMat);
      mag.position.set(0, -0.145, 0.022);
      const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.074, 0.092, 0.34), steelMat);
      receiver.position.set(0, 0.042, 0.09);
      const shroud = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.14, 10), polymerMat);
      shroud.rotation.x = Math.PI / 2;
      shroud.position.set(0, 0.042, 0.31);
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.11, 10), chromeMat);
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(0, 0.042, 0.41);
      const foreGrip = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.09, 0.042), polymerMat);
      foreGrip.position.set(0, -0.025, 0.21);
      const wireStock = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.02, 0.17), chromeMat);
      wireStock.position.set(0, 0.052, -0.15);
      const butt = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.09, 0.02), polymerMat);
      butt.position.set(0, 0.02, -0.235);
      g.add(grip, mag, receiver, shroud, barrel, foreGrip, wireStock, butt);
      muzzleLocal = new THREE.Vector3(0, 0.042, 0.47);
    } else if (id === 'shotgun') {
      const stock = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.095, 0.3), woodMat);
      stock.position.set(0, -0.01, -0.16);
      stock.rotation.x = 0.14;
      const grip = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.11, 0.068), woodMat);
      grip.position.set(0, -0.04, 0.0);
      grip.rotation.x = 0.24;
      const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.088, 0.24), steelMat);
      receiver.position.set(0, 0.05, 0.12);
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.56, 12), steelMat);
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(0, 0.066, 0.5);
      const magTube = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.44, 10), chromeMat);
      magTube.rotation.x = Math.PI / 2;
      magTube.position.set(0, 0.022, 0.44);
      const pump = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.16, 10), woodMat);
      pump.rotation.x = Math.PI / 2;
      pump.position.set(0, 0.022, 0.38);
      const bead = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 6), chromeMat);
      bead.position.set(0, 0.095, 0.76);
      g.add(stock, grip, receiver, barrel, magTube, pump, bead);
      muzzleLocal = new THREE.Vector3(0, 0.066, 0.79);
    } else if (id === 'ak47') {
      const stock = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.1, 0.26), woodMat);
      stock.position.set(0, 0.018, -0.18);
      stock.rotation.x = 0.12;
      const grip = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.12, 0.064), woodMat);
      grip.position.set(0, -0.045, 0.0);
      grip.rotation.x = 0.2;
      const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.088, 0.3), steelMat);
      receiver.position.set(0, 0.046, 0.11);
      const dustCover = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.28, 10, 1, false, 0, Math.PI), chromeMat);
      dustCover.rotation.x = Math.PI / 2;
      dustCover.rotation.z = -Math.PI / 2;
      dustCover.position.set(0, 0.085, 0.11);
      const handguard = new THREE.Mesh(new THREE.BoxGeometry(0.066, 0.072, 0.21), woodMat);
      handguard.position.set(0, 0.048, 0.36);
      const bananaMag = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.22, 0.065), steelMat);
      bananaMag.position.set(0, -0.09, 0.21);
      bananaMag.rotation.x = -0.3;
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.38, 10), steelMat);
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(0, 0.055, 0.59);
      const gasTube = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.22, 8), steelMat);
      gasTube.rotation.x = Math.PI / 2;
      gasTube.position.set(0, 0.088, 0.44);
      const frontSight = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.065, 0.024), steelMat);
      frontSight.position.set(0, 0.085, 0.72);
      g.add(stock, grip, receiver, dustCover, handguard, bananaMag, barrel, gasTube, frontSight);
      muzzleLocal = new THREE.Vector3(0, 0.055, 0.79);
    } else if (id === 'sniper') {
      const stock = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.105, 0.32), polymerMat);
      stock.position.set(0, 0.02, -0.2);
      const grip = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.115, 0.06), polymerMat);
      grip.position.set(0, -0.045, 0.0);
      grip.rotation.x = 0.22;
      const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.086, 0.46), oliveMat);
      chassis.position.set(0, 0.046, 0.2);
      const mag = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.11, 0.075), steelMat);
      mag.position.set(0, -0.045, 0.2);
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.022, 0.68, 12), steelMat);
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(0, 0.068, 0.73);
      const brake = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.09), chromeMat);
      brake.position.set(0, 0.068, 1.07);
      const scopeTube = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.022, 0.3, 12), polymerMat);
      scopeTube.rotation.x = Math.PI / 2;
      scopeTube.position.set(0, 0.132, 0.17);
      const scopeLens = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.014, 12), lensMat);
      scopeLens.rotation.x = Math.PI / 2;
      scopeLens.position.set(0, 0.132, 0.322);
      for (const sx of [-0.045, 0.045]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.18, 6), chromeMat);
        leg.rotation.x = Math.PI / 2 + 0.1;
        leg.position.set(sx, 0.005, 0.48);
        g.add(leg);
      }
      g.add(stock, grip, chassis, mag, barrel, brake, scopeTube, scopeLens);
      muzzleLocal = new THREE.Vector3(0, 0.068, 1.12);
    } else {
      // RPG-7 Rocket Launcher
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.96, 14), oliveMat);
      tube.rotation.x = Math.PI / 2;
      tube.position.set(0, 0.08, 0.14);
      const heatShield = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.38, 14), woodMat);
      heatShield.rotation.x = Math.PI / 2;
      heatShield.position.set(0, 0.08, 0.12);
      const venturi = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.088, 0.24, 14), steelMat);
      venturi.rotation.x = Math.PI / 2;
      venturi.position.set(0, 0.08, -0.44);
      const grip = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.13, 0.062), polymerMat);
      grip.position.set(0, -0.02, 0.06);
      const foreGrip = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.11, 0.052), polymerMat);
      foreGrip.position.set(0, -0.01, 0.32);
      const sight = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.09, 0.06), steelMat);
      sight.position.set(-0.055, 0.135, 0.24);
      const warheadShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.036, 0.18, 10), steelMat);
      warheadShaft.rotation.x = Math.PI / 2;
      warheadShaft.position.set(0, 0.08, 0.7);
      const warheadCone = new THREE.Mesh(new THREE.ConeGeometry(0.072, 0.24, 12), oliveMat);
      warheadCone.rotation.x = Math.PI / 2;
      warheadCone.position.set(0, 0.08, 0.87);
      const warheadTip = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), chromeMat);
      warheadTip.position.set(0, 0.08, 1.0);
      g.add(tube, heatShield, venturi, grip, foreGrip, sight, warheadShaft, warheadCone, warheadTip);
      muzzleLocal = new THREE.Vector3(0, 0.08, 1.02);
    }
    return { group: g, muzzleLocal };
  };

  // Invisible arm/forearm anchor groups (zero mannequin geometry)
  const leftArm = new THREE.Group();
  leftArm.position.set(0.34, 0.46, 0);
  const leftForearm = new THREE.Group();
  leftForearm.position.set(0, -0.26, 0);
  leftArm.add(leftForearm);

  const rightArm = new THREE.Group();
  rightArm.position.set(-0.34, 0.46, 0);
  const rightForearm = new THREE.Group();
  rightForearm.position.set(0, -0.26, 0);
  rightArm.add(rightForearm);

  // Socket sits at the right hand pivot and aims forward along +Z when rightArm lifts
  const weaponSocket = new THREE.Group();
  weaponSocket.position.set(0, -0.26, 0.04);
  weaponSocket.rotation.x = Math.PI * 0.5;
  rightForearm.add(weaponSocket);

  const weaponIds: Exclude<Weapon3DId, 'unarmed'>[] = ['pistol', 'smg', 'shotgun', 'ak47', 'sniper', 'rpg'];
  const weaponModels: Partial<Record<Weapon3DId, THREE.Group>> = {};
  const weaponMuzzles: Partial<Record<Weapon3DId, THREE.Vector3>> = {};
  for (const wid of weaponIds) {
    const built = buildWeaponModel3D(wid);
    built.group.visible = wid === 'pistol';
    weaponSocket.add(built.group);
    weaponModels[wid] = built.group;
    weaponMuzzles[wid] = built.muzzleLocal;
  }

  spine.add(leftArm, rightArm);

  return {
    root,
    body,
    hips,
    spine,
    head,
    leftLeg,
    rightLeg,
    leftShin,
    rightShin,
    leftArm,
    rightArm,
    leftForearm,
    rightForearm,
    hipsRestY: 0.86,
    isGlbRig: false,
    weaponSocket,
    weaponModels,
    weaponMuzzles,
    muzzleOffset: new THREE.Vector3(0.34, 1.25, 0.85),
    shadow,
  };
}

function makeWheel(radius: number, width: number): THREE.Group {
  const wheel = new THREE.Group();
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x16191e, roughness: 0.92, metalness: 0.04 });
  const rimMat = new THREE.MeshStandardMaterial({
    color: 0xd1d5db,
    roughness: 0.22,
    metalness: 0.88,
    envMapIntensity: 1.2,
  });
  const hubMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.4, metalness: 0.7 });

  const tire = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, width, 16), tireMat);
  tire.rotation.z = Math.PI / 2;
  wheel.add(tire);

  const rim = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.62, radius * 0.62, width + 0.02, 12), rimMat);
  rim.rotation.z = Math.PI / 2;
  wheel.add(rim);

  // 5-spoke star pattern so rotation reads clearly when driving
  for (let i = 0; i < 3; i++) {
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(width + 0.04, radius * 1.12, radius * 0.14), rimMat);
    spoke.rotation.x = (i * Math.PI) / 3;
    wheel.add(spoke);
  }
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.2, radius * 0.2, width + 0.06, 8), hubMat);
  hub.rotation.z = Math.PI / 2;
  wheel.add(hub);

  return wheel;
}

/**
 * Sleek sculpted Sports Car facing +Z with sloped windshield, aero splitter, mirrors, and metallic paint.
 */
export function buildSportsCarModel(
  shadowTex: THREE.CanvasTexture,
  colorHex = 0xe11d48
): VehicleRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  root.add(makeContactShadow(shadowTex, 2.9, 5.3));

  const paintMat = new THREE.MeshPhysicalMaterial({
    color: colorHex,
    roughness: 0.24,
    metalness: 0.72,
    clearcoat: 0.68,
    clearcoatRoughness: 0.14,
    envMapIntensity: 1.32,
  });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x14171d, roughness: 0.62, metalness: 0.3 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0d1c2b,
    roughness: 0.06,
    metalness: 0.92,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    envMapIntensity: 1.45,
  });
  const headMat = new THREE.MeshStandardMaterial({
    color: 0xfffbeb,
    emissive: 0xffe49e,
    emissiveIntensity: 1.15,
    roughness: 0.15,
  });
  const tailMat = new THREE.MeshStandardMaterial({
    color: 0xff2b3c,
    emissive: 0xe11d48,
    emissiveIntensity: 1.1,
    roughness: 0.18,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.16,
    metalness: 0.95,
    envMapIntensity: 1.3,
  });

  // Smooth curved sports-car side profile (aero hood, fastback roofline, sculpted rear deck)
  const profile = new THREE.Shape();
  profile.moveTo(-2.22, 0.3);
  profile.quadraticCurveTo(0, 0.24, 2.12, 0.29);
  profile.quadraticCurveTo(2.3, 0.42, 2.24, 0.58);
  profile.quadraticCurveTo(1.78, 0.78, 0.92, 0.88);
  profile.quadraticCurveTo(0.58, 1.18, 0.22, 1.29);
  profile.quadraticCurveTo(-0.35, 1.35, -0.92, 1.27);
  profile.quadraticCurveTo(-1.42, 1.02, -1.78, 0.91);
  profile.quadraticCurveTo(-2.14, 0.88, -2.24, 0.66);
  profile.quadraticCurveTo(-2.29, 0.46, -2.22, 0.3);
  profile.closePath();

  const bodyGeo = new THREE.ExtrudeGeometry(profile, {
    depth: 1.84,
    bevelEnabled: true,
    bevelThickness: 0.085,
    bevelSize: 0.065,
    bevelSegments: 3,
    curveSegments: 16,
  });
  bodyGeo.rotateY(-Math.PI / 2);
  bodyGeo.translate(0.92, 0, 0);
  const sculptedBody = new THREE.Mesh(bodyGeo, paintMat);
  body.add(sculptedBody);

  // Lower aero skirt, sculpted front splitter & rounded grille bezel
  const skirt = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 3.85, 4, 8), darkMat);
  skirt.rotation.x = Math.PI / 2;
  skirt.scale.set(1.0, 1.0, 0.72);
  skirt.position.set(-0.96, 0.28, -0.02);
  const skirtR = skirt.clone();
  skirtR.position.x = 0.96;
  body.add(skirt, skirtR);

  const splitter = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 1.86, 4, 8), darkMat);
  splitter.rotation.z = Math.PI / 2;
  splitter.scale.set(0.45, 1.0, 1.8);
  splitter.position.set(0, 0.25, 2.24);
  body.add(splitter);

  const grille = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 1.02, 4, 8), darkMat);
  grille.rotation.z = Math.PI / 2;
  grille.scale.set(0.9, 1.0, 0.45);
  grille.position.set(0, 0.44, 2.27);
  body.add(grille);

  // Glossy sloped front windshield & fastback rear glass + flush side windows
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.56, 0.06), glassMat);
  windshield.position.set(0, 1.07, 0.57);
  windshield.rotation.x = -0.96;
  body.add(windshield);

  const rearGlass = new THREE.Mesh(new THREE.BoxGeometry(1.54, 0.58, 0.06), glassMat);
  rearGlass.position.set(0, 1.08, -1.24);
  rearGlass.rotation.x = 1.08;
  body.add(rearGlass);

  const sideWinGeo = new THREE.Shape();
  sideWinGeo.moveTo(-0.92, 0.92);
  sideWinGeo.lineTo(0.68, 0.92);
  sideWinGeo.lineTo(0.28, 1.24);
  sideWinGeo.lineTo(-0.78, 1.24);
  sideWinGeo.closePath();
  const sideGlassExtrude = new THREE.ExtrudeGeometry(sideWinGeo, { depth: 1.9, bevelEnabled: false });
  sideGlassExtrude.rotateY(-Math.PI / 2);
  sideGlassExtrude.translate(0.95, 0, 0);
  const sideGlass = new THREE.Mesh(sideGlassExtrude, glassMat);
  body.add(sideGlass);

  // Sculpted teardrop side mirrors on stalks
  for (const sx of [-1, 1]) {
    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.14, 6), darkMat);
    stalk.rotation.z = sx * -1.15;
    stalk.position.set(sx * 0.99, 0.93, 0.52);
    const mirror = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.1, 4, 8), paintMat);
    mirror.rotation.z = Math.PI / 2;
    mirror.scale.set(0.95, 1.0, 1.1);
    mirror.position.set(sx * 1.09, 0.96, 0.52);
    body.add(stalk, mirror);
  }

  // Swept aero rear spoiler wing
  const wing = new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 1.88, 4, 8), darkMat);
  wing.rotation.z = Math.PI / 2;
  wing.scale.set(0.6, 1.0, 2.2);
  wing.position.set(0, 1.24, -1.96);
  body.add(wing);
  const strutL = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.045, 0.38, 8), darkMat);
  strutL.rotation.x = 0.28;
  strutL.position.set(-0.62, 1.04, -1.94);
  const strutR = strutL.clone();
  strutR.position.x = 0.62;
  body.add(strutL, strutR);

  // Recessed angular headlights with chrome bezels & glowing LED taillight bar
  for (const sx of [-0.68, 0.68]) {
    const hlHousing = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.36, 4, 8), darkMat);
    hlHousing.rotation.z = Math.PI / 2;
    hlHousing.position.set(sx, 0.6, 2.22);
    const hl = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.3, 4, 8), headMat);
    hl.rotation.z = Math.PI / 2;
    hl.position.set(sx, 0.6, 2.25);
    body.add(hlHousing, hl);
  }

  const tlHousing = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 1.66, 4, 8), darkMat);
  tlHousing.rotation.z = Math.PI / 2;
  tlHousing.position.set(0, 0.72, -2.23);
  const tl = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 1.6, 4, 8), tailMat);
  tl.rotation.z = Math.PI / 2;
  tl.position.set(0, 0.72, -2.26);
  body.add(tlHousing, tl);

  // Twin chrome exhausts
  const exL = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.24, 10), chromeMat);
  exL.rotation.x = Math.PI / 2;
  exL.position.set(-0.46, 0.32, -2.25);
  const exR = exL.clone();
  exR.position.x = 0.46;
  body.add(exL, exR);

  // Rotating alloy wheels + sculpted flared wheel-arches
  const wheels: THREE.Object3D[] = [];
  const wheelPositions: [number, number, number][] = [
    [-0.99, 0.38, 1.32],
    [0.99, 0.38, 1.32],
    [-0.99, 0.38, -1.32],
    [0.99, 0.38, -1.32],
  ];
  for (const [wx, wy, wz] of wheelPositions) {
    addWheelArch(body, wx * 0.96, wy + 0.02, wz, 0.44, 0.065, paintMat);
    const w = makeWheel(0.38, 0.28);
    w.position.set(wx, wy, wz);
    root.add(w);
    wheels.push(w);
  }

  // Hinged articulated driver (L) & passenger (R) doors
  const doorL = createHingedDoor(-0.985, 0.64, 0.54, 1.06, 0.48, -1, paintMat, glassMat, darkMat, true);
  const doorR = createHingedDoor(0.985, 0.64, 0.54, 1.06, 0.48, 1, paintMat, glassMat, darkMat, true);
  body.add(doorL, doorR);

  return {
    root,
    body,
    wheels,
    doorL,
    doorR,
    muzzleOffset: new THREE.Vector3(0, 1.15, 2.4),
    halfW: 1.08,
    halfL: 2.25,
  };
}

/**
 * Detailed tubular-frame Desi Street/Sport Bike facing +Z with sculpted teardrop
 * tank, disc brakes, USD front forks, curved mudguards, and capsule-jointed rider.
 */
export function buildBikeModel(
  shadowTex: THREE.CanvasTexture,
  colorHex = 0x1e293b
): VehicleRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  root.add(makeContactShadow(shadowTex, 1.25, 2.7));

  const frameMat = new THREE.MeshStandardMaterial({ color: 0x1f242b, roughness: 0.36, metalness: 0.82, envMapIntensity: 1.2 });
  const tankMat = new THREE.MeshPhysicalMaterial({
    color: colorHex,
    roughness: 0.2,
    metalness: 0.78,
    clearcoat: 0.85,
    clearcoatRoughness: 0.12,
    envMapIntensity: 1.35,
  });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.16, metalness: 0.96, envMapIntensity: 1.35 });
  const seatMat = new THREE.MeshStandardMaterial({ color: 0x261d18, roughness: 0.92, metalness: 0.0 });
  const rubberMat = new THREE.MeshStandardMaterial({ color: 0x14161a, roughness: 0.9, metalness: 0.0 });
  const caliperMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.35, metalness: 0.72 });
  const headMat = new THREE.MeshStandardMaterial({
    color: 0xfff8dc,
    emissive: 0xffe49e,
    emissiveIntensity: 1.15,
    roughness: 0.15,
  });
  const tailMat = new THREE.MeshStandardMaterial({
    color: 0xff2b3c,
    emissive: 0xd91424,
    emissiveIntensity: 1.05,
    roughness: 0.18,
  });

  // Helper to place tubular frame bars between two 3D points
  const addTube = (p1: THREE.Vector3, p2: THREE.Vector3, r: number, mat: THREE.Material) => {
    const dir = new THREE.Vector3().subVectors(p2, p1);
    const len = dir.length();
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 8), mat);
    tube.position.addVectors(p1, p2).multiplyScalar(0.5);
    tube.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    body.add(tube);
  };

  // Sculpted steel trellis/tubular motorcycle frame
  addTube(new THREE.Vector3(0, 0.94, 0.58), new THREE.Vector3(0, 0.78, -0.18), 0.036, frameMat); // backbone
  for (const sx of [-0.14, 0.14]) {
    addTube(new THREE.Vector3(sx * 0.45, 0.88, 0.54), new THREE.Vector3(sx, 0.42, 0.2), 0.028, frameMat); // downtubes
    addTube(new THREE.Vector3(sx, 0.42, 0.2), new THREE.Vector3(sx, 0.42, -0.3), 0.028, frameMat); // lower cradle
    addTube(new THREE.Vector3(sx, 0.42, -0.3), new THREE.Vector3(sx * 0.85, 0.74, -0.18), 0.026, frameMat); // mid strut
    addTube(new THREE.Vector3(sx * 0.9, 0.44, -0.26), new THREE.Vector3(sx * 0.95, 0.36, -0.78), 0.032, chromeMat); // rear swingarm
    addTube(new THREE.Vector3(sx * 0.9, 0.76, -0.45), new THREE.Vector3(sx * 0.95, 0.38, -0.72), 0.024, chromeMat); // rear shock spring
    addTube(new THREE.Vector3(sx * 0.85, 0.72, -0.2), new THREE.Vector3(sx * 0.75, 0.8, -0.78), 0.024, frameMat); // subframe
  }

  // Rounded finned engine cylinder & crankcase + swept chrome exhaust pipe
  const crankcase = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.34, 12), frameMat);
  crankcase.rotation.z = Math.PI / 2;
  crankcase.position.set(0, 0.48, -0.02);
  const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.12, 0.28, 12), chromeMat);
  cyl.rotation.x = 0.22;
  cyl.position.set(0, 0.64, 0.1);
  body.add(crankcase, cyl);

  const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.068, 0.92, 10), chromeMat);
  exhaust.rotation.x = Math.PI / 2 - 0.12;
  exhaust.position.set(0.22, 0.38, -0.42);
  const header = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.036, 0.44, 8), chromeMat);
  header.rotation.set(0.58, 0, -0.35);
  header.position.set(0.14, 0.48, 0.16);
  body.add(exhaust, header);

  // Sculpted beveled ExtrudeGeometry teardrop fuel tank
  const tankShape = new THREE.Shape();
  tankShape.moveTo(-0.32, 0.76);
  tankShape.quadraticCurveTo(-0.18, 0.92, 0.16, 1.04);
  tankShape.quadraticCurveTo(0.4, 1.06, 0.44, 0.86);
  tankShape.lineTo(0.26, 0.74);
  tankShape.lineTo(-0.3, 0.72);
  tankShape.closePath();
  const tankGeo = new THREE.ExtrudeGeometry(tankShape, {
    depth: 0.28,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.04,
    bevelSegments: 3,
  });
  tankGeo.rotateY(-Math.PI / 2);
  tankGeo.translate(0.14, 0, 0);
  const tank = new THREE.Mesh(tankGeo, tankMat);
  body.add(tank);

  // Contoured matte leather seat + sleek sporty tail cowl
  const seat = new THREE.Mesh(new THREE.CapsuleGeometry(0.115, 0.48, 5, 10), seatMat);
  seat.rotation.x = Math.PI / 2 + 0.08;
  seat.scale.set(1.25, 1.0, 0.62);
  seat.position.set(0, 0.77, -0.36);
  body.add(seat);

  const tailCowl = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.28, 4, 8), tankMat);
  tailCowl.rotation.x = Math.PI / 2 - 0.18;
  tailCowl.scale.set(1.3, 1.0, 0.55);
  tailCowl.position.set(0, 0.83, -0.74);
  body.add(tailCowl);

  // Curved front & rear wheel mudguards
  const fFender = new THREE.Mesh(
    new THREE.CylinderGeometry(0.41, 0.41, 0.19, 12, 1, true, 0, Math.PI * 0.72),
    tankMat
  );
  fFender.rotation.set(0, Math.PI / 2, Math.PI / 2 - 0.1);
  fFender.position.set(0, 0.36, 0.82);
  const rFender = new THREE.Mesh(
    new THREE.CylinderGeometry(0.42, 0.42, 0.21, 12, 1, true, 0, Math.PI * 0.6),
    frameMat
  );
  rFender.rotation.set(0, Math.PI / 2, Math.PI / 2 + 0.2);
  rFender.position.set(0, 0.36, -0.78);
  body.add(fFender, rFender);

  // Twin chrome USD front fork tubes + triple clamp + swept handlebar & round mirrors
  for (const sx of [-0.115, 0.115]) {
    addTube(new THREE.Vector3(sx, 1.04, 0.56), new THREE.Vector3(sx, 0.36, 0.82), 0.028, chromeMat);
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.18, 8), rubberMat);
    grip.rotation.z = Math.PI / 2;
    grip.position.set(sx * 3.1, 1.13, 0.52);
    const mStalk = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.16, 6), frameMat);
    mStalk.rotation.z = sx > 0 ? -0.35 : 0.35;
    mStalk.position.set(sx * 2.8, 1.24, 0.54);
    const mHead = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.025, 10), chromeMat);
    mHead.rotation.x = Math.PI / 2;
    mHead.position.set(sx * 3.1, 1.32, 0.53);
    body.add(grip, mStalk, mHead);
  }
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.62, 8), chromeMat);
  bar.rotation.z = Math.PI / 2;
  bar.position.set(0, 1.13, 0.54);
  const speedo = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.06, 10), frameMat);
  speedo.rotation.x = 0.85;
  speedo.position.set(0, 1.1, 0.65);
  body.add(bar, speedo);

  // Chrome round headlight housing & crisp glowing LED tail strip
  const hlRim = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.105, 0.14, 14), chromeMat);
  hlRim.rotation.x = Math.PI / 2;
  hlRim.position.set(0, 0.96, 0.78);
  const headlight = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.15, 14), headMat);
  headlight.rotation.x = Math.PI / 2;
  headlight.position.set(0, 0.96, 0.79);
  const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.032, 0.12, 4, 8), tailMat);
  tail.rotation.z = Math.PI / 2;
  tail.position.set(0, 0.83, -0.92);
  body.add(hlRim, headlight, tail);

  // Wheels with metallic brake disc rotors & red brake calipers
  const makeBikeWheel = (z: number, width: number): THREE.Group => {
    const w = makeWheel(0.36, width);
    const rotor = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.018, 16), chromeMat);
    rotor.rotation.z = Math.PI / 2;
    rotor.position.x = width * 0.55;
    w.add(rotor);
    w.position.set(0, 0.36, z);
    const caliper = new THREE.Mesh(new THREE.CapsuleGeometry(0.035, 0.06, 4, 6), caliperMat);
    caliper.position.set(width * 0.62, 0.48, z - 0.18);
    body.add(caliper);
    return w;
  };
  const frontWheel = makeBikeWheel(0.82, 0.15);
  const rearWheel = makeBikeWheel(-0.78, 0.18);
  body.add(frontWheel, rearWheel);

  // Articulated capsule-jointed Rider (ZERO boxes!) — visible when player rides
  const rider = new THREE.Group();
  rider.visible = false;
  const jacketMat = new THREE.MeshStandardMaterial({ map: getHeroFabricTexture('jacket'), color: 0x353b46, roughness: 0.9, metalness: 0.0 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xc6885b, roughness: 0.86, metalness: 0.0 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x181512, roughness: 0.92, metalness: 0.0 });
  const jeansMat = new THREE.MeshStandardMaterial({ map: getHeroFabricTexture('denim'), color: 0x3a6194, roughness: 0.94, metalness: 0.0 });
  const glassMat = new THREE.MeshPhysicalMaterial({ color: 0x101820, roughness: 0.06, metalness: 0.95, clearcoat: 1.0 });

  const rTorso = new THREE.Mesh(new THREE.CapsuleGeometry(0.19, 0.28, 6, 12), jacketMat);
  rTorso.scale.set(1.16, 1.0, 0.72);
  rTorso.position.set(0, 1.18, -0.18);
  rTorso.rotation.x = 0.36;
  const rHead = new THREE.Mesh(new THREE.SphereGeometry(0.165, 12, 10), skinMat);
  rHead.scale.set(0.95, 1.08, 1.0);
  rHead.position.set(0, 1.58, -0.01);
  const rHair = new THREE.Mesh(
    new THREE.SphereGeometry(0.175, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.58),
    hairMat
  );
  rHair.position.set(0, 1.61, -0.02);
  const rShades = new THREE.Mesh(new THREE.CapsuleGeometry(0.035, 0.17, 4, 8), glassMat);
  rShades.rotation.z = Math.PI / 2;
  rShades.position.set(0, 1.59, 0.145);
  rider.add(rTorso, rHead, rHair, rShades);

  for (const sx of [-1, 1]) {
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.095, 0.24, 5, 10), jeansMat);
    thigh.position.set(sx * 0.22, 0.86, -0.06);
    thigh.rotation.x = -0.92;
    const calf = new THREE.Mesh(new THREE.CapsuleGeometry(0.082, 0.22, 5, 10), jeansMat);
    calf.position.set(sx * 0.24, 0.66, -0.14);
    calf.rotation.x = 0.65;
    const boot = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.12, 4, 8), rubberMat);
    boot.rotation.x = Math.PI / 2;
    boot.position.set(sx * 0.25, 0.52, -0.12);

    const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.088, 8, 8), jacketMat);
    shoulder.position.set(sx * 0.26, 1.38, -0.04);
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.42, 5, 10), jacketMat);
    arm.position.set(sx * 0.3, 1.26, 0.24);
    arm.rotation.set(1.12, sx * -0.12, 0);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.056, 8, 8), skinMat);
    hand.position.set(sx * 0.35, 1.13, 0.5);
    rider.add(thigh, calf, boot, shoulder, arm, hand);
  }
  body.add(rider);

  return {
    root,
    body,
    wheels: [frontWheel, rearWheel],
    rider,
    muzzleOffset: new THREE.Vector3(0.28, 1.25, 1.25),
    halfW: 0.65,
    halfL: 1.25,
  };
}

/**
 * Low-poly Indian traffic vehicles: Auto-Rickshaw, Sedan, Hatchback, or Police Car.
 */
export function buildTrafficCarModel(
  shadowTex: THREE.CanvasTexture,
  variant: 'auto' | 'sedan' | 'hatch' | 'police',
  colorHex = 0x3b82f6
): VehicleRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const headMat = new THREE.MeshStandardMaterial({
    color: 0xfff7d6,
    emissive: 0xffe49e,
    emissiveIntensity: 0.6,
  });
  const tailMat = new THREE.MeshStandardMaterial({
    color: 0xff2b3c,
    emissive: 0xd91424,
    emissiveIntensity: 0.6,
  });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x1d354d, roughness: 0.18, metalness: 0.8 });

  if (variant === 'auto') {
    root.add(makeContactShadow(shadowTex, 1.9, 3.0));
    const greenMat = new THREE.MeshPhysicalMaterial({
      color: 0x157a3c,
      roughness: 0.32,
      metalness: 0.38,
      clearcoat: 0.55,
      clearcoatRoughness: 0.2,
      envMapIntensity: 1.15,
    });
    const yellowMat = new THREE.MeshStandardMaterial({ color: 0xf4c425, roughness: 0.55, metalness: 0.08 });
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xdbe2ea, roughness: 0.18, metalness: 0.92 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x181c22, roughness: 0.72, metalness: 0.25 });

    // Smooth curved lower green hull profile
    const autoShape = new THREE.Shape();
    autoShape.moveTo(-1.18, 0.29);
    autoShape.quadraticCurveTo(-0.15, 0.25, 0.86, 0.29);
    autoShape.quadraticCurveTo(1.26, 0.36, 1.24, 0.6);
    autoShape.quadraticCurveTo(1.18, 0.88, 0.94, 0.95);
    autoShape.lineTo(0.76, 0.96);
    autoShape.quadraticCurveTo(0.7, 0.66, 0.58, 0.62);
    autoShape.lineTo(-0.34, 0.62);
    autoShape.quadraticCurveTo(-0.48, 0.68, -0.58, 0.96);
    autoShape.quadraticCurveTo(-1.02, 0.99, -1.19, 0.9);
    autoShape.quadraticCurveTo(-1.26, 0.56, -1.18, 0.29);
    autoShape.closePath();

    const hullGeo = new THREE.ExtrudeGeometry(autoShape, {
      depth: 1.28,
      bevelEnabled: true,
      bevelThickness: 0.065,
      bevelSize: 0.045,
      bevelSegments: 3,
      curveSegments: 14,
    });
    hullGeo.rotateY(-Math.PI / 2);
    hullGeo.translate(0.64, 0, 0);
    const hull = new THREE.Mesh(hullGeo, greenMat);
    body.add(hull);

    // Curved yellow fabric canopy roof (arch cylinder) + rear hood
    const canopyGeo = new THREE.CylinderGeometry(0.68, 0.72, 2.08, 12, 1, false, 0, Math.PI);
    canopyGeo.rotateZ(Math.PI / 2);
    canopyGeo.rotateY(Math.PI / 2);
    canopyGeo.scale(1.04, 0.58, 1.0);
    const canopy = new THREE.Mesh(canopyGeo, yellowMat);
    canopy.position.set(0, 1.56, -0.18);
    body.add(canopy);

    const backPanel = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.66, 0.16), yellowMat);
    backPanel.position.set(0, 1.24, -1.14);
    body.add(backPanel);

    // Tubular canopy corner pillars & passenger safety bars
    for (const sx of [-0.63, 0.63]) {
      const fPillar = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.78, 8), darkMat);
      fPillar.position.set(sx, 1.25, 0.72);
      fPillar.rotation.x = -0.18;
      const rPillar = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.74, 8), darkMat);
      rPillar.position.set(sx, 1.24, -1.12);
      const sideBar = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.05, 8), chromeMat);
      sideBar.rotation.x = Math.PI / 2;
      sideBar.position.set(sx * 1.02, 0.96, -0.05);
      body.add(fPillar, rPillar, sideBar);
    }

    // Sloped glossy windshield with chrome frame bezel + front rounded nose cowl
    const wsFrame = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.64, 0.07), darkMat);
    wsFrame.position.set(0, 1.26, 0.76);
    wsFrame.rotation.x = -0.2;
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.54, 0.085), glassMat);
    windshield.position.set(0, 1.26, 0.76);
    windshield.rotation.x = -0.2;
    body.add(wsFrame, windshield);

    const mudguard = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.32, 0.24, 12, 1, false, 0, Math.PI),
      yellowMat
    );
    mudguard.rotation.z = Math.PI / 2;
    mudguard.position.set(0, 0.38, 1.04);
    body.add(mudguard);

    const hlBezel = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.145, 0.12, 12), chromeMat);
    hlBezel.rotation.x = Math.PI / 2;
    hlBezel.position.set(0, 0.64, 1.24);
    const hl = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.135, 12), headMat);
    hl.rotation.x = Math.PI / 2;
    hl.position.set(0, 0.64, 1.245);
    body.add(hlBezel, hl);

    const handlebar = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.62, 8), chromeMat);
    handlebar.rotation.z = Math.PI / 2;
    handlebar.position.set(0, 0.98, 0.76);
    body.add(handlebar);

    for (const sx of [-0.46, 0.46]) {
      const tl = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.08, 10), tailMat);
      tl.rotation.x = Math.PI / 2;
      tl.position.set(sx, 0.68, -1.24);
      body.add(tl);
    }

    const fW = makeWheel(0.28, 0.16);
    fW.position.set(0, 0.28, 1.04);
    const rWL = makeWheel(0.28, 0.18);
    rWL.position.set(-0.68, 0.28, -0.82);
    const rWR = makeWheel(0.28, 0.18);
    rWR.position.set(0.68, 0.28, -0.82);
    root.add(fW, rWL, rWR);

    return {
      root,
      body,
      wheels: [fW, rWL, rWR],
      muzzleOffset: new THREE.Vector3(0, 1.1, 1.45),
      halfW: 0.78,
      halfL: 1.32,
    };
  }

  const isPolice = variant === 'police';
  const length = variant === 'hatch' ? 3.6 : 4.35;
  const halfLen = length * 0.5;
  const paintColor = isPolice ? 0xf8fafc : colorHex;
  const paintMat = new THREE.MeshPhysicalMaterial({
    color: paintColor,
    roughness: 0.24,
    metalness: 0.72,
    clearcoat: 0.62,
    clearcoatRoughness: 0.16,
    envMapIntensity: 1.32,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: isPolice ? 0x1e3a8a : paintColor,
    roughness: 0.3,
    metalness: 0.55,
    envMapIntensity: 1.15,
  });
  const darkTrimMat = new THREE.MeshStandardMaterial({ color: 0x181c24, roughness: 0.65, metalness: 0.25 });
  const shinyGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0d1c2b,
    roughness: 0.06,
    metalness: 0.92,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    envMapIntensity: 1.45,
  });

  root.add(makeContactShadow(shadowTex, 2.6, length + 0.9));

  // Smooth curved sedan / SUV / hatch extruded profile (zero boxy edges)
  const prof = new THREE.Shape();
  if (isPolice) {
    prof.moveTo(-halfLen, 0.36);
    prof.quadraticCurveTo(0, 0.31, halfLen - 0.1, 0.36);
    prof.quadraticCurveTo(halfLen + 0.06, 0.48, halfLen - 0.02, 0.68);
    prof.quadraticCurveTo(halfLen - 0.14, 0.94, halfLen - 0.35, 0.98);
    prof.lineTo(0.9, 1.01);
    prof.quadraticCurveTo(0.65, 1.44, 0.36, 1.62);
    prof.quadraticCurveTo(-0.58, 1.67, -1.5, 1.6);
    prof.quadraticCurveTo(-halfLen + 0.28, 1.38, -halfLen + 0.1, 1.06);
    prof.quadraticCurveTo(-halfLen - 0.05, 0.78, -halfLen, 0.36);
    prof.closePath();
  } else if (variant === 'hatch') {
    prof.moveTo(-halfLen, 0.34);
    prof.quadraticCurveTo(0, 0.3, halfLen - 0.1, 0.35);
    prof.quadraticCurveTo(halfLen + 0.05, 0.46, halfLen - 0.03, 0.66);
    prof.quadraticCurveTo(halfLen - 0.2, 0.85, 0.8, 0.92);
    prof.quadraticCurveTo(0.48, 1.34, 0.2, 1.48);
    prof.quadraticCurveTo(-0.52, 1.54, -1.16, 1.46);
    prof.quadraticCurveTo(-halfLen + 0.25, 1.26, -halfLen + 0.06, 0.96);
    prof.quadraticCurveTo(-halfLen - 0.05, 0.68, -halfLen, 0.34);
    prof.closePath();
  } else {
    prof.moveTo(-halfLen, 0.34);
    prof.quadraticCurveTo(0, 0.29, halfLen - 0.12, 0.34);
    prof.quadraticCurveTo(halfLen + 0.06, 0.46, halfLen - 0.04, 0.65);
    prof.quadraticCurveTo(halfLen - 0.25, 0.85, 0.92, 0.92);
    prof.quadraticCurveTo(0.56, 1.32, 0.26, 1.48);
    prof.quadraticCurveTo(-0.3, 1.54, -0.84, 1.47);
    prof.quadraticCurveTo(-1.18, 1.18, -1.46, 0.97);
    prof.quadraticCurveTo(-halfLen + 0.16, 0.94, -halfLen + 0.04, 0.82);
    prof.quadraticCurveTo(-halfLen - 0.05, 0.6, -halfLen, 0.34);
    prof.closePath();
  }

  const carGeo = new THREE.ExtrudeGeometry(prof, {
    depth: 1.76,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.055,
    bevelSegments: 3,
    curveSegments: 16,
  });
  carGeo.rotateY(-Math.PI / 2);
  carGeo.translate(0.88, 0, 0);
  const sculptedCar = new THREE.Mesh(carGeo, paintMat);
  body.add(sculptedCar);

  // Rounded sculpted bumpers & front grille bezel
  const frontBumper = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 1.78, 4, 8), darkTrimMat);
  frontBumper.rotation.z = Math.PI / 2;
  frontBumper.scale.set(0.85, 1.0, 1.1);
  frontBumper.position.set(0, 0.42, halfLen + 0.02);
  const rearBumper = frontBumper.clone();
  rearBumper.position.z = -halfLen - 0.02;
  const grille = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.96, 4, 8), darkTrimMat);
  grille.rotation.z = Math.PI / 2;
  grille.scale.set(0.8, 1.0, 0.45);
  grille.position.set(0, 0.62, halfLen + 0.03);
  body.add(frontBumper, rearBumper, grille);

  // Glossy sloped windshield, rear window & rounded cabin glass
  const ws = new THREE.Mesh(new THREE.BoxGeometry(1.52, isPolice ? 0.66 : 0.62, 0.06), shinyGlassMat);
  ws.position.set(0, isPolice ? 1.28 : 1.2, isPolice ? 0.67 : 0.58);
  ws.rotation.x = isPolice ? -0.62 : -0.78;
  body.add(ws);

  const sideWin = new THREE.Mesh(
    new THREE.BoxGeometry(1.88, isPolice ? 0.44 : 0.4, isPolice ? 2.0 : variant === 'hatch' ? 1.6 : 1.48),
    shinyGlassMat
  );
  sideWin.position.set(0, isPolice ? 1.28 : 1.2, isPolice ? -0.52 : variant === 'hatch' ? -0.45 : -0.26);
  body.add(sideWin);

  // Rounded teardrop side mirrors on stalks
  for (const sx of [-1, 1]) {
    const mStalk = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.025, 0.12, 6), darkTrimMat);
    mStalk.rotation.z = sx * -1.1;
    mStalk.position.set(sx * 0.95, 0.93, 0.48);
    const mirror = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.09, 4, 8), paintMat);
    mirror.rotation.z = Math.PI / 2;
    mirror.position.set(sx * 1.04, 0.96, 0.48);
    body.add(mStalk, mirror);
  }

  if (isPolice) {
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.2, length - 0.24), accentMat);
    stripe.position.set(0, 0.68, 0);
    body.add(stripe);
  }

  // Recessed rounded headlight & taillight housings
  for (const sx of [-0.62, 0.62]) {
    const hlH = new THREE.Mesh(new THREE.CapsuleGeometry(0.078, 0.3, 4, 8), darkTrimMat);
    hlH.rotation.z = Math.PI / 2;
    hlH.position.set(sx, 0.66, halfLen + 0.02);
    const hl = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.24, 4, 8), headMat);
    hl.rotation.z = Math.PI / 2;
    hl.position.set(sx, 0.66, halfLen + 0.05);
    const tlH = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.32, 4, 8), darkTrimMat);
    tlH.rotation.z = Math.PI / 2;
    tlH.position.set(sx, 0.68, -halfLen - 0.02);
    const tl = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.26, 4, 8), tailMat);
    tl.rotation.z = Math.PI / 2;
    tl.position.set(sx, 0.68, -halfLen - 0.05);
    body.add(hlH, hl, tlH, tl);
  }

  let sirenRed: THREE.Mesh | undefined;
  let sirenBlue: THREE.Mesh | undefined;
  if (isPolice) {
    const barBase = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.05, 1.0, 4, 8),
      new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.6 })
    );
    barBase.rotation.z = Math.PI / 2;
    barBase.position.set(0, 1.72, -0.15);
    body.add(barBase);

    sirenRed = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.07, 0.32, 4, 8),
      new THREE.MeshBasicMaterial({ color: 0xff2b3c })
    );
    sirenRed.rotation.z = Math.PI / 2;
    sirenRed.position.set(-0.29, 1.8, -0.15);
    sirenBlue = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.07, 0.32, 4, 8),
      new THREE.MeshBasicMaterial({ color: 0x2563eb })
    );
    sirenBlue.rotation.z = Math.PI / 2;
    sirenBlue.position.set(0.29, 1.8, -0.15);
    body.add(sirenRed, sirenBlue);
  }

  const wz = length * 0.31;
  const wheels: THREE.Object3D[] = [];
  for (const [wx, z] of [
    [-0.95, wz],
    [0.95, wz],
    [-0.95, -wz],
    [0.95, -wz],
  ]) {
    addWheelArch(body, wx * 0.96, 0.38, z, 0.42, 0.058, darkTrimMat);
    const w = makeWheel(0.36, 0.25);
    w.position.set(wx, 0.36, z);
    root.add(w);
    wheels.push(w);
  }

  // Hinged articulated driver (L) & passenger (R) doors
  const doorLen = variant === 'hatch' ? 0.96 : 1.04;
  const doorH = isPolice ? 0.58 : 0.5;
  const doorY = isPolice ? 0.72 : 0.66;
  const doorZ = isPolice ? 0.6 : 0.54;
  const doorL = createHingedDoor(-0.94, doorY, doorZ, doorLen, doorH, -1, paintMat, shinyGlassMat, darkTrimMat, true);
  const doorR = createHingedDoor(0.94, doorY, doorZ, doorLen, doorH, 1, paintMat, shinyGlassMat, darkTrimMat, true);
  body.add(doorL, doorR);

  return {
    root,
    body,
    wheels,
    doorL,
    doorR,
    sirenRed,
    sirenBlue,
    muzzleOffset: new THREE.Vector3(0, 1.15, halfLen + 0.25),
    halfW: 1.02,
    halfL: length * 0.52,
  };
}

/**
 * Stylized low-poly Indian building with stepped parapet, striped shop awning, and rooftop water tank.
 */
export function buildIndianBuilding(
  w: number,
  h: number,
  d: number,
  facadeTex: THREE.CanvasTexture,
  awningTex: THREE.CanvasTexture,
  trimColor: string,
  hasWaterTank: boolean,
  pbrMaps?: {
    roughnessMap?: THREE.CanvasTexture;
    bumpMap?: THREE.CanvasTexture;
    normalMap?: THREE.CanvasTexture;
    aoMap?: THREE.CanvasTexture;
    emissiveMap?: THREE.CanvasTexture;
  },
  interiorMat?: THREE.ShaderMaterial
): THREE.Group {
  const group = new THREE.Group();

  const wallMat = new THREE.MeshStandardMaterial({
    map: facadeTex,
    roughnessMap: pbrMaps?.roughnessMap,
    bumpMap: pbrMaps?.bumpMap,
    normalMap: pbrMaps?.normalMap,
    aoMap: pbrMaps?.aoMap,
    aoMapIntensity: pbrMaps?.aoMap ? 0.85 : 0,
    emissive: pbrMaps?.emissiveMap ? new THREE.Color(0xffd280) : new THREE.Color(0x000000),
    emissiveMap: pbrMaps?.emissiveMap,
    emissiveIntensity: 0,
    normalScale: pbrMaps?.normalMap ? new THREE.Vector2(0.85, 0.85) : undefined,
    bumpScale: 0.05,
    roughness: pbrMaps?.roughnessMap ? 1.0 : 0.88,
    metalness: 0.04,
    envMapIntensity: 1.0,
  });
  wallMat.userData.isNightWindow = Boolean(pbrMaps?.emissiveMap);
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x8d8578, roughness: 0.94, metalness: 0.0 });
  const trimMat = new THREE.MeshStandardMaterial({ color: trimColor, roughness: 0.8, metalness: 0.05 });

  const mainGeo = new THREE.BoxGeometry(w, h, d);
  if (pbrMaps?.aoMap && mainGeo.attributes.uv) {
    mainGeo.setAttribute('uv1', mainGeo.attributes.uv);
  }
  const main = new THREE.Mesh(
    mainGeo,
    [wallMat, wallMat, roofMat, roofMat, wallMat, wallMat]
  );
  main.position.y = h * 0.5;
  main.castShadow = true;
  main.receiveShadow = true;
  group.add(main);

  // Flush Interior Mapping parallax window sleeve on upper floors (zero interior room geometry)
  if (interiorMat && h >= 7.5) {
    const bandH = h * 0.64;
    const sleeveGeo = new THREE.BoxGeometry(w + 0.08, bandH, d + 0.08);
    const sleeve = new THREE.Mesh(sleeveGeo, interiorMat);
    sleeve.position.y = h * 0.57;
    sleeve.castShadow = false;
    sleeve.receiveShadow = false;
    sleeve.userData.isSharedInteriorMat = true;
    group.add(sleeve);
  }

  // Parapet lip border around roof
  const parapet = new THREE.Mesh(new THREE.BoxGeometry(w + 0.5, 0.7, d + 0.5), trimMat);
  parapet.position.y = h + 0.32;
  parapet.castShadow = true;
  parapet.receiveShadow = true;
  group.add(parapet);

  // Striped Indian shop awnings on front & back faces
  const awningMat = new THREE.MeshStandardMaterial({ map: awningTex, roughness: 0.85, metalness: 0.0 });
  const awningGeo = new THREE.BoxGeometry(w * 0.78, 0.16, 1.35);
  const frontAwning = new THREE.Mesh(awningGeo, awningMat);
  frontAwning.position.set(0, 3.2, d * 0.5 + 0.55);
  frontAwning.rotation.x = 0.28;
  frontAwning.castShadow = true;
  frontAwning.receiveShadow = true;
  group.add(frontAwning);

  const backAwning = frontAwning.clone();
  backAwning.position.z = -d * 0.5 - 0.55;
  backAwning.rotation.x = -0.28;
  group.add(backAwning);

  // Emissive illuminated shop signboard fascia (glows warmly at sunset/night)
  const signMat = new THREE.MeshStandardMaterial({
    color: 0x241d16,
    emissive: 0xffc86b,
    emissiveIntensity: 0.0,
    roughness: 0.35,
    metalness: 0.15,
  });
  signMat.userData.isNightWindow = true;
  const frontSign = new THREE.Mesh(new THREE.BoxGeometry(w * 0.72, 0.52, 0.14), signMat);
  frontSign.position.set(0, 3.85, d * 0.5 + 0.09);
  group.add(frontSign);
  const backSign = frontSign.clone();
  backSign.position.z = -d * 0.5 - 0.09;
  group.add(backSign);

  // Procedural Indian balconies, railings & concrete chhajja window ledges on upper floors
  if (h >= 8.5) {
    const railMat = new THREE.MeshStandardMaterial({
      color: 0x2f3740,
      roughness: 0.48,
      metalness: 0.65,
    });
    const slabMat = new THREE.MeshStandardMaterial({
      color: 0xc2b8a8,
      roughness: 0.92,
      metalness: 0.0,
    });
    const balcLevels = h >= 13.5 ? [h * 0.42, h * 0.72] : [h * 0.52];
    const balcW = Math.min(w * 0.42, 4.4);
    for (let li = 0; li < balcLevels.length; li++) {
      const by = balcLevels[li];
      const bxOff = li % 2 === 0 ? -w * 0.18 : w * 0.18;
      for (const side of [1, -1]) {
        const zFace = side * (d * 0.5 + 0.42);
        const slab = new THREE.Mesh(new THREE.BoxGeometry(balcW, 0.18, 0.85), slabMat);
        slab.position.set(bxOff, by, zFace);
        slab.castShadow = true;
        slab.receiveShadow = true;
        group.add(slab);

        // Top & mid iron railing bars
        const topBar = new THREE.Mesh(new THREE.BoxGeometry(balcW, 0.06, 0.06), railMat);
        topBar.position.set(bxOff, by + 0.82, side * (d * 0.5 + 0.79));
        group.add(topBar);
        const midBar = new THREE.Mesh(new THREE.BoxGeometry(balcW, 0.04, 0.04), railMat);
        midBar.position.set(bxOff, by + 0.45, side * (d * 0.5 + 0.79));
        group.add(midBar);
        // Side end posts
        for (const px of [-balcW * 0.48, 0, balcW * 0.48]) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.82, 0.055), railMat);
          post.position.set(bxOff + px, by + 0.41, side * (d * 0.5 + 0.79));
          group.add(post);
        }
      }
      // Subtle concrete sun-shade chhajja band running along building face
      const ledge = new THREE.Mesh(new THREE.BoxGeometry(w + 0.36, 0.14, d + 0.36), trimMat);
      ledge.position.y = by + 2.1;
      ledge.receiveShadow = true;
      group.add(ledge);
    }
  }

  // Rooftop AC condenser unit with dark fan grille (breaks flat boxy roofline!)
  const acBodyMat = new THREE.MeshStandardMaterial({ color: 0xb6bec4, roughness: 0.55, metalness: 0.38 });
  const acGrilleMat = new THREE.MeshStandardMaterial({ color: 0x1f262e, roughness: 0.72, metalness: 0.5 });
  const acUnit = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.78, 0.72), acBodyMat);
  acUnit.position.set(-w * 0.24, h + 1.04, d * 0.16);
  acUnit.castShadow = true;
  group.add(acUnit);
  const acFan = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.06, 10), acGrilleMat);
  acFan.rotation.x = Math.PI / 2;
  acFan.position.set(-w * 0.24, h + 1.04, d * 0.16 + 0.37);
  group.add(acFan);

  // Iconic Indian blue Sintex rooftop water tank
  if (hasWaterTank) {
    const tankMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.52, metalness: 0.08 });
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 1.65, 12), tankMat);
    tank.position.set(w * 0.22, h + 1.4, -d * 0.18);
    tank.castShadow = true;
    group.add(tank);

    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.52, 0.24, 10), tankMat);
    lid.position.set(w * 0.22, h + 2.32, -d * 0.18);
    group.add(lid);
  }

  return group;
}

let _softHeadlightTex: THREE.CanvasTexture | null = null;
function getSoftHeadlightGlowTexture(): THREE.CanvasTexture {
  if (_softHeadlightTex) return _softHeadlightTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
    grad.addColorStop(0.0, 'rgba(255, 248, 210, 0.72)');
    grad.addColorStop(0.35, 'rgba(255, 232, 168, 0.28)');
    grad.addColorStop(0.7, 'rgba(255, 214, 130, 0.06)');
    grad.addColorStop(1.0, 'rgba(255, 214, 130, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
  }
  _softHeadlightTex = new THREE.CanvasTexture(c);
  _softHeadlightTex.colorSpace = THREE.SRGBColorSpace;
  return _softHeadlightTex;
}

/**
 * Ultra-subtle soft radial headlight glow discs for Night mode
 * (replaces the old harsh triangular cone artifacts completely).
 */
export function buildHeadlightCone(width = 1.6, zOffset = 2.2): THREE.Group {
  const g = new THREE.Group();
  const glowTex = getSoftHeadlightGlowTexture();
  const spriteMat = new THREE.SpriteMaterial({
    map: glowTex,
    color: 0xfff3c8,
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const left = new THREE.Sprite(spriteMat);
  left.position.set(-width * 0.36, 0.62, zOffset + 0.08);
  left.scale.set(0.65, 0.42, 1);

  const right = new THREE.Sprite(spriteMat);
  right.position.set(width * 0.36, 0.62, zOffset + 0.08);
  right.scale.set(0.65, 0.42, 1);

  g.add(left, right);
  g.visible = false;
  return g;
}

/**
 * Detailed Heavy Olive-Drab Army Tank facing +Z with sloped glacis hull,
 * armored side skirts, road wheels, chamfered turret, bore-evacuator cannon & muzzle brake.
 */
export function buildArmyTankModel(shadowTex: THREE.CanvasTexture): VehicleRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  root.add(makeContactShadow(shadowTex, 4.4, 6.4));

  const oliveMat = new THREE.MeshStandardMaterial({
    color: 0x4b5d3b,
    roughness: 0.68,
    metalness: 0.3,
    envMapIntensity: 1.0,
  });
  const darkOliveMat = new THREE.MeshStandardMaterial({ color: 0x354229, roughness: 0.78, metalness: 0.25 });
  const trackMat = new THREE.MeshStandardMaterial({ color: 0x1b1e1a, roughness: 0.92, metalness: 0.18 });
  const metalMat = new THREE.MeshStandardMaterial({
    color: 0x2a2f2a,
    roughness: 0.38,
    metalness: 0.72,
    envMapIntensity: 1.15,
  });

  // Track assemblies with cylindrical road wheels
  for (const sx of [-1.32, 1.32]) {
    const trackShape = new THREE.Shape();
    trackShape.moveTo(-2.35, 0.08);
    trackShape.lineTo(2.35, 0.08);
    trackShape.lineTo(2.68, 0.62);
    trackShape.lineTo(2.3, 0.94);
    trackShape.lineTo(-2.3, 0.94);
    trackShape.lineTo(-2.68, 0.62);
    trackShape.closePath();
    const trackGeo = new THREE.ExtrudeGeometry(trackShape, {
      depth: 0.72,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.03,
      bevelSegments: 1,
    });
    trackGeo.rotateY(-Math.PI / 2);
    trackGeo.translate(0.36, 0, 0);
    const track = new THREE.Mesh(trackGeo, trackMat);
    track.position.x = sx;
    body.add(track);

    // Side armored skirt plate
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.42, 4.9), darkOliveMat);
    skirt.position.set(sx + (sx > 0 ? 0.4 : -0.4), 0.78, 0);
    body.add(skirt);

    // 6 cylindrical road wheels visible along lower track
    for (let i = 0; i < 6; i++) {
      const rw = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.84, 12), darkOliveMat);
      rw.rotation.z = Math.PI / 2;
      rw.position.set(sx, 0.34, -1.95 + i * 0.78);
      body.add(rw);
    }
  }

  // Beveled sloped glacis hull
  const hullShape = new THREE.Shape();
  hullShape.moveTo(-2.55, 0.48);
  hullShape.lineTo(2.15, 0.48);
  hullShape.lineTo(2.62, 0.98);
  hullShape.lineTo(1.75, 1.32);
  hullShape.lineTo(-2.35, 1.32);
  hullShape.lineTo(-2.58, 0.92);
  hullShape.closePath();
  const hullGeo = new THREE.ExtrudeGeometry(hullShape, {
    depth: 2.38,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.06,
    bevelSegments: 2,
  });
  hullGeo.rotateY(-Math.PI / 2);
  hullGeo.translate(1.19, 0, 0);
  const hull = new THREE.Mesh(hullGeo, oliveMat);
  body.add(hull);

  // Rear engine deck vents
  const engineDeck = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.16, 1.45), darkOliveMat);
  engineDeck.position.set(0, 1.42, -1.45);
  body.add(engineDeck);

  // Rotating chamfered turret + bore-evacuator cannon + cupola + antenna
  const turret = new THREE.Group();
  turret.position.set(0, 1.42, -0.05);

  const turShape = new THREE.Shape();
  turShape.moveTo(-1.18, 0);
  turShape.lineTo(1.18, 0);
  turShape.lineTo(0.86, 1.15);
  turShape.lineTo(-0.86, 1.15);
  turShape.closePath();
  const turGeo = new THREE.ExtrudeGeometry(turShape, {
    depth: 0.62,
    bevelEnabled: true,
    bevelThickness: 0.09,
    bevelSize: 0.07,
    bevelSegments: 2,
  });
  turGeo.rotateX(-Math.PI / 2);
  turGeo.translate(0, 0.08, 0);
  const turretHull = new THREE.Mesh(turGeo, oliveMat);
  turret.add(turretHull);

  const mantlet = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.92, 12), darkOliveMat);
  mantlet.rotation.z = Math.PI / 2;
  mantlet.position.set(0, 0.44, 1.12);
  turret.add(mantlet);

  const cannon = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.125, 3.8, 12), metalMat);
  cannon.rotation.x = Math.PI / 2;
  cannon.position.set(0, 0.44, 2.75);
  turret.add(cannon);

  const boreEvac = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.155, 0.68, 12), darkOliveMat);
  boreEvac.rotation.x = Math.PI / 2;
  boreEvac.position.set(0, 0.44, 2.65);
  turret.add(boreEvac);

  const muzzleBrake = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.135, 0.34, 12), metalMat);
  muzzleBrake.rotation.x = Math.PI / 2;
  muzzleBrake.position.set(0, 0.44, 4.62);
  turret.add(muzzleBrake);

  const cupola = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.22, 12), darkOliveMat);
  cupola.position.set(0.36, 0.86, -0.2);
  turret.add(cupola);

  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.022, 1.85, 6), metalMat);
  antenna.position.set(-0.62, 1.62, -0.68);
  antenna.rotation.x = -0.1;
  turret.add(antenna);

  body.add(turret);

  const headlightCone = buildHeadlightCone(1.8, 2.5);
  root.add(headlightCone);

  return {
    root,
    body,
    wheels: [],
    turret,
    headlightCone,
    muzzleOffset: new THREE.Vector3(0, 1.9, 4.65),
    halfW: 1.75,
    halfL: 2.75,
  };
}

/**
 * Rugged sculpted Olive Army Jeep 4x4 facing +Z with fender flares, roll cage,
 * slotted grille, round chrome-bezel headlights & rear spare wheel.
 */
export function buildArmyJeepModel(shadowTex: THREE.CanvasTexture): VehicleRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  root.add(makeContactShadow(shadowTex, 2.7, 4.6));

  const oliveMat = new THREE.MeshStandardMaterial({
    color: 0x526341,
    roughness: 0.62,
    metalness: 0.26,
    envMapIntensity: 1.0,
  });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1f241d, roughness: 0.82, metalness: 0.22 });
  const canvasMat = new THREE.MeshStandardMaterial({ color: 0x3b4432, roughness: 0.94, metalness: 0.0 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x102232,
    roughness: 0.08,
    metalness: 0.88,
    clearcoat: 0.9,
  });
  const headMat = new THREE.MeshStandardMaterial({
    color: 0xfff8dc,
    emissive: 0xffe49e,
    emissiveIntensity: 0.85,
  });

  // Sculpted Jeep lower body profile
  const jeepShape = new THREE.Shape();
  jeepShape.moveTo(-1.95, 0.44);
  jeepShape.lineTo(1.9, 0.44);
  jeepShape.lineTo(1.98, 1.18);
  jeepShape.lineTo(0.68, 1.24);
  jeepShape.lineTo(0.42, 0.96);
  jeepShape.lineTo(-0.98, 0.96);
  jeepShape.lineTo(-1.12, 1.2);
  jeepShape.lineTo(-1.92, 1.2);
  jeepShape.closePath();

  const jeepGeo = new THREE.ExtrudeGeometry(jeepShape, {
    depth: 1.72,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.04,
    bevelSegments: 2,
  });
  jeepGeo.rotateY(-Math.PI / 2);
  jeepGeo.translate(0.86, 0, 0);
  const chassis = new THREE.Mesh(jeepGeo, oliveMat);
  body.add(chassis);

  // Heavy bumpers & fender flares
  const fBumper = new THREE.Mesh(new THREE.BoxGeometry(2.12, 0.22, 0.28), darkMat);
  fBumper.position.set(0, 0.56, 2.02);
  const rBumper = fBumper.clone();
  rBumper.position.z = -2.02;
  body.add(fBumper, rBumper);

  for (const sx of [-0.94, 0.94]) {
    for (const sz of [1.26, -1.26]) {
      const flare = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.98), darkMat);
      flare.position.set(sx, 0.96, sz);
      body.add(flare);
    }
  }

  // Windshield frame + glass
  const wsFrame = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.68, 0.08), oliveMat);
  wsFrame.position.set(0, 1.5, 0.52);
  wsFrame.rotation.x = -0.18;
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.52, 0.095), glassMat);
  windshield.position.set(0, 1.5, 0.52);
  windshield.rotation.x = -0.18;
  body.add(wsFrame, windshield);

  // Tubular roll-bar cage + curved canvas soft-top
  for (const sx of [-0.8, 0.8]) {
    for (const sz of [-0.15, -1.42]) {
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.85, 8), darkMat);
      bar.position.set(sx, 1.54, sz);
      body.add(bar);
    }
  }
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.12, 2.05), canvasMat);
  canopy.position.set(0, 1.94, -0.45);
  body.add(canopy);

  // Spare wheel with tread rim
  const spare = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.26, 14), darkMat);
  spare.rotation.x = Math.PI / 2;
  spare.position.set(0, 1.02, -2.06);
  body.add(spare);

  // Front grille slats + round headlights
  for (let i = -2; i <= 2; i++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.44, 0.06), darkMat);
    slat.position.set(i * 0.13, 0.92, 2.0);
    body.add(slat);
  }
  for (const sx of [-0.62, 0.62]) {
    const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.08, 12), darkMat);
    bezel.rotation.x = Math.PI / 2;
    bezel.position.set(sx, 0.92, 1.99);
    const hl = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.095, 12), headMat);
    hl.rotation.x = Math.PI / 2;
    hl.position.set(sx, 0.92, 1.995);
    body.add(bezel, hl);
  }

  const wheels: THREE.Object3D[] = [];
  for (const [wx, wz] of [[-1.02, 1.26], [1.02, 1.26], [-1.02, -1.26], [1.02, -1.26]]) {
    const w = makeWheel(0.46, 0.32);
    w.position.set(wx, 0.46, wz);
    root.add(w);
    wheels.push(w);
  }

  const headlightCone = buildHeadlightCone(1.5, 2.0);
  root.add(headlightCone);

  return {
    root,
    body,
    wheels,
    headlightCone,
    muzzleOffset: new THREE.Vector3(0, 1.5, 2.15),
    halfW: 1.15,
    halfL: 2.1,
  };
}

/**
 * Detailed Delta-Wing Supersonic Fighter Jet facing +Z with sculpted intakes,
 * blue-violet & golden Shock Diamond afterburner rings, translucent Mach vapor cone,
 * and wingtip vortex anchor coordinates.
 */
export function buildFighterJetModel(
  shadowTex: THREE.CanvasTexture,
  vaporTex?: THREE.CanvasTexture
): VehicleRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  root.add(makeContactShadow(shadowTex, 7.6, 8.2));

  const hullMat = new THREE.MeshPhysicalMaterial({
    color: 0x6c7a89,
    roughness: 0.3,
    metalness: 0.72,
    clearcoat: 0.45,
    envMapIntensity: 1.38,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x2c3643,
    roughness: 0.42,
    metalness: 0.68,
    envMapIntensity: 1.15,
  });
  const nozzleMat = new THREE.MeshStandardMaterial({
    color: 0x1a1e24,
    roughness: 0.28,
    metalness: 0.9,
    envMapIntensity: 1.25,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x1e4c6b,
    roughness: 0.05,
    metalness: 0.92,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    envMapIntensity: 1.55,
  });

  // Tapered fuselage body + twin side air intakes
  const fuselageGeo = new THREE.CylinderGeometry(0.62, 0.72, 7.2, 12);
  fuselageGeo.rotateX(Math.PI / 2);
  fuselageGeo.scale(1.18, 0.72, 1.0);
  const fuselage = new THREE.Mesh(fuselageGeo, hullMat);
  fuselage.position.set(0, 1.18, -0.1);
  body.add(fuselage);

  for (const sx of [-0.82, 0.82]) {
    const intake = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.52, 3.6), darkMat);
    intake.position.set(sx, 1.06, 0.7);
    body.add(intake);
  }

  // Sharp radome nose cone & pitot needle
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.64, 2.75, 14), darkMat);
  nose.rotation.x = Math.PI / 2;
  nose.position.set(0, 1.15, 4.82);
  body.add(nose);

  const pitot = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.03, 0.9, 6), nozzleMat);
  pitot.rotation.x = Math.PI / 2;
  pitot.position.set(0, 1.15, 6.45);
  body.add(pitot);

  // Curved bubble fighter canopy
  const canopyGeo = new THREE.SphereGeometry(0.58, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.65);
  canopyGeo.scale(0.84, 0.9, 2.45);
  const canopy = new THREE.Mesh(canopyGeo, glassMat);
  canopy.position.set(0, 1.44, 1.75);
  body.add(canopy);

  // Swept Delta Wings (ExtrudeGeometry) + forward canards
  const wingShape = new THREE.Shape();
  wingShape.moveTo(0, 1.4);
  wingShape.lineTo(3.85, -1.65);
  wingShape.lineTo(3.85, -2.35);
  wingShape.lineTo(0.8, -2.45);
  wingShape.lineTo(-0.8, -2.45);
  wingShape.lineTo(-3.85, -2.35);
  wingShape.lineTo(-3.85, -1.65);
  wingShape.closePath();

  const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
    depth: 0.14,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.03,
    bevelSegments: 1,
  });
  wingGeo.rotateX(Math.PI / 2);
  const wings = new THREE.Mesh(wingGeo, hullMat);
  wings.position.set(0, 1.14, 0.35);
  body.add(wings);

  const canardShape = new THREE.Shape();
  canardShape.moveTo(0, 0.55);
  canardShape.lineTo(1.45, -0.35);
  canardShape.lineTo(1.45, -0.68);
  canardShape.lineTo(-1.45, -0.68);
  canardShape.lineTo(-1.45, -0.35);
  canardShape.closePath();
  const canardGeo = new THREE.ExtrudeGeometry(canardShape, { depth: 0.08, bevelEnabled: false });
  canardGeo.rotateX(Math.PI / 2);
  const canards = new THREE.Mesh(canardGeo, darkMat);
  canards.position.set(0, 1.18, 2.55);
  body.add(canards);

  // Canted twin vertical tail stabilizers
  const finShape = new THREE.Shape();
  finShape.moveTo(0, 0);
  finShape.lineTo(1.45, 0);
  finShape.lineTo(0.35, 1.55);
  finShape.lineTo(-0.2, 1.55);
  finShape.closePath();
  const finGeo = new THREE.ExtrudeGeometry(finShape, { depth: 0.1, bevelEnabled: false });
  finGeo.rotateY(Math.PI / 2);
  for (const side of [-1, 1]) {
    const fin = new THREE.Mesh(finGeo, darkMat);
    fin.position.set(side * 0.85, 1.45, -2.0);
    fin.rotation.z = side * -0.26;
    body.add(fin);
  }

  // Underwing air-to-air missiles + pylons (4 hardpoints)
  const missileBodyMat = new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: 0.35, metalness: 0.48 });
  const missileBandMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.42, metalness: 0.25 });
  const hardpoints: [number, number][] = [
    [-1.85, -0.55],
    [1.85, -0.55],
    [-2.78, -1.18],
    [2.78, -1.18],
  ];
  for (const [hx, hz] of hardpoints) {
    const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.24, 0.85), darkMat);
    pylon.position.set(hx, 0.96, hz);
    body.add(pylon);
    const mBody = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 1.65, 8), missileBodyMat);
    mBody.rotation.x = Math.PI / 2;
    mBody.position.set(hx, 0.81, hz + 0.05);
    body.add(mBody);
    const mCone = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.32, 8), missileBandMat);
    mCone.rotation.x = Math.PI / 2;
    mCone.position.set(hx, 0.81, hz + 1.03);
    body.add(mCone);
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.02, 0.24), darkMat);
    fin.position.set(hx, 0.81, hz - 0.65);
    body.add(fin);
  }

  // Emissive wingtip navigation lights (port red / starboard green)
  const navRed = new THREE.Mesh(
    new THREE.SphereGeometry(0.085, 8, 8),
    new THREE.MeshStandardMaterial({ color: 0xff3b3b, emissive: 0xff2222, emissiveIntensity: 2.2 })
  );
  navRed.position.set(-3.82, 1.14, -1.78);
  body.add(navRed);
  const navGreen = new THREE.Mesh(
    new THREE.SphereGeometry(0.085, 8, 8),
    new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x10b981, emissiveIntensity: 2.2 })
  );
  navGreen.position.set(3.82, 1.14, -1.78);
  body.add(navGreen);

  // Dark titanium exhaust nozzle collar + glowing emissive heat ring
  const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.34, 0.65, 12), nozzleMat);
  nozzle.rotation.x = Math.PI / 2;
  nozzle.position.set(0, 1.16, -3.72);
  body.add(nozzle);

  const nozzleGlow = new THREE.Mesh(
    new THREE.TorusGeometry(0.28, 0.06, 8, 16),
    new THREE.MeshStandardMaterial({ color: 0x93c5fd, emissive: 0x6366f1, emissiveIntensity: 2.1, roughness: 0.2 })
  );
  nozzleGlow.position.set(0, 1.16, -4.03);
  body.add(nozzleGlow);

  // Multi-ring Blue-Violet & Golden Shock Diamond Afterburner Plume
  const afterburnerGroup = new THREE.Group();
  afterburnerGroup.position.set(0, 1.16, -4.02);

  const outerPlumeGeo = new THREE.ConeGeometry(0.38, 3.6, 12, 1, true);
  outerPlumeGeo.rotateX(-Math.PI / 2);
  outerPlumeGeo.translate(0, 0, -1.8);
  const outerPlume = new THREE.Mesh(
    outerPlumeGeo,
    new THREE.MeshBasicMaterial({
      color: 0x6366f1,
      transparent: true,
      opacity: 0.48,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  afterburnerGroup.add(outerPlume);

  const innerPlumeGeo = new THREE.ConeGeometry(0.24, 2.5, 10, 1, true);
  innerPlumeGeo.rotateX(-Math.PI / 2);
  innerPlumeGeo.translate(0, 0, -1.25);
  const innerPlume = new THREE.Mesh(
    innerPlumeGeo,
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  afterburnerGroup.add(innerPlume);

  const shockDiamonds: THREE.Mesh[] = [];
  const diamondGeo = new THREE.OctahedronGeometry(0.18, 0);
  const diamondColors = [0xfef08a, 0x93c5fd, 0xfbbf24, 0xc084fc];
  for (let i = 0; i < 4; i++) {
    const dm = new THREE.Mesh(
      diamondGeo,
      new THREE.MeshBasicMaterial({
        color: diamondColors[i],
        transparent: true,
        opacity: 0.9 - i * 0.14,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    dm.scale.set(0.75 - i * 0.1, 0.75 - i * 0.1, 1.55);
    dm.position.z = -0.45 - i * 0.62;
    afterburnerGroup.add(dm);
    shockDiamonds.push(dm);
  }
  afterburnerGroup.visible = false;
  body.add(afterburnerGroup);

  // Translucent Supersonic Mach Vapor Cone (flashes on Mach 1+ snap!)
  const vaporGeo = new THREE.ConeGeometry(3.2, 4.4, 24, 1, true);
  vaporGeo.rotateX(Math.PI / 2);
  const vaporMat = new THREE.MeshBasicMaterial({
    map: vaporTex,
    color: 0xeef8ff,
    transparent: true,
    opacity: 0.0,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const vaporCone = new THREE.Mesh(vaporGeo, vaporMat);
  vaporCone.position.set(0, 1.18, -0.35);
  vaporCone.visible = false;
  body.add(vaporCone);

  return {
    root,
    body,
    wheels: [],
    afterburnerGroup,
    shockDiamonds,
    vaporCone,
    wingtipL: new THREE.Vector3(-3.82, 1.14, -1.78),
    wingtipR: new THREE.Vector3(3.82, 1.14, -1.78),
    muzzleOffset: new THREE.Vector3(0, 1.15, 5.4),
    halfW: 3.1,
    halfL: 4.1,
  };
}

/**
 * Detailed Military Attack Helicopter facing +Z with curved cockpit glass,
 * tapered fuselage/tail boom, rocket pods, tubular landing skids, and spinning 4-blade rotors.
 */
export function buildAttackHeliModel(shadowTex: THREE.CanvasTexture): VehicleRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  root.add(makeContactShadow(shadowTex, 6.2, 8.2));

  const oliveMat = new THREE.MeshStandardMaterial({
    color: 0x3b4932,
    roughness: 0.36,
    metalness: 0.62,
    envMapIntensity: 1.15,
  });
  const darkOliveMat = new THREE.MeshStandardMaterial({
    color: 0x283222,
    roughness: 0.45,
    metalness: 0.55,
  });
  const metalMat = new THREE.MeshStandardMaterial({
    color: 0x1b1f23,
    roughness: 0.34,
    metalness: 0.8,
    envMapIntensity: 1.15,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x122c44,
    roughness: 0.08,
    metalness: 0.92,
    envMapIntensity: 1.4,
  });

  // Streamlined sculpted fuselage profile
  const hullGeo = new THREE.CylinderGeometry(0.88, 0.92, 3.6, 12);
  hullGeo.rotateX(Math.PI / 2);
  hullGeo.scale(1.05, 0.82, 1.0);
  const hull = new THREE.Mesh(hullGeo, oliveMat);
  hull.position.set(0, 1.52, 0.25);
  body.add(hull);

  // Rounded nose cone & chin cannon turret
  const noseGeo = new THREE.SphereGeometry(0.82, 12, 10);
  noseGeo.scale(0.95, 0.72, 1.45);
  const nose = new THREE.Mesh(noseGeo, oliveMat);
  nose.position.set(0, 1.38, 1.95);
  body.add(nose);

  const cannonPod = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 0.35, 8), metalMat);
  cannonPod.position.set(0, 0.9, 2.35);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 1.05, 8), metalMat);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.88, 2.85);
  body.add(cannonPod, barrel);

  // Glossy sloped cockpit glass canopy with structural frame bar
  const canopyGeo = new THREE.SphereGeometry(0.76, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.65);
  canopyGeo.scale(0.94, 0.86, 1.65);
  const canopy = new THREE.Mesh(canopyGeo, glassMat);
  canopy.position.set(0, 1.66, 1.38);
  canopy.rotation.x = 0.26;
  body.add(canopy);

  const frameArch = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.08, 0.14), darkOliveMat);
  frameArch.position.set(0, 2.1, 1.15);
  body.add(frameArch);

  // Twin side engine nacelles / intakes
  for (const sx of [-0.72, 0.72]) {
    const nacelle = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 2.15, 10), darkOliveMat);
    nacelle.rotation.x = Math.PI / 2;
    nacelle.position.set(sx, 2.02, -0.05);
    body.add(nacelle);
  }

  // Tapered tail boom
  const boomGeo = new THREE.CylinderGeometry(0.2, 0.44, 4.35, 10);
  boomGeo.rotateX(Math.PI / 2);
  const boom = new THREE.Mesh(boomGeo, oliveMat);
  boom.position.set(0, 1.66, -3.25);
  body.add(boom);

  // Vertical tail fin & horizontal stabilizer
  const tailFin = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.65, 1.05), darkOliveMat);
  tailFin.position.set(0, 2.38, -5.05);
  tailFin.rotation.x = -0.32;
  const hStab = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.12, 0.56), oliveMat);
  hStab.position.set(0, 1.68, -4.45);
  body.add(tailFin, hStab);

  // Stub weapon wings + twin cylindrical rocket pods
  const stubWing = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.18, 0.92), darkOliveMat);
  stubWing.position.set(0, 1.38, 0.25);
  body.add(stubWing);
  for (const wx of [-1.75, 1.75]) {
    const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 1.25, 10), metalMat);
    pod.rotation.x = Math.PI / 2;
    pod.position.set(wx, 1.15, 0.3);
    body.add(pod);
  }

  // Navigation wingtip lights (red port / green starboard)
  const navRed = new THREE.Mesh(
    new THREE.SphereGeometry(0.08, 6, 6),
    new THREE.MeshBasicMaterial({ color: 0xff2b3c })
  );
  navRed.position.set(-2.32, 1.38, 0.25);
  const navGreen = new THREE.Mesh(
    new THREE.SphereGeometry(0.08, 6, 6),
    new THREE.MeshBasicMaterial({ color: 0x22c55e })
  );
  navGreen.position.set(2.32, 1.38, 0.25);
  body.add(navRed, navGreen);

  // Tubular landing skids with upturned front tips & 4 angled struts
  for (const sx of [-1.06, 1.06]) {
    const skid = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 3.8, 10), metalMat);
    skid.rotation.x = Math.PI / 2;
    skid.position.set(sx, 0.1, 0.25);
    body.add(skid);

    const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.075, 0.65, 8), metalMat);
    tip.rotation.x = Math.PI * 0.28;
    tip.position.set(sx, 0.25, 2.34);
    body.add(tip);

    for (const sz of [-0.65, 1.15]) {
      const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 1.02, 8), metalMat);
      strut.position.set(sx * 0.78, 0.56, sz);
      strut.rotation.z = sx > 0 ? 0.36 : -0.36;
      body.add(strut);
    }
  }

  // Detailed main rotor hub & 4 pitched blades
  const mainRotor = new THREE.Group();
  mainRotor.position.set(0, 2.66, 0.25);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.62, 10), metalMat);
  mast.position.y = -0.26;
  const hubCap = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.3, 0.2, 10), darkOliveMat);
  mainRotor.add(mast, hubCap);
  for (let i = 0; i < 4; i++) {
    const bGroup = new THREE.Group();
    bGroup.rotation.y = (i * Math.PI) / 2;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(4.35, 0.05, 0.28), metalMat);
    blade.position.set(2.25, 0, 0);
    blade.rotation.x = 0.09;
    const tipPaint = new THREE.Mesh(
      new THREE.BoxGeometry(0.35, 0.055, 0.29),
      new THREE.MeshBasicMaterial({ color: 0xfacc15 })
    );
    tipPaint.position.set(4.25, 0, 0);
    bGroup.add(blade, tipPaint);
    mainRotor.add(bGroup);
  }
  body.add(mainRotor);

  // 4-blade tail spinning rotor
  const tailRotor = new THREE.Group();
  tailRotor.position.set(0.28, 2.75, -5.28);
  const tailHub = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.18, 8), metalMat);
  tailHub.rotation.z = Math.PI / 2;
  const tBlade1 = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.72, 0.16), metalMat);
  const tBlade2 = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, 1.72), metalMat);
  tailRotor.add(tailHub, tBlade1, tBlade2);
  body.add(tailRotor);

  return {
    root,
    body,
    wheels: [],
    mainRotor,
    tailRotor,
    muzzleOffset: new THREE.Vector3(0, 0.9, 3.4),
    halfW: 2.0,
    halfL: 3.4,
  };
}

/**
 * Parked Commercial/Charter Airplane for Airport Apron.
 */
export function buildParkedPlaneModel(shadowTex: THREE.CanvasTexture): THREE.Group {
  const g = new THREE.Group();
  g.add(makeContactShadow(shadowTex, 11, 12));

  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35, metalness: 0.3 });
  const accentMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.42, metalness: 0.2 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.15, metalness: 0.85 });

  const body = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 0.95, 11.5, 10), whiteMat);
  body.rotation.x = Math.PI / 2;
  body.position.set(0, 2.05, 0);
  g.add(body);

  const nose = new THREE.Mesh(new THREE.SphereGeometry(1.05, 10, 8), whiteMat);
  nose.scale.set(1, 0.95, 1.35);
  nose.position.set(0, 2.05, 5.7);
  g.add(nose);

  const cockpit = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.55, 0.8), glassMat);
  cockpit.position.set(0, 2.55, 5.45);
  g.add(cockpit);

  const wing = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.22, 2.3), whiteMat);
  wing.position.set(0, 1.85, 0.2);
  g.add(wing);

  const tailFin = new THREE.Mesh(new THREE.BoxGeometry(0.24, 2.8, 2.1), accentMat);
  tailFin.position.set(0, 3.6, -4.8);
  g.add(tailFin);

  const hStab = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.18, 1.2), whiteMat);
  hStab.position.set(0, 2.25, -5.0);
  g.add(hStab);

  return g;
}

/**
 * Tall Military Base Watchtower with rotating amber searchlight cone.
 */
export function buildWatchtowerModel(): { group: THREE.Group; lightBeam: THREE.Mesh } {
  const group = new THREE.Group();
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x3b443b, roughness: 0.72, metalness: 0.45 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x262e26, roughness: 0.75 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.2, metalness: 0.8 });

  // 4 steel legs
  for (const [lx, lz] of [[-1.3, -1.3], [1.3, -1.3], [-1.3, 1.3], [1.3, 1.3]]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.32, 9.5, 0.32), steelMat);
    leg.position.set(lx, 4.75, lz);
    group.add(leg);
  }

  const deck = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.4, 3.8), steelMat);
  deck.position.y = 9.5;
  group.add(deck);

  const cab = new THREE.Mesh(new THREE.BoxGeometry(3.1, 2.4, 3.1), glassMat);
  cab.position.y = 10.9;
  group.add(cab);

  const roof = new THREE.Mesh(new THREE.BoxGeometry(4.1, 0.36, 4.1), roofMat);
  roof.position.y = 12.25;
  group.add(roof);

  // Subtle amber searchlight cone
  const beamGeo = new THREE.ConeGeometry(2.6, 18, 8, 1, true);
  beamGeo.rotateX(Math.PI / 2);
  beamGeo.translate(0, 0, 9);
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xfef08a,
    transparent: true,
    opacity: 0.14,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const lightBeam = new THREE.Mesh(beamGeo, beamMat);
  lightBeam.position.set(0, 11.4, 0);
  lightBeam.rotation.x = 0.42;
  group.add(lightBeam);

  return { group, lightBeam };
}

/**
 * Detailed rounded Army Soldier model with tactical vest, boots, dome helmet & rifle.
 */
export function buildSoldierModel(shadowTex: THREE.CanvasTexture): {
  root: THREE.Group;
  hips: THREE.Group;
  spine: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftShin: THREE.Group;
  rightShin: THREE.Group;
  rightArm: THREE.Group;
} {
  const root = new THREE.Group();
  root.add(makeContactShadow(shadowTex, 1.25, 1.25));

  // Strict PBR: matte fabric uniform & skin (metalness 0), glossy metallic helmet & rifle
  const uniMat = new THREE.MeshStandardMaterial({ color: 0x4b5d3b, roughness: 0.93, metalness: 0.0 });
  const vestMat = new THREE.MeshStandardMaterial({ color: 0x36422c, roughness: 0.9, metalness: 0.0 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xb97c52, roughness: 0.86, metalness: 0.0 });
  const bootMat = new THREE.MeshStandardMaterial({ color: 0x1e2022, roughness: 0.65, metalness: 0.05 });
  const helmetMat = new THREE.MeshStandardMaterial({ color: 0x2f3b26, roughness: 0.38, metalness: 0.62, envMapIntensity: 1.15 });
  const rifleMat = new THREE.MeshStandardMaterial({ color: 0x1a1e24, roughness: 0.28, metalness: 0.88, envMapIntensity: 1.25 });

  const hips = new THREE.Group();
  hips.position.set(0, 0.84, 0);
  root.add(hips);

  const makeLeg = (x: number): { leg: THREE.Group; shin: THREE.Group } => {
    const leg = new THREE.Group();
    leg.position.set(x, -0.02, 0);
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.105, 0.24, 5, 10), uniMat);
    thigh.position.y = -0.2;
    leg.add(thigh);
    const shin = new THREE.Group();
    shin.position.set(0, -0.39, 0);
    leg.add(shin);
    const calf = new THREE.Mesh(new THREE.CapsuleGeometry(0.095, 0.23, 5, 10), uniMat);
    calf.position.y = -0.17;
    shin.add(calf);
    const boot = new THREE.Mesh(new THREE.CapsuleGeometry(0.088, 0.14, 4, 8), bootMat);
    boot.rotation.x = Math.PI / 2;
    boot.scale.set(1.0, 1.0, 0.72);
    boot.position.set(0, -0.36, 0.06);
    shin.add(boot);
    return { leg, shin };
  };
  const ll = makeLeg(-0.14);
  const rl = makeLeg(0.14);
  const leftLeg = ll.leg;
  const rightLeg = rl.leg;
  const leftShin = ll.shin;
  const rightShin = rl.shin;
  hips.add(leftLeg, rightLeg);

  const spine = new THREE.Group();
  spine.position.set(0, 0.06, 0);
  hips.add(spine);

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.26, 6, 12), uniMat);
  torso.scale.set(1.16, 1.0, 0.68);
  torso.position.y = 0.24;
  spine.add(torso);

  const vest = new THREE.Mesh(new THREE.CapsuleGeometry(0.225, 0.2, 6, 14), vestMat);
  vest.scale.set(1.12, 1.0, 0.72);
  vest.position.set(0, 0.27, 0.01);
  spine.add(vest);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.092, 0.12, 10), skinMat);
  neck.position.set(0, 0.56, 0);
  spine.add(neck);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.175, 16, 12), skinMat);
  head.scale.set(0.95, 1.05, 1.0);
  head.position.y = 0.75;
  spine.add(head);

  const helmet = new THREE.Mesh(
    new THREE.SphereGeometry(0.21, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.58),
    helmetMat
  );
  helmet.position.y = 0.78;
  spine.add(helmet);

  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.205, 0.02, 8, 16), helmetMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.77;
  spine.add(rim);

  // Articulated arms with smooth spherical shoulder caps & cylindrical rifle
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.31, 0.44, 0.04);
  leftArm.rotation.set(-0.85, 0.25, 0);
  const lShoulder = new THREE.Mesh(new THREE.SphereGeometry(0.098, 10, 8), uniMat);
  const lSleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.078, 0.34, 6, 10), uniMat);
  lSleeve.position.y = -0.2;
  leftArm.add(lShoulder, lSleeve);
  spine.add(leftArm);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.32, 0.44, 0);
  const rShoulder = new THREE.Mesh(new THREE.SphereGeometry(0.098, 10, 8), uniMat);
  const rSleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.34, 6, 10), uniMat);
  rSleeve.rotation.x = Math.PI / 2;
  rSleeve.position.set(0, -0.05, 0.16);
  const rifleBody = new THREE.Mesh(new THREE.CapsuleGeometry(0.044, 0.44, 4, 8), rifleMat);
  rifleBody.rotation.x = Math.PI / 2;
  rifleBody.position.set(0, -0.06, 0.3);
  const rifleBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.34, 8), rifleMat);
  rifleBarrel.rotation.x = Math.PI / 2;
  rifleBarrel.position.set(0, -0.04, 0.68);
  const mag = new THREE.Mesh(new THREE.CapsuleGeometry(0.026, 0.09, 4, 6), rifleMat);
  mag.position.set(0, -0.15, 0.34);
  mag.rotation.x = 0.2;
  rightArm.add(rShoulder, rSleeve, rifleBody, rifleBarrel, mag);
  spine.add(rightArm);

  return { root, hips, spine, leftLeg, rightLeg, leftShin, rightShin, rightArm };
}

/**
 * Large Mega Stunt Ramp (slope rises from y=0 at -Z to y=height at +Z).
 */
export function buildMegaRampModel(width = 7.2, height = 4.6, length = 16): THREE.Group {
  const g = new THREE.Group();
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(length, 0);
  shape.lineTo(length, height);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false });
  // Rotate so length goes along Z (-length/2 -> +length/2), width along X (-width/2 -> +width/2)
  geo.rotateY(-Math.PI / 2);
  geo.translate(width * 0.5, 0, -length * 0.5);

  const mat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.72, metalness: 0.1 });
  const ramp = new THREE.Mesh(geo, mat);
  g.add(ramp);

  // Bright yellow launch lip stripe
  const lip = new THREE.Mesh(
    new THREE.BoxGeometry(width + 0.12, 0.24, 1.1),
    new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xd97706, emissiveIntensity: 0.35 })
  );
  lip.position.set(0, height - 0.18, length * 0.5 - 0.5);
  g.add(lip);

  return g;
}

export interface TrafficSignalRig {
  group: THREE.Group;
  redMat: THREE.MeshBasicMaterial;
  yellowMat: THREE.MeshBasicMaterial;
  greenMat: THREE.MeshBasicMaterial;
}

/**
 * City intersection traffic signal pole with live cycling Red/Yellow/Green lamps.
 */
export function buildTrafficSignalModel(): TrafficSignalRig {
  const group = new THREE.Group();
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55, metalness: 0.65 });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 5.8, 6), poleMat);
  pole.position.y = 2.9;
  group.add(pole);

  const box = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.15, 0.36), poleMat);
  box.position.set(0, 5.4, 0.2);
  group.add(box);

  const redMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  const yellowMat = new THREE.MeshBasicMaterial({ color: 0x451a03 });
  const greenMat = new THREE.MeshBasicMaterial({ color: 0x052e16 });

  const red = new THREE.Mesh(new THREE.CircleGeometry(0.13, 8), redMat);
  red.position.set(0, 5.75, 0.39);
  const yellow = new THREE.Mesh(new THREE.CircleGeometry(0.13, 8), yellowMat);
  yellow.position.set(0, 5.4, 0.39);
  const green = new THREE.Mesh(new THREE.CircleGeometry(0.13, 8), greenMat);
  green.position.set(0, 5.05, 0.39);
  group.add(red, yellow, green);

  return { group, redMat, yellowMat, greenMat };
}

/**
 * Fits a cloned local GLB building to an exact collider footprint (w, h, d),
 * grounded at y = 0, applying weathered plaster PBR wall textures where appropriate.
 */
export function buildGlbBuilding(
  clone: THREE.Object3D,
  measuredSize: THREE.Vector3,
  measuredCenter: THREE.Vector3,
  measuredMinY: number,
  targetW: number,
  targetH: number,
  targetD: number,
  rotY: number,
  wallTex: THREE.CanvasTexture | null,
  castShadow: boolean,
  interiorMat?: THREE.ShaderMaterial
): THREE.Group {
  const wrapper = new THREE.Group();
  const sx = targetW / Math.max(0.1, measuredSize.x);
  const sy = targetH / Math.max(0.1, measuredSize.y);
  const sz = targetD / Math.max(0.1, measuredSize.z);

  clone.scale.set(sx, sy, sz);
  clone.position.set(
    -measuredCenter.x * sx,
    -measuredMinY * sy,
    -measuredCenter.z * sz
  );

  // Rotate cleanly inside footprint by adjusting outer wrapper
  wrapper.rotation.y = rotY;
  wrapper.userData.isSharedGlb = true;

  clone.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh;
      mesh.castShadow = castShadow;
      mesh.receiveShadow = true;
      mesh.userData.isSharedGlb = true;

      if (wallTex && /MainWall|Core|Wall/i.test(mesh.name)) {
        const swapMat = (m: THREE.Material): THREE.Material => {
          if (m instanceof THREE.MeshStandardMaterial && !m.map) {
            const clonedMat = m.clone();
            clonedMat.map = wallTex;
            clonedMat.roughness = Math.max(0.86, clonedMat.roughness);
            clonedMat.needsUpdate = true;
            clonedMat.userData.isSharedGlbClone = true;
            return clonedMat;
          }
          return m;
        };
        if (Array.isArray(mesh.material)) {
          mesh.material = mesh.material.map(swapMat);
        } else if (mesh.material) {
          mesh.material = swapMat(mesh.material);
        }
      }
    }
  });

  wrapper.add(clone);

  // Add lightweight 3D Interior Mapping window parallax sleeve on tall GLB towers/apartments
  if (interiorMat && targetH >= 9.0) {
    const bandH = targetH * 0.58;
    const sleeveGeo = new THREE.BoxGeometry(targetW + 0.14, bandH, targetD + 0.14);
    const sleeve = new THREE.Mesh(sleeveGeo, interiorMat);
    sleeve.position.y = targetH * 0.6;
    sleeve.castShadow = false;
    sleeve.receiveShadow = false;
    sleeve.userData.isSharedInteriorMat = true;
    wrapper.add(sleeve);
  }

  return wrapper;
}

/**
 * Replaces the procedural box body inside a VehicleRig with a realistic local GLB
 * vehicle (sedan or auto rickshaw), preserving physics bounds, headlights, sirens,
 * contact shadows, and muzzleOffset.
 */
export function attachGlbVehicleModel(
  rig: VehicleRig,
  clone: THREE.Object3D,
  measuredSize: THREE.Vector3,
  measuredCenter: THREE.Vector3,
  measuredMinY: number,
  targetLength: number,
  isPolice: boolean,
  paintHex: number | undefined,
  castShadow: boolean
): void {
  if (rig.root.userData.glbApplied) return;
  rig.root.userData.glbApplied = true;

  // Hide procedural body meshes except police siren bars and articulated hinged doors
  for (const child of rig.body.children) {
    if (
      child === rig.sirenRed ||
      child === rig.sirenBlue ||
      child === rig.doorL ||
      child === rig.doorR
    ) {
      continue;
    }
    child.visible = false;
  }
  // Hide procedural wheels (GLB includes detailed wheels)
  for (const w of rig.wheels) {
    w.visible = false;
  }

  const longest = Math.max(measuredSize.x, measuredSize.z, 0.1);
  const scale = targetLength / longest;
  const holder = new THREE.Group();
  holder.userData.isSharedGlb = true;

  clone.scale.setScalar(scale);
  clone.position.set(
    -measuredCenter.x * scale,
    -measuredMinY * scale + 0.012,
    -measuredCenter.z * scale
  );

  // Align GLB longest axis along +Z (our driving forward axis)
  if (measuredSize.x > measuredSize.z * 1.1) {
    holder.rotation.y = Math.PI * 0.5;
  }

  clone.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh;
      mesh.castShadow = castShadow;
      mesh.receiveShadow = true;
      mesh.userData.isSharedGlb = true;

      if (/Body|Paint|Chassis|Hood|Roof|Door/i.test(mesh.name)) {
        const upgradePaint = (m: THREE.Material): THREE.Material => {
          if (m instanceof THREE.MeshStandardMaterial) {
            const c = new THREE.MeshPhysicalMaterial({
              color: isPolice ? 0xf1f5f9 : paintHex !== undefined ? paintHex : m.color.getHex(),
              map: m.map,
              normalMap: m.normalMap,
              roughnessMap: m.roughnessMap,
              roughness: 0.24,
              metalness: 0.72,
              clearcoat: 0.62,
              clearcoatRoughness: 0.16,
              envMapIntensity: 1.32,
            });
            c.userData.isSharedGlbClone = true;
            return c;
          }
          return m;
        };
        if (Array.isArray(mesh.material)) mesh.material = mesh.material.map(upgradePaint);
        else if (mesh.material) mesh.material = upgradePaint(mesh.material);
      } else if (/Glass|Window|Windshield/i.test(mesh.name)) {
        const upgradeGlass = (m: THREE.Material): THREE.Material => {
          if (m instanceof THREE.MeshStandardMaterial) {
            const c = new THREE.MeshPhysicalMaterial({
              color: m.color.getHex(),
              roughness: 0.06,
              metalness: 0.92,
              clearcoat: 1.0,
              clearcoatRoughness: 0.05,
              envMapIntensity: 1.45,
              transparent: m.transparent,
              opacity: m.opacity,
            });
            c.userData.isSharedGlbClone = true;
            return c;
          }
          return m;
        };
        if (Array.isArray(mesh.material)) mesh.material = mesh.material.map(upgradeGlass);
        else if (mesh.material) mesh.material = upgradeGlass(mesh.material);
      }
    }
  });

  // Re-hook GLB wheel groups (e.g. WheelFront, WheelRL, WheelRR on auto_rickshaw.glb) so they spin while driving
  const glbWheels: THREE.Object3D[] = [];
  clone.traverse((obj) => {
    if (obj.name && /^Wheel(Front|RL|RR|FL|FR|Rear)/i.test(obj.name) && !obj.name.includes('_')) {
      glbWheels.push(obj);
    }
  });
  if (glbWheels.length >= 2) {
    rig.wheels = glbWheels;
  }

  holder.add(clone);
  rig.body.add(holder);

  if (rig.sirenRed && rig.sirenBlue) {
    const roofY = Math.max(1.42, measuredSize.y * scale + 0.06);
    rig.sirenRed.position.set(-0.28, roofY, -0.05);
    rig.sirenBlue.position.set(0.28, roofY, -0.05);
    rig.sirenRed.visible = true;
    rig.sirenBlue.visible = true;
  }

  // Align & tint hinged doors to sit flush with the scaled GLB car sides
  const doorHalfW = Math.max(0.76, (measuredSize.x * scale) * 0.5 - 0.015);
  const doorColor = isPolice ? 0xf1f5f9 : paintHex;
  for (const [door, side] of [
    [rig.doorL, -1],
    [rig.doorR, 1],
  ] as const) {
    if (!door) continue;
    door.position.x = side * doorHalfW;
    door.visible = true;
    if (doorColor !== undefined) {
      door.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh && obj.userData.isDoorPaint) {
          const mat = (obj as THREE.Mesh).material;
          if (mat instanceof THREE.MeshStandardMaterial) {
            mat.color.setHex(doorColor);
          }
        }
      });
    }
  }
}

/**
 * Computes an object's accumulated rest-pose quaternion relative to `stopRoot`
 * (independent of player yaw/position in world space).
 */
function getRelativeRestQuat(obj: THREE.Object3D, stopRoot: THREE.Object3D): THREE.Quaternion {
  const chain: THREE.Object3D[] = [];
  let cur: THREE.Object3D | null = obj;
  while (cur && cur !== stopRoot) {
    chain.push(cur);
    cur = cur.parent;
  }
  const q = new THREE.Quaternion();
  for (let i = chain.length - 1; i >= 0; i--) {
    q.multiply(chain[i].quaternion);
  }
  return q;
}

/**
 * Paints realistic matte Desi Gangster outfit colors directly onto an uncolored
 * SkinnedMesh (like character-large.glb whose COLOR_0 is pure white) using
 * dominant bone weights + vertex coordinates so the character never looks like a white dummy.
 */
function paintSkinnedHeroVertexColors(sm: THREE.SkinnedMesh): void {
  const geo = sm.geometry.clone();
  const pos = geo.getAttribute('position');
  const si = geo.getAttribute('skinIndex');
  const sw = geo.getAttribute('skinWeight');
  if (!pos || !si || !sw || !sm.skeleton) {
    return;
  }

  const bones = sm.skeleton.bones;
  const colors = new Float32Array(pos.count * 3);
  const c = new THREE.Color();

  const skinHex = 0xc98a5b;
  const hairHex = 0x16120f;
  const shadesHex = 0x10151f;
  const jacketHex = 0x2c3442;
  const teeHex = 0xd93f32;
  const denimHex = 0x27456d;
  const beltHex = 0x181716;
  const buckleHex = 0xe8b944;
  const shoeHex = 0x171a22;
  const soleHex = 0xdcdde2;

  for (let i = 0; i < pos.count; i++) {
    // Dominant bone driving this vertex
    let bestBone = si.getX(i);
    let bestW = sw.getX(i);
    const w1 = sw.getY(i);
    const w2 = sw.getZ(i);
    const w3 = sw.getW(i);
    if (w1 > bestW) {
      bestW = w1;
      bestBone = si.getY(i);
    }
    if (w2 > bestW) {
      bestW = w2;
      bestBone = si.getZ(i);
    }
    if (w3 > bestW) {
      bestBone = si.getW(i);
    }
    const bName = bones[bestBone]?.name ?? '';
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);

    let hex = jacketHex;
    if (/Foot|Toes|Shoe/i.test(bName)) {
      hex = y < 0.085 ? soleHex : shoeHex;
    } else if (/Hand|Thumb|Index/i.test(bName)) {
      hex = skinHex;
    } else if (/Head|Neck/i.test(bName)) {
      if (y > 2.84 || (y > 2.66 && z < 0.03) || (y > 2.62 && Math.abs(x) > 0.145 && z < 0.08)) {
        hex = hairHex;
      } else if (y > 2.69 && y < 2.81 && z > 0.175 && Math.abs(x) < 0.15) {
        hex = shadesHex;
      } else {
        hex = skinHex;
      }
    } else if (/UpLeg|Leg|Shin|Thigh|Calf/i.test(bName)) {
      hex = y < 0.16 ? shoeHex : denimHex;
    } else if (/Hips/i.test(bName)) {
      if (y > 1.72 && y < 1.88) {
        hex = z > 0.15 && Math.abs(x) < 0.065 ? buckleHex : beltHex;
      } else {
        hex = denimHex;
      }
    } else if (/Spine|Chest|UpperChest/i.test(bName)) {
      if (Math.abs(x) < 0.125 && z > 0.12 && y > 1.88 && y < 2.46) {
        hex = teeHex;
      } else if (y < 1.88 && y > 1.72) {
        hex = beltHex;
      } else {
        hex = jacketHex;
      }
    } else {
      hex = jacketHex;
    }

    c.setHex(hex);
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  sm.geometry = geo;
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    metalness: 0.0,
    roughness: 0.88,
    side: THREE.DoubleSide,
  });
  mat.userData.isSharedGlbClone = true;
  sm.material = mat;
}

/**
 * Replaces the placeholder rig anchor inside PlayerRig with the real rigged
 * SkinnedMesh character (character-large.glb), paints matte Desi Gangster outfit
 * vertex colors, records yaw-independent bone rest quaternions for smooth
 * procedural animation, and mounts weaponSocket upright inside RightHand.
 */
export function attachGlbWalkerToPlayerRig(
  rig: PlayerRig,
  clone: THREE.Object3D,
  animations: THREE.AnimationClip[],
  measuredSize: THREE.Vector3,
  measuredCenter: THREE.Vector3,
  measuredMinY: number,
  castShadow: boolean
): { mixer: THREE.AnimationMixer | null; walkAction: THREE.AnimationAction | null } {
  // Keep placeholder body hidden completely (zero dummy/mannequin parts)
  rig.body.visible = false;

  const targetH = 1.85;
  const scale = targetH / Math.max(0.1, measuredSize.y);
  const holder = new THREE.Group();
  holder.userData.isSharedGlb = true;

  clone.scale.setScalar(scale);
  clone.position.set(
    -measuredCenter.x * scale,
    -measuredMinY * scale,
    -measuredCenter.z * scale
  );

  // First pass: collect named bones (handle both character-large.glb UpLeg/Leg and generic Leg/Shin)
  const boneMap = new Map<string, THREE.Object3D>();
  let hasSkinnedMesh = false;

  clone.traverse((obj) => {
    if (obj.name) {
      boneMap.set(obj.name.toLowerCase(), obj);
    }

    if ((obj as THREE.SkinnedMesh).isSkinnedMesh) {
      hasSkinnedMesh = true;
      const sm = obj as THREE.SkinnedMesh;
      sm.castShadow = castShadow;
      sm.receiveShadow = true;
      sm.frustumCulled = false;
      sm.userData.isSharedGlb = true;
      if (sm.skeleton) {
        sm.skeleton.update();
        for (const b of sm.skeleton.bones) {
          if (b.name) boneMap.set(b.name.toLowerCase(), b);
        }
      }
      // If GLB material has no diffuse map (pure white vertex color model), paint Desi Gangster outfit
      const baseMat = Array.isArray(sm.material) ? sm.material[0] : sm.material;
      const hasTexture =
        baseMat instanceof THREE.MeshStandardMaterial && Boolean(baseMat.map);
      if (!hasTexture) {
        paintSkinnedHeroVertexColors(sm);
      } else if (baseMat instanceof THREE.MeshStandardMaterial) {
        const cloned = baseMat.clone();
        cloned.metalness = 0.0;
        cloned.roughness = Math.max(0.86, cloned.roughness);
        cloned.userData.isSharedGlbClone = true;
        sm.material = cloned;
      }
    } else if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh;
      mesh.castShadow = castShadow;
      mesh.receiveShadow = true;
      mesh.userData.isSharedGlb = true;
    }
  });

  const findBone = (...names: string[]): THREE.Object3D | null => {
    for (const nm of names) {
      const hit = boneMap.get(nm.toLowerCase());
      if (hit) return hit;
    }
    return null;
  };

  const hasUpLeg = Boolean(findBone('leftupleg', 'mixamorigleftupleg'));
  const foundHips = findBone('hips', 'mixamorighips');
  const foundSpine = findBone('spine', 'chest', 'torso', 'mixamorigspine');
  const foundHead = findBone('head', 'mixamorighead');
  const foundLeftArm = findBone('leftarm', 'mixamorigleftarm');
  const foundLeftForeArm = findBone('leftforearm', 'mixamorigleftforearm');
  const foundRightArm = findBone('rightarm', 'mixamorigrightarm');
  const foundRightForeArm = findBone('rightforearm', 'mixamorigrightforearm');
  const foundRightHand = findBone('righthand', 'mixamorigrighthand');
  const foundLeftLeg = hasUpLeg
    ? findBone('leftupleg', 'mixamorigleftupleg')
    : findBone('leftleg');
  const foundLeftShin = hasUpLeg
    ? findBone('leftleg', 'mixamorigleftleg')
    : findBone('leftshin');
  const foundRightLeg = hasUpLeg
    ? findBone('rightupleg', 'mixamorigrightupleg')
    : findBone('rightleg');
  const foundRightShin = hasUpLeg
    ? findBone('rightleg', 'mixamorigrightleg')
    : findBone('rightshin');

  holder.add(clone);
  rig.root.add(holder);

  // Capture exact yaw-independent rest quaternions for every bound bone relative to `clone`
  const bindings: Partial<Record<PlayerBoneKey, BonePoseBinding>> = {};
  const bindBone = (key: PlayerBoneKey, node: THREE.Object3D | null) => {
    if (!node) return;
    const parentRestWorldQuat = node.parent
      ? getRelativeRestQuat(node.parent, clone)
      : new THREE.Quaternion();
    bindings[key] = {
      bone: node,
      restLocalQuat: node.quaternion.clone(),
      parentRestWorldQuat,
      parentRestWorldQuatInv: parentRestWorldQuat.clone().invert(),
    };
  };

  bindBone('hips', foundHips);
  bindBone('spine', foundSpine);
  bindBone('head', foundHead);
  bindBone('leftArm', foundLeftArm);
  bindBone('leftForearm', foundLeftForeArm);
  bindBone('rightArm', foundRightArm);
  bindBone('rightForearm', foundRightForeArm);
  bindBone('leftLeg', foundLeftLeg);
  bindBone('leftShin', foundLeftShin);
  bindBone('rightLeg', foundRightLeg);
  bindBone('rightShin', foundRightShin);

  if (foundHips) {
    rig.hips = foundHips;
    rig.hipsRestY = foundHips.position.y;
  }
  if (foundSpine) rig.spine = foundSpine;
  if (foundHead) rig.head = foundHead;
  if (foundLeftArm) rig.leftArm = foundLeftArm;
  if (foundLeftForeArm) rig.leftForearm = foundLeftForeArm;
  if (foundRightArm) rig.rightArm = foundRightArm;
  if (foundRightForeArm) rig.rightForearm = foundRightForeArm;
  if (foundLeftLeg) rig.leftLeg = foundLeftLeg;
  if (foundLeftShin) rig.leftShin = foundLeftShin;
  if (foundRightLeg) rig.rightLeg = foundRightLeg;
  if (foundRightShin) rig.rightShin = foundRightShin;

  // Mount weaponSocket directly onto RightHand bone, compensating for GLB scale & rest roll so
  // the gun sits upright with barrel pointed straight downrange (+Z) when rightArm aims forward.
  const handNode = foundRightHand ?? foundRightForeArm;
  if (handNode) {
    rig.rightHand = handNode;
    handNode.add(rig.weaponSocket);
    const invScale = 1 / Math.max(0.05, scale);
    rig.weaponSocket.scale.setScalar(invScale);
    if (hasSkinnedMesh && foundRightHand) {
      const handRestWorld = getRelativeRestQuat(foundRightHand, clone);
      // Aimed arm uses RotX(-PI/2) * RotZ(+PI/2); pre-rotate socket by its exact inverse
      const qCancelZ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -Math.PI * 0.5);
      const qCancelX = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI * 0.5);
      const qSocketModel = qCancelZ.multiply(qCancelX);
      rig.weaponSocket.quaternion.copy(handRestWorld.clone().invert().multiply(qSocketModel));
      rig.weaponSocket.position.set(0, 0.14, 0);
    } else {
      rig.weaponSocket.position.set(0, -0.02, 0.035);
      rig.weaponSocket.rotation.set(Math.PI * 0.5, 0, 0);
    }
  }

  rig.boneBindings = bindings;
  rig.isGlbRig = true;

  if (animations.length > 0) {
    const mixer = new THREE.AnimationMixer(clone);
    const clip = animations.find((c) => /walk/i.test(c.name)) ?? animations[0];
    const walkAction = mixer.clipAction(clip);
    walkAction.play();
    walkAction.timeScale = 0;
    return { mixer, walkAction };
  }
  return { mixer: null, walkAction: null };
}

export interface MixamoRigSetup {
  mixer: THREE.AnimationMixer;
  actions: Partial<Record<PlayerFbxClipKey, THREE.AnimationAction>>;
  holder: THREE.Group;
}

/**
 * Mounts the Mixamo X Bot FBX SkinnedMesh (Beta_Surface + Beta_Joints) onto
 * PlayerRig, replaces any fallback GLB/placeholder mesh, attaches weaponSocket
 * cleanly inside mixamorigRightHand using the verified rifle-grip basis, and
 * creates a single AnimationMixer with actions for all loaded FBX clips.
 */
export function attachMixamoCharacterToPlayerRig(
  rig: PlayerRig,
  clone: THREE.Object3D,
  clips: Partial<Record<PlayerFbxClipKey, THREE.AnimationClip>>,
  measuredSize: THREE.Vector3,
  measuredCenter: THREE.Vector3,
  measuredMinY: number,
  castShadow: boolean
): MixamoRigSetup {
  // Remove any earlier fallback GLB walker holder so only the Mixamo rig renders
  for (let i = rig.root.children.length - 1; i >= 0; i--) {
    const child = rig.root.children[i];
    if (child !== rig.body && child !== rig.shadow && child.userData.isSharedGlb) {
      rig.root.remove(child);
    }
  }
  rig.body.visible = false;
  rig.boneBindings = undefined;

  const targetH = 1.85;
  const scale = targetH / Math.max(0.1, measuredSize.y);
  const holder = new THREE.Group();
  holder.userData.isSharedGlb = true;
  holder.userData.isMixamoRig = true;

  clone.scale.setScalar(scale);
  clone.position.set(
    -measuredCenter.x * scale,
    -measuredMinY * scale,
    -measuredCenter.z * scale
  );

  let rightHandBone: THREE.Object3D | null = null;
  let rightForeArmBone: THREE.Object3D | null = null;
  let hipsBone: THREE.Object3D | null = null;
  let spineBone: THREE.Object3D | null = null;
  let headBone: THREE.Object3D | null = null;

  clone.traverse((obj) => {
    const nm = obj.name || '';
    if ((obj as THREE.SkinnedMesh).isSkinnedMesh) {
      const sm = obj as THREE.SkinnedMesh;
      sm.castShadow = castShadow;
      sm.receiveShadow = true;
      sm.frustumCulled = false;
      sm.userData.isSharedGlb = true;

      if (sm.skeleton) {
        sm.skeleton.update();
        for (const b of sm.skeleton.bones) {
          const bn = b.name.toLowerCase();
          if (bn === 'mixamorigrighthand' && !rightHandBone) rightHandBone = b;
          else if (bn === 'mixamorigrightforearm' && !rightForeArmBone) rightForeArmBone = b;
          else if (bn === 'mixamorighips' && !hipsBone) hipsBone = b;
          else if (bn === 'mixamorigspine' && !spineBone) spineBone = b;
          else if (bn === 'mixamorighead' && !headBone) headBone = b;
        }
      }

      // Replace shiny default Phong FBX shader with matte Desi Gangster tactical PBR finish
      const isJoint = /joint/i.test(nm);
      const mat = new THREE.MeshStandardMaterial({
        color: isJoint ? 0x22262e : 0xb3362d,
        roughness: isJoint ? 0.62 : 0.78,
        metalness: isJoint ? 0.28 : 0.12,
      });
      mat.userData.isSharedGlbClone = true;
      sm.material = mat;
    } else if ((obj as THREE.Mesh).isMesh) {
      const m = obj as THREE.Mesh;
      m.castShadow = castShadow;
      m.receiveShadow = true;
      m.userData.isSharedGlb = true;
    }
  });

  if (hipsBone) {
    rig.hips = hipsBone;
    rig.hipsRestY = (hipsBone as THREE.Object3D).position.y;
  }
  if (spineBone) rig.spine = spineBone;
  if (headBone) rig.head = headBone;

  holder.add(clone);
  rig.root.add(holder);
  rig.mixamoHolder = holder;
  rig.isGlbRig = true;
  rig.isMixamoRig = true;

  // Mount weaponSocket directly onto mixamorigRightHand using the verified
  // rifle-aiming hand basis: weapon +X -> hand +Z, weapon +Y -> hand +X (up), weapon +Z -> hand +Y (barrel fwd).
  const handParent = (rightHandBone ?? rightForeArmBone) as THREE.Object3D | null;
  if (handParent) {
    rig.rightHand = handParent;
    handParent.add(rig.weaponSocket);
    const invScale = 1 / Math.max(0.001, scale);
    rig.weaponSocket.scale.setScalar(invScale);
    const basis = new THREE.Matrix4().makeBasis(
      new THREE.Vector3(0, 0, 1),
      new THREE.Vector3(1, 0, 0),
      new THREE.Vector3(0, 1, 0)
    );
    rig.weaponSocket.quaternion.setFromRotationMatrix(basis);
    rig.weaponSocket.position.set(3.5, 9.5, 2.0);
  }

  const mixer = new THREE.AnimationMixer(clone);
  const actions: Partial<Record<PlayerFbxClipKey, THREE.AnimationAction>> = {};
  const onceClampKeys = new Set<PlayerFbxClipKey>(['death', 'crouchEnter']);
  const onceResetKeys = new Set<PlayerFbxClipKey>([
    'jump',
    'reload',
    'hitReaction',
    'jabCross',
    'enterCar',
    'exitCar',
    'rightTurn',
  ]);

  for (const key of Object.keys(clips) as PlayerFbxClipKey[]) {
    const clip = clips[key];
    if (!clip) continue;
    const action = mixer.clipAction(clip);
    if (onceClampKeys.has(key)) {
      action.setLoop(THREE.LoopOnce, 1);
      action.clampWhenFinished = true;
    } else if (onceResetKeys.has(key)) {
      action.setLoop(THREE.LoopOnce, 1);
      action.clampWhenFinished = false;
    } else {
      action.setLoop(THREE.LoopRepeat, Infinity);
    }
    actions[key] = action;
  }

  // Start immediately in idle pose so frame 0 never shows T-pose
  const startAction = actions.idle ?? actions.aimIdle;
  if (startAction) {
    startAction.reset().play();
    mixer.update(0.016);
  }

  return { mixer, actions, holder };
}
