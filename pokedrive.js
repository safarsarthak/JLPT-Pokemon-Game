/*
 * POKÉDRIVE — JLPT World
 * Three.js ES module entry point.
 *
 * Install:
 *   npm install three
 * Run with Vite (recommended), then import this file from main.js.
 *
 * Required HTML:
 *   <div id="pokedrive-root"></div>  (or change ROOT_SELECTOR below)
 *
 * Features:
 * - 3D mesh start button and falling jeep intro
 * - W/A/S/D driving, Space brake, R reset, H horn, hold Enter at a center
 * - N5 east, N4 farther east, N3 north, N2 west, N1 farther west
 * - Procedural ground noise, normal + roughness maps, custom SSS/rim/fog shaders
 * - SSAO, bloom, ACES, soft shadows, planar water reflection and animated caustics
 * - Exponential distance fog plus layered atmospheric depth (not full ray-marched volumetrics)
 * - Infinite-feeling recycled scenery with invisible play-area boundaries
 *
 * NOTE:
 * This is a self-contained gameplay foundation using procedural primitive assets.
 * Replace the primitive jeep/buildings/statues with authored GLTF assets for a
 * production-quality art pass. Configure LEVEL_URLS to match your app's real routes.
 */

import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { SSAOPass } from 'three/addons/postprocessing/SSAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const ROOT_SELECTOR = '#pokedrive-root';
const JLPT_HOME = 'https://safarsarthak.github.io/JLPT/';

// Change these once your JLPT application exposes dedicated level routes.
// Hashes are intentionally placeholders; the existing public page does not
// currently document individual N5/N4/N3/N2/N1 route URLs.
const LEVEL_URLS = {
  N5: `${JLPT_HOME}#n5`,
  N4: `${JLPT_HOME}#n4`,
  N3: `${JLPT_HOME}#n3`,
  N2: `${JLPT_HOME}#n2`,
  N1: `${JLPT_HOME}#n1`,
};

const CONFIG = {
  worldHalfSize: 190,
  boundary: 185,
  maxSpeed: 27,
  acceleration: 18,
  reverseSpeed: 10,
  drag: 2.8,
  turnRate: 2.25,
  mobilePixelRatio: 1.5,
  desktopPixelRatio: 2,
  shadows: true,
  ssao: true,
  bloom: true,
  planarReflection: true,
};

const root = document.querySelector(ROOT_SELECTOR) || document.body;
root.style.position = root === document.body ? 'relative' : 'relative';
root.style.width = '100%';
root.style.height = root === document.body ? '100vh' : '100%';
root.style.minHeight = '560px';
root.style.overflow = 'hidden';
root.style.background = '#101820';

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xb8d5e3);
scene.fog = new THREE.FogExp2(0xb8d5e3, 0.0062);

const camera = new THREE.PerspectiveCamera(54, 1, 0.1, 650);
camera.position.set(0, 7.5, 13);

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, CONFIG.desktopPixelRatio));
renderer.shadowMap.enabled = CONFIG.shadows;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
root.appendChild(renderer.domElement);

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));

let ssaoPass;
if (CONFIG.ssao) {
  ssaoPass = new SSAOPass(scene, camera, 1, 1);
  ssaoPass.kernelRadius = 12;
  ssaoPass.minDistance = 0.004;
  ssaoPass.maxDistance = 0.16;
  composer.addPass(ssaoPass);
}
if (CONFIG.bloom) {
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.48, 0.65, 0.82);
  bloom.threshold = 0.78;
  bloom.strength = 0.42;
  bloom.radius = 0.55;
  composer.addPass(bloom);
}
composer.addPass(new OutputPass());

const clock = new THREE.Clock();
const keys = new Set();
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const colliders = [];
const scenery = [];
const interactables = [];
const tempV = new THREE.Vector3();

let started = false;
let introComplete = false;
let speed = 0;
let steering = 0;
let enterHold = 0;
let activePrompt = '';
let audioContext;
let hornCooldown = 0;

const mats = {
  road: new THREE.MeshStandardMaterial({ color: 0x34383b, roughness: 0.94 }),
  roadLine: new THREE.MeshStandardMaterial({ color: 0xf4f0e6, roughness: 0.85 }),
  grass: new THREE.MeshStandardMaterial({ color: 0x608b50, roughness: 1 }),
  soil: new THREE.MeshStandardMaterial({ color: 0x8b7657, roughness: 1 }),
  white: new THREE.MeshStandardMaterial({ color: 0xf4f1e9, roughness: 0.55 }),
  red: new THREE.MeshStandardMaterial({ color: 0xd73535, roughness: 0.48 }),
  black: new THREE.MeshStandardMaterial({ color: 0x171b20, roughness: 0.35, metalness: 0.25 }),
  glass: new THREE.MeshPhysicalMaterial({ color: 0x9dc9d8, roughness: 0.12, metalness: 0.05, transparent: true, opacity: 0.72 }),
  stone: new THREE.MeshStandardMaterial({ color: 0x8d9695, roughness: 0.94 }),
  gold: new THREE.MeshStandardMaterial({ color: 0xf2c65d, metalness: 0.65, roughness: 0.28 }),
  leaf: new THREE.MeshStandardMaterial({ color: 0x397d4d, roughness: 0.9, side: THREE.DoubleSide }),
};

