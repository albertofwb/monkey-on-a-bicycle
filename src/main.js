import * as THREE from 'three';
import { BGM } from './bgm.js';

// ============================================================
// 基础场景
// ============================================================
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xbfe3ff);
scene.fog = new THREE.Fog(0xbfe3ff, 45, 130);

const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 300);
const target = new THREE.Vector3(0, 1.5, 0);
// 支持 URL 参数调试取景：?dist=6&theta=0.9&phi=1.15
const QS = new URLSearchParams(location.search);
let camTheta = QS.has('theta') ? parseFloat(QS.get('theta')) : 0.72;
let camPhi = QS.has('phi') ? parseFloat(QS.get('phi')) : 1.26;
let camDist = QS.has('dist') ? parseFloat(QS.get('dist')) : 6.2;

let riderX = 0; // 整车当前 X（相机跟随用）

function updateCamera() {
  camPhi = Math.max(0.3, Math.min(Math.PI / 2 - 0.05, camPhi));
  camDist = Math.max(4, Math.min(30, camDist));
  target.set(riderX, 1.45, 0);
  camera.position.set(
    target.x + camDist * Math.sin(camPhi) * Math.sin(camTheta),
    target.y + camDist * Math.cos(camPhi),
    target.z + camDist * Math.sin(camPhi) * Math.cos(camTheta)
  );
  camera.lookAt(target);
}
updateCamera();

scene.add(new THREE.HemisphereLight(0xffffff, 0x88aa66, 0.8));
const sun = new THREE.DirectionalLight(0xfff2d9, 1.7);
sun.position.set(12, 18, 8);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -16;
sun.shadow.camera.right = 16;
sun.shadow.camera.top = 16;
sun.shadow.camera.bottom = -16;
sun.shadow.bias = -0.0015;
scene.add(sun);

// 简易轨道控制
let dragging = false, lastX = 0, lastY = 0;
renderer.domElement.addEventListener('pointerdown', e => { dragging = true; lastX = e.clientX; lastY = e.clientY; });
window.addEventListener('pointerup', () => dragging = false);
window.addEventListener('pointermove', e => {
  if (!dragging) return;
  camTheta -= (e.clientX - lastX) * 0.006;
  camPhi -= (e.clientY - lastY) * 0.006;
  lastX = e.clientX; lastY = e.clientY;
  updateCamera();
});
renderer.domElement.addEventListener('wheel', e => {
  e.preventDefault();
  camDist *= 1 + Math.sign(e.deltaY) * 0.08;
  updateCamera();
}, { passive: false });

// ============================================================
// 材质
// ============================================================
const M = {
  fur:    new THREE.MeshStandardMaterial({ color: 0x8a5a2b, roughness: 0.92 }),
  furDark:new THREE.MeshStandardMaterial({ color: 0x6d4520, roughness: 0.92 }),
  skin:   new THREE.MeshStandardMaterial({ color: 0xe0ac74, roughness: 0.85 }),
  belly:  new THREE.MeshStandardMaterial({ color: 0xf0d3a3, roughness: 0.85 }),
  eyeW:   new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35 }),
  pupil:  new THREE.MeshStandardMaterial({ color: 0x161616, roughness: 0.25 }),
  frame:  new THREE.MeshStandardMaterial({ color: 0xe23b3b, roughness: 0.45, metalness: 0.35 }),
  tire:   new THREE.MeshStandardMaterial({ color: 0x1e1e1e, roughness: 0.95 }),
  rim:    new THREE.MeshStandardMaterial({ color: 0xd8d8d8, roughness: 0.35, metalness: 0.65 }),
  spoke:  new THREE.MeshStandardMaterial({ color: 0xbbbbbb, roughness: 0.4, metalness: 0.5 }),
  seat:   new THREE.MeshStandardMaterial({ color: 0x33251a, roughness: 0.75 }),
  grip:   new THREE.MeshStandardMaterial({ color: 0x262626, roughness: 0.9 }),
  pedal:  new THREE.MeshStandardMaterial({ color: 0x4a4a4a, roughness: 0.7 }),
  grass:  new THREE.MeshStandardMaterial({ color: 0x6fae4e, roughness: 1 }),
  road:   new THREE.MeshStandardMaterial({ color: 0x585d64, roughness: 1 }),
  trunk:  new THREE.MeshStandardMaterial({ color: 0x7a5230, roughness: 0.95 }),
  leaf:   new THREE.MeshStandardMaterial({ color: 0x4c8f3c, roughness: 0.9 }),
  cloud:  new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 }),
  dash:   new THREE.MeshStandardMaterial({ color: 0xf2ead0, roughness: 0.9 }),
};

