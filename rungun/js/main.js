// 쿵덕 런앤건: 고양이 한 마리를 골라 달리며 무기를 키우고 청소기 대마왕을 물리친다
import * as THREE from 'three';
import { FOG, Label } from './toon.js';
import { createCat, CATS } from './cat.js';
import { loadGlbCat, buildGlbCat } from './glbcat.js';
import { WEAPONS, buildWeapon, shotGeometry, SHOT_COLOR } from './weapons.js';
import { createMouse, createRobot, createBoss, createBossGlb, createMouseKing, createDrone, createGateHalf, createCrate, createWall, createBarrel, createFish, createCoin, buildWorld, createCloud, WORLD_TAIL } from './models.js';
import { InstPool, Particles, createMuzzleFlash, Rings } from './fx.js';
import { initAudio, sfx, audio, music } from './audio.js';
import { VEHICLES, vehicleFor, createVehiclePickup } from './vehicles.js';
import { Swarm } from './swarm.js';
import { Army, ARMY_MAX, ALLY_DPS, ALLY_WEAPONS, allyRank, allyPower } from './army.js';
import { track, trackMax, tickMissions, onMissionDone, saveMissions, dailyList, achList, claimable, claimDaily, claimAch } from './missions.js';
import { initRank, rankState, renderRank, submitScore, renameMine, getName, setName, myRank } from './rank.js';

const RW = 4;           // 도로 반폭
const MOVE_W = 3.4;     // 주인공이 움직일 수 있는 폭
// 길을 4칸으로 나눈 줄 (방향키 한 번에 한 칸)
const ROAD_LANES = [-3.15, -1.05, 1.05, 3.15];
const RUN_SPEED = 11; // 구간이 오를수록 빨라진다 (runSpeed())
const SP = 1.35; // 빨라진 만큼 장애물 사이 간격도 벌린다
// 지금은 3D 모델이 있는 쿵만 플레이 (노덕 모델이 생기면 'nodeok'을 다시 넣는다)
const PLAYABLE = ['kung'];
const HERO_SCALE = 0.85; // 광고처럼 캐릭터를 작게, 길과 생쥐 떼가 넓게 보이게
const HIT_R = 0.4; // 총알이 맞는 판정 반경
const $ = (id) => document.getElementById(id);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp;

// ---------- 렌더러 ----------
const canvas = $('game');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
} catch (e) {
  $('nogl').hidden = false; $('menu').hidden = true;
  throw e;
}
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(FOG.color, FOG.near, FOG.far);

// 하늘 돔
const sky = new THREE.Mesh(new THREE.SphereGeometry(300, 32, 16), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false,
  uniforms: { top: { value: new THREE.Color('#5fb4ff') }, bottom: { value: FOG.color } },
  vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: 'uniform vec3 top; uniform vec3 bottom; varying vec3 vP; void main(){ float h = clamp(normalize(vP).y * 2.2, 0.0, 1.0); gl_FragColor = vec4(mix(bottom, top, pow(h, 0.8)), 1.0); }',
}));
scene.add(sky);

const hemi = new THREE.HemisphereLight('#ffffff', '#8bb57c', 1.3);
scene.add(hemi);
const sun = new THREE.DirectionalLight('#fff3dc', 2.1);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 24, bottom: -8, near: 1, far: 70 });
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
scene.add(sun, sun.target);

const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 600);
let camDist = 1, baseFov = 60;
function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  const asp = w / h;
  const want = Math.tan(THREE.MathUtils.degToRad(30)) / asp; // 가로로 보여야 할 폭
  const vfov = clamp(THREE.MathUtils.radToDeg(2 * Math.atan(want)), 50, 76);
  camera.fov = baseFov = vfov; camera.aspect = asp;
  camDist = clamp(want / Math.tan(THREE.MathUtils.degToRad(vfov / 2)), 1, 1.25);
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

// ---------- 저장 ----------
const SAVE_KEY = 'kungdeok_rungun_v1';
const save = { coins: 0, cat: 'kung', up: { dmg: 0, rate: 0, hp: 0, army: 0 }, bestScore: 0 };
try {
  const s = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null');
  if (s && s.up) Object.assign(save, s, { up: Object.assign(save.up, s.up) });
} catch (e) { /* 저장소 없음 */ }
const persist = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { /* 무시 */ } saveMissions(); };
const UPS = [
  { key: 'dmg', name: '공격력', desc: (l) => `+${l * 15}%` },
  { key: 'rate', name: '연사', desc: (l) => `+${l * 12}%` },
  { key: 'hp', name: '체력', desc: (l) => `+${l * 15}%` },
  // 병사 등급: 올릴 때마다 병사 무기가 바뀐다 (마지막 무기 다음부터는 화력 +10%씩)
  {
    key: 'army', name: '병사 등급', cost: (l) => Math.round(upCost(l) * 1.4),
    desc: (l) => { const w = ALLY_WEAPONS[allyRank(l)].name, extra = l - (ALLY_WEAPONS.length - 1); return extra > 0 ? `${w} +${extra * 10}%` : w; },
  },
];
// 강화 비용: 50 → 75 → 113 → 169 → 253 → 380 … (단계마다 1.5배)
const upCost = (l) => Math.round(50 * Math.pow(1.5, l));

// ---------- 공용 효과 ----------
const particles = new Particles(scene);
const rings = new Rings(scene);
const shotPools = {};
for (const k of ['water', 'laser', 'yarn', 'leaf', 'rocket', 'shell', 'missile', 'rail', 'hmissile', 'plasma']) {
  shotPools[k] = new InstPool(scene, shotGeometry(k), new THREE.MeshBasicMaterial({ color: SHOT_COLOR[k] }), 160);
}
const swarm = new Swarm(scene);
// 아군 고양이 부대와 그 총알, 머리 위 숫자
const army = new Army(scene);
// 병사 무기별 총알
Object.assign(SHOT_COLOR, { ally: '#7fd4ff', allyYarn: '#ff9f43', allyLaser: '#ff5ad1', allyPellet: '#8dff7a', allyRocket: '#ffc928' });
shotPools.ally = new InstPool(scene, new THREE.SphereGeometry(0.12, 6, 4), new THREE.MeshBasicMaterial({ color: SHOT_COLOR.ally }), 400);
shotPools.allyYarn = new InstPool(scene, new THREE.IcosahedronGeometry(0.11, 0), new THREE.MeshBasicMaterial({ color: SHOT_COLOR.allyYarn }), 400);
shotPools.allyLaser = new InstPool(scene, new THREE.BoxGeometry(0.07, 0.07, 0.9), new THREE.MeshBasicMaterial({ color: SHOT_COLOR.allyLaser }), 300);
shotPools.allyPellet = new InstPool(scene, new THREE.SphereGeometry(0.09, 5, 4), new THREE.MeshBasicMaterial({ color: SHOT_COLOR.allyPellet }), 400);
shotPools.allyRocket = new InstPool(scene, shotGeometry('missile'), new THREE.MeshBasicMaterial({ color: SHOT_COLOR.allyRocket }), 120);
const armyLabel = new Label({ w: 256, h: 128, size: 92, color: '#bfe6ff', stroke: '#123a8a' });
const armyTag = armyLabel.sprite(1.3, 0.65);
armyTag.renderOrder = 8; armyTag.visible = false; scene.add(armyTag);
const muzzle = createMuzzleFlash();
scene.add(muzzle);
// 속도선: 달릴 때 양옆으로 휙휙 지나가는 흰 줄
const SPEED_LINES = 46;
const speedLines = new InstPool(scene, new THREE.BoxGeometry(0.06, 0.06, 1), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.55, depthWrite: false }), SPEED_LINES);
speedLines.mesh.renderOrder = 7;
function updateSpeedLines(dt) {
  const it = speedLines.items, on = state === 'play' && speed > RUN_SPEED * 0.6;
  if (on) while (it.length < SPEED_LINES) {
    const side = Math.random() < 0.5 ? -1 : 1;
    it.push({ p: V(heroX * 0.5 + side * (2.2 + Math.random() * 6), 0.4 + Math.random() * 4.5, heroZ + 8 + Math.random() * 40), sz: 2 + Math.random() * 3, s: 1, k: 0.9 + Math.random() * 0.8 });
  }
  for (let i = it.length - 1; i >= 0; i--) {
    const l = it[i];
    l.p.z -= speed * l.k * dt; // 주인공보다 더 빨리 뒤로 흘러간다
    if (l.p.z < heroZ - 4 || !on) { it[i] = it[it.length - 1]; it.pop(); }
  }
  speedLines.mesh.material.opacity = clamp((speed - RUN_SPEED * 0.5) / RUN_SPEED * 1.4, 0, 0.7);
  speedLines.flush();
}
let dustT = 0;
const dustGeo = new THREE.IcosahedronGeometry(0.55, 1);
const dustMat = new THREE.MeshToonMaterial({ color: '#8d827a' });
const markGeo = new THREE.RingGeometry(0.8, 1.05, 32).rotateX(-Math.PI / 2);

// 구름
const rndC = mulberry(7);
const clouds = [];
for (let i = 0; i < 14; i++) {
  const c = createCloud(rndC);
  c.position.set((rndC() - 0.5) * 120, 20 + rndC() * 14, rndC() * 500 - 40);
  c.scale.setScalar(1.5 + rndC() * 1.5);
  scene.add(c); clouds.push(c);
}