// ---------- Procedural material maps: noise, normal, roughness ----------
function makeNoiseMaps(size = 256) {
  const colorCanvas = document.createElement('canvas');
  const normalCanvas = document.createElement('canvas');
  const roughCanvas = document.createElement('canvas');
  [colorCanvas, normalCanvas, roughCanvas].forEach(c => { c.width = size; c.height = size; });
  const ctx = colorCanvas.getContext('2d');
  const nctx = normalCanvas.getContext('2d');
  const rctx = roughCanvas.getContext('2d');
  const image = ctx.createImageData(size, size);
  const normal = nctx.createImageData(size, size);
  const rough = rctx.createImageData(size, size);
  const field = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const v = Math.random() * 0.55 + Math.sin(x * 0.075) * 0.12 + Math.cos(y * 0.061) * 0.12;
      field[i] = v;
      const g = Math.max(0, Math.min(255, 104 + v * 65));
      image.data[i * 4] = g * 0.9;
      image.data[i * 4 + 1] = g;
      image.data[i * 4 + 2] = g * 0.78;
      image.data[i * 4 + 3] = 255;
      const dx = (Math.random() - 0.5) * 0.18;
      const dy = (Math.random() - 0.5) * 0.18;
      normal.data[i * 4] = 128 + dx * 255;
      normal.data[i * 4 + 1] = 128 + dy * 255;
      normal.data[i * 4 + 2] = 250;
      normal.data[i * 4 + 3] = 255;
      const rv = 170 + Math.random() * 70;
      rough.data[i * 4] = rv;
      rough.data[i * 4 + 1] = rv;
      rough.data[i * 4 + 2] = rv;
      rough.data[i * 4 + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  nctx.putImageData(normal, 0, 0);
  rctx.putImageData(rough, 0, 0);

  const colorMap = new THREE.CanvasTexture(colorCanvas);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  const normalMap = new THREE.CanvasTexture(normalCanvas);
  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  [colorMap, normalMap, roughnessMap].forEach(t => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(18, 18);
    t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  });
  return { colorMap, normalMap, roughnessMap };
}
const groundMaps = makeNoiseMaps();
const groundMaterial = new THREE.MeshStandardMaterial({
  color: 0xffffff,
  map: groundMaps.colorMap,
  normalMap: groundMaps.normalMap,
  normalScale: new THREE.Vector2(0.38, 0.38),
  roughnessMap: groundMaps.roughnessMap,
  roughness: 1,
});

// ---------- Lights ----------
scene.add(new THREE.HemisphereLight(0xe8f4ff, 0x61734b, 1.45));
const sun = new THREE.DirectionalLight(0xfff0d7, 3.2);
sun.position.set(-42, 68, 32);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -95;
sun.shadow.camera.right = 95;
sun.shadow.camera.top = 95;
sun.shadow.camera.bottom = -95;
sun.shadow.bias = -0.00018;
sun.shadow.normalBias = 0.025;
sun.shadow.radius = 5;
scene.add(sun);
scene.add(sun.target);

// ---------- Helpers ----------
function addMesh(geometry, material, parent, position = [0, 0, 0], cast = true, receive = true) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(...position);
  mesh.castShadow = cast;
  mesh.receiveShadow = receive;
  parent.add(mesh);
  return mesh;
}
function box(parent, size, material, pos, cast = true) {
  return addMesh(new THREE.BoxGeometry(...size), material, parent, pos, cast);
}
function cylinder(parent, rTop, rBottom, height, material, pos, segments = 16) {
  return addMesh(new THREE.CylinderGeometry(rTop, rBottom, height, segments), material, parent, pos);
}
function makeLabel(text, options = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = options.bg || '#f7f2e8';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = options.border || '#d73535';
  ctx.lineWidth = 12;
  ctx.strokeRect(6, 6, 500, 148);
  ctx.fillStyle = options.color || '#20252a';
  ctx.font = `900 ${options.fontSize || 70}px Arial`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 82, 460);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.MeshBasicMaterial({ map: texture, transparent: true, side: THREE.DoubleSide });
  return new THREE.Mesh(new THREE.PlaneGeometry(options.width || 5.4, options.height || 1.7), material);
}
function addCollider(x, z, radius, kind = 'tree') {
  const collider = { x, z, radius, kind };
  colliders.push(collider);
  return collider;
}
function makeRoad(x, z, width, length, rotation = 0) {
  const road = box(scene, [width, 0.12, length], mats.road, [x, 0.02, z], false);
  road.rotation.y = rotation;
  // Painted broken centre line.
  const count = Math.floor(length / 7);
  for (let i = 0; i < count; i++) {
    const dash = box(scene, [0.16, 0.025, 2.8], mats.roadLine,
      [x, 0.095, z - length / 2 + 4 + i * 7], false);
    dash.rotation.y = rotation;
  }
}
function makePokeball(parent, position, scale = 1) {
  const group = new THREE.Group();
  group.position.set(...position);
  group.scale.setScalar(scale);
  parent.add(group);
  const top = addMesh(new THREE.SphereGeometry(1, 32, 20, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0xe63a3a, roughness: 0.3, metalness: 0.12 }), group, [0, 0, 0]);
  const bottom = addMesh(new THREE.SphereGeometry(1, 32, 20, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0xf5f1e8, roughness: 0.3 }), group, [0, 0, 0]);
  const band = cylinder(group, 1.005, 1.005, 0.12, mats.black, [0, 0, 0], 48);
  band.rotation.x = Math.PI / 2;
  const button = addMesh(new THREE.SphereGeometry(0.25, 24, 16), mats.white, group, [0, 0, 0.98]);
  addMesh(new THREE.SphereGeometry(0.12, 20, 12), mats.black, group, [0, 0, 1.08]);
  group.rotation.x = Math.PI / 2;
  return group;
}