// ============================================================
// 环境：地面、道路、树、云
// ============================================================
const ground = new THREE.Mesh(new THREE.PlaneGeometry(300, 300), M.grass);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

const ROAD_LEN = 120;
const road = new THREE.Mesh(new THREE.BoxGeometry(ROAD_LEN, 0.06, 4.4), M.road);
road.position.y = 0.03;
road.receiveShadow = true;
scene.add(road);

const DASH_GAP = 2.6;
const dashGroup = new THREE.Group();
const dashGeo = new THREE.BoxGeometry(1.45, 0.07, 0.17);
const dashCount = Math.ceil(ROAD_LEN / DASH_GAP) + 1;
for (let i = 0; i < dashCount; i++) {
  const d = new THREE.Mesh(dashGeo, M.dash);
  d.position.set(-ROAD_LEN / 2 + i * DASH_GAP, 0.065, 0);
  d.receiveShadow = true;
  dashGroup.add(d);
}
scene.add(dashGroup);

const trees = [];
function makeTree(x, z, s) {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.12 * s, 0.19 * s, 1.15 * s, 7), M.trunk);
  trunk.position.y = 0.57 * s;
  trunk.castShadow = true;
  const leaf1 = new THREE.Mesh(new THREE.ConeGeometry(0.92 * s, 1.6 * s, 8), M.leaf);
  leaf1.position.y = 1.72 * s; leaf1.castShadow = true;
  const leaf2 = new THREE.Mesh(new THREE.ConeGeometry(0.72 * s, 1.3 * s, 8), M.leaf);
  leaf2.position.y = 2.52 * s; leaf2.castShadow = true;
  g.add(trunk, leaf1, leaf2);
  g.position.set(x, 0, z);
  scene.add(g);
  trees.push(g);
  return g;
}
[[-9, -7, 1.1], [-4, 7.5, 0.95], [5, -7.5, 1.05], [10, 6.5, 1.2],
 [-15, 6, 1.0], [19, 8, 1.15], [24, -6, 0.9], [-22, -8, 1.05],
 [-30, 7, 1.0], [32, -7.5, 1.1], [38, 6, 0.95]]
  .forEach(([x, z, s]) => makeTree(x, z, s));

const clouds = [];
for (let i = 0; i < 7; i++) {
  const c = new THREE.Group();
  for (let j = 0; j < 4; j++) {
    const puff = new THREE.Mesh(new THREE.SphereGeometry(1 + Math.random() * 0.9, 8, 8), M.cloud);
    puff.position.set(j * 1.25 - 1.9, Math.random() * 0.5, Math.random() * 0.7);
    c.add(puff);
  }
  c.position.set(-45 + i * 15, 12 + Math.random() * 5, -28 - Math.random() * 12);
  scene.add(c);
  clouds.push(c);
}