function mulberry(a) {
  return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// ---------- 상태 ----------
let state = 'menu';      // menu | intro | play | boss | win | dead | result
let menuCats = {}, hero = null, worlds = [], boss = null;
let ents = [], dusts = [], coins = [];
let heroX = 0, targetX = 0, heroZ = 0, speed = 0, len = 300;
// 끝없이 달리기: 구간(phase)마다 길을 새로 붙이고, 구간 끝에서 보스가 나온다
let phase = 1, segZ0 = 0, runSeed = 1, bonusScore = 0, bossKills = 0;
let exp = null; // 적 체력을 정할 때 쓰는 '예상 화력' (구간을 넘어도 이어진다)
const score = () => Math.floor(heroZ) + bonusScore;
let hp = 100, hpMax = 100, invuln = 0, shake = 0, fireT = 0, muzzleT = 0;
let runCoins = 0, stateT = 0, introT = 0, time = 0, bossAtk = 2;
let ride = null; // 타고 있는 탈것 { def, m, armor, max, fireT }
const stats = { tier: 0, dmg: 1, rate: 1, range: 20 };
const camPos = V(0, 2, 5), camLook = V(0, 0.8, 0);

function catDmgMul() { return (1 + 0.15 * save.up.dmg) * (hero && hero.kind === 'nodeok' ? 1.3 : 1); }
function catRateMul() { return (1 + 0.12 * save.up.rate) * (hero && hero.kind === 'kung' ? 1.35 : 1); }
function weaponDps(tier, dmg, rate) {
  const w = WEAPONS[tier];
  // 꿰뚫는 무기는 생쥐 떼에 훨씬 세니 적 체력도 그만큼 따라온다
  return w.dmg * w.pellets * (w.pellets > 1 ? 0.7 : 1) * w.rate * dmg * rate * (w.splash ? 1.5 : 1) * (w.pierce ? 1.6 : 1);
}

// ---------- 레벨 만들기 ----------
const STAT_NAME = { dmg: '공격', rate: '연사', range: '사거리', army: '병사' };
const STAT_LONG = { dmg: '공격력', rate: '연사 속도', range: '사거리', army: '병사' };
function valText(g) {
  if (g.mul) return `×${g.mul}`;
  const v = Math.round(g.v); return `${v >= 0 ? '+' : ''}${v}${g.stat === 'range' || g.stat === 'army' ? '' : '%'}`;
}
function gateText(g) {
  if (g.stat === 'army') return `병사 ${valText(g)}`;
  const v = Math.round(g.v);
  const sign = v >= 0 ? '+' : '';
  return g.stat === 'range' ? `${STAT_NAME.range} ${sign}${v}` : `${STAT_NAME[g.stat]} ${sign}${v}%`;
}

const runSpeed = () => RUN_SPEED + Math.min(phase - 1, 8) * 0.5;
function genSegment(lv) {
  const rnd = mulberry(runSeed + lv * 7919);
  const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
  const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
  // 구간이 오를수록 가파르게 (강화를 많이 해도 언젠가는 막히게)
  const diff = 0.95 + lv * 0.2 + lv * lv * 0.024;
  const L = (230 + Math.min(lv, 8) * 10) * SP;
  // 탈것을 탄 뒤로는 탈것 화력 일부(부서질 수도 있으니 절반)를 더해서 적 체력을 정한다
  // 병사는 강을 건너며 꽤 잃으니 예상 병사 수의 일부만 넣는다
  exp.army = Math.min(ARMY_MAX, exp.army * 0.5);
  // 병사를 모은 만큼 실제로 세지게: 적 체력은 예상 병사 화력의 일부만 따라온다
  const armyMul = () => 1 + Math.min(exp.army, 160) * ALLY_DPS * 0.25;
  const dps = () => weaponDps(exp.tier, exp.dmg, exp.rate) * (1 + exp.ride) * armyMul();
  const rideDef = vehicleFor(lv);
  let rideAt = rideDef ? L * 0.27 : Infinity;
  const specs = [];
  const crateAt = (lv === 1 ? [0.14, 0.38, 0.6, 0.8] : [0.36, 0.72]).map((f) => f * L);
  let ci = 0, z = 22, last = '';
  const goodStat = () => {
    const stat = ['dmg', 'rate', 'range'][ri(0, 2)];
    return { stat, v: stat === 'range' ? ri(2, 4) : ri(2, 6) * 5 };
  };
  const badStat = () => { const stat = rnd() < 0.5 ? 'dmg' : 'rate'; return { stat, v: -ri(2, 4) * 5 }; };
  const applyExp = (g) => {
    if (g.stat === 'dmg') exp.dmg *= 1 + g.v / 100;
    else if (g.stat === 'rate') exp.rate *= 1 + g.v / 100;
    else if (g.stat === 'army') exp.army = g.mul ? exp.army * 1.6 + 3 : exp.army + g.v;
  };
  // 병사 게이트: +N, 가끔 ×2 / 나쁜 쪽은 -N
  const armySide = (good) => good
    ? (lv >= 2 && rnd() < 0.2 ? { stat: 'army', mul: 2, v: 2 } : { stat: 'army', v: ri(4, 9) + lv * 2 })
    : { stat: 'army', v: -(ri(4, 8) + lv * 2) };
  // 게이트 하나 (길 곳곳에 따로따로 선다). 노란 띠 게이트는 쏠수록 숫자가 오른다
  const gate = (gz, x, w, kind) => {
    let side;
    if (kind === 'shoot') { const stat = rnd() < 0.5 ? 'dmg' : 'rate'; side = { stat, v: -ri(3, 7) * 5, shoot: true, step: Math.max(1, dps() * 0.05), prog: 0 }; }
    else if (rnd() < 0.42) side = armySide(kind === 'good');
    else side = kind === 'good' ? goodStat() : badStat();
    specs.push({ type: 'gates', z: gz, sides: [{ ...side, x, w }] });
    return side;
  };
  // 생쥐 강: x0~x1 폭으로 depth 만큼 빽빽하게 (수백 마리)
  const mouseHp = () => Math.max(1, +(dps() * 0.03 * diff).toFixed(1));
  const river = (rz, x0, x1, depth, spd = 1.6) => specs.push({ type: 'swarm', z: rz, x0, x1, depth, hp: mouseHp(), spd });
  const riverDepth = () => Math.min(40, 9 + lv * 3 + ri(0, 8));
  const LANES = { left: [-3.7, -0.5], mid: [-1.7, 1.7], right: [0.5, 3.7] };
  // 구간 시작마다 병사 게이트 하나 (처음엔 부대가 없으니 꼭 먹고 가게)
  {
    const g = { stat: 'army', v: 5 + lv * 2 };
    specs.push({ type: 'gates', z: 11, sides: [{ ...g, x: rnd() < 0.5 ? ROAD_LANES[1] : ROAD_LANES[2], w: 1.9 }] });
    applyExp(g);
  }
  while (z < L - 16) {
    if (z >= rideAt) {
      rideAt = Infinity;
      const x = rnd() < 0.5 ? ROAD_LANES[1] : ROAD_LANES[2];
      specs.push({ type: 'ride', z: z + 4, x, def: rideDef });
      exp.ride = rideDef.share * 0.5;
      river(z + 12, x > 0 ? -3.7 : -0.3, x > 0 ? 0.3 : 3.7, 8);
      z += 26 * SP; last = 'ride';
      continue;
    }
    if (ci < crateAt.length && z >= crateAt[ci]) {
      ci++;
      const x = rnd() < 0.5 ? -2 : 2;
      specs.push({ type: 'crate', z, x, hp: Math.round(dps() * 1.1 * diff + 10), tier: exp.tier + 1 });
      river(z + 3, x > 0 ? -3.7 : 0.2, x > 0 ? -0.2 : 3.7, 7);
      if (exp.tier >= WEAPONS.length - 1) exp.dmg *= 1.2; else exp.tier++;
      z += 22 * SP; last = 'crate';
      continue;
    }
    const r = rnd();
    let type = r < 0.38 ? 'river' : r < 0.6 ? 'gates' : r < 0.72 ? 'flood' : r < 0.86 ? 'wall' : 'barrels';
    if (type === last && type !== 'river') type = 'river';
    last = type;
    const d = dps();
    if (type === 'river') {
      // 한 차선을 덮은 생쥐 강 + 옆 차선엔 게이트들
      const lane = pick(['left', 'mid', 'right']);
      const [x0, x1] = LANES[lane], depth = riverDepth();
      river(z, x0, x1, depth);
      const free = lane === 'left' ? [ROAD_LANES[2], ROAD_LANES[3]] : lane === 'right' ? [ROAD_LANES[0], ROAD_LANES[1]] : [ROAD_LANES[0], ROAD_LANES[3]];
      // 같은 차선 게이트는 줄줄이 다 지나갈 수 있으니 좋은 게이트는 전부 예상 화력에 넣는다
      const ng = ri(1, 3);
      for (let i = 0; i < ng; i++) {
        const gx = pick(free);
        const g = gate(z + 3 + (i / Math.max(1, ng - 1)) * Math.max(0, depth - 6), gx, 1.8, rnd() < 0.7 ? 'good' : rnd() < 0.5 ? 'shoot' : 'bad');
        if (g.v > 0) applyExp(g); else if (g.shoot) applyExp({ stat: g.stat, v: 15 });
      }
      if (rnd() < Math.min(0.85, 0.25 + lv * 0.12)) specs.push({ type: 'wave', z: z + depth + 4, x: (x0 + x1) / 2, n: lv >= 4 && rnd() < 0.5 ? 2 : 1, kind: 'brute', hp: Math.round(d * 0.9 * diff) });
      if (lv >= 2 && rnd() < Math.min(0.7, 0.2 + lv * 0.1)) specs.push({ type: 'wave', z: z + depth + 8, x: 0, n: ri(2, 3 + Math.floor(lv / 3)), kind: 'robot', hp: Math.round(d * 0.32 * diff) });
      z += depth + 14;
      continue;
    } else if (type === 'gates') {
      // 게이트가 길 곳곳에 흩어져 있다 (좋은 것, 나쁜 것, 쏘면 오르는 것)
      const n = ri(2, 4);
      const xs = [...ROAD_LANES].sort(() => rnd() - 0.5).slice(0, n);
      // 흩어진 게이트는 줄 바꿔 가며 여러 개를 먹을 수 있다
      xs.forEach((gx, i) => {
        const g = gate(z + i * 3.2 + ri(0, 1) * 2, gx, 1.7, rnd() < 0.55 ? 'good' : rnd() < 0.45 ? 'shoot' : 'bad');
        if (g.v > 0) applyExp(g); else if (g.shoot) applyExp({ stat: g.stat, v: 15 });
      });
    } else if (type === 'flood') {
      // 길 전체를 덮는 생쥐 떼 (짧고 넓게)
      river(z + 4, -3.8, 3.8, Math.min(16, 5 + lv * 1.5 + ri(0, 3)), 2.2);
    } else if (type === 'wall') {
      if (rnd() < 0.65) {
        const left = rnd() < 0.5;
        specs.push({ type: 'wall', z, x0: left ? -RW : 0, x1: left ? 0 : RW, hp: Math.round(d * (0.9 + rnd() * 0.9) * diff + 10) });
        river(z + 4, left ? 0.3 : -3.7, left ? 3.7 : -0.3, 8);
      } else {
        specs.push({ type: 'wall', z, x0: -RW, x1: RW, hp: Math.round(d * 1.0 * diff + 10) });
      }
    } else {
      // 드럼통을 쏘면 주변 떼가 한꺼번에 날아간다
      const n = ri(3, 5);
      river(z, -3.8, 3.8, 10, 1.4);
      for (let i = 0; i < n; i++) specs.push({ type: 'barrel', z: z + 1 + rnd() * 8, x: (rnd() - 0.5) * 6.4, hp: Math.max(4, Math.round(d * 0.25)) });
    }
    if (rnd() < 0.12) specs.push({ type: 'fish', z: z + 11, x: rnd() < 0.5 ? -2.3 : 2.3 });
    z += (20 + rnd() * 7) * SP;
  }
  // 보스 체력: 게이트를 잘 골랐을 때 화력의 80% 기준
  const mult = exp.dmg * exp.rate * 0.8;
  const bossHp = Math.round(weaponDps(exp.tier, 1, 1) * mult * (7 + lv * 1.1) * diff * (rideDef ? 1 + rideDef.share * 0.8 : 1) * (1 + (armyMul() - 1) * 0.6));
  return { L, specs, bossHp, diff, rnd, minionHp: mouseHp() };
}

// ---------- 생성 / 정리 ----------
function disposeTree(o) {
  o.traverse((n) => {
    if (n.geometry && n.geometry !== dustGeo && n.geometry !== markGeo) n.geometry.dispose();
  });
}
function clearLevel() {
  for (const e of ents) { scene.remove(e.obj); disposeTree(e.obj); }
  ents = [];
  clearBossFx();
  for (const c of coins) scene.remove(c.mesh);
  coins = [];
  for (const w of worlds) { scene.remove(w); disposeTree(w); }
  worlds = [];
  if (boss) { scene.remove(boss.model.root); disposeTree(boss.model.root); boss = null; }
  dismount(false);
  for (const k in shotPools) shotPools[k].clear();
  swarm.clear(); swarmQueue = []; army.clear(); armyTag.visible = false;
  particles.pool.clear(); rings.clear();
}

// 새 판: 첫 구간부터
function newRun() {
  clearLevel();
  phase = 1; bonusScore = 0; bossKills = 0;
  runSeed = (Math.random() * 1e9) | 0;
  exp = { tier: 0, dmg: 1, rate: 1, ride: 0, army: 0 };
  spawnSegment(0);
}
// z0부터 구간 하나를 붙인다 (길, 장애물, 끝의 보스)
function spawnSegment(z0) {
  const lv = genSegment(phase);
  segZ0 = z0; len = z0 + lv.L;
  const w = buildWorld(lv.L, lv.rnd, z0 === 0 ? -40 : WORLD_TAIL);
  w.position.z = z0;
  scene.add(w); worlds.push(w);
  while (worlds.length > 2) { const o = worlds.shift(); scene.remove(o); disposeTree(o); }
  for (const s of lv.specs) s.z += z0;
  for (const s of lv.specs) {
    if (s.type === 'gates') {
      const obj = new THREE.Group(); obj.position.z = s.z;
      const halves = s.sides.map((side) => {
        const h = createGateHalf(side.w);
        h.group.position.x = side.x;
        h.setStyle(side.v >= 0, !!side.shoot, side.stat === 'army');
        h.label.lines(STAT_LONG[side.stat], valText(side));
        obj.add(h.group);
        return h;
      });
      ents.push({ type: 'gates', z: s.z, sides: s.sides, halves, obj, done: false, fade: 1 });
      scene.add(obj);
    } else if (s.type === 'crate') {
      const m = createCrate();
      m.group.scale.setScalar(0.8);
      m.group.position.set(s.x, 0, s.z);
      m.label.set(s.hp);
      const icon = buildWeapon(Math.min(WEAPONS.length - 1, s.tier));
      icon.group.scale.setScalar(1.7); icon.group.rotation.y = Math.PI / 2;
      m.icon.add(icon.group);
      ents.push({ type: 'crate', x: s.x, z: s.z, hp: s.hp, max: s.hp, m, obj: m.group, hw: 0.7, hd: 0.7 });
      scene.add(m.group);
    } else if (s.type === 'wall') {
      const w = s.x1 - s.x0;
      const m = createWall(w - 0.1);
      m.group.position.set((s.x0 + s.x1) / 2, 0, s.z);
      m.label.set(s.hp);
      ents.push({ type: 'wall', x: (s.x0 + s.x1) / 2, z: s.z, x0: s.x0, x1: s.x1, hp: s.hp, max: s.hp, m, obj: m.group, hw: w / 2, hd: 0.45 });
      scene.add(m.group);
    } else if (s.type === 'barrel') {
      const m = createBarrel();
      m.group.scale.setScalar(0.8);
      m.group.position.set(s.x, 0, s.z); m.label.set(s.hp);
      ents.push({ type: 'barrel', x: s.x, z: s.z, hp: s.hp, max: s.hp, m, obj: m.group, hw: 0.42, hd: 0.42 });
      scene.add(m.group);
    } else if (s.type === 'swarm') {
      swarmQueue.push(s); // 가까워지면 그때 만든다 (한 번에 수천 마리를 만들지 않게)
    } else if (s.type === 'ride') {
      const pk = createVehiclePickup(s.def);
      pk.group.position.set(s.x, 0, s.z);
      ents.push({ type: 'ride', x: s.x, z: s.z, def: s.def, pk, obj: pk.group });
      scene.add(pk.group);
    } else if (s.type === 'fish') {
      const g = createFish(); g.position.set(s.x, 1, s.z);
      ents.push({ type: 'fish', x: s.x, z: s.z, obj: g });
      scene.add(g);
    } else if (s.type === 'wave') {
      const cols = Math.ceil(Math.sqrt(s.n * 1.6));
      for (let i = 0; i < s.n; i++) {
        const m = s.kind === 'robot' ? createRobot() : createMouse(s.kind);
        m.root.scale.setScalar(0.65);
        const cx = clamp(s.x + ((i % cols) - (cols - 1) / 2) * (s.kind === 'brute' ? 1.6 : 0.95), -MOVE_W, MOVE_W);
        const cz = s.z + Math.floor(i / cols) * 1.1 + (Math.random() - 0.5) * 0.3;
        m.root.position.set(cx, 0, cz);
        ents.push({
          type: 'enemy', kind: s.kind, x: cx, z: cz, hp: s.hp, max: s.hp, m, obj: m.root, r: m.radius * 0.65, active: false,
          // 구간이 오를수록 적이 빠르고 아프게 문다
          spd: (s.kind === 'robot' ? 6.5 : s.kind === 'brute' ? 2.6 : 3.3) * (1 + Math.min(phase - 1, 8) * 0.06),
          dmg: Math.round((s.kind === 'brute' ? 26 : s.kind === 'robot' ? 14 : 10) * (1 + (phase - 1) * 0.2)),
        });
        scene.add(m.root);
      }
    }
  }
  // 보스는 구간마다 돌아가며 나온다: 청소기 대마왕 → 생쥐 왕 → 레이저 드론
  makeBoss(BOSS_KINDS[(phase - 1) % BOSS_KINDS.length], lv.bossHp, lv.minionHp);
}
function makeBoss(kind, hp, minionHp) {
  if (boss) { scene.remove(boss.model.root); disposeTree(boss.model.root); }
  const bm = kind === 'king' ? createMouseKing() : kind === 'drone' ? createDrone() : GLB.boss ? createBossGlb(GLB.boss, GLB_OPTS.boss) : createBoss();
  bm.root.scale.setScalar(kind === 'vacuum' ? 1.25 : kind === 'drone' ? 1.3 : 1.1);
  boss = { kind, ...BOSS_INFO[kind], model: bm, x: 0, z: len + 20, hp, max: hp, dmg: 16 + phase * 4, minionHp, atkN: 0 };
  bm.root.position.set(0, 0, boss.z);
  scene.add(bm.root);
}

// ---------- 주인공 ----------
// AI로 만든 3D 모델(assets/models/<고양이>.gltf.json, 텍스처까지 한 파일에 담은 glTF)이 있으면 그것을, 없으면 코드로 만든 모델을 쓴다
const GLB = {};
// rig: 모델을 분석해서 정한 몸 중심축, 엉덩이/팔/목 높이, 꼬리 방향
const GLB_OPTS = {
  kung: { height: 1.85, yaw: 0, rig: { cx: -0.12, cz: 0.27, hipY: 0.38, armY: 0.95, armHalf: 0.4, neckY: 1.08, tailDir: [0.72, -0.70], tailT: 0.55, legX: 0.17 } },
  nodeok: { height: 1.85, yaw: 0 },
  boss: { height: 4.4, yaw: -Math.PI / 2 },
};
function makeCat(kind) { return GLB[kind] ? buildGlbCat(GLB[kind], kind, GLB_OPTS[kind]) : createCat(kind); }
function setHero(kind) {
  if (hero && hero !== menuCats[kind]) scene.remove(hero.root);
  hero = menuCats[kind] || makeCat(kind);
}
const calcHpMax = () => Math.round(100 * (1 + 0.15 * save.up.hp) * (hero.kind === 'nodeok' ? 1.2 : 1));
function resetRun() {
  stats.tier = 0; stats.dmg = 1; stats.rate = 1; stats.range = 20;
  hpMax = calcHpMax();
  dismount(false);
  hp = hpMax; invuln = 0; runCoins = 0; bonusScore = 0; heroZ = 0; heroX = 0; targetX = 0; speed = 0; fireT = 0; bossAtk = 2.5; crowdDmg = 0;
  hero.setWeapon(buildWeapon(0));
  hero.root.position.set(0, 0, 0); hero.root.rotation.set(0, 0, 0);
}

// ---------- 메뉴 장면 ----------
const menuX = (k) => (PLAYABLE.length < 2 ? 0 : k === 'kung' ? -1.05 : 1.05);
function setupMenuScene() {
  newRun();
  if (!PLAYABLE.includes(save.cat)) save.cat = PLAYABLE[0];
  for (const k of PLAYABLE) {
    if (!menuCats[k]) menuCats[k] = makeCat(k);
    const c = menuCats[k];
    c.setWeapon(buildWeapon(0));
    c.root.position.set(menuX(k), 0, 0);
    c.root.rotation.set(0, -menuX(k) * 0.24, 0);
    c.mode = 'menu';
    scene.add(c.root);
  }
  hero = menuCats[save.cat];
  heroZ = 0; heroX = 0;
  selectRing.visible = true;
  for (const k in menuCats) menuCats[k].root.scale.setScalar(HERO_SCALE);
}
const selectRing = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.62, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffd23f', transparent: true, opacity: 0.9 }));
selectRing.position.y = 0.02; selectRing.scale.setScalar(1.4); scene.add(selectRing);

// ---------- 입력 ----------
let drag = null;
const keys = { l: false, r: false };
canvas.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, tx: targetX }; canvas.setPointerCapture?.(e.pointerId); });
canvas.addEventListener('pointermove', (e) => {
  if (!drag) return;
  const w = Math.min(window.innerWidth, window.innerHeight * 0.7);
  // 카메라가 +z를 보고 있어서 화면 오른쪽이 -x
  targetX = clamp(drag.tx - (e.clientX - drag.x) / w * MOVE_W * 2.6, -MOVE_W, MOVE_W);
});
// 손을 떼면 가까운 줄로 붙는다 (끌기는 그대로 쓸 수 있게)
const nearestLane = (x) => ROAD_LANES.reduce((a, b) => (Math.abs(b - x) < Math.abs(a - x) ? b : a));
const endDrag = (e) => {
  if (drag && e && Math.abs(e.clientX - drag.x) > 8) targetX = nearestLane(targetX);
  drag = null;
};
// 방향키: 옆 줄로 한 칸 (dir: 화면 기준 -1 왼쪽, 1 오른쪽. 화면 오른쪽이 -x)
function stepLane(dir) {
  if (paused || !(state === 'play' || state === 'boss' || state === 'intro')) return;
  dir = -dir;
  const next = dir < 0 ? [...ROAD_LANES].reverse().find((x) => x < targetX - 0.3) : ROAD_LANES.find((x) => x > targetX + 0.3);
  if (next === undefined) return;
  targetX = next;
  buzz(8);
}
for (const [id, dir] of [['padL', -1], ['padR', 1]]) {
  const el = $(id);
  el.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); el.classList.add('on'); stepLane(dir); });
  const off = () => el.classList.remove('on');
  el.addEventListener('pointerup', off); el.addEventListener('pointercancel', off); el.addEventListener('pointerleave', off);
  el.addEventListener('contextmenu', (e) => e.preventDefault());
}
canvas.addEventListener('pointerup', endDrag);
canvas.addEventListener('pointercancel', endDrag);
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') { setPaused(!paused); return; }
  if (e.repeat) return;
  if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') stepLane(-1);
  if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') stepLane(1);
});

