import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import './style.css';
import { JeepVisual } from './vehicle/JeepVisual.js';
import { VehiclePhysics } from './vehicle/VehiclePhysics.js';
import { Playground } from './world/Playground.js';
import { AudioManager } from './audio/AudioManager.js';
import { Controls } from './ui/Controls.js';

const mount = document.querySelector('#game');
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xa8d9e7);
scene.fog = new THREE.Fog(0xa8d9e7, 80, 155);

const camera = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, 0.1, 250);
camera.position.set(17, 21, 25);
camera.lookAt(0, 0, 0);

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.7));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
mount.appendChild(renderer.domElement);

scene.add(new THREE.HemisphereLight(0xeafff4, 0x71885b, 2.0));
const sun = new THREE.DirectionalLight(0xfff0d0, 2.7);
sun.position.set(-25, 42, 18);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70 });
sun.shadow.normalBias = 0.035;
scene.add(sun);

const world = new CANNON.World({ gravity: new CANNON.Vec3(0, -9.82, 0) });
world.broadphase = new CANNON.SAPBroadphase(world);
world.allowSleep = true;
world.solver.iterations = 12;
world.solver.tolerance = 0.001;
world.defaultContactMaterial.friction = 0.55;
world.defaultContactMaterial.restitution = 0.05;

const audio = new AudioManager();
const playground = new Playground(scene, world);
const jeepVisual = new JeepVisual(scene);
const vehicle = new VehiclePhysics(world, jeepVisual, audio, (intensity) => {
  if (intensity > 4) showToast(intensity > 9 ? 'HARD IMPACT' : 'COLLISION');
});
const controls = new Controls(vehicle);

let audioStarted = false;
function startAudio() {
  if (audioStarted) return;
  audio.unlock();
  audioStarted = true;
  document.querySelector('#audio-start').classList.add('hidden');
}
document.querySelector('#start-drive').addEventListener('click', startAudio);
renderer.domElement.addEventListener('pointerdown', startAudio);
window.addEventListener('keydown', startAudio, { once: true });

document.querySelector('#sound-toggle').addEventListener('click', () => {
  startAudio();
  const muted = audio.toggleMute();
  document.querySelector('#sound-toggle').textContent = muted ? 'SOUND OFF' : 'SOUND ON';
});
document.querySelector('#reset').addEventListener('click', () => {
  vehicle.reset();
  showToast('JEEP RESET');
});

let toastTimer;
function showToast(message) {
  const toast = document.querySelector('#toast');
  toast.textContent = message;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 1000);
}

const cameraOffset = new THREE.Vector3(17, 21, 25);
const cameraTarget = new THREE.Vector3();
const clock = new THREE.Clock();
const FIXED_STEP = 1 / 60;
let accumulator = 0;

function updateCamera(dt) {
  const p = vehicle.chassisBody.position;
  cameraTarget.set(p.x, p.y * 0.28, p.z);
  const desired = cameraTarget.clone().add(cameraOffset);
  camera.position.lerp(desired, 1 - Math.pow(0.001, dt));
  camera.lookAt(cameraTarget);
}

function updateTelemetry() {
  const kmh = Math.round(vehicle.chassisBody.velocity.length() * 3.6);
  document.querySelector('#speed').textContent = String(kmh).padStart(3, '0');
  const forwardSpeed = vehicle.chassisBody.vectorToLocalFrame(vehicle.chassisBody.velocity).z;
  document.querySelector('#gear').textContent = Math.abs(kmh) < 1 ? 'N' : forwardSpeed < -0.5 ? 'R' : 'D';
  document.querySelector('#drive-state').textContent = vehicle.handbrake ? 'HANDBRAKE' : kmh > 2 ? 'MOVING' : 'IDLE';
}

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  accumulator += dt;

  vehicle.update(dt);
  while (accumulator >= FIXED_STEP) {
    world.step(FIXED_STEP);
    accumulator -= FIXED_STEP;
  }
  vehicle.syncVisual();
  playground.update();
  updateCamera(dt);
  updateTelemetry();
  renderer.render(scene, camera);
}
animate();

window.addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.7));
});

window.addEventListener('beforeunload', () => {
  controls.destroy();
  audio.destroy();
});