// ============================================================
// 自行车几何常量（车头朝 +X）
// ============================================================
const BIKE = {
  R: 0.62,          // 轮胎外缘半径（轴高就是这个值）
  tireTube: 0.075,  // 轮胎管粗
  W: 1.62,          // 轴距
  bb: new THREE.Vector3(-0.12, 0.40, 0),      // 五通（中轴）
  seatTop: new THREE.Vector3(-0.54, 1.00, 0), // 座管顶
  headBot: new THREE.Vector3(0.55, 0.86, 0),
  headTop: new THREE.Vector3(0.45, 1.14, 0),
  gripY: 0.14,      // 车把高于头管顶
  gripZ: 0.34,      // 握把半宽
  crankR: 0.26,     // 曲柄半径
  roadTop: 0.06,    // 路面上表面高度
};

function makeWheel() {
  const g = new THREE.Group();
  const tube = BIKE.tireTube;
  // 轮胎外缘 = BIKE.R（所以轴心在 y=R 时正好贴地）
  const tire = new THREE.Mesh(new THREE.TorusGeometry(BIKE.R - tube, tube, 12, 44), M.tire);
  tire.castShadow = true;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(BIKE.R - tube * 2 - 0.01, 0.032, 8, 44), M.rim);
  g.add(tire, rim);
  const spokeLen = (BIKE.R - tube * 2 - 0.02) * 2;
  for (let i = 0; i < 10; i++) {
    const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, spokeLen, 5), M.spoke);
    sp.rotation.z = (i / 10) * Math.PI * 2;
    g.add(sp);
  }
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.13, 10), M.rim);
  hub.rotation.x = Math.PI / 2;
  g.add(hub);
  return g;
}

function makeBicycle() {
  const bike = new THREE.Group();
  const { R, W, bb, seatTop, headBot, headTop } = BIKE;
  const rearAxle = new THREE.Vector3(-W / 2, R, 0);
  const frontAxle = new THREE.Vector3(W / 2, R, 0);

  const wheelF = makeWheel(); wheelF.position.copy(frontAxle);
  const wheelR = makeWheel(); wheelR.position.copy(rearAxle);
  bike.add(wheelF, wheelR);

  const tube = (a, b, r = 0.045) => {
    const dir = new THREE.Vector3().subVectors(b, a);
    const len = dir.length();
    const t = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 8), M.frame);
    t.position.copy(a).addScaledVector(dir, 0.5);
    t.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    t.castShadow = true;
    return t;
  };

  bike.add(tube(rearAxle, bb));                                     // 后下叉
  bike.add(tube(new THREE.Vector3(-W / 2, R + 0.24, 0), seatTop));  // 后上叉
  bike.add(tube(bb, seatTop));                                      // 座管
  bike.add(tube(bb, headBot));                                      // 下管
  bike.add(tube(headBot, headTop));                                 // 头管
  bike.add(tube(seatTop, headTop));                                 // 上管
  bike.add(tube(headBot, frontAxle, 0.042));                        // 前叉

  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.09, 0.26), M.seat);
  seat.position.copy(seatTop).add(new THREE.Vector3(-0.12, 0.05, 0));
  seat.castShadow = true;
  bike.add(seat);
  // 座鼻（前窄后宽的车座轮廓）
  const seatNose = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.06, 0.09), M.seat);
  seatNose.position.copy(seatTop).add(new THREE.Vector3(0.19, 0.045, 0));
  bike.add(seatNose);

  // 车把
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.16, 8), M.rim);
  stem.position.copy(headTop).add(new THREE.Vector3(0, 0.08, 0));
  bike.add(stem);
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, BIKE.gripZ * 2 + 0.06, 8), M.rim);
  bar.rotation.x = Math.PI / 2;
  bar.position.copy(headTop).add(new THREE.Vector3(0, BIKE.gripY, 0));
  bar.castShadow = true;
  bike.add(bar);
  for (const s of [-1, 1]) {
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.17, 8), M.grip);
    grip.rotation.x = Math.PI / 2;
    grip.position.copy(headTop).add(new THREE.Vector3(0, BIKE.gripY, s * BIKE.gripZ));
    bike.add(grip);
  }

  // 曲柄 + 脚踏
  const crank = new THREE.Group();
  crank.position.copy(bb);
  for (const s of [1, -1]) {
    const armMesh = new THREE.Mesh(new THREE.BoxGeometry(0.052, BIKE.crankR, 0.038), M.pedal);
    armMesh.position.set(0, s * BIKE.crankR / 2, s * 0.085);
    crank.add(armMesh);
    const pedalMesh = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.038, 0.1), M.grip);
    pedalMesh.position.set(0, s * BIKE.crankR, s * 0.13);
    crank.add(pedalMesh);
  }
  const chainring = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.024, 8, 26), M.rim);
  chainring.rotation.y = Math.PI / 2;
  crank.add(chainring);
  bike.add(crank);


  return { bike, wheelF, wheelR, crank };
}