// ---------- Ground and connected roads ----------
const ground = addMesh(new THREE.PlaneGeometry(1200, 1200, 80, 80), groundMaterial, scene, [0, -0.14, 0], false);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;

// Raised rolling terrain edge silhouettes make the horizon feel continuous.
for (let i = 0; i < 24; i++) {
  const angle = (i / 24) * Math.PI * 2;
  const radius = 178 + Math.random() * 24;
  const hill = addMesh(new THREE.SphereGeometry(1, 18, 12),
    new THREE.MeshStandardMaterial({ color: i % 2 ? 0x73916c : 0x849d78, roughness: 1 }),
    scene, [Math.cos(angle) * radius, -8, Math.sin(angle) * radius], false);
  hill.scale.set(30 + Math.random() * 25, 17 + Math.random() * 20, 25 + Math.random() * 22);
}
makeRoad(0, 31, 13, 74);
makeRoad(53, 0, 12, 112, Math.PI / 2);
makeRoad(-53, 0, 12, 112, Math.PI / 2);
makeRoad(0, -52, 12, 112);
makeRoad(91, 0, 11, 65, Math.PI / 2);
makeRoad(-91, 0, 11, 65, Math.PI / 2);
makeRoad(127, 0, 11, 75, Math.PI / 2);
makeRoad(-127, 0, 11, 75, Math.PI / 2);

// Decorative roadside borders.
for (let z = -18; z < 68; z += 8) {
  for (const x of [-7.2, 7.2]) {
    const curb = box(scene, [0.28, 0.22, 5.5], mats.white, [x, 0.12, z], false);
  }
}