// ---------- 화면 글자 ----------
const _v = V();
function screenPos(p) {
  _v.copy(p).project(camera);
  return { x: (_v.x * 0.5 + 0.5) * window.innerWidth, y: (-_v.y * 0.5 + 0.5) * window.innerHeight };
}
function popup(text, color, world, big) {
  const s = screenPos(world);
  const d = document.createElement('div');
  d.className = 'pop' + (big ? ' big' : '');
  d.textContent = text; d.style.color = color;
  d.style.left = `${s.x}px`; d.style.top = `${s.y}px`;
  $('pops').appendChild(d);
  setTimeout(() => d.remove(), 1100);
}
// ---------- 손맛: 진동, 데미지 숫자, 잠깐 멈춤 ----------
const buzz = (p) => { try { navigator.vibrate?.(p); } catch (e) { /* 진동 안 되는 기기 */ } };
let hitStop = 0;
const freeze = (t) => { hitStop = Math.max(hitStop, t); };
// 같은 대상에 맞은 데미지를 잠깐 모아서 한 번에 띄운다 (숫자가 너무 많아지지 않게)
const dmgAcc = new Map();
function addDmg(key, d, pos) {
  const a = dmgAcc.get(key);
  if (a) { a.sum += d; a.pos.copy(pos); } else dmgAcc.set(key, { sum: d, pos: pos.clone(), t: 0.14 });
}
function flushDmg(dt) {
  for (const [k, a] of dmgAcc) {
    if ((a.t -= dt) > 0) continue;
    const n = Math.round(a.sum);
    if (n > 0 && $('pops').childElementCount < 40) {
      const s = screenPos(a.pos);
      const d = document.createElement('div');
      d.className = 'pop dmg' + (n >= 100 ? ' crit' : '');
      d.textContent = n;
      d.style.left = `${s.x + (Math.random() - 0.5) * 24}px`; d.style.top = `${s.y}px`;
      $('pops').appendChild(d);
      setTimeout(() => d.remove(), 800);
    }
    dmgAcc.delete(k);
  }
}
let toastT = 0;
function toast(a, b) {
  $('toast1').textContent = a; $('toast2').textContent = b || '';
  $('toast').classList.add('show'); toastT = 1.8;
}

// ---------- 전투 ----------
const tmp = V(), tmp2 = V();
function heroPos() { return tmp.set(heroX, 0, heroZ); }

// 자동 조준: 쿵 앞 줄에 있는 가장 가까운 목표 쪽으로 쏜다.
// 목표가 없으면 총구(몸 오른쪽)에서 쿵 정면 줄로 모이게 쏜다.
const AIM_LANE = 1.6, AIM_MAX = 0.4;
function aimAngle(m) {
  let best = null, bestZ = Infinity;
  for (const e of ents) {
    if (e.dead || !(e.type === 'enemy' || e.type === 'crate' || e.type === 'barrel' || e.type === 'wall')) continue;
    const dz = e.z - heroZ;
    if (dz < 0.5 || dz > stats.range || dz >= bestZ) continue;
    const tx = e.type === 'wall' ? clamp(heroX, e.x0 + 0.3, e.x1 - 0.3) : e.x;
    if (Math.abs(tx - heroX) > (e.type === 'wall' ? 0.01 : AIM_LANE)) continue;
    best = tx; bestZ = dz;
  }
  for (const m of swarm.list) {
    if (m.dead) continue;
    const dz = m.z - heroZ;
    if (dz < 0.5 || dz > stats.range || dz >= bestZ || Math.abs(m.x - heroX) > AIM_LANE) continue;
    best = m.x; bestZ = dz;
  }
  if (state === 'boss' && boss && boss.hp > 0) { best = boss.x; bestZ = boss.z - heroZ; }
  if (best === null) return Math.atan2(heroX - m.x, 7);
  return clamp(Math.atan2(best - m.x, Math.max(1, heroZ + bestZ - m.z)), -AIM_MAX, AIM_MAX);
}

function fire(dt) {
  const w = WEAPONS[stats.tier];
  const rate = w.rate * stats.rate * catRateMul();
  fireT -= dt;
  if (hero.weapon && hero.weapon.spin) hero.weapon.spin.rotation.z += dt * 30;
  if (fireT > 0) return;
  fireT += 1 / rate;
  if (fireT < -0.2) fireT = 0;
  const m = hero.muzzle(V());
  const dmg = w.dmg * stats.dmg * catDmgMul();
  const aim = aimAngle(m);
  for (let i = 0; i < w.pellets; i++) {
    const a = aim + (w.pellets > 1 ? (i / (w.pellets - 1) - 0.5) * w.spread : 0) + (Math.random() - 0.5) * w.jitter * 2;
    const dir = V(Math.sin(a), 0, Math.cos(a));
    shotPools[w.shot].add({
      p: m.clone(), v: dir.multiplyScalar(w.speed), spd: w.speed, dmg, life: stats.range / w.speed * (w.home ? 1.6 : 1), kind: w.shot, splash: w.splash,
      home: w.home ? pickTarget(m) : null, soft: !!w.home, sweep: !!w.pierce, orb: w.orb || 0, pierce: 0, pierceMax: w.pierceMax || 80, seen: w.pierce ? new Set() : null,
      ry: a, rx: 0, s: 1,
    });
  }
  hero.kick(stats.tier === 4 || stats.tier === 7 ? 1.3 : stats.tier === 3 || stats.tier === 6 ? 1 : stats.tier === 5 ? 0.8 : 0.45);
  muzzle.position.copy(m); muzzle.visible = true; muzzleT = 0.05;
  muzzle.scale.setScalar((stats.tier >= 3 ? 1.3 : 0.7) * (0.8 + Math.random() * 0.4));
  muzzle.material.rotation = Math.random() * 6;
  sfx.shoot(w.shot);
}

function damage(e, d, at) {
  if (e.dead) return;
  if (e.type === 'gates') {
    const side = e.hitSide;
    side.prog += d;
    const steps = Math.floor(side.prog / side.step);
    if (steps > 0) {
      side.prog -= steps * side.step;
      side.v = Math.min(side.stat === 'range' ? 8 : 30, side.v + steps);
      const h = e.halves[e.sides.indexOf(side)];
      h.label.lines(STAT_LONG[side.stat], valText(side)); h.setStyle(side.v >= 0, true);
    }
    particles.emit(at, { n: 1, color: '#ffe680', speed: 2, size: 0.08, life: 0.3 });
    return;
  }
  e.hp -= d;
  if (e.m && e.m.flash) e.m.flash.hit();
  if (e.type !== 'boss') addDmg(e, d, V(e.x, e.type === 'enemy' ? 1.9 * (e.kind === 'brute' ? 1.5 : 1) : 2.2, e.z));
  if (e.type === 'enemy') {
    e.m.bar.set(Math.max(0, e.hp / e.max));
    sfx.hit();
    if (e.hp <= 0) kill(e);
  } else if (e.type === 'boss') {
    boss.model.flash.hit();
    if (Math.random() < 0.3) particles.emit(at, { n: 2, color: '#ffd23f', speed: 3, size: 0.1, life: 0.35 });
  } else {
    e.m.label.set(Math.max(0, Math.ceil(e.hp)));
    if (Math.random() < 0.4) particles.emit(at, { n: 2, color: e.type === 'crate' ? '#e3a865' : '#c7ccd9', speed: 3, size: 0.1, life: 0.4 });
    if (e.hp <= 0) breakObj(e, true);
  }
}

function kill(e) {
  e.dead = true;
  const p = V(e.x, 0.6, e.z);
  particles.emit(p, { n: 14, color: e.kind === 'robot' ? '#8f6be0' : '#9a95a6', speed: 5, up: 4, size: 0.14, life: 0.7 });
  particles.emit(p, { n: 6, color: '#ffffff', speed: 3, up: 3, size: 0.1, life: 0.5 });
  sfx.kill();
  if (e.kind === 'brute') { freeze(0.09); buzz(30); shake = Math.max(shake, 0.35); }
  const pts = e.kind === 'brute' ? 50 : e.kind === 'robot' ? 30 : 10;
  addScore(pts);
  if (e.kind !== 'robot') track('mouse');
  const n = e.kind === 'brute' ? 4 : 1;
  for (let i = 0; i < n; i++) dropCoin(V(e.x + (Math.random() - 0.5), 0.8, e.z));
  removeEnt(e);
}
function dropCoin(p) {
  const mesh = createCoin(); mesh.position.copy(p); scene.add(mesh);
  coins.push({ mesh, v: V((Math.random() - 0.5) * 3, 5 + Math.random() * 2, (Math.random() - 0.5) * 2), t: 0 });
}
function removeEnt(e) { e.dead = true; scene.remove(e.obj); }

function explode(p, radius, dmg, hurtHero = true, soft = false) {
  if (soft) {
    // 탈것 포탄: 자주 터지니 작고 조용하게
    sfx.pop(); shake = Math.max(shake, 0.12);
    particles.emit(p, { n: 10, color: '#ffb03a', speed: 5, up: 4, size: 0.18, life: 0.45 });
    particles.emit(p, { n: 4, color: '#5e5650', speed: 2, up: 3, size: 0.24, life: 0.7, grav: -1, drag: 2 });
  } else {
    sfx.boom(); shake = Math.max(shake, 0.6); buzz(40);
    particles.emit(p, { n: 26, color: '#ffb03a', speed: 7, up: 6, size: 0.22, life: 0.6 });
    particles.emit(p, { n: 16, color: '#ff5a3a', speed: 5, up: 5, size: 0.18, life: 0.5 });
    particles.emit(p, { n: 10, color: '#5e5650', speed: 3, up: 4, size: 0.3, life: 0.9, grav: -1, drag: 2 });
  }
  rings.add(p, { color: '#ffe08a', size: radius * 1.6 });
  for (const e of ents) {
    if (e.dead || !(e.type === 'enemy' || e.type === 'barrel' || e.type === 'crate' || e.type === 'wall')) continue;
    const dx = e.x - p.x, dz = e.z - p.z;
    if (dx * dx + dz * dz < radius * radius) damage(e, dmg, V(e.x, 0.6, e.z));
  }
  for (const m of swarm.list) {
    if (m.dead) continue;
    const dx = m.x - p.x, dz = m.z - p.z;
    if (dx * dx + dz * dz < radius * radius) { m.hp -= dmg; m.flash = 1; if (m.hp <= 0) killSwarm(m, true); }
  }
  if (hurtHero) {
    const dx = heroX - p.x, dz = heroZ - p.z;
    if (dx * dx + dz * dz < 2.2 * 2.2) hurt(25);
  }
}