// ============================================================
// 猴子：骨骼链 + IK 驱动
// ============================================================
const L_UPPER = 0.52;   // 上臂
const L_FORE  = 0.52;   // 前臂
const L_THIGH = 0.54;   // 大腿
const L_SHIN  = 0.54;   // 小腿

const monkeyRoot = new THREE.Group();
const rig = {};

// 一根"从关节沿 -Y 伸展"的胶囊骨骼，末端带一个小关节球
function boneSegment(len, radius, mat, jointRadius = 0) {
  const g = new THREE.Group();
  const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(radius, Math.max(0.01, len - radius * 2), 5, 10), mat);
  mesh.position.y = -len / 2;
  mesh.castShadow = true;
  g.add(mesh);
  if (jointRadius > 0) {
    const joint = new THREE.Mesh(new THREE.SphereGeometry(jointRadius, 10, 10), mat);
    joint.castShadow = true;
    g.add(joint);
  }
  return g;
}

function buildMonkey() {
  // --- 躯干（前倾的胶囊）---
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.29, 0.44, 8, 14), M.fur);
  torso.position.set(0.07, 0.32, 0);
  torso.rotation.z = -0.34;
  torso.castShadow = true;
  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.25, 14, 14), M.belly);
  belly.position.set(0.22, 0.31, 0);
  belly.scale.set(0.72, 1.02, 0.86);
  belly.rotation.z = -0.34;
  monkeyRoot.add(torso, belly);

  // 臀部（坐垫上的屁股蛋）
  const rump = new THREE.Mesh(new THREE.SphereGeometry(0.23, 12, 12), M.fur);
  rump.position.set(-0.09, 0.11, 0);
  rump.scale.set(0.95, 0.75, 1.02);
  rump.castShadow = true;
  monkeyRoot.add(rump);

  // --- 头 ---
  const head = new THREE.Group();
  head.position.set(0.17, 1.0, 0);
  head.rotation.z = -0.1;
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.4, 18, 18), M.fur);
  skull.castShadow = true;
  head.add(skull);

  const face = new THREE.Mesh(new THREE.SphereGeometry(0.34, 18, 18), M.skin);
  face.position.set(0.14, -0.01, 0);
  face.scale.set(0.62, 0.9, 0.94);
  head.add(face);

  // 眼周浅色块（让“猴脸”更明显）
  for (const s of [-1, 1]) {
    const patch = new THREE.Mesh(new THREE.SphereGeometry(0.135, 12, 12), M.skin);
    patch.position.set(0.27, 0.1, s * 0.145);
    patch.scale.set(0.55, 1.0, 1.0);
    head.add(patch);
  }

  const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 14), M.skin);
  muzzle.position.set(0.31, -0.1, 0);
  muzzle.scale.set(1.0, 0.72, 0.98);
  head.add(muzzle);

  const nostrilGeo = new THREE.SphereGeometry(0.022, 6, 6);
  for (const s of [-1, 1]) {
    const n = new THREE.Mesh(nostrilGeo, M.pupil);
    n.position.set(0.42, -0.06, s * 0.045);
    head.add(n);
  }
  const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.017, 6, 16, Math.PI), M.pupil);
  mouth.position.set(0.41, -0.15, 0);
  mouth.rotation.set(0, Math.PI / 2, Math.PI);
  head.add(mouth);

  // 眼睛
  const eyes = [];
  for (const s of [-1, 1]) {
    const eyeGroup = new THREE.Group();
    eyeGroup.position.set(0.29, 0.11, s * 0.145);
    const eyeW = new THREE.Mesh(new THREE.SphereGeometry(0.105, 12, 12), M.eyeW);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.052, 10, 10), M.pupil);
    pupil.position.set(0.08, 0, s * 0.01);
    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.017, 6, 6), M.eyeW);
    glint.position.set(0.12, 0.025, s * 0.02);
    eyeGroup.add(eyeW, pupil, glint);
    head.add(eyeGroup);
    eyes.push(eyeGroup);
  }
  rig.eyes = eyes;

  // 耳朵（小而圆，贴在头两侧偏后）
  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.05, 14), M.fur);
    ear.rotation.z = Math.PI / 2;
    ear.position.set(-0.06, 0.06, s * 0.375);
    ear.castShadow = true;
    const inner = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.06, 14), M.skin);
    inner.rotation.z = Math.PI / 2;
    inner.position.set(-0.04, 0.06, s * 0.38);
    head.add(ear, inner);
  }
  monkeyRoot.add(head);
  rig.head = head;

  // --- 手臂 ---
  function makeArm(side) {
    const shoulder = boneSegment(L_UPPER, 0.115, M.fur, 0.115);
    shoulder.position.set(0.19, 0.74, side * 0.28);
    const fore = boneSegment(L_FORE, 0.1, M.fur, 0.1);
    fore.position.y = -L_UPPER;
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), M.skin);
    hand.position.y = -L_FORE;
    hand.scale.set(1, 0.85, 1.1);
    hand.castShadow = true;
    fore.add(hand);
    shoulder.add(fore);
    monkeyRoot.add(shoulder);
    return { shoulder, fore, side };
  }
  rig.armL = makeArm(1);
  rig.armR = makeArm(-1);

  // --- 腿 ---
  function makeLeg(side) {
    const hip = boneSegment(L_THIGH, 0.125, M.fur, 0.125);
    hip.position.set(-0.09, 0.02, side * 0.17);
    const shin = boneSegment(L_SHIN, 0.105, M.fur, 0.105);
    shin.position.y = -L_THIGH;
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.075, 0.13), M.skin);
    foot.position.set(0.07, -L_SHIN + 0.02, 0);
    foot.castShadow = true;
    shin.add(foot);
    hip.add(shin);
    monkeyRoot.add(hip);
    return { hip, shin, side };
  }
  rig.legL = makeLeg(1);
  rig.legR = makeLeg(-1);

  // --- 尾巴 ---
  const tail = [];
  let parent = monkeyRoot;
  for (let i = 0; i < 7; i++) {
    const seg = new THREE.Group();
    seg.position.set(i === 0 ? -0.28 : -0.17, i === 0 ? 0.2 : 0, 0);
    const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.068 - i * 0.006, 0.15, 4, 8), M.fur);
    mesh.rotation.z = Math.PI / 2;
    mesh.position.x = -0.09;
    mesh.castShadow = true;
    seg.add(mesh);
    parent.add(seg);
    tail.push(seg);
    parent = seg;
  }
  rig.tail = tail;
}
buildMonkey();