// ---------- Fountain and central signboard ----------
const fountain = new THREE.Group();
scene.add(fountain);
cylinder(fountain, 5.4, 5.8, 0.65, mats.white, [0, 0.28, 0], 48);
cylinder(fountain, 4.7, 5.0, 0.28, new THREE.MeshStandardMaterial({ color: 0x4d9eaf, roughness: 0.18, metalness: 0.1 }), [0, 0.73, 0], 48);
cylinder(fountain, 1.1, 1.5, 2.2, mats.white, [0, 1.7, 0], 24);
cylinder(fountain, 0.45, 0.8, 0.65, mats.gold, [0, 3.05, 0], 24);
const fountainBall = makePokeball(fountain, [0, 4.2, 0], 1.65);
fountainBall.rotation.z = Math.PI / 2;
const water = new THREE.Mesh(
  new THREE.CircleGeometry(4.65, 64),
  new THREE.ShaderMaterial({
    transparent: true,
    uniforms: { time: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `
      uniform float time; varying vec2 vUv;
      float hash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      void main(){
        vec2 uv=vUv*9.0;
        float wave=sin(uv.x*2.2+time*1.7)*cos(uv.y*2.8-time*1.2);
        float caustic=pow(max(0.0,sin((uv.x+uv.y)*3.0+wave*2.0+time*2.0)),7.0);
        vec3 base=mix(vec3(0.04,0.25,0.34),vec3(0.18,0.62,0.68),0.5+wave*0.18);
        base+=caustic*0.24;
        gl_FragColor=vec4(base,0.86);
      }`
  })
);
water.rotation.x = -Math.PI / 2;
water.position.y = 0.89;
fountain.add(water);

// Reflector plane sits just above the water for a planar reflection.
let fountainReflector;
if (CONFIG.planarReflection) {
  fountainReflector = new Reflector(new THREE.CircleGeometry(4.62, 64), {
    clipBias: 0.003,
    textureWidth: 512,
    textureHeight: 512,
    color: 0x789da2,
  });
  fountainReflector.rotation.x = -Math.PI / 2;
  fountainReflector.position.y = 0.88;
  fountain.add(fountainReflector);
  water.visible = false; // Reflector supplies the reflection; animated caustics are added below as rings.
  const causticOverlay = new THREE.Mesh(
    new THREE.CircleGeometry(4.55, 64),
    new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { time: { value: 0 } },
      vertexShader: `varying vec2 vUv; void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
      fragmentShader: `uniform float time; varying vec2 vUv; void main(){float a=sin(length(vUv-.5)*65.0-time*2.0)*cos(atan(vUv.y-.5,vUv.x-.5)*8.0+time);float c=pow(max(a,0.0),5.0);gl_FragColor=vec4(.42,.9,1.0,c*.18);}`
    })
  );
  causticOverlay.rotation.x = -Math.PI / 2;
  causticOverlay.position.y = 0.905;
  fountain.add(causticOverlay);
  fountain.userData.caustic = causticOverlay.material;
} else {
  fountain.userData.caustic = water.material;
}

// Central direction board.
const board = new THREE.Group();
board.position.set(0, 0, 10);
scene.add(board);
box(board, [7.5, 2.5, 0.45], mats.black, [0, 2.5, 0]);
const boardTitle = makeLabel('JLPT WORLD ROUTE MAP', { width: 7.1, height: 1.4, fontSize: 47 });
boardTitle.position.set(0, 2.55, 0.25);
board.add(boardTitle);
const boardText = makeLabel('N5 → RIGHT  |  N4 → FAR RIGHT  |  N3 → FORWARD  |  N2 → LEFT  |  N1 → FAR LEFT',
  { width: 14, height: 1.3, fontSize: 25, bg: '#fffdf7' });
boardText.position.set(0, 4.25, 0.05);
board.add(boardText);
cylinder(board, 0.18, 0.22, 2.1, mats.black, [-2.8, 1.05, 0]);
cylinder(board, 0.18, 0.22, 2.1, mats.black, [2.8, 1.05, 0]);

// Direction signs at the crossroads.
const signData = [
  { text: 'N5  →', x: 8, z: 1, rot: -Math.PI / 2 },
  { text: 'N4  →', x: 8, z: -1.5, rot: -Math.PI / 2 },
  { text: '←  N2', x: -8, z: 1, rot: Math.PI / 2 },
  { text: '←  N1', x: -8, z: -1.5, rot: Math.PI / 2 },
  { text: '↑  N3', x: 0, z: -8, rot: 0 },
];
for (const s of signData) {
  const post = cylinder(scene, 0.12, 0.16, 2.6, mats.black, [s.x, 1.3, s.z]);
  const label = makeLabel(s.text, { width: 3.5, height: 1.15, fontSize: 54 });
  label.position.set(s.x, 2.5, s.z);
  label.rotation.y = s.rot;
  scene.add(label);
}

// ---------- Pokécenters ----------
function makePokecenter(level, x, z, rotation = 0) {
  const building = new THREE.Group();
  building.position.set(x, 0, z);
  building.rotation.y = rotation;
  scene.add(building);

  // Parking forecourt.
  const lot = box(building, [25, 0.12, 19], new THREE.MeshStandardMaterial({ color: 0x777e7b, roughness: 0.95 }), [0, 0.02, 15], false);
  for (let i = -2; i <= 2; i++) {
    box(building, [0.14, 0.025, 7], mats.white, [i * 4.2, 0.1, 15], false);
  }
  // Main building, roof and red fascia.
  box(building, [17, 7, 11], mats.white, [0, 3.5, -2]);
  box(building, [18, 0.65, 11.8], mats.red, [0, 7.15, -2]);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(10.8, 3.6, 4), mats.red);
  roof.position.set(0, 9.15, -2);
  roof.rotation.y = Math.PI / 4;
  roof.scale.z = 0.75;
  roof.castShadow = true;
  building.add(roof);
  box(building, [5.3, 4.2, 0.25], mats.glass, [0, 2.6, 3.55], false);
  box(building, [2.3, 4.4, 0.3], mats.red, [-6.2, 2.6, 3.5]);
  box(building, [2.3, 4.4, 0.3], mats.red, [6.2, 2.6, 3.5]);
  const sign = makeLabel(`POKÉCENTER  ${level}`, { width: 10, height: 2.0, fontSize: 62 });
  sign.position.set(0, 5.7, 3.72);
  building.add(sign);
  makePokeball(building, [0, 8.5, 4.1], 0.85);
  // Red-and-white entry mat.
  box(building, [7, 0.08, 3.2], mats.red, [0, 0.13, 5.3], false);

  // Approach marker and interaction zone.
  const beacon = new THREE.Mesh(
    new THREE.TorusGeometry(3.2, 0.12, 8, 48),
    new THREE.MeshBasicMaterial({ color: 0xffd76b })
  );
  beacon.rotation.x = Math.PI / 2;
  beacon.position.set(0, 0.22, 9.5);
  building.add(beacon);

  interactables.push({
    level,
    position: new THREE.Vector3(x, 0, z).add(new THREE.Vector3(0, 0, 9.5).applyAxisAngle(new THREE.Vector3(0, 1, 0), rotation)),
    radius: 8.5,
    beacon,
  });
  return building;
}

// Place centers at ends of the five branches.
makePokecenter('N5', 91, 0, -Math.PI / 2);
makePokecenter('N4', 145, 0, -Math.PI / 2);
makePokecenter('N3', 0, -105, 0);
makePokecenter('N2', -91, 0, Math.PI / 2);
makePokecenter('N1', -145, 0, Math.PI / 2);

// ---------- Procedural trees, shrubs, rocks and Pokémon-inspired statues ----------
function makeTree(x, z, scale = 1) {
  const tree = new THREE.Group();
  tree.position.set(x, 0, z);
  tree.scale.setScalar(scale);
  scene.add(tree);
  cylinder(tree, 0.35, 0.55, 3.2, new THREE.MeshStandardMaterial({ color: 0x74513a, roughness: 1 }), [0, 1.6, 0], 10);
  for (let i = 0; i < 3; i++) {
    const crown = addMesh(new THREE.IcosahedronGeometry(2.2 - i * 0.35, 1),
      new THREE.MeshStandardMaterial({ color: [0x39784b, 0x4c9156, 0x2f6944][i], roughness: 0.95 }), tree,
      [0, 3.0 + i * 1.1, 0]);
    crown.scale.set(1.05, 0.9, 1.05);
  }
  tree.userData.collider = addCollider(x, z, 1.35 * scale, 'tree');
  scenery.push(tree);
  return tree;
}
function makeShrub(x, z, scale = 1) {
  const shrub = addMesh(new THREE.DodecahedronGeometry(1, 1), mats.leaf, scene, [x, 0.7 * scale, z]);
  shrub.scale.set(1.4 * scale, 0.8 * scale, 1.1 * scale);
  scenery.push(shrub);
}
function makeStoneStatue(type, x, z) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  scene.add(g);
  cylinder(g, 2.1, 2.4, 0.8, mats.stone, [0, 0.4, 0], 8);
  const body = addMesh(new THREE.IcosahedronGeometry(1.65, 1), mats.stone, g, [0, 2.35, 0]);
  body.scale.set(1, 1.25, 0.8);
  if (type === 'PIKACHU') {
    for (const sx of [-0.72, 0.72]) {
      const ear = addMesh(new THREE.ConeGeometry(0.32, 1.65, 5), mats.stone, g, [sx, 4.25, 0]);
      ear.rotation.z = sx < 0 ? 0.22 : -0.22;
    }
    for (const sx of [-0.58, 0.58]) addMesh(new THREE.SphereGeometry(0.16, 12, 10), mats.red, g, [sx, 2.9, 0.78]);
  } else if (type === 'CHARIZARD') {
    for (const sx of [-1.6, 1.6]) {
      const wing = addMesh(new THREE.ConeGeometry(1.2, 2.6, 4), mats.stone, g, [sx, 3.2, -0.15]);
      wing.rotation.z = sx < 0 ? 0.85 : -0.85;
      wing.rotation.x = Math.PI / 2;
    }
    const tail = addMesh(new THREE.ConeGeometry(0.35, 2.7, 6), mats.stone, g, [0, 1.6, -1.6]);
    tail.rotation.x = Math.PI / 2;
  } else {
    const shell = addMesh(new THREE.SphereGeometry(1.25, 18, 14), mats.stone, g, [0, 2.5, -0.55]);
    shell.scale.set(1, 0.85, 0.7);
    for (const sx of [-0.85, 0.85]) addMesh(new THREE.SphereGeometry(0.35, 12, 10), mats.stone, g, [sx, 1.25, 0.3]);
  }
  const plaque = makeLabel(type, { width: 4.2, height: 0.9, fontSize: 45 });
  plaque.position.set(0, 0.9, 2.0);
  g.add(plaque);
  return g;
}

// Tree rows flank roads but leave driving lanes and center plaza clear.
for (let z = -145; z <= 145; z += 13) {
  for (const x of [-18, -25, 18, 25]) {
    if (Math.abs(z) < 19 && Math.abs(x) < 25) continue;
    makeTree(x + (Math.random() - 0.5) * 4, z + (Math.random() - 0.5) * 3, 0.75 + Math.random() * 0.65);
  }
}
for (let x = -145; x <= 145; x += 15) {
  for (const z of [-19, 19]) {
    if (Math.abs(x) < 22) continue;
    makeTree(x + (Math.random() - 0.5) * 3, z + (Math.random() - 0.5) * 4, 0.8 + Math.random() * 0.55);
  }
}
for (let i = 0; i < 100; i++) {
  const x = (Math.random() - 0.5) * 270;
  const z = (Math.random() - 0.5) * 270;
  if (Math.abs(x) < 16 || Math.abs(z) < 16) continue;
  makeShrub(x, z, 0.5 + Math.random() * 1.1);
}
makeStoneStatue('PIKACHU', 23, -22);
makeStoneStatue('CHARIZARD', -27, -24);
makeStoneStatue('SQUIRTLE', 27, 25);

// ---------- Jeep model ----------
const car = new THREE.Group();
scene.add(car);
const chassis = new THREE.Group();
car.add(chassis);

box(chassis, [2.35, 0.55, 4.15], mats.black, [0, 1.0, 0]);
box(chassis, [2.18, 0.72, 2.55], mats.red, [0, 1.62, -0.12]);
box(chassis, [2.0, 0.15, 2.4], mats.white, [0, 2.02, -0.12]);
box(chassis, [1.9, 0.9, 1.45], mats.glass, [0, 2.45, -0.12], false);
box(chassis, [2.45, 0.18, 1.4], mats.black, [0, 3.0, -0.12]);
box(chassis, [2.4, 0.24, 0.32], mats.white, [0, 1.68, -2.05]);
box(chassis, [2.4, 0.24, 0.32], mats.white, [0, 1.68, 2.05]);
for (const sx of [-1, 1]) {
  box(chassis, [0.12, 0.85, 0.12], mats.black, [sx * 1.05, 2.35, -0.82]);
  box(chassis, [0.12, 0.85, 0.12], mats.black, [sx * 1.05, 2.35, 0.62]);
  const headlight = addMesh(new THREE.SphereGeometry(0.24, 16, 12),
    new THREE.MeshStandardMaterial({ color: 0xfff2c2, emissive: 0xffd46b, emissiveIntensity: 1.6 }), chassis,
    [sx * 0.82, 1.25, -2.12]);
  const tail = addMesh(new THREE.BoxGeometry(0.32, 0.32, 0.12), mats.red, chassis, [sx * 0.82, 1.25, 2.12]);
}
const wheels = [];
for (const sx of [-1, 1]) {
  for (const sz of [-1, 1]) {
    const wheel = new THREE.Group();
    wheel.position.set(sx * 1.25, 0.72, sz * 1.42);
    chassis.add(wheel);
    const tyre = addMesh(new THREE.CylinderGeometry(0.63, 0.63, 0.42, 24), mats.black, wheel, [0, 0, 0]);
    tyre.rotation.z = Math.PI / 2;
    const hub = addMesh(new THREE.CylinderGeometry(0.29, 0.29, 0.44, 20), mats.gold, wheel, [0, 0, 0]);
    hub.rotation.z = Math.PI / 2;
    wheels.push(wheel);
  }
}
// Spare tyre on the rear.
const spare = addMesh(new THREE.CylinderGeometry(0.57, 0.57, 0.3, 24), mats.black, chassis, [0, 1.5, 2.35]);
spare.rotation.x = Math.PI / 2;
car.position.set(0, 13, 48);
car.rotation.y = 0;
car.userData.spawn = new THREE.Vector3(0, 13, 48);
car.userData.spawnYaw = 0;
car.userData.grounded = false;
car.userData.verticalVelocity = 0;

// ---------- SSS + Fresnel rim shader patch ----------
function addSubsurfaceAndRim(material, tint = new THREE.Color(0x5aa86d)) {
  material.onBeforeCompile = shader => {
    shader.uniforms.sssTint = { value: tint };
    shader.vertexShader = shader.vertexShader.replace(
      '#include <common>',
      '#include <common>\nvarying vec3 vWorldNormal;\nvarying vec3 vWorldPosition;'
    ).replace(
      '#include <worldpos_vertex>',
      '#include <worldpos_vertex>\nvWorldPosition = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvWorldNormal = normalize(mat3(modelMatrix) * objectNormal);'
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <common>',
      '#include <common>\nuniform vec3 sssTint;\nvarying vec3 vWorldNormal;\nvarying vec3 vWorldPosition;'
    ).replace(
      '#include <output_fragment>',
      `float fresnel = pow(1.0 - max(dot(normalize(vWorldNormal), normalize(cameraPosition - vWorldPosition)), 0.0), 3.0);
       float backLight = pow(max(dot(-normalize(vWorldNormal), normalize(vec3(-0.4,0.8,0.3))), 0.0), 2.0);
       outgoingLight += sssTint * backLight * 0.16;
       outgoingLight += vec3(0.10,0.24,0.18) * fresnel * 0.24;
       #include <output_fragment>`
    );
  };
  material.needsUpdate = true;
}
addSubsurfaceAndRim(mats.leaf);