function addScore(n) { if (state !== 'dead') bonusScore += n; }
function breakObj(e, byShot) {
  if (e.dead) return;
  removeEnt(e);
  if (byShot) addScore(e.type === 'crate' ? 30 : e.type === 'wall' ? 20 : 10);
  const p = V(e.x, 0.8, e.z);
  if (e.type === 'crate') {
    particles.emit(p, { n: 22, color: '#c98b4a', speed: 6, up: 6, size: 0.2, life: 0.8, grav: 14 });
    sfx.boom(); freeze(0.1); buzz(35);
    if (byShot) { upgradeWeapon(); track('crate'); } else hurt(15);
  } else if (e.type === 'wall') {
    for (let i = 0; i < 4; i++) particles.emit(V(e.x0 + Math.random() * (e.x1 - e.x0), 0.8, e.z), { n: 8, color: i % 2 ? '#8b93a7' : '#ffcc2e', speed: 6, up: 6, size: 0.24, life: 0.8, grav: 14 });
    sfx.boom(); shake = Math.max(shake, 0.4);
  } else if (e.type === 'barrel') {
    explode(p, 2.8, 9999, true);
  }
}

function upgradeWeapon() {
  if (stats.tier >= WEAPONS.length - 1) { stats.dmg *= 1.2; popup('공격 +20%', '#ffd23f', V(heroX, 2.4, heroZ), true); return; }
  stats.tier++;
  trackMax('tier', stats.tier + 1);
  hero.setWeapon(buildWeapon(stats.tier));
  sfx.upgrade();
  toast('무기 업그레이드!', WEAPONS[stats.tier].name);
  rings.add(V(heroX, 0.1, heroZ), { color: '#ffd23f', size: 3 });
  particles.emit(V(heroX, 1, heroZ), { n: 30, color: '#ffd23f', speed: 4, up: 6, size: 0.12, life: 0.9, grav: 6 });
  hero.hop();
}

// ---------- 탈것 ----------
function mount(e) {
  removeEnt(e);
  const m = e.pk.vehicle;
  e.pk.group.remove(m.root);
  m.root.rotation.set(0, 0, 0);
  m.root.position.set(heroX, 0, heroZ);
  scene.add(m.root);
  const max = Math.round(hpMax * e.def.armor);
  ride = { def: e.def, m, armor: max, max, fireT: 0.4 };
  track('ride', 1, e.def.key);
  hero.mode = 'idle'; hero.hop();
  sfx.upgrade(); freeze(0.08); buzz(40);
  toast('탈것 탑승!', `${e.def.name} · ${e.def.weapon}`);
  rings.add(V(heroX, 0.1, heroZ), { color: '#ffd23f', size: 3.4 });
  particles.emit(V(heroX, 1, heroZ), { n: 34, color: '#ffd23f', speed: 5, up: 6, size: 0.13, life: 0.9, grav: 6 });
}
function dismount(broken) {
  if (!ride) return;
  const p = ride.m.root.position.clone().setY(0.8);
  scene.remove(ride.m.root); disposeTree(ride.m.root);
  ride = null;
  if (hero) hero.root.position.y = 0;
  if (!broken) return;
  explode(p, 0, 0, false);
  particles.emit(p, { n: 20, color: '#c7ccd9', speed: 6, up: 7, size: 0.2, life: 0.9, grav: 14 });
  toast('탈것 고장!', '이제 걸어서 달려요');
  invuln = 1; hero.hop();
  if (state === 'play') hero.mode = 'run';
}
// 유도 미사일이 쫓아갈 목표: 앞쪽에서 가장 가까운 적 (보스전이면 보스)
function pickTarget(p) {
  if (state === 'boss' && boss && boss.hp > 0) return { boss: true };
  let best = null, bd = Infinity;
  for (const e of ents) {
    if (e.dead || e.type !== 'enemy') continue;
    const dz = e.z - p.z;
    if (dz < 1 || dz > stats.range + 6) continue;
    const d = dz + Math.abs(e.x - p.x) * 1.5;
    if (d < bd) { bd = d; best = e; }
  }
  for (const m of swarm.list) {
    if (m.dead) continue;
    const dz = m.z - p.z;
    if (dz < 1 || dz > stats.range + 6) continue;
    const d = dz + Math.abs(m.x - p.x) * 1.5 + 3; // 큰 적을 먼저
    if (d < bd) { bd = d; best = m; }
  }
  return best;
}
function steerShot(b, dt) {
  const t = b.home;
  if (t.boss ? !(boss && boss.hp > 0) : t.dead) { b.home = null; return; }
  const tx = t.boss ? boss.x : t.x, tz = t.boss ? boss.z - 1.2 : t.z;
  const dx = tx - b.p.x, dz = tz - b.p.z, l = Math.hypot(dx, dz) || 1;
  const k = Math.min(1, dt * 5);
  b.v.x += (dx / l * b.spd - b.v.x) * k; b.v.z += (dz / l * b.spd - b.v.z) * k;
  b.ry = Math.atan2(b.v.x, b.v.z);
}
function fireRide(dt) {
  const d = ride.def;
  ride.fireT -= dt;
  if (ride.fireT > 0) return;
  ride.fireT += 1 / d.rate;
  if (ride.fireT < -0.2) ride.fireT = 0;
  // 탈것 화력은 지금 쿵 화력에 비례 (게이트, 강화가 같이 먹힌다)
  const heroDps = weaponDps(stats.tier, stats.dmg * catDmgMul(), stats.rate * catRateMul());
  const dmg = heroDps * d.share / (d.rate * d.pellets * (d.splash ? 1.5 : 1));
  const list = ride.m.volley ? ride.m.muzzles : [ride.m.nextMuzzle()];
  list.forEach((mo, k) => {
    const m = mo.getWorldPosition(V());
    let a = aimAngle(m);
    if (ride.m.volley) a += (k - (list.length - 1) / 2) * d.spread;
    const home = d.home ? pickTarget(m) : null;
    if (home) a += m.x < heroX ? -0.55 : 0.55; // 미사일은 바깥으로 휘었다가 목표로
    const dir = V(Math.sin(a), 0, Math.cos(a));
    shotPools[d.shot].add({
      p: m.clone(), v: dir.multiplyScalar(d.speed), spd: d.speed, dmg, life: (stats.range + 4) / d.speed * (d.home ? 1.6 : 1),
      kind: d.shot, splash: d.splash, soft: true, fall: d.shot !== 'laser', home, ry: a, rx: 0, s: 1,
    });
    particles.emit(m, { n: d.shot === 'shell' ? 6 : 2, color: '#fff3c4', speed: 2, up: 1, size: d.shot === 'shell' ? 0.2 : 0.1, life: 0.2, grav: 0 });
  });
  if (d.shot === 'shell') shake = Math.max(shake, 0.15);
  sfx.ride(d.shot);
}

// force: 생쥐 떼처럼 한꺼번에 맞을 때 (무적 시간을 무시하고, 만들지도 않는다)
function hurt(d, force = false) {
  if ((invuln > 0 && !force) || state === 'dead' || state === 'win') return;
  if (ride) {
    // 탈것을 타고 있으면 장갑이 대신 맞는다
    ride.armor -= d; if (!force) invuln = 0.3; shake = Math.max(shake, 0.35);
    ride.m.flash.hit(); sfx.hurt(); buzz(50);
    popup(`-${d}`, '#8fd0ff', V(heroX, 3, heroZ));
    if (ride.armor <= 0) dismount(true);
    return;
  }
  hp -= d; if (!force) invuln = 0.35; shake = Math.max(shake, 0.5);
  hero.hit(); sfx.hurt(); buzz(90); freeze(0.06);
  popup(`-${d}`, '#ff5a6e', V(heroX, 2, heroZ));
  $('vignette').classList.remove('hit'); void $('vignette').offsetWidth; $('vignette').classList.add('hit');
  if (hp <= 0) { hp = 0; die(); }
}
function killSwarm(m, byPlayer) {
  m.dead = true;
  particles.emit(V(m.x, 0.3, m.z), { n: 2, color: Math.random() < 0.4 ? '#e8343f' : '#9a95a6', speed: 3, up: 2.5, size: 0.08, life: 0.4 });
  sfx.kill();
  if (!byPlayer) return;
  addScore(5); track('mouse');
  if (Math.random() < 0.05 && coins.length < 60) dropCoin(V(m.x, 0.6, m.z));
}
let crowdDmg = 0, crowdT = 0;
let swarmQueue = [];
// 빽빽한 생쥐 강 (조금씩 흐트러지게)
function spawnRiver(s) {
  const gap = 0.38;
  for (let zz = 0; zz < s.depth; zz += gap) for (let x = s.x0; x <= s.x1; x += gap) {
    swarm.add(x + (Math.random() - 0.5) * 0.16, s.z + zz + (Math.random() - 0.5) * 0.16, s.hp, s.spd);
  }
}
function die() {
  state = 'dead'; stateT = 0; hero.mode = 'dead'; music.stop(); sfx.lose(); buzz([120, 60, 200]);
}

// 발사체 이동과 충돌
function updateShots(dt) {
  swarm.buildGrid(heroZ - 6, heroZ + stats.range + 8);
  for (const k in shotPools) {
    const pool = shotPools[k], it = pool.items;
    for (let i = it.length - 1; i >= 0; i--) {
      const b = it[i];
      const z0 = b.p.z, x0 = b.p.x;
      b.p.addScaledVector(b.v, dt);
      b.life -= dt;
      if (b.kind === 'yarn') b.rx += dt * 20;
      if (b.home) steerShot(b, dt);
      if (b.fall) b.p.y += (1.0 - b.p.y) * Math.min(1, dt * 3);
      if (b.kind === 'plasma') { b.rx += dt * 6; if (Math.random() < 0.8) particles.emit(b.p.clone(), { n: 1, color: Math.random() < 0.5 ? '#ff9cf0' : '#7ff0ff', speed: 1.5, up: 0.5, size: 0.16, life: 0.4, grav: 0 }); }
      if ((b.kind === 'rocket' || b.kind === 'missile' || b.kind === 'hmissile' || b.kind === 'shell') && Math.random() < 0.7) particles.emit(b.p.clone(), { n: 1, color: Math.random() < 0.5 ? '#ffd9a0' : '#d8d2cc', speed: 0.4, up: 0.4, size: 0.12, life: 0.45, grav: -1 });
      let hit = null;
      for (const e of ents) {
        if (e.dead) continue;
        if (e.type === 'enemy') {
          if (!e.active && e.z - heroZ > stats.range + 2) continue;
          const dx = b.p.x - e.x, dz = b.p.z - e.z, r = e.r + HIT_R;
          if (dx * dx + dz * dz < r * r) { hit = e; break; }
        } else if (e.type === 'crate' || e.type === 'wall' || e.type === 'barrel') {
          if (Math.abs(b.p.x - e.x) < e.hw + HIT_R * 0.7 && b.p.z > e.z - e.hd - 0.3 && z0 < e.z + e.hd) { hit = e; break; }
        } else if (e.type === 'gates' && !e.done && !b.ally) { // 병사 총알은 게이트 숫자를 올리지 못한다
          if (z0 <= e.z && b.p.z >= e.z) {
            const side = e.sides.find((sd) => Math.abs(b.p.x - sd.x) < sd.w / 2);
            if (side && side.shoot) { e.hitSide = side; hit = e; break; }
          }
        }
      }
      if (!hit && state === 'boss' && boss.hp > 0) {
        if (Math.abs(b.p.x - boss.x) < boss.model.width * 0.62 + HIT_R && b.p.z > boss.z - 1.5) hit = { type: 'boss' };
      }
      // 생쥐 떼: 남은 데미지만큼 뚫고 지나가며 여러 마리를 쓰러뜨린다
      let spent = false;
      if (!hit && b.sweep) {
        // 레일건, 캐논: 이번에 지나온 길 위의 생쥐를 모두 데미지 그대로 꿰뚫는다 (한 마리는 한 번만)
        const r = b.orb || HIT_R * 0.7;
        const n = Math.max(1, Math.ceil(Math.hypot(b.p.x - x0, b.p.z - z0) / 0.35));
        for (let s = 1; s <= n && !spent; s++) {
          const t = s / n;
          swarm.eachIn(x0 + (b.p.x - x0) * t, z0 + (b.p.z - z0) * t, r, (m) => {
            if (spent || b.seen.has(m)) return;
            b.seen.add(m); m.flash = 1; m.hp -= b.dmg;
            if (m.hp <= 0) killSwarm(m, true);
            if (++b.pierce >= b.pierceMax) spent = true;
          });
        }
      } else if (!hit) {
        const m = swarm.hitAt(b.p.x, b.p.z, HIT_R * 0.7);
        if (m) {
          if (b.splash) { explode(b.p.clone(), b.splash, b.dmg * 0.6, false, b.soft); spent = true; }
          else if (b.pierceAll) {
            // 레이저: 데미지가 줄지 않고 한 줄로 여러 마리를 꿰뚫는다 (같은 생쥐를 두 번 맞히지 않게)
            if (b.last !== m) {
              b.last = m; m.flash = 1; m.hp -= b.dmg;
              if (m.hp <= 0) killSwarm(m, true);
              if (++b.pierce > 8) spent = true;
            }
          } else {
            m.flash = 1;
            const take = Math.min(m.hp, b.dmg);
            m.hp -= b.dmg; b.dmg -= take;
            if (m.hp <= 0) killSwarm(m, true); else sfx.hit();
            b.pierce = (b.pierce || 0) + 1;
            if (b.dmg <= 0.01 || b.pierce > 10) spent = true;
          }
        }
      }
      if (spent) {
        particles.emit(b.p.clone(), { n: 2, color: SHOT_COLOR[b.kind], speed: 2.5, up: 2, size: 0.08, life: 0.25 });
        it[i] = it[it.length - 1]; it.pop();
      } else if (hit) {
        if (b.splash) explode(b.p.clone(), b.splash, b.dmg * 0.6, false, b.soft);
        if (hit.type === 'boss') { boss.hp -= b.dmg; addDmg(boss, b.dmg, V(boss.x, 4.5, boss.z - 1.5)); damage(hit, 0, b.p); }
        else damage(hit, b.dmg, b.p.clone());
        particles.emit(b.p.clone(), { n: 2, color: SHOT_COLOR[b.kind], speed: 2.5, up: 2, size: 0.08, life: 0.25 });
        it[i] = it[it.length - 1]; it.pop();
      } else if (b.life <= 0) {
        if (b.orb) explode(b.p.clone(), b.splash, b.dmg * 0.6, false); // 캐논 구슬은 끝에서 펑
        it[i] = it[it.length - 1]; it.pop();
      }
    }
    pool.flush();
  }
}