// ============================================================
// 组装
// ============================================================
const rider = new THREE.Group();
// 整车抬到路面上表面：轮底（局部 y=0）正好压在路面顶
rider.position.y = BIKE.roadTop;
scene.add(rider);

const { bike, wheelF, wheelR, crank } = makeBicycle();
rider.add(bike);

// 猴子坐在车座上
monkeyRoot.position.set(BIKE.seatTop.x, BIKE.seatTop.y, 0);
monkeyRoot.rotation.z = 0;
rider.add(monkeyRoot);

// ---- IK 目标点（都定义在 rider 局部坐标）----
const GRIP = new THREE.Vector3(BIKE.headTop.x, BIKE.headTop.y + BIKE.gripY, 0);
const PEDAL_OFFSET = new THREE.Vector3(0, BIKE.crankR, 0);

// ============================================================
// 两骨 IK：给定起点、终点、两段长度、弯曲提示方向，求关节位置
// ============================================================
const _dir = new THREE.Vector3();
const _perp = new THREE.Vector3();
const _elbow = new THREE.Vector3();
const DOWN = new THREE.Vector3(0, -1, 0);

function twoBoneIK(from, to, L1, L2, bendHint, outJoint) {
  _dir.subVectors(to, from);
  let d = _dir.length();
  if (d < 1e-5) { outJoint.copy(from).addScaledVector(DOWN, L1); return outJoint; }
  const maxD = (L1 + L2) * 0.999;
  if (d > maxD) { d = maxD; _dir.setLength(maxD); }
  _dir.normalize();

  // 余弦定理求关节沿主轴的投影
  const cosA = (L1 * L1 + d * d - L2 * L2) / (2 * L1 * d);
  const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));

  // 弯曲平面内、垂直于主轴的偏移方向
  _perp.copy(bendHint).addScaledVector(_dir, -bendHint.dot(_dir));
  if (_perp.lengthSq() < 1e-6) _perp.set(0, 0, 1).addScaledVector(_dir, -_dir.z);
  _perp.normalize();

  outJoint.copy(from)
    .addScaledVector(_dir, L1 * cosA)
    .addScaledVector(_perp, L1 * sinA);
  return outJoint;
}