// ---------- 3D title and clickable start button ----------
const startGroup = new THREE.Group();
scene.add(startGroup);
const startPanel = box(startGroup, [8.8, 3.6, 0.35], mats.black, [0, 4.0, 0], false);
const title = makeLabel('POKÉDRIVE', { width: 8.0, height: 2.0, fontSize: 94, bg: '#f8f2e7', border: '#d73535' });
title.position.set(0, 4.75, 0.22);
startGroup.add(title);
const subtitle = makeLabel('A JLPT ADVENTURE WORLD', { width: 7.4, height: 0.85, fontSize: 37, bg: '#fffdf7' });
subtitle.position.set(0, 3.75, 0.23);
startGroup.add(subtitle);
const startButton = new THREE.Group();
startButton.position.set(0, 2.55, 0.4);
startGroup.add(startButton);
const buttonMesh = box(startButton, [4.2, 1.05, 0.3], mats.red, [0, 0, 0], false);
const buttonText = makeLabel('START ENGINE', { width: 4.0, height: 0.88, fontSize: 48, bg: '#d73535', border: '#fff7eb', color: '#ffffff' });
buttonText.position.z = 0.2;
startButton.add(buttonText);
buttonMesh.userData.startButton = true;
buttonText.userData.startButton = true;

// Place title/start in front of camera until clicked.
startGroup.position.set(0, 0, 0);
camera.position.set(0, 7, 18);
camera.lookAt(0, 3, 0);