// ---------- 갱신 ----------
function update(dt) {
  time += dt; stateT += dt;
  if (toastT > 0 && (toastT -= dt) <= 0) $('toast').classList.remove('show');
  shake = Math.max(0, shake - dt * 2.2);
  invuln = Math.max(0, invuln - dt);
  if (muzzleT > 0 && (muzzleT -= dt) <= 0) muzzle.visible = false;
  if (keys.l) targetX = clamp(targetX - 8 * dt, -MOVE_W, MOVE_W);
  if (keys.r) targetX = clamp(targetX + 8 * dt, -MOVE_W, MOVE_W);

  if (state === 'menu') {
    for (const k in menuCats) menuCats[k].update(dt);
    const sel = menuCats[save.cat];
    selectRing.position.x = sel.root.position.x;
    selectRing.scale.setScalar(HERO_SCALE * (1 + Math.sin(time * 4) * 0.06));
  } else if (state === 'intro') {
    introT = Math.min(1, introT + dt / 1.3);
    hero.root.position.x = lerp(hero.root.position.x, 0, Math.min(1, dt * 5));
    hero.root.rotation.y = lerp(hero.root.rotation.y, 0, Math.min(1, dt * 5));
    heroX = hero.root.position.x;
    hero.update(dt);
    if (introT >= 1) { state = 'play'; hero.mode = 'run'; $('hint').hidden = false; setTimeout(() => { $('hint').hidden = true; }, 2600); }
  } else if (state === 'play' || state === 'boss') {
    const prevX = heroX;
    heroX += (targetX - heroX) * Math.min(1, dt * 12);
    if (state === 'play') {
      speed += (runSpeed() - speed) * Math.min(1, dt * 4);
      heroZ += speed * dt;
      track('dist', speed * dt);
      if ((missionT -= dt) <= 0) { missionT = 0.5; trackMax('score', score()); trackMax('dist', Math.floor(heroZ)); }
    }
    hero.root.position.set(heroX, ride ? ride.def.seatY : 0, heroZ + (ride ? ride.def.seatZ : 0));
    hero.root.rotation.y = clamp((heroX - prevX) / Math.max(dt, 1e-3) * 0.05, -0.45, 0.45);
    hero.root.rotation.z = -hero.root.rotation.y * 0.3;
    hero.update(dt);
    fire(dt);
    if (ride) {
      ride.m.root.position.set(heroX, 0, heroZ);
      ride.m.root.rotation.y = hero.root.rotation.y * 0.7;
      ride.m.root.rotation.z = hero.root.rotation.z;
      fireRide(dt);
    }
    army.update(dt, heroX, heroZ, -RW + 0.2, RW - 0.2, state === 'play');
    armyFire(dt);
    updateWorld(dt);
    armyCollide();
    if (state === 'play' && heroZ >= len) {
      state = 'boss'; stateT = 0; hero.mode = 'idle'; speed = 0; music.play('boss');
      $('bossbar').hidden = false; $('bossName').textContent = boss.name;
      bossAtk = 2.2;
      toast(`${boss.name}!`, boss.hint);
    }
    if (state === 'boss') updateBoss(dt);
  } else if (state === 'dead') {
    hero.update(dt);
    updateWorld(dt, true);
    if (stateT > 1.6) showResult(false);
  } else if (state === 'win') {
    hero.update(dt);
    if (stateT > 2.4) nextPhase();
  }

  if (boss && state !== 'menu') boss.model.update(dt, heroX);
  if (ride) ride.m.update(dt, state === 'play' ? speed : 0);
  updateShots(dt);
  swarm.render(dt, heroZ - 4, heroZ + 102);
  army.render(state === 'play');
  updateArmyTag();
  updateSpeedLines(dt);
  // 발밑 먼지
  if (state === 'play' && (dustT -= dt) <= 0) {
    dustT = 0.05;
    particles.emit(V(heroX + (Math.random() - 0.5) * (ride ? 1.6 : 0.5), 0.12, heroZ - 0.4), { n: 1, color: '#efe9f6', speed: 1.2, up: 1.2, size: ride ? 0.24 : 0.16, life: 0.45, grav: 0, drag: 3 });
  }
  particles.update(dt);
  rings.update(dt);
  updateCoins(dt);
  for (const c of clouds) {
    c.position.x += dt * 0.6; if (c.position.x > 70) c.position.x = -70;
    if (c.position.z < heroZ - 60) c.position.z += 500; // 끝없이 달리니 구름도 앞으로 다시 보낸다
  }
  tickMissions(dt);
  updateBanner(dt);
  updateCamera(dt);
  updateHud();
}

function updateWorld(dt, frozen) {
  const hx = heroX, hz = heroZ;
  for (const e of ents) {
    if (e.dead) continue;
    if (e.z < hz - 12) { removeEnt(e); continue; }
    if (e.type === 'enemy') {
      if (!e.active && e.z - hz < 30) e.active = true;
      if (e.active && !frozen) {
        e.z -= e.spd * dt;
        if (e.kind !== 'robot') e.x += clamp(hx - e.x, -1, 1) * dt * (e.kind === 'brute' ? 0.6 : 1.1);
        e.obj.position.set(e.x, 0, e.z);
        const dx = e.x - hx, dz = e.z - hz, r = e.r + 0.35;
        if (ride && dx * dx + dz * dz < (e.r + ride.m.width * 0.45) ** 2) {
          // 탈것으로 들이받으면 적은 쓰러지고 장갑만 조금 깎인다
          hurt(Math.round(e.dmg * 0.6));
          kill(e);
          continue;
        }
        if (dx * dx + dz * dz < r * r) {
          hurt(e.dmg);
          particles.emit(V(e.x, 0.6, e.z), { n: 12, color: '#9a95a6', speed: 4, up: 4, size: 0.14, life: 0.6 });
          removeEnt(e);
          continue;
        }
      }
      e.m.update(dt, e.active && !frozen);
    } else if (e.type === 'gates') {
      if (!e.done && hz >= e.z) {
        e.done = true;
        // 판정을 넉넉하게: 좋은 게이트는 기둥 바깥 1m까지, 나쁜 게이트는 0.3m까지
        const side = e.sides.find((sd) => Math.abs(hx - sd.x) < sd.w / 2 + (sd.v >= 0 ? 1.0 : 0.3));
        if (side) applyGate(side);
      }
      if (e.done) {
        e.fade -= dt * 3;
        e.halves.forEach((h) => h && h.fade(Math.max(0, e.fade)));
        if (e.fade <= 0) removeEnt(e);
      }
    } else if (e.type === 'crate') {
      e.m.icon.rotation.y += dt * 2;
      e.m.icon.position.y = 2.6 + Math.sin(time * 3) * 0.15;
      e.m.flash.update(dt);
      if (Math.abs(e.z - hz) < 0.9 && Math.abs(e.x - hx) < 0.95) breakObj(e, false);
    } else if (e.type === 'wall') {
      e.m.flash.update(dt);
      if (Math.abs(e.z - hz) < 0.7 && hx > e.x0 - 0.3 && hx < e.x1 + 0.3) { hurt(40 + phase * 5); breakObj(e, false); }
    } else if (e.type === 'barrel') {
      e.m.flash.update(dt);
      const dx = e.x - hx, dz = e.z - hz;
      if (dx * dx + dz * dz < 0.55) breakObj(e, false);
    } else if (e.type === 'ride') {
      e.pk.vehicle.root.rotation.y += dt * 1.3;
      e.pk.vehicle.update(dt, 0);
      e.pk.pad.material.opacity = 0.55 + Math.sin(time * 6) * 0.3;
      if (!frozen && Math.abs(e.z - hz) < 1.4 && Math.abs(e.x - hx) < 1.6) {
        if (ride && ride.def.key === e.def.key) {
          // 같은 탈것이면 장갑만 가득 수리
          removeEnt(e); ride.armor = ride.max; sfx.heal();
          popup('장갑 수리!', '#8fd0ff', V(hx, 3, hz), true);
        } else {
          dismount(false); // 타던 탈것은 내리고 새 탈것으로 갈아탄다
          mount(e);
        }
      }
    } else if (e.type === 'fish') {
      e.obj.rotation.y += dt * 3; e.obj.position.y = 1 + Math.sin(time * 4) * 0.15;
      const dx = e.x - hx, dz = e.z - hz;
      if (dx * dx + dz * dz < 0.9) {
        const heal = Math.round(hpMax * 0.25);
        hp = Math.min(hpMax, hp + heal);
        if (ride) ride.armor = Math.min(ride.max, ride.armor + Math.round(ride.max * 0.3));
        popup(`체력 +${heal}`, '#7dffa8', V(hx, 2.2, hz), true);
        track('fish');
        sfx.heal();
        particles.emit(V(hx, 1, hz), { n: 16, color: '#7dffa8', speed: 3, up: 4, size: 0.1, life: 0.7, grav: 4 });
        removeEnt(e);
      }
    }
  }
  if (Math.random() < 0.02) ents = ents.filter((e) => !e.dead);
  // 생쥐 떼: 주인공 쪽으로 몰려오고, 닿으면 부딪힌 만큼 한꺼번에 아프다
  // 한 마리당 데미지는 작지만, 강을 그냥 뚫고 가면 수십 마리에 부딪혀서 아프고 느려진다
  if (swarmQueue.length) {
    swarmQueue.sort((a, b) => a.z - b.z);
    while (swarmQueue.length && swarmQueue[0].z - hz < 105) { swarm.prune(); spawnRiver(swarmQueue.shift()); }
  }
  const rr = ride ? ride.m.width * 0.45 : 0.3, sDmg = 0.3 + phase * 0.1;
  for (const m of swarm.list) {
    if (m.dead) continue;
    if (m.z < hz - 3) { m.dead = true; continue; }
    if (!m.active && m.z - hz < 40) m.active = true;
    if (!m.active || frozen) continue;
    m.z -= m.spd * dt;
    m.x += clamp(hx - m.x, -1, 1) * dt * 0.12;
    const dx = m.x - hx, dz = m.z - hz, r = m.r + rr;
    if (dx * dx + dz * dz < r * r) {
      crowdDmg += ride ? sDmg * 0.5 : sDmg; killSwarm(m, !!ride);
      if (state === 'play') speed = Math.max(runSpeed() * 0.45, speed * (ride ? 0.995 : 0.985));
    }
  }
  if (Math.random() < 0.05) swarm.prune();
  crowdT -= dt;
  if (crowdDmg >= 1 && crowdT <= 0) { const d = Math.floor(crowdDmg); hurt(d, true); crowdDmg -= d; crowdT = 0.25; }
}