// 让骨骼 group 从 from 指向 to（点在同一坐标系下）
// parentQuat：父级累积旋转，用于把“世界方向”转成本地旋转
const _aim = new THREE.Vector3();
const _qAim = new THREE.Quaternion();
const _qParentInv = new THREE.Quaternion();
function aimBone(group, from, to, parentQuat) {
  _aim.subVectors(to, from);
  if (_aim.lengthSq() < 1e-9) return;
  _aim.normalize();
  _qAim.setFromUnitVectors(DOWN, _aim);
  if (parentQuat) {
    _qParentInv.copy(parentQuat).invert();
    group.quaternion.copy(_qParentInv).multiply(_qAim);
  } else {
    group.quaternion.copy(_qAim);
  }
}

// 手臂弯曲提示：肘部朝后下方
const ARM_BEND = new THREE.Vector3(-1, -0.55, 0);
// 腿部弯曲提示：膝盖朝正前方
const LEG_BEND = new THREE.Vector3(1, 0.15, 0);

const _shoulder = new THREE.Vector3();
const _handTarget = new THREE.Vector3();
const _hip = new THREE.Vector3();
const _footTarget = new THREE.Vector3();
const _pedalL = new THREE.Vector3();
const _pedalR = new THREE.Vector3();
const _joint = new THREE.Vector3();

// 把 rider 空间坐标原地转到 monkeyRoot 局部空间（monkeyRoot 只有平移）
function riderToMonkey(v) {
  return v.sub(monkeyRoot.position);
}

// 调试标记（?debug=1 时显示 IK 目标点）
const DEBUG = QS.get('debug') === '1';
const dbgHand = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), new THREE.MeshBasicMaterial({ color: 0xff0000 }));
const dbgElbow = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), new THREE.MeshBasicMaterial({ color: 0x00ff00 }));
if (DEBUG) {
  monkeyRoot.add(dbgHand, dbgElbow);
}

// ============================================================
// BGM 控制
// ============================================================
const bgm = new BGM({ tempo: 138 });
const bgmBtn = document.getElementById('bgm-btn');