// ---------- UI overlays ----------
const ui = document.createElement('div');
ui.style.cssText = `
 position:absolute; inset:0; pointer-events:none; color:#fff; font:600 13px/1.5 Arial,sans-serif;
 text-shadow:0 2px 5px #101820; z-index:5;
`;
root.appendChild(ui);
const hud = document.createElement('div');
hud.style.cssText = 'position:absolute;left:18px;top:16px;padding:12px 15px;border:1px solid #ffffff55;border-radius:12px;background:#111923aa;min-width:190px;display:none;';
hud.innerHTML = '<strong style="color:#ffdf83">POKÉDRIVE</strong><div id="pd-speed">SPEED  0 km/h</div><div id="pd-level">EXPLORE THE JLPT WORLD</div>';
ui.appendChild(hud);
const prompt = document.createElement('div');
prompt.style.cssText = 'position:absolute;left:50%;bottom:7%;transform:translateX(-50%);padding:12px 20px;border-radius:12px;background:#101820dd;border:1px solid #ffffff55;display:none;white-space:nowrap;text-align:center;';
ui.appendChild(prompt);
const controls = document.createElement('div');
controls.style.cssText = 'position:absolute;right:16px;bottom:16px;padding:12px 15px;border-radius:12px;background:#101820aa;border:1px solid #ffffff44;text-align:right;display:none;';
controls.innerHTML = '<b>DRIVE</b><br>W / S · Forward / Reverse<br>A / D · Steer<br>SPACE · Brake<br>R · Reset car &nbsp; H · Horn<br>Hold ENTER · Enter Pokécenter';
ui.appendChild(controls);