// ---------- 아군 부대 ----------
let armyAcc = 0;
// 길을 9줄로 나눠 줄마다 가장 가까운 목표 (병사는 자기 줄 목표를 쏜다)
const LANE_N = 9, LANE_STEP = 1;
const laneT = Array.from({ length: LANE_N }, () => ({ x: 0, z: Infinity }));
function findLaneTargets() {
  for (const t of laneT) t.z = Infinity;
  const z0 = heroZ - 1, z1 = heroZ + stats.range;
  const consider = (x, z) => {
    if (z < z0 || z > z1) return;
    const i = Math.round((x + 4) / LANE_STEP);
    for (let j = Math.max(0, i - 1); j <= Math.min(LANE_N - 1, i + 1); j++) if (z < laneT[j].z) { laneT[j].z = z; laneT[j].x = x; }
  };
  for (const m of swarm.list) if (!m.dead) consider(m.x, m.z);
  for (const e of ents) if (!e.dead && (e.type === 'enemy' || e.type === 'crate' || e.type === 'barrel' || e.type === 'wall')) consider(e.type === 'wall' ? clamp(heroX, e.x0 + 0.3, e.x1 - 0.3) : e.x, e.z);
}
function armyFire(dt) {
  const n = army.count;
  if (!n) { armyAcc = 0; return; }
  // 총알 수는 초당 120발까지만, 대신 한 발이 세진다 (폰에서도 가볍게)
  const w = ALLY_WEAPONS[army.rank];
  // 초당 발사 수에 상한을 두고, 대신 한 발이 세진다 (폰에서도 가볍게)
  const sps = Math.min(n * w.rate, w.cap / w.pellets);
  const heroDps = weaponDps(stats.tier, stats.dmg * catDmgMul(), stats.rate * catRateMul());
  const dmg = heroDps * ALLY_DPS * allyPower(save.up.army) * n / (sps * w.pellets) / (w.splash ? 1.6 : 1);
  armyAcc += dt * sps;
  let k = 0;
  const bossOn = state === 'boss' && boss && boss.hp > 0;
  if (!bossOn) findLaneTargets();
  while (armyAcc >= 1 && k++ < 16) {
    armyAcc -= 1;
    const s = army.list[(Math.random() * n) | 0];
    if (s.y > 0.2) continue;
    let a = (Math.random() - 0.5) * 0.04;
    if (bossOn) a = clamp(Math.atan2(boss.x - s.x, Math.max(2, boss.z - s.z)), -0.5, 0.5);
    else {
      const t = laneT[clamp(Math.round((s.x + 4) / LANE_STEP), 0, LANE_N - 1)];
      if (t.z < Infinity) a = clamp(Math.atan2(t.x - s.x, Math.max(1.5, t.z - s.z)), -0.6, 0.6) + (Math.random() - 0.5) * 0.05;
    }
    for (let k2 = 0; k2 < w.pellets; k2++) {
      const aa = a + (w.pellets > 1 ? (k2 / (w.pellets - 1) - 0.5) * w.spread : 0);
      shotPools[w.shot].add({
        p: V(s.x + 0.08, w.gun === 'bazooka' ? 0.6 : 0.42, s.z + 0.3), v: V(Math.sin(aa) * w.speed, 0, Math.cos(aa) * w.speed), dmg, life: stats.range / w.speed,
        kind: w.shot, ally: true, splash: w.splash, soft: true, pierceAll: !!w.pierce, pierce: 0, ry: aa, rx: 0, s: 1,
      });
    }
  }
  if (armyAcc > 2) armyAcc = 0;
}
// 병사가 생쥐/적/벽에 닿으면 같이 쓰러진다 (부대가 앞에서 막아 준다)
function armyCollide() {
  if (!army.count) return;
  const heroDps = weaponDps(stats.tier, stats.dmg * catDmgMul(), stats.rate * catRateMul());
  let lost = 0;
  for (const s of army.list) {
    if (s.dead || s.y > 0.3) continue;
    const m = swarm.hitAt(s.x, s.z, 0.1);
    if (m) { killSwarm(m, true); if (Math.random() < 0.5) { s.dead = true; lost++; } continue; }
    for (const e of ents) {
      if (e.dead) continue;
      if (e.type === 'enemy' && e.active) {
        const dx = e.x - s.x, dz = e.z - s.z, r = e.r + 0.15;
        if (dx * dx + dz * dz < r * r) { s.dead = true; lost++; damage(e, Math.max(heroDps * 0.4, e.max * 0.06), V(e.x, 0.6, e.z)); break; }
      } else if (e.type === 'wall') {
        if (Math.abs(e.z - s.z) < 0.45 && s.x > e.x0 - 0.1 && s.x < e.x1 + 0.1) { s.dead = true; lost++; break; }
      }
    }
  }
  if (lost) {
    for (const s of army.list) if (s.dead) particles.emit(V(s.x, 0.3, s.z), { n: 2, color: Math.random() < 0.5 ? '#f2a341' : '#2f7bff', speed: 3, up: 3, size: 0.08, life: 0.4 });
    army.prune();
  }
}
// 보스 공격 같은 폭발: 반경 안 병사 일부가 쓰러진다 (재빨리 피하는 녀석도 있다)
function armyBlast(x, z, r) {
  let lost = 0;
  for (const s of army.list) {
    const dx = s.x - x, dz = s.z - z;
    if (dx * dx + dz * dz < r * r && Math.random() < 0.4) { s.dead = true; lost++; particles.emit(V(s.x, 0.3, s.z), { n: 3, color: '#f2a341', speed: 4, up: 4, size: 0.09, life: 0.5 }); }
  }
  if (lost) army.prune();
}
function applyArmyGate(side) {
  const before = army.count;
  if (side.v >= 0) {
    const n = side.mul ? Math.max(3, before * (side.mul - 1)) : side.v;
    const got = army.add(n, heroX, heroZ + 0.5);
    trackMax('army', army.count);
    popup(got > 0 ? `병사 +${got}` : '부대 가득!', '#7dffb5', V(heroX, 2.4, heroZ), true);
    sfx.good(); rings.add(V(heroX, 0.1, heroZ), { color: '#7dffb5', size: 2.6 });
    particles.emit(V(heroX, 1.2, heroZ + 0.5), { n: 16, color: '#ffffff', speed: 4, up: 4, size: 0.12, life: 0.5 });
  } else {
    const gone = army.remove(-side.v);
    for (const s of gone) particles.emit(V(s.x, 0.4, s.z), { n: 3, color: '#ff7a8a', speed: 3, up: 3, size: 0.1, life: 0.5 });
    popup(`병사 -${gone.length || -side.v}`, '#ff7a8a', V(heroX, 2.4, heroZ), true);
    sfx.bad(); shake = Math.max(shake, 0.2);
  }
}
const _ac = V();
function updateArmyTag() {
  const c = state !== 'menu' && army.count ? army.center(_ac) : null;
  armyTag.visible = !!c;
  if (!c) return;
  armyLabel.set(army.count);
  // 부대 맨 뒤에 띄운다 (쿵 얼굴을 가리지 않게)
  let zMin = Infinity;
  for (const s of army.list) if (s.z < zMin) zMin = s.z;
  armyTag.position.set(c.x, 0.75, zMin - 0.5);
}

function applyGate(side) {
  const good = side.v >= 0;
  if (good) track('gate');
  if (side.stat === 'army') { applyArmyGate(side); return; }
  if (side.stat === 'dmg') stats.dmg = Math.max(0.2, stats.dmg * (1 + side.v / 100));
  else if (side.stat === 'rate') stats.rate = Math.max(0.2, stats.rate * (1 + side.v / 100));
  else stats.range = clamp(stats.range + side.v, 10, 34);
  popup(gateText(side), good ? '#8fd0ff' : '#ff7a8a', V(heroX, 2.4, heroZ), true);
  if (good) { sfx.good(); rings.add(V(heroX, 0.1, heroZ), { color: '#8fd0ff', size: 2.2 }); } else { sfx.bad(); shake = Math.max(shake, 0.2); }
}

// ---------- 보스 ----------
const BOSS_KINDS = ['vacuum', 'king', 'drone'];
const BOSS_INFO = {
  vacuum: { name: '청소기 대마왕', hint: '먼지 덩어리를 피하면서 쏘세요', stop: 9.5 },
  king: { name: '생쥐 왕', hint: '치즈 폭탄을 피하고 졸개를 막으세요', stop: 10 },
  drone: { name: '레이저 드론', hint: '빨간 줄이 깜빡이면 옆 줄로 피하세요', stop: 11 },
};
const cheeseGeo = new THREE.CylinderGeometry(0.62, 0.62, 0.42, 3);
const cheeseMat = new THREE.MeshToonMaterial({ color: '#ffc83d' });
const unitPlane = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
const unitBox = new THREE.BoxGeometry(1, 1, 1);
let lasers = [];
function clearBossFx() {
  for (const d of dusts) { scene.remove(d.mesh, d.mark); d.mark.material.dispose(); }
  dusts = [];
  for (const l of lasers) removeLaser(l);
  lasers = [];
}
// 포물선으로 날아와 떨어지는 것 (먼지 덩어리, 치즈 폭탄). 바닥에 빨간 원으로 떨어질 곳을 알려 준다
function throwBlob(tx, delay, geo, mat, r, from) {
  const mesh = new THREE.Mesh(geo, mat); mesh.castShadow = true;
  const mark = new THREE.Mesh(markGeo, new THREE.MeshBasicMaterial({ color: '#ff3b5c', transparent: true, opacity: 0.8, depthWrite: false }));
  mark.position.set(tx, 0.04, heroZ); mark.renderOrder = 3;
  scene.add(mesh, mark);
  dusts.push({ mesh, mark, from, to: V(tx, 0, heroZ), t: -delay, r });
}
// 폭탄 떨어질 자리: 쿵 쪽부터 채우되, 쿵에서 조금 떨어진 안전한 자리 하나는 꼭 비운다
function blastTargets(n, r) {
  // 4줄 가운데 쿵이 있는 줄부터 노리고, 쿵 줄이 아닌 한 줄은 늘 비워 둔다
  const opts = ROAD_LANES.filter((x) => Math.abs(x - heroX) >= 1);
  const safe = opts[(Math.random() * opts.length) | 0];
  return ROAD_LANES.filter((x) => x !== safe)
    .sort((a, b) => Math.abs(a - heroX) - Math.abs(b - heroX))
    .slice(0, n)
    .map((x) => clamp(x + (Math.random() - 0.5) * 0.2, -MOVE_W, MOVE_W));
}
function attackDust(hpR) {
  // 체력이 줄수록, 구간이 오를수록 먼지를 더 많이, 더 자주 던진다
  const n = (hpR < 0.35 ? 3 : hpR < 0.7 ? 2 : 1) + (phase >= 3 ? 1 : 0);
  bossAtk = Math.max(0.8, 2.2 - phase * 0.15) + (n - 1) * 0.25;
  blastTargets(n, 1.05).forEach((tx, i) => throwBlob(tx, i * 0.12, dustGeo, dustMat, 1.05, V(boss.x - 1.6, 3.6, boss.z - 1.2)));
  sfx.throwDust();
}
function attackKing(hpR) {
  const alive = swarm.list.reduce((a, m) => a + (m.dead ? 0 : 1), 0);
  if (boss.atkN % 3 === 2 && alive < 40) {
    // 졸개 소환: 왕 앞에서 생쥐 떼가 쏟아져 나온다 (병사가 앞에서 막아 준다)
    const n = Math.min(90, 36 + phase * 5), cols = 15;
    for (let i = 0; i < n; i++) {
      swarm.add(-3.5 + (i % cols) * 0.5 + (Math.random() - 0.5) * 0.12, boss.z - 1.8 - Math.floor(i / cols) * 0.45, boss.minionHp * 1.5, 2.6);
    }
    particles.emit(V(boss.x, 1, boss.z - 1.5), { n: 30, color: '#9a95a6', speed: 6, up: 4, size: 0.2, life: 0.7 });
    popup('졸개 소환!', '#ff7a8a', V(boss.x, 4.5, boss.z - 1), true);
    sfx.summon();
    bossAtk = Math.max(1.8, 3.2 - phase * 0.1);
    return;
  }
  // 치즈 폭탄: 먼지보다 크게 터진다
  const n = hpR < 0.5 ? 3 : 2;
  bossAtk = Math.max(1.1, 2.3 - phase * 0.1) + (n - 1) * 0.2;
  blastTargets(n, 1.2).forEach((tx, i) => throwBlob(tx, i * 0.15, cheeseGeo, cheeseMat, 1.2, V(boss.x + 1.4, 5.5, boss.z - 0.6)));
  sfx.throwDust();
}
const LANE_X = ROAD_LANES, LANE_W = 2.1;
function attackDrone(hpR) {
  // 쿵이 있는 줄은 꼭 노린다. 체력이 반 아래면 줄 두 개 (한 줄은 늘 안전)
  const near = LANE_X.reduce((a, b) => (Math.abs(b - heroX) < Math.abs(a - heroX) ? b : a));
  const picks = [near];
  if (hpR < 0.5 || phase >= 7) {
    const others = LANE_X.filter((x) => x !== near);
    picks.push(others.splice((Math.random() * others.length) | 0, 1)[0]);
    if (phase >= 10 && hpR < 0.5) picks.push(others[(Math.random() * others.length) | 0]); // 늘 한 줄은 안전
  }
  const warn = Math.max(0.7, 1.15 - phase * 0.03);
  const z0 = heroZ - 4, z1 = boss.z - 0.5;
  for (const x of picks) {
    const strip = new THREE.Mesh(unitPlane, new THREE.MeshBasicMaterial({ color: '#ff2a4a', transparent: true, opacity: 0.3, depthWrite: false }));
    strip.scale.set(LANE_W - 0.2, 1, z1 - z0); strip.position.set(x, 0.05, (z0 + z1) / 2); strip.renderOrder = 3;
    scene.add(strip);
    lasers.push({ x, z0, z1, t: 0, warn, strip, beam: null, core: null, fireT: 0 });
  }
  sfx.charge();
  bossAtk = warn + Math.max(0.8, 1.9 - phase * 0.1);
}
function removeLaser(l) {
  for (const m of [l.strip, l.beam, l.core]) if (m) { scene.remove(m); m.material.dispose(); }
}
function updateLasers(dt) {
  for (let i = lasers.length - 1; i >= 0; i--) {
    const l = lasers[i];
    l.t += dt;
    if (!l.beam) {
      // 깜빡임이 점점 빨라지다가 발사
      l.strip.material.opacity = 0.18 + 0.32 * (0.5 + 0.5 * Math.sin(l.t * (10 + l.t * 30)));
      if (l.t < l.warn) continue;
      const len = l.z1 - l.z0;
      l.beam = new THREE.Mesh(unitBox, new THREE.MeshBasicMaterial({ color: '#ff4d6d', transparent: true, opacity: 0.75, depthWrite: false }));
      l.beam.scale.set(LANE_W * 0.7, 0.6, len); l.beam.position.set(l.x, 0.4, (l.z0 + l.z1) / 2); l.beam.renderOrder = 7;
      l.core = new THREE.Mesh(unitBox, new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.9, depthWrite: false }));
      l.core.scale.set(LANE_W * 0.25, 0.3, len); l.core.position.copy(l.beam.position); l.core.renderOrder = 8;
      scene.add(l.beam, l.core);
      l.strip.material.opacity = 0.6;
      sfx.laser(); shake = Math.max(shake, 0.35);
      if (Math.abs(heroX - l.x) < LANE_W / 2 - 0.15) hurt(Math.round(boss.dmg * 1.2));
      armyStrip(l.x, LANE_W / 2);
      for (let k = 0; k < 6; k++) particles.emit(V(l.x + (Math.random() - 0.5) * LANE_W * 0.6, 0.3, heroZ - 2 + Math.random() * 10), { n: 2, color: '#ff8aa0', speed: 3, up: 3, size: 0.12, life: 0.4 });
    } else {
      l.fireT += dt;
      const k = 1 - l.fireT / 0.35;
      l.beam.scale.x = LANE_W * 0.7 * Math.max(0.05, k); l.core.scale.x = LANE_W * 0.25 * Math.max(0.05, k);
      l.strip.material.opacity = 0.6 * Math.max(0, k);
      if (l.fireT >= 0.35) { removeLaser(l); lasers.splice(i, 1); }
    }
  }
}
// 레이저 줄 안의 병사는 쓰러진다
function armyStrip(x, hw) {
  let lost = 0;
  for (const s of army.list) if (Math.abs(s.x - x) < hw && Math.random() < 0.5) { s.dead = true; lost++; particles.emit(V(s.x, 0.3, s.z), { n: 2, color: '#f2a341', speed: 3, up: 3, size: 0.09, life: 0.4 }); }
  if (lost) army.prune();
}
function updateDusts(dt) {
  for (let i = dusts.length - 1; i >= 0; i--) {
    const d = dusts[i];
    d.t += dt / Math.max(0.8, 1.15 - phase * 0.04);
    const t = clamp(d.t, 0, 1);
    d.mesh.position.lerpVectors(d.from, d.to, t);
    d.mesh.position.y = lerp(d.from.y, 0.5, t) + Math.sin(t * Math.PI) * 4;
    d.mesh.rotation.x += dt * 6;
    d.mark.scale.setScalar((0.5 + t * 0.6) * d.r / 1.05);
    d.mark.material.opacity = 0.3 + t * 0.6;
    if (d.t >= 1) {
      const cheese = d.mesh.geometry === cheeseGeo;
      particles.emit(d.to.clone().setY(0.4), { n: 18, color: cheese ? '#ffc83d' : '#8d827a', speed: 5, up: 4, size: 0.22, life: 0.7 });
      rings.add(d.to, { color: cheese ? '#ffe28a' : '#d8cfc6', size: d.r * 1.9 });
      if (Math.abs(heroX - d.to.x) < d.r) hurt(boss.dmg);
      armyBlast(d.to.x, d.to.z, d.r + 0.15);
      scene.remove(d.mesh, d.mark); d.mark.material.dispose();
      dusts.splice(i, 1);
    }
  }
}