function syncBgmButton(playing) {
  if (!bgmBtn) return;
  bgmBtn.textContent = playing ? '🔊 关闭 BGM' : '🎵 播放 BGM';
  bgmBtn.classList.toggle('playing', playing);
}
bgm.onStateChange = syncBgmButton;
syncBgmButton(false);

if (bgmBtn) {
  bgmBtn.addEventListener('click', async () => {
    if (bgm.playing) {
      bgm.userDisabled = true;
      bgm.stop();
      syncBgmButton(false);
    } else {
      bgm.userDisabled = false;
      const ok = await bgm.start();
      syncBgmButton(!!ok);
    }
  });
}

// ---- 默认播放 ----
// 浏览器要求用户手势才能出声，所以：先尝试自动起播；
// 被拦的话，第一次交互（点击/按键/滚轮/触摸）时立刻接上。
async function tryAutoplay() {
  if (QS.get('bgm') === '0') return;
  const ok = await bgm.start();
  syncBgmButton(!!ok);
}
tryAutoplay();

const KICK_EVENTS = ['pointerdown', 'keydown', 'wheel', 'touchstart'];
let kicked = false;
function kickBgm(e) {
  // 点在音乐按钮上时交给按钮自己处理，别抢
  if (e && e.target && e.target.closest && e.target.closest('#bgm-btn')) return;
  if (kicked) return;
  kicked = true;
  KICK_EVENTS.forEach(ev => window.removeEventListener(ev, kickBgm));
  // 用户主动关掉后，不会因为其他手势被重新打开
  if (bgm.playing || bgm.userDisabled) return;
  bgm.start().then(ok => syncBgmButton(!!ok)).catch(() => {});
}
KICK_EVENTS.forEach(ev => window.addEventListener(ev, kickBgm, { passive: true }));

// ============================================================
// 动画
// ============================================================
let paused = false;
window.addEventListener('keydown', e => {
  const k = e.key.toLowerCase();
  if (k === 'p') paused = !paused;
  if (k === 'm') {
    if (bgm.playing) {
      bgm.userDisabled = true;
      bgm.stop();
      syncBgmButton(false);
    } else {
      bgm.userDisabled = false;
      bgm.start().then(ok => syncBgmButton(!!ok));
    }
  }
});