// ---------- Audio horn (synthesized, no external asset) ----------
function honk() {
  try {
    audioContext ||= new (window.AudioContext || window.webkitAudioContext)();
    const now = audioContext.currentTime;
    [440, 554].forEach((frequency, i) => {
      const oscillator = audioContext.createOscillator();
      const gain = audioContext.createGain();
      oscillator.type = 'square';
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.12, now + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.32);
      oscillator.connect(gain);
      gain.connect(audioContext.destination);
      oscillator.start(now + i * 0.015);
      oscillator.stop(now + 0.35);
    });
  } catch (e) {
    console.warn('Horn audio unavailable:', e);
  }
}
function resetCar() {
  car.position.copy(car.userData.spawn);
  car.rotation.y = car.userData.spawnYaw;
  car.userData.verticalVelocity = 0;
  car.userData.grounded = false;
  speed = 0;
  steering = 0;
}

// ---------- Input and click interaction ----------
window.addEventListener('keydown', event => {
  const key = event.key.toLowerCase();
  if (['w', 'a', 's', 'd', ' ', 'r', 'h', 'enter'].includes(key)) event.preventDefault();
  keys.add(key);
  if (key === 'r' && started) resetCar();
  if (key === 'h' && started && hornCooldown <= 0) {
    honk();
    hornCooldown = 0.5;
  }
});
window.addEventListener('keyup', event => keys.delete(event.key.toLowerCase()));
window.addEventListener('blur', () => keys.clear());

renderer.domElement.addEventListener('pointerdown', event => {
  const rect = renderer.domElement.getBoundingClientRect();
  pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(startGroup.children, true);
  if (hits.some(hit => hit.object.userData.startButton || hit.object.parent?.userData.startButton)) beginGame();
});