function updateBoss(dt) {
  // 보스가 다가와서 자리 잡기
  const stopZ = heroZ + boss.stop;
  if (boss.z > stopZ) boss.z -= dt * 2.4;
  boss.x += (clamp(heroX, -1.2, 1.2) - boss.x) * dt * (boss.kind === 'drone' ? 0.9 : 0.6);
  boss.model.root.position.set(boss.x, 0, boss.z);
  bossAtk -= dt;
  if (bossAtk <= 0 && boss.z <= stopZ + 2 && boss.hp > 0) {
    const hpR = boss.hp / boss.max;
    if (boss.kind === 'king') attackKing(hpR);
    else if (boss.kind === 'drone') attackDrone(hpR);
    else attackDust(hpR);
    boss.atkN++;
    boss.model.attack?.();
  }
  updateDusts(dt);
  updateLasers(dt);
  if (boss.hp <= 0 && state === 'boss') {
    state = 'win'; stateT = 0; hero.mode = 'win'; music.stop(); sfx.win(); freeze(0.25); buzz([60, 40, 60, 40, 220]);
    for (let i = 0; i < 4; i++) setTimeout(() => explode(V(boss.x + (Math.random() - 0.5) * 3, 1 + Math.random() * 3, boss.z), 0, 0, false), i * 180);
    setTimeout(() => { if (boss) { boss.model.root.visible = false; particles.emit(V(boss.x, 2, boss.z), { n: 60, color: '#7b3fd1', speed: 9, up: 9, size: 0.3, life: 1.1 }); } }, 700);
    for (let i = 0; i < 12 + phase * 3; i++) dropCoin(V(boss.x + (Math.random() - 0.5) * 3, 2, boss.z - 2));
    const pts = 300 * phase;
    addScore(pts); bossKills++; track('boss', 1, boss.kind);
    toast(`${boss.name} 처치!`, `+${pts.toLocaleString()}점`);
    persist();
    clearBossFx();
    // 소환된 졸개도 함께 사라진다
    for (const m of swarm.list) if (!m.dead && m.z > heroZ) killSwarm(m, false);
  }
}

// 보스를 쓰러뜨리면 다음 구간을 이어 붙이고 계속 달린다
// 예상 화력이 실제 화력의 1.3배를 넘으면 맞춰 내린다 (게이트를 다 못 먹었어도 다음 구간이 벽이 되지 않게)
function catchUpExp() {
  const act = weaponDps(stats.tier, stats.dmg, stats.rate), ex = weaponDps(exp.tier, exp.dmg, exp.rate);
  if (ex > act * 1.3) exp.dmg *= (act * 1.3) / ex;
  exp.army = Math.min(exp.army, army.count * 1.5 + 10);
  if (!ride) exp.ride = Math.min(exp.ride, 0.15);
}
function nextPhase() {
  phase++;
  if (boss) { scene.remove(boss.model.root); disposeTree(boss.model.root); boss = null; }
  for (const e of ents) if (!e.dead) removeEnt(e);
  ents = [];
  catchUpExp();
  spawnSegment(len);
  state = 'play'; stateT = 0;
  hero.mode = ride ? 'idle' : 'run';
  hero.root.rotation.set(0, 0, 0);
  $('bossbar').hidden = true;
  music.play('run');
  const nv = vehicleFor(phase);
  toast(`구간 ${phase}`, nv && nv.minLv === phase ? `새 탈것 등장: ${nv.name}!` : '적이 더 강해졌어요!');
}

function updateCoins(dt) {
  for (let i = coins.length - 1; i >= 0; i--) {
    const c = coins[i];
    c.t += dt;
    c.mesh.rotation.y += dt * 10;
    if (c.t < 0.35) { c.v.y -= 18 * dt; c.mesh.position.addScaledVector(c.v, dt); }
    else {
      tmp2.set(heroX, 1, heroZ);
      c.mesh.position.lerp(tmp2, Math.min(1, dt * (6 + c.t * 10)));
      if (c.mesh.position.distanceTo(tmp2) < 0.5) { runCoins += 1; save.coins += 1; sfx.coin(); track('coin'); scene.remove(c.mesh); coins.splice(i, 1); }
    }
  }
}

function updateCamera(dt) {
  let pos, look;
  if (state === 'menu') {
    pos = V(0, 1.25, 3.3); look = V(0, -0.15, 0);
  } else {
    // 높은 곳에서 길 앞쪽을 길게 내려다본다 (광고처럼 생쥐 강이 한눈에)
    const r = 5.4 * camDist, h = 5.4 * camDist;
    const behind = V(heroX * 0.55, h, heroZ - r);
    const ahead = V(heroX * 0.7, 0, heroZ + 9);
    if (state === 'boss' || state === 'win') { behind.y += 1.4; behind.z -= 1.4; ahead.z += 3; ahead.y = 2; }
    if (ride) { behind.y += ride.def.camUp; behind.z -= ride.def.camUp * 0.6; ahead.y += ride.def.camUp * 0.4; }
    if (state === 'intro') {
      const a = introT * introT * (3 - 2 * introT) * Math.PI;
      const rr = lerp(3.3, r, introT), hh = lerp(1.25, h, introT);
      pos = V(Math.sin(a) * (rr * 0.6 + 2), hh + Math.sin(a) * 1.5, Math.cos(a) * rr);
      look = V(0, lerp(-0.15, 0, introT), lerp(0, 9, introT * introT));
      camPos.copy(pos); camLook.copy(look);
    } else { pos = behind; look = ahead; }
  }
  if (state !== 'intro') {
    const k = Math.min(1, dt * (state === 'menu' ? 3 : 6));
    camPos.lerp(pos, k); camLook.lerp(look, k);
  }
  // 빨리 달릴수록 화면이 넓어지며 속도감을 준다
  const fovT = baseFov + (state === 'play' ? clamp(speed / RUN_SPEED, 0, 1.5) * 7 : 0);
  if (Math.abs(camera.fov - fovT) > 0.02) { camera.fov += (fovT - camera.fov) * Math.min(1, dt * 3); camera.updateProjectionMatrix(); }
  camera.position.copy(camPos);
  if (shake > 0) camera.position.add(V((Math.random() - 0.5) * shake * 0.5, (Math.random() - 0.5) * shake * 0.4, 0));
  camera.lookAt(camLook);
  sky.position.copy(camera.position);
  // 그림자 상자는 주인공을 따라간다
  const fz = state === 'menu' ? 0 : heroZ;
  sun.position.set(heroX + 6, 14, fz - 4);
  sun.target.position.set(heroX, 0, fz + 6);
}

// ---------- HUD ----------
let hudCache = '';
function updateHud() {
  if (state === 'menu' || state === 'result') return;
  $('hpFill').style.width = `${(hp / hpMax) * 100}%`;
  $('hpText').textContent = `${Math.ceil(hp)} / ${hpMax}`;
  $('prog').style.width = `${clamp((heroZ - segZ0) / (len - segZ0), 0, 1) * 100}%`;
  $('hudScore').textContent = score().toLocaleString();
  $('armorBar').hidden = !ride;
  if (ride) {
    $('armorFill').style.width = `${Math.max(0, ride.armor / ride.max) * 100}%`;
    $('hpText').textContent = `${Math.ceil(hp)} / ${hpMax} · 장갑 ${Math.max(0, Math.ceil(ride.armor))}`;
  }
  const key = `${army.count}|${stats.tier}|${save.coins}|${phase}|${stats.dmg.toFixed(2)}|${stats.rate.toFixed(2)}|${stats.range}|${ride ? ride.def.key : ''}`;
  if (key !== hudCache) {
    hudCache = key;
    $('coinText').textContent = save.coins;
    $('hudStage').textContent = `구간 ${phase}`;
    $('wName').textContent = WEAPONS[stats.tier].name;
    $('wPips').innerHTML = WEAPONS.map((_, i) => `<i class="${i <= stats.tier ? 'on' : ''}"></i>`).join('');
    $('wStats').textContent = `공격 ×${stats.dmg.toFixed(2)} · 연사 ×${stats.rate.toFixed(2)} · 사거리 ${stats.range}`;
    $('wArmy').hidden = !army.count;
    if (army.count) $('wArmy').textContent = `병사 ${army.count} · ${ALLY_WEAPONS[army.rank].name} · 부대 화력 +${Math.round(army.count * ALLY_DPS * allyPower(save.up.army) * 100)}%`;
    $('wRide').hidden = !ride;
    if (ride) $('wRide').textContent = `탈것 · ${ride.def.name} · ${ride.def.weapon}`;
  }
  if (boss) $('bossFill').style.width = `${Math.max(0, boss.hp / boss.max) * 100}%`;
}

// ---------- 메뉴 / 결과 ----------
function showHud(on) { $('hud').hidden = !on; $('weaponChip').hidden = !on; $('pad').hidden = !on; }
function renderMenu() {
  $('menuStage').textContent = `최고 ${save.bestScore.toLocaleString()}점`;
  $('menuCoins').textContent = save.coins;
  $('pick-nodeok').hidden = !PLAYABLE.includes('nodeok');
  $('picks').classList.toggle('solo', PLAYABLE.length < 2);
  $('pickLabel').textContent = PLAYABLE.length < 2 ? '주인공' : '고양이 고르기';
  for (const k of PLAYABLE) {
    const b = $(`pick-${k}`);
    b.classList.toggle('on', save.cat === k);
    b.setAttribute('aria-pressed', save.cat === k ? 'true' : 'false');
  }
}
// 병사 등급을 모양과 무기에 적용 (announce: 강화 화면에서 올렸을 때 알림)
function applyAllyRank(announce) {
  const r = allyRank(save.up.army || 0);
  const changed = r !== army.rank;
  army.setRank(r);
  if (announce && changed) {
    toast('병사 무기 업그레이드!', ALLY_WEAPONS[r].name);
    if (army.count) particles.emit(V(heroX, 1, heroZ - 0.5), { n: 30, color: ALLY_WEAPONS[r].helm, speed: 4, up: 5, size: 0.12, life: 0.8, grav: 6 });
  }
}
applyAllyRank(false);
// 강화 버튼 (일시정지 화면에서 쓴다)
function renderUps() {
  $('pauseCoins').textContent = save.coins;
  const box = $('ups'); box.innerHTML = '';
  for (const u of UPS) {
    const l = save.up[u.key] || 0, cost = (u.cost || upCost)(l);
    const b = document.createElement('button');
    b.type = 'button'; b.id = `up-${u.key}`;
    b.className = 'up' + (save.coins < cost ? ' poor' : '');
    b.innerHTML = `<span class="un">${u.name}</span><span class="ul">${u.desc(l)} → ${u.desc(l + 1)}</span><span class="uc"><svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="7" fill="#ffcf33" stroke="#b88600" stroke-width="1.5"/></svg>${cost}</span>`;
    b.setAttribute('aria-label', `${u.name} 강화, ${cost} 코인`);
    b.addEventListener('click', () => {
      initAudio();
      if (save.coins < cost) { sfx.bad(); return; }
      save.coins -= cost; save.up[u.key]++; persist(); sfx.upgrade();
      if (u.key === 'hp') { const old = hpMax; hpMax = calcHpMax(); hp += hpMax - old; }
      if (u.key === 'army') applyAllyRank(true);
      hudCache = ''; renderUps();
      $('up-' + u.key)?.focus({ preventScroll: true });
    });
    box.appendChild(b);
  }
}
// ---------- 미션 · 업적 ----------
let missionT = 0, bannerT = -1;
const bannerQ = [];
onMissionDone((kind, text) => bannerQ.push({ kind, text }));
function updateBanner(dt) {
  const was = bannerT; bannerT -= dt;
  if (was > 0 && bannerT <= 0) $('mbanner').classList.remove('show');
  if (bannerT <= -0.3 && bannerQ.length) {
    const b = bannerQ.shift();
    $('mbK').textContent = b.kind; $('mbT').textContent = b.text;
    $('mbanner').classList.toggle('ach', b.kind === '업적 달성');
    $('mbanner').classList.add('show'); bannerT = 2.4;
    if (state !== 'menu') sfx.heal();
  }
}
const COIN_SVG = '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="7" fill="#ffcf33" stroke="#b88600" stroke-width="1.5"/></svg>';
let missionTab = 'daily';
function renderMissionBadge() {
  const n = claimable();
  $('missionBadge').hidden = !n; $('missionBadge').textContent = n;
}
function missionItem({ title, sub, stars, prog, n, coin, done, claimed, all, onClaim }) {
  const el = document.createElement('div');
  el.className = 'mi' + (claimed || all ? ' got' : '');
  const t = document.createElement('div'); t.className = 'mt';
  t.textContent = title;
  if (stars) { const st = document.createElement('span'); st.className = 'stars'; st.innerHTML = ' ' + '★'.repeat(stars[0]) + `<i>${'★'.repeat(stars[1] - stars[0])}</i>`; t.appendChild(st); }
  if (sub) { const sm = document.createElement('small'); sm.textContent = sub; t.appendChild(sm); }
  const bar = document.createElement('div'); bar.className = 'mbar';
  bar.innerHTML = `<i style="width:${Math.min(100, (prog / n) * 100).toFixed(1)}%"></i>`;
  const p = document.createElement('div'); p.className = 'mp';
  p.textContent = `${Math.floor(prog).toLocaleString()} / ${n.toLocaleString()}`;
  const b = document.createElement('button'); b.type = 'button';
  b.className = 'claim' + (done && !claimed ? ' ready' : '');
  b.disabled = !done || claimed || all;
  b.innerHTML = `${claimed || all ? '완료' : done ? '받기' : '진행 중'}<small>${COIN_SVG}${coin}</small>`;
  b.setAttribute('aria-label', `${title} 보상 코인 ${coin}개 ${claimed || all ? '받음' : done ? '받기' : '진행 중'}`);
  b.addEventListener('click', () => {
    const c = onClaim();
    if (!c) return;
    save.coins += c; persist(); sfx.upgrade();
    popupAt(b, `+${c}`);
    renderMissions(); renderMissionBadge(); renderMenu();
  });
  el.append(t, b, bar, p);
  return el;
}
function popupAt(el, text) {
  const r = el.getBoundingClientRect();
  const d = document.createElement('div'); d.className = 'pop big'; d.textContent = text; d.style.color = '#ffcf33';
  d.style.left = `${r.left + r.width / 2}px`; d.style.top = `${r.top}px`;
  $('pops').appendChild(d); setTimeout(() => d.remove(), 1100);
}
function renderMissions() {
  const box = $('mlist'); box.textContent = '';
  const ds = dailyList(), as = achList();
  const nd = ds.filter((d) => d.done && !d.claimed).length, na = as.filter((a) => a.done).length;
  $('badgeDaily').hidden = !nd; $('badgeDaily').textContent = nd;
  $('badgeAch').hidden = !na; $('badgeAch').textContent = na;
  // 모두 받기: 오늘의 미션과 업적(여러 단계가 밀려 있으면 그것까지) 보상 합계
  const total = ds.filter((d) => d.done && !d.claimed).reduce((a, d) => a + d.coin, 0) + pendingAchCoins();
  $('claimAll').hidden = !(nd + na);
  $('claimAll').innerHTML = `모두 받기<small>${COIN_SVG}${total.toLocaleString()}</small>`;
  $('claimAll').setAttribute('aria-label', `미션과 업적 보상 모두 받기, 코인 ${total}개`);
  $('tabDaily').setAttribute('aria-selected', String(missionTab === 'daily'));
  $('tabAch').setAttribute('aria-selected', String(missionTab === 'ach'));
  if (missionTab === 'daily') {
    $('missionSub').textContent = '매일 자정에 새 미션 3개가 나와요';
    ds.forEach((d) => box.appendChild(missionItem({ title: d.text, prog: d.prog, n: d.n, coin: d.coin, done: d.done, claimed: d.claimed, onClaim: () => claimDaily(d.i) })));
  } else {
    $('missionSub').textContent = '단계를 넘을 때마다 별과 코인을 받아요';
    as.forEach((a) => box.appendChild(missionItem({ title: a.name, sub: a.all ? '모든 단계 완료!' : a.text, stars: [a.stars, a.total], prog: a.all ? a.n : a.prog, n: a.n, coin: a.coin, done: a.done, claimed: false, all: a.all, onClaim: () => claimAch(a.id) })));
  }
}
// 업적은 한 번에 여러 단계를 넘었을 수 있어서 단계마다 보상을 더한다
function pendingAchCoins() {
  let sum = 0;
  for (const a of achList()) if (a.done) sum += a.pendingCoins;
  return sum;
}
function claimAllRewards() {
  let got = 0;
  dailyList().forEach((d) => { if (d.done && !d.claimed) got += claimDaily(d.i); });
  for (const a of achList()) { let c; while ((c = claimAch(a.id))) got += c; }
  if (!got) return;
  save.coins += got; persist(); sfx.upgrade(); buzz(30);
  popupAt($('claimAll'), `+${got.toLocaleString()}`);
  renderMissions(); renderMissionBadge(); renderMenu();
  $('missionClose').focus({ preventScroll: true });
}
$('claimAll').addEventListener('click', claimAllRewards);
function openMissions(open) {
  $('missions').hidden = !open; $('menu').hidden = open;
  if (open) {
    initAudio();
    if (missionTab === 'daily' && !dailyList().some((d) => d.done && !d.claimed) && achList().some((a) => a.done)) missionTab = 'ach';
    renderMissions(); $('missionClose').focus({ preventScroll: true });
  } else { renderMissionBadge(); renderMenu(); $('missionBtn').focus({ preventScroll: true }); }
}
$('missionBtn').addEventListener('click', () => openMissions(true));
$('missionClose').addEventListener('click', () => openMissions(false));
$('tabDaily').addEventListener('click', () => { missionTab = 'daily'; renderMissions(); });
$('tabAch').addEventListener('click', () => { missionTab = 'ach'; renderMissions(); });