const clock = new THREE.Clock();
const SPEED = 4.2;         // m/s
// 踏频 = BPM/60/2（每拍踩半圈），和 BGM 的 138 BPM 对上，看起来更带感
const CADENCE = 138 / 60 / 2;
let t = 0;
// ?t=14.2 冻结在指定时刻，方便逐帧核对
const freezeT = QS.has('t') ? parseFloat(QS.get('t')) : null;

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  if (freezeT !== null) t = freezeT;
  else if (!paused) t += dt;

  // --- 车固定在原点，环境向后滚动（永不停顿地骑）---
  rider.position.x = 0;

  // --- 车轮纯滚动：w = -v/R（绕 Z 轴）---
  const wheelAngle = -(SPEED / BIKE.R) * t;
  wheelF.rotation.z = wheelAngle;
  wheelR.rotation.z = wheelAngle;

  // --- 曲柄：与车轮同向（链条传动的牙盘/飞轮同转），所以也是负向 ---
  const crankAngle = -t * CADENCE * Math.PI * 2;
  crank.rotation.z = crankAngle;

  // --- 手臂 IK：手掌固定在握把上 ---
  for (const arm of [rig.armL, rig.armR]) {
    const s = arm.side;
    _shoulder.copy(arm.shoulder.position);
    _handTarget.set(
      GRIP.x + Math.sin(t * 1.7) * 0.012,
      GRIP.y + Math.cos(t * 1.3) * 0.012,
      s * BIKE.gripZ
    );
    riderToMonkey(_handTarget);
    twoBoneIK(_shoulder, _handTarget, L_UPPER, L_FORE, ARM_BEND, _joint);
    aimBone(arm.shoulder, _shoulder, _joint);
    aimBone(arm.fore, _joint, _handTarget, arm.shoulder.quaternion);
    if (DEBUG && s > 0) {
      dbgHand.position.copy(_handTarget);
      dbgElbow.position.copy(_joint);
      const tip = new THREE.Vector3(0, -L_FORE, 0)
        .applyQuaternion(arm.fore.quaternion)
        .applyQuaternion(arm.shoulder.quaternion)
        .add(_joint);
      const hud = document.getElementById('hud');
      if (hud) {
        hud.innerHTML = `t=${t.toFixed(2)} crankAngle=${crankAngle.toFixed(2)}<br>` +
          `rot.z=${crank.rotation.z.toFixed(2)}<br>` +
          `pedalL ${_pedalL.toArray().map(n => n.toFixed(2)).join(',')}<br>` +
          `pedalR ${_pedalR.toArray().map(n => n.toFixed(2)).join(',')}<br>` +
          `target ${_handTarget.toArray().map(n => n.toFixed(2)).join(',')}<br>` +
          `tip    ${tip.toArray().map(n => n.toFixed(2)).join(',')}<br>` +
          `err    ${tip.distanceTo(_handTarget).toFixed(3)}` +
          `<br>bgm playing=${bgm.playing} step=${bgm.step} ctx=${bgm.ctx ? bgm.ctx.state : 'null'}`;
      }
    }
  }

  // --- 腿部 IK：脚踩在踏板上 ---
  for (const leg of [rig.legL, rig.legR]) {
    const s = leg.side;
    // 踏板位置：五通 + 曲柄绕 Z 轴旋转后的偏移
    const px = BIKE.bb.x - s * Math.sin(crankAngle) * BIKE.crankR;
    const py = BIKE.bb.y + s * Math.cos(crankAngle) * BIKE.crankR;
    (s > 0 ? _pedalL : _pedalR).set(px, py, s * 0.13);
    _footTarget.set(px, py + 0.04, s * 0.13);
    riderToMonkey(_footTarget);

    _hip.copy(leg.hip.position);
    twoBoneIK(_hip, _footTarget, L_THIGH, L_SHIN, LEG_BEND, _joint);
    aimBone(leg.hip, _hip, _joint);
    aimBone(leg.shin, _joint, _footTarget, leg.hip.quaternion);
  }

  // --- 眯眼（每 4.2 秒轻松眯一下，低多边形风格比全闭更自然）---
  const blinkPhase = t % 4.2;
  const blinkScale = (blinkPhase < 0.12 || (blinkPhase > 0.18 && blinkPhase < 0.28)) ? 0.35 : 1;
  for (const eye of rig.eyes) eye.scale.y = blinkScale;

  // --- 头：轻微点头 + 左右张望 ---
  rig.head.rotation.z = -0.1 + Math.sin(crankAngle * 0.5) * 0.045;
  rig.head.rotation.y = Math.sin(t * 0.8) * 0.16;

  // --- 尾巴：波浪摆动 ---
  rig.tail.forEach((seg, i) => {
    seg.rotation.z = Math.sin(t * 2.6 - i * 0.55) * 0.16 + 0.42;
    seg.rotation.y = Math.cos(t * 2.1 - i * 0.5) * 0.13;
  });

  // --- 路面虚线向后滚动 ---
  dashGroup.position.x = -(t * SPEED) % DASH_GAP;

  // --- 树木循环：出左侧后回到右侧，制造前进感 ---
  if (!paused) {
    for (const tree of trees) {
      tree.position.x -= SPEED * dt;
      if (tree.position.x < -38) tree.position.x += 76;
    }
  }

  // --- 云漂移 ---
  for (let i = 0; i < clouds.length; i++) {
    clouds[i].position.x += dt * (0.25 + i * 0.05);
    if (clouds[i].position.x > 50) clouds[i].position.x = -50;
  }

  renderer.render(scene, camera);
}
animate();

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});