// ---------- Gameplay ----------
function beginGame() {
  if (started) return;
  started = true;
  startGroup.visible = false;
  hud.style.display = 'block';
  controls.style.display = 'block';
  resetCar();
  car.position.set(0, 13, 48);
  car.userData.spawn.set(0, 13, 48);
  car.userData.spawnYaw = 0;
  camera.position.set(0, 8, 62);
  camera.lookAt(0, 2, 42);
}
function updateCar(dt) {
  if (!started) return;

  // Drop-in physics with a springy landing.
  if (!car.userData.grounded) {
    car.userData.verticalVelocity -= 25 * dt;
    car.position.y += car.userData.verticalVelocity * dt;
    if (car.position.y <= 0.05) {
      car.position.y = 0.05;
      car.userData.grounded = true;
      car.userData.verticalVelocity = Math.abs(car.userData.verticalVelocity) > 2 ? 2.1 : 0;
    }
  } else if (car.userData.verticalVelocity > 0.1) {
    car.userData.verticalVelocity -= 14 * dt;
    car.position.y += car.userData.verticalVelocity * dt;
  } else {
    car.position.y = THREE.MathUtils.damp(car.position.y, 0.05, 9, dt);
    car.userData.verticalVelocity = 0;
  }

  const forward = keys.has('w');
  const reverse = keys.has('s');
  const braking = keys.has(' ');
  if (forward) speed += CONFIG.acceleration * dt;
  else if (reverse) speed -= CONFIG.acceleration * dt * 0.8;
  else speed = THREE.MathUtils.damp(speed, 0, CONFIG.drag, dt);
  if (braking) speed = THREE.MathUtils.damp(speed, 0, 13, dt);
  speed = THREE.MathUtils.clamp(speed, -CONFIG.reverseSpeed, CONFIG.maxSpeed);

  const steerInput = (keys.has('a') ? 1 : 0) - (keys.has('d') ? 1 : 0);
  steering = THREE.MathUtils.damp(steering, steerInput, 7, dt);
  const steerScale = THREE.MathUtils.clamp(Math.abs(speed) / 7, 0, 1);
  car.rotation.y += steering * CONFIG.turnRate * steerScale * dt * Math.sign(speed || 1);

  const old = car.position.clone();
  const direction = new THREE.Vector3(0, 0, -1).applyQuaternion(car.quaternion);
  car.position.addScaledVector(direction, speed * dt);
  car.position.x = THREE.MathUtils.clamp(car.position.x, -CONFIG.boundary, CONFIG.boundary);
  car.position.z = THREE.MathUtils.clamp(car.position.z, -CONFIG.boundary, CONFIG.boundary);

  // Circular collision proxies for trees/statues. Reverse a little on impact.
  const carRadius = 1.55;
  for (const c of colliders) {
    const dx = car.position.x - c.x;
    const dz = car.position.z - c.z;
    const min = c.radius + carRadius;
    if (dx * dx + dz * dz < min * min) {
      car.position.copy(old);
      speed *= -0.22;
      break;
    }
  }

  wheels.forEach(wheel => {
    wheel.rotation.x -= speed * dt * 1.8;
    wheel.rotation.y = steering * 0.32;
  });
  chassis.rotation.z = THREE.MathUtils.damp(chassis.rotation.z, -steering * steerScale * 0.09, 5, dt);
  chassis.rotation.x = THREE.MathUtils.damp(chassis.rotation.x, forward ? -0.025 : reverse ? 0.025 : 0, 4, dt);
  hornCooldown = Math.max(0, hornCooldown - dt);

  const speedNode = document.getElementById('pd-speed');
  if (speedNode) speedNode.textContent = `SPEED  ${Math.round(Math.abs(speed) * 3.6)} km/h`;
}
function updateCamera(dt) {
  if (!started) return;
  const behind = new THREE.Vector3(0, 6.4, 12.5).applyQuaternion(car.quaternion);
  const desired = car.position.clone().add(behind);
  camera.position.lerp(desired, 1 - Math.exp(-3.2 * dt));
  const look = car.position.clone().add(new THREE.Vector3(0, 1.7, -5).applyQuaternion(car.quaternion));
  camera.lookAt(look);
}
function updateInteractions(dt) {
  if (!started) return;
  let nearest = null;
  let nearestDistance = Infinity;
  for (const target of interactables) {
    const distance = car.position.distanceTo(target.position);
    target.beacon.material.color.setHex(distance < target.radius ? 0x5cffb0 : 0xffd76b);
    if (distance < target.radius && distance < nearestDistance) {
      nearest = target;
      nearestDistance = distance;
    }
  }
  if (nearest) {
    activePrompt = `HOLD ENTER TO ENTER JLPT ${nearest.level} POKÉCENTER`;
    prompt.style.display = 'block';
    prompt.textContent = activePrompt;
    const levelNode = document.getElementById('pd-level');
    if (levelNode) levelNode.textContent = `NEAR ${nearest.level} POKÉCENTER`;
    if (keys.has('enter')) enterHold += dt;
    else enterHold = 0;
    if (enterHold >= 0.85) {
      window.location.href = LEVEL_URLS[nearest.level] || JLPT_HOME;
      enterHold = 0;
    }
  } else {
    enterHold = 0;
    prompt.style.display = 'none';
    const levelNode = document.getElementById('pd-level');
    if (levelNode) levelNode.textContent = 'EXPLORE THE JLPT WORLD';
  }
}
function updateScenery(dt, elapsed) {
  // Animated water caustics.
  if (fountain.userData.caustic) fountain.userData.caustic.uniforms.time.value = elapsed;
  fountainBall.rotation.y += dt * 0.28;

  // Recycle decorative trees outside the visible play area to sustain the
  // endless-world illusion. The hard invisible boundary keeps the car in-bounds.
  for (const obj of scenery) {
    if (obj.position.distanceTo(car.position) > 225) {
      const angle = Math.random() * Math.PI * 2;
      const radius = 185 + Math.random() * 28;
      obj.position.set(
        car.position.x + Math.cos(angle) * radius,
        obj.position.y,
        car.position.z + Math.sin(angle) * radius
      );
      if (obj.userData.collider) {
        obj.userData.collider.x = obj.position.x;
        obj.userData.collider.z = obj.position.z;
      }
    }
  }
}

// ---------- Responsive rendering ----------
function resize() {
  const width = root.clientWidth || window.innerWidth;
  const height = root.clientHeight || window.innerHeight;
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.setSize(width, height);
  composer.setSize(width, height);
  const ratio = window.innerWidth < 760 ? CONFIG.mobilePixelRatio : CONFIG.desktopPixelRatio;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, ratio));
}
window.addEventListener('resize', resize);
resize();

// ---------- Render loop ----------
let elapsed = 0;
function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.033);
  elapsed += dt;

  if (started) {
    updateCar(dt);
    updateCamera(dt);
    updateInteractions(dt);
    updateScenery(dt, elapsed);
  } else {
    startGroup.rotation.y = Math.sin(elapsed * 0.35) * 0.035;
    startButton.position.y = 2.55 + Math.sin(elapsed * 1.8) * 0.08;
    camera.lookAt(0, 3, 0);
  }

  composer.render();
}
animate();

// Expose a tiny control surface for debugging/integration.
window.PokeDrive = {
  start: beginGame,
  reset: resetCar,
  setLevelUrl(level, url) {
    if (LEVEL_URLS[level]) LEVEL_URLS[level] = url;
  },
  getState() {
    return {
      started,
      speed,
      position: car.position.toArray(),
      nearestCenter: activePrompt,
    };
  },
};

console.info('PokéDrive initialised. Configure LEVEL_URLS to match your JLPT app routes.');