// ---------- 홈 화면에 설치 (앱처럼) ----------
const inFrame = (() => { try { return window.self !== window.top; } catch (e) { return true; } })();
const standalone = matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || navigator.standalone === true;
const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
let installEvt = null;
function renderInstall() {
  // 앱으로 이미 열었거나 다른 페이지 안(아티팩트)에서 열렸으면 버튼을 숨긴다
  $('installBtn').hidden = inFrame || standalone || !(installEvt || isIOS);
}
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; renderInstall(); });
window.addEventListener('appinstalled', () => { installEvt = null; renderInstall(); toast('설치 완료!', '홈 화면의 쿵덕 런앤건 아이콘으로 열어요'); });
$('installBtn').addEventListener('click', async () => {
  initAudio();
  if (installEvt) {
    const e = installEvt; installEvt = null;
    e.prompt();
    try { await e.userChoice; } catch (err) { /* 취소 */ }
    renderInstall();
    return;
  }
  $('installText').innerHTML = isIOS
    ? '<b>사파리</b>에서 이렇게 하면 홈 화면에 앱처럼 생겨요.<ol><li>아래(아이패드는 위) 가운데 <b>공유</b> 버튼 누르기</li><li><b>홈 화면에 추가</b> 누르기</li><li>오른쪽 위 <b>추가</b> 누르기</li></ol>'
    : '브라우저 메뉴(⋮)에서 <b>홈 화면에 추가</b> 또는 <b>앱 설치</b>를 눌러 주세요.';
  $('installHelp').hidden = false; $('menu').hidden = true; $('installClose').focus({ preventScroll: true });
});
$('installClose').addEventListener('click', () => { $('installHelp').hidden = true; $('menu').hidden = false; });
renderInstall();
// 오프라인에서도 열리게 (https나 내 컴퓨터에서 열었을 때만)
if ('serviceWorker' in navigator && !inFrame && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  const reg = () => navigator.serviceWorker.register('sw.js').catch(() => {});
  if (document.readyState === 'complete') reg(); else window.addEventListener('load', reg);
}

// 친구 순위표 (아티팩트 링크로 열었을 때만)
const NO_WRITE = '순위에 올리려면 링크 공유 권한이 \'참여\'(Contributor) 이상이어야 해요';
function renderRanks() {
  const r = rankState();
  $('menuRank').hidden = !r.on; $('resRank').hidden = !r.on;
  // 순위표가 보이면 메뉴가 길어지니, 고를 고양이가 하나뿐일 때는 고양이 카드를 숨겨 3D 쿵이 보이게
  $('picks').hidden = $('pickLabel').hidden = r.on && PLAYABLE.length < 2;
  if (!r.on) return;
  renderRank($('menuRankList'), { limit: 3 });
  renderRank($('resRankList'), { limit: 5 });
  const rk = myRank();
  $('resRankTitle').textContent = rk ? `친구 순위 · 나는 ${rk}위` : '친구 순위';
  for (const id of ['menuRankNote', 'resRankNote']) { $(id).hidden = r.canWrite; $(id).textContent = NO_WRITE; }
}
$('nick').value = getName();
$('nick').addEventListener('change', () => { $('nick').value = setName($('nick').value) || getName(); renameMine(); });
$('nick').addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') $('nick').blur(); });
initRank(renderRanks).catch(() => {});

function pickCat(k) {
  initAudio();
  if (save.cat !== k) { save.cat = k; persist(); menuCats[k].hop(); sfx.good(); }
  hero = menuCats[k];
  renderMenu();
}
function showMenu() {
  state = 'menu'; music.stop();
  setupMenuScene();
  $('menu').hidden = false; $('result').hidden = true; showHud(false); $('bossbar').hidden = true;
  renderMenu(); renderRanks(); renderMissionBadge();
}
function startGame(fromMenu) {
  initAudio();
  if (!fromMenu) { setupMenuScene(); }
  for (const k of PLAYABLE) {
    if (k === save.cat || !menuCats[k]) continue;
    particles.emit(V(menuCats[k].root.position.x, 0.8, 0), { n: 18, color: '#ffffff', speed: 3, up: 3, size: 0.18, life: 0.6 });
    scene.remove(menuCats[k].root);
  }
  hero = menuCats[save.cat];
  resetRun();
  hero.root.position.x = menuX(save.cat);
  hero.root.rotation.y = -menuX(save.cat) * 0.24;
  hero.mode = 'idle';
  selectRing.visible = false;
  $('portrait').src = `assets/${save.cat}_2_L.png`;
  $('menu').hidden = true; $('result').hidden = true; showHud(true); $('bossbar').hidden = true;
  hudCache = '';
  state = fromMenu ? 'intro' : 'intro'; introT = fromMenu ? 0 : 0.35; stateT = 0;
  dmgAcc.clear();
  track('run');
  music.play('run');
}
function showResult() {
  state = 'result';
  const sc = score(), isBest = sc > save.bestScore;
  if (isBest) save.bestScore = sc;
  persist();
  submitScore(sc, phase); renderRanks();
  trackMax('score', sc); trackMax('dist', Math.floor(heroZ)); saveMissions();
  const cl = claimable();
  $('resMission').hidden = !cl;
  $('resMission').textContent = `받을 미션 보상이 ${cl}개 있어요 · 메뉴의 '미션 · 업적'에서 받으세요`;
  $('resTitle').textContent = '게임 오버'; $('resTitle').className = 'res-title lose';
  $('resScore').textContent = sc.toLocaleString();
  $('resBest').textContent = isBest ? '최고 기록 달성!' : `최고 기록 ${save.bestScore.toLocaleString()}점`;
  $('resBest').classList.toggle('new', isBest);
  $('resSub').textContent = `${Math.floor(heroZ).toLocaleString()}m 달림 · 보스 ${bossKills}마리 처치`;
  $('resBreak').textContent = `이번 판에 주운 코인 ${runCoins} (일시정지 화면에서 강화에 쓸 수 있어요)`;
  $('nextBtn').textContent = '다시 달리기';
  $('resCoins').textContent = runCoins;
  showHud(false); $('bossbar').hidden = true; $('result').hidden = false;
  $('nextBtn').focus({ preventScroll: true });
}

$('pick-kung').addEventListener('click', () => pickCat('kung'));
$('pick-nodeok').addEventListener('click', () => pickCat('nodeok'));
$('startBtn').addEventListener('click', () => startGame(true));
$('nextBtn').addEventListener('click', () => startGame(false));
$('homeBtn').addEventListener('click', () => showMenu());
$('muteBtn').addEventListener('click', () => {
  audio.muted = !audio.muted;
  music.setMuted(audio.muted);
  $('muteBtn').classList.toggle('off', audio.muted);
  $('muteBtn').setAttribute('aria-label', audio.muted ? '소리 켜기' : '소리 끄기');
});
// ---------- 일시정지 ----------
let paused = false;
const canPause = () => state === 'intro' || state === 'play' || state === 'boss' || state === 'win';
function setPaused(p) {
  if (p && !canPause()) return;
  if (p === paused) return;
  paused = p;
  $('pause').hidden = !p;
  if (p) {
    drag = null; keys.l = keys.r = false;
    $('pauseSub').textContent = `${score().toLocaleString()}점 · 구간 ${phase} · 체력 ${Math.ceil(hp)}/${hpMax}`;
    renderUps();
    music.stop(); persist();
    $('resumeBtn').focus({ preventScroll: true });
  } else {
    last = performance.now();
    if (canPause() && state !== 'win') music.play(state === 'boss' ? 'boss' : 'run');
  }
}
$('pauseBtn').addEventListener('click', () => setPaused(true));
$('resumeBtn').addEventListener('click', () => setPaused(false));
$('restartBtn').addEventListener('click', () => { setPaused(false); startGame(false); });
$('quitBtn').addEventListener('click', () => { setPaused(false); submitScore(score(), phase); showMenu(); });
// 다른 앱으로 나가거나 화면이 꺼지면 자동으로 멈춘다
document.addEventListener('visibilitychange', () => { last = performance.now(); if (document.hidden) setPaused(true); });
window.addEventListener('blur', () => setPaused(true));

// ---------- 루프 ----------
let last = performance.now();
function frame(now) {
  let dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (paused) { renderer.render(scene, camera); requestAnimationFrame(frame); return; }
  if (hitStop > 0) { hitStop -= dt; dt *= 0.12; }
  update(dt);
  flushDmg(dt);
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

// 자동 플레이 검증용 훅
window.__rg = {
  step: (dt) => update(dt),
  swarm, army,
  get: () => ({ state, heroX, heroZ, hp, hpMax, len, ents, stats, boss, runCoins, ride, phase, score: score(), bossKills, segZ0, stateT, paused, hitStop, army: army.count, exp }),
  setTarget: (x) => { targetX = clamp(x, -MOVE_W, MOVE_W); },
  hurt: (d) => { invuln = 0; hurt(d); },
  start: () => startGame(true),
  upgrade: () => upgradeWeapon(),
  forceBoss: (k) => { makeBoss(k, boss.max, boss.minionHp); heroZ = len - 0.3; },
  save,
};

await Promise.all([...PLAYABLE, 'boss'].map((k) => loadGlbCat(`assets/models/${k}.gltf.json`).then((g) => { GLB[k] = g; }).catch(() => {})));
showMenu();
// 글꼴이 늦게 오면 3D 글자를 다시 그린다
Promise.all([document.fonts?.load('80px "Black Han Sans"'), document.fonts?.load('40px "Jua"')]).catch(() => {}).then(() => {
  for (const e of ents) {
    if (e.halves) e.halves.forEach((h, i) => h && (h.label.text = null, h.label.lines(STAT_LONG[e.sides[i].stat], valText(e.sides[i]))));
    else if (e.m && e.m.label) { e.m.label.text = null; e.m.label.set(Math.ceil(e.hp)); }
  }
});
$('startBtn').disabled = false;
requestAnimationFrame(frame);
