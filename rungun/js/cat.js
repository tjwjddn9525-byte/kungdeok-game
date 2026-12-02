// 쿵 / 노덕 3D 캐릭터: 부위별로 만들고 관절을 움직여 모션을 준다
import * as THREE from 'three';
import { toon, part, G, furTexture } from './toon.js';

export const CATS = {
  kung: {
    name: '쿵', title: '은빛 연사왕', trait: '연사 속도 +35%',
    fur: '#b9bec9', dark: '#676c79', light: '#f5f7fb', nose: '#f19bb2', iris: '#63c25a',
    earIn: '#f4a9bb', legs: '#b9bec9', paws: '#f5f7fb', tail: ['#b9bec9', '#676c79'], tailR: 1,
  },
  nodeok: {
    name: '노덕', title: '묵직한 한 방', trait: '공격력 +30% · 체력 +20%',
    fur: '#f2e4c9', dark: '#55362a', light: '#fff7e8', nose: '#3f281e', iris: '#5fa9ec',
    earIn: '#b9787a', legs: '#55362a', paws: '#55362a', tail: ['#55362a', '#4a2e23'], tailR: 1.18,
  },
};

function headTex(kind, P) {
  return furTexture(P.fur, (g) => {
    if (kind === 'kung') {
      // 흰 주둥이와 턱
      const r = g.createRadialGradient(128, 168, 10, 128, 168, 70);
      r.addColorStop(0, 'rgba(250,251,255,1)'); r.addColorStop(0.6, 'rgba(250,251,255,.9)'); r.addColorStop(1, 'rgba(250,251,255,0)');
      g.fillStyle = r; g.fillRect(40, 100, 180, 156);
      // 이마의 은은한 M 무늬와 정수리 줄무늬
      g.strokeStyle = 'rgba(103,108,121,.7)'; g.lineCap = 'round'; g.lineJoin = 'round'; g.lineWidth = 4;
      g.beginPath(); g.moveTo(108, 88); g.quadraticCurveTo(112, 66, 118, 62); g.quadraticCurveTo(124, 72, 128, 80); g.quadraticCurveTo(132, 72, 138, 62); g.quadraticCurveTo(144, 66, 148, 88); g.stroke();
      g.lineWidth = 5;
      for (const x of [118, 128, 138]) { g.beginPath(); g.moveTo(x, 52); g.quadraticCurveTo(x + 3, 26, x - 2, 0); g.stroke(); }
      g.lineWidth = 3.5;
      for (const dx of [-1, 1]) {
        g.beginPath(); g.moveTo(128 + dx * 64, 104); g.quadraticCurveTo(128 + dx * 78, 100, 128 + dx * 92, 108); g.stroke();
      }
      g.lineWidth = 6; g.strokeStyle = 'rgba(103,108,121,.8)';
      for (let x = 200; x < 512; x += 34) { g.beginPath(); g.moveTo(x, 10); g.quadraticCurveTo(x + 10, 60, x, 120); g.stroke(); }
    } else {
      // 초콜릿 마스크
      const r = g.createRadialGradient(128, 150, 8, 128, 150, 82);
      r.addColorStop(0, 'rgba(78,49,36,1)'); r.addColorStop(0.55, 'rgba(84,54,40,.95)'); r.addColorStop(1, 'rgba(84,54,40,0)');
      g.fillStyle = r; g.fillRect(30, 50, 200, 206);
    }
  });
}
function bodyTex(kind, P) {
  return furTexture(P.fur, (g) => {
    const r = g.createRadialGradient(128, 160, 10, 128, 160, 90);
    r.addColorStop(0, P.light); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(20, 60, 220, 196);
    if (kind === 'kung') {
      g.strokeStyle = P.dark; g.lineWidth = 9; g.lineCap = 'round';
      for (let x = 190; x < 560; x += 38) { g.beginPath(); g.moveTo(x % 512, 0); g.bezierCurveTo((x + 16) % 512, 50, (x - 12) % 512, 100, x % 512, 150); g.stroke(); }
    } else {
      const b = g.createLinearGradient(0, 0, 0, 256);
      b.addColorStop(0, 'rgba(160,120,85,.35)'); b.addColorStop(0.5, 'rgba(160,120,85,0)');
      g.fillStyle = b; g.fillRect(256, 0, 256, 256);
    }
  });
}

export function createCat(kind) {
  const P = CATS[kind];
  const mats = [];
  const M = (color, extra) => { const m = toon(color, { unique: true, ...extra }); mats.push(m); return m; };
  const furHead = M('#ffffff', { map: headTex(kind, P) });
  const furBody = M('#ffffff', { map: bodyTex(kind, P) });
  const fur = M(P.fur), dark = M(P.dark), light = M(P.light), legsM = M(P.legs), pawsM = M(P.paws);
  const black = toon('#1d1418'), white = toon('#ffffff');

  const root = new THREE.Group();
  const rig = new THREE.Group(); root.add(rig);
  const torso = new THREE.Group(); torso.position.y = 0.34; rig.add(torso);

  // 몸통
  const body = part(G.sphere(1, 24, 18), furBody, { thick: 0.02 });
  body.scale.set(0.34, 0.39, 0.31); body.position.y = 0.3; body.rotation.y = 0; torso.add(body);
  const chest = part(G.sphere(1), kind === 'kung' ? light : M(P.light), { thick: 0.015 });
  chest.scale.set(0.24, 0.27, 0.12); chest.position.set(0, 0.36, 0.22); torso.add(chest);

  // 머리
  const head = new THREE.Group(); head.position.y = 0.84; torso.add(head);
  const skull = part(G.sphere(0.42, 28, 20), furHead, { thick: 0.024 });
  skull.rotation.y = 0; head.add(skull);
  for (const s of [-1, 1]) {
    const cheek = part(G.sphere(0.17), fur, { thick: 0.02 });
    cheek.position.set(s * 0.27, -0.13, 0.12); cheek.scale.set(1, 0.85, 0.9); head.add(cheek);
    const pad = part(G.sphere(0.085), kind === 'kung' ? light : dark, { outline: false });
    pad.position.set(s * 0.066, -0.135, 0.355); head.add(pad);
  }
  const chin = part(G.sphere(0.07), kind === 'kung' ? light : dark, { outline: false });
  chin.position.set(0, -0.2, 0.32); head.add(chin);
  const nose = part(G.sphere(1), toon(P.nose), { outline: false });
  nose.scale.set(0.048, 0.034, 0.03); nose.position.set(0, -0.08, 0.418); head.add(nose);
  for (const s of [-1, 1]) {
    const mouth = new THREE.Mesh(G.torus(0.03, 0.008, 4, 10, Math.PI), black);
    mouth.position.set(s * 0.03, -0.12, 0.41); mouth.rotation.z = Math.PI; head.add(mouth);
    for (let k = 0; k < 3; k++) {
      const w = new THREE.Mesh(G.box(0.22, 0.008, 0.008), white);
      w.position.set(s * 0.25, -0.1 + k * 0.03 - 0.03, 0.31);
      w.rotation.set(0, -s * 0.35, s * (k - 1) * 0.14);
      head.add(w);
    }
  }

  // 눈
  const eyes = [];
  for (const s of [-1, 1]) {
    const eye = new THREE.Group();
    eye.position.set(s * 0.155, 0.02, 0.365); eye.rotation.y = s * 0.38;
    const iris = new THREE.Mesh(G.sphere(0.095), toon(P.iris));
    iris.scale.set(1, kind === 'kung' ? 1.15 : 0.95, 0.42); eye.add(iris);
    const ring = new THREE.Mesh(G.torus(0.095, 0.012, 6, 24), black);
    ring.scale.set(1, kind === 'kung' ? 1.15 : 0.95, 1); eye.add(ring);
    const pupil = new THREE.Mesh(G.sphere(0.058), black);
    pupil.scale.set(0.72, kind === 'kung' ? 1.08 : 0.9, 0.4); pupil.position.z = 0.024; eye.add(pupil);
    const hl = new THREE.Mesh(G.sphere(0.026, 10, 8), white); hl.position.set(-0.03, 0.04, 0.046); eye.add(hl);
    const hl2 = new THREE.Mesh(G.sphere(0.012, 8, 6), white); hl2.position.set(0.03, -0.03, 0.045); eye.add(hl2);
    if (kind === 'nodeok') {
      // 반쯤 감긴 시큰둥한 눈꺼풀과 눈썹
      const lid = new THREE.Mesh(new THREE.SphereGeometry(0.1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), dark);
      lid.scale.set(1.08, 1.0, 0.6); lid.rotation.x = 0.62; lid.position.z = 0.004; eye.add(lid);
      const brow = new THREE.Mesh(G.box(0.13, 0.022, 0.02), black);
      brow.position.set(s * 0.005, 0.072, 0.04); brow.rotation.z = s * 0.28; eye.add(brow);
    }
    head.add(eye); eyes.push(eye);
  }

  // 귀
  const ears = [];
  for (const s of [-1, 1]) {
    const ear = new THREE.Group();
    ear.position.set(s * 0.24, 0.3, 0.0); ear.rotation.set(-0.08, 0, -s * 0.34);
    const outer = part(G.cone(0.15, 0.31), kind === 'kung' ? fur : dark, { thick: 0.02 });
    outer.scale.z = 0.55; outer.position.y = 0.12; ear.add(outer);
    const inner = new THREE.Mesh(G.cone(0.095, 0.2), toon(P.earIn));
    inner.scale.z = 0.3; inner.position.set(0, 0.09, 0.045); ear.add(inner);
    head.add(ear); ears.push(ear);
  }

  // 팔
  const arms = [];
  for (const s of [-1, 1]) {
    const sh = new THREE.Group(); sh.position.set(s * 0.27, 0.5, 0.05);
    const arm = part(G.capsule(0.08, 0.14), kind === 'kung' ? fur : legsM, { thick: 0.018 });
    arm.position.y = -0.12; sh.add(arm);
    const paw = part(G.sphere(0.088), pawsM, { thick: 0.018 });
    paw.position.y = -0.26; sh.add(paw);
    torso.add(sh); arms.push(sh);
  }

  // 다리
  const legs = [];
  for (const s of [-1, 1]) {
    const hip = new THREE.Group(); hip.position.set(s * 0.14, 0.02, 0);
    const leg = part(G.capsule(0.1, 0.1), legsM, { thick: 0.018 });
    leg.position.y = -0.12; hip.add(leg);
    const foot = part(G.sphere(1), pawsM, { thick: 0.018 });
    foot.scale.set(0.115, 0.075, 0.155); foot.position.set(0, -0.28, 0.05); hip.add(foot);
    torso.add(hip); legs.push(hip);
  }

  // 꼬리 (마디마다 흔들림)
  const tail = [];
  let parent = new THREE.Group(); parent.position.set(0, 0.14, -0.27); torso.add(parent);
  const tailMats = P.tail.map((c) => M(c));
  for (let i = 0; i < 8; i++) {
    const seg = new THREE.Group();
    if (i > 0) seg.position.y = 0.1 * P.tailR;
    const r = (0.085 + Math.sin((i / 7) * Math.PI) * 0.035) * P.tailR;
    const ball = part(G.sphere(r, 14, 10), tailMats[i % 2 === 0 || kind === 'nodeok' ? 0 : 1], { thick: 0.018 });
    ball.scale.set(1, 1.25, 1); ball.position.y = 0.05 * P.tailR;
    seg.add(ball);
    parent.add(seg); tail.push(seg); parent = seg;
  }

  // 무기 거치점
  const gunAnchor = new THREE.Group(); gunAnchor.position.set(0.42, 0.5, 0.32); gunAnchor.scale.setScalar(1.4); torso.add(gunAnchor);

  // 발밑 그림자 원 (그림자맵이 꺼져도 붙어 보이게)
  const blob = new THREE.Mesh(new THREE.CircleGeometry(0.42, 24), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.18, depthWrite: false }));
  blob.rotation.x = -Math.PI / 2; blob.position.y = 0.01; root.add(blob);

  // ---------- 모션 ----------
  let t = Math.random() * 10, blinkT = 2 + Math.random() * 3, recoil = 0, flash = 0, hop = 0, deadT = 0;
  const api = {
    kind, root, gunAnchor, torso, mode: 'idle', weapon: null,
    setWeapon(w) {
      if (api.weapon) gunAnchor.remove(api.weapon.group);
      api.weapon = w; if (w) gunAnchor.add(w.group);
    },
    muzzle(out) {
      if (!api.weapon) return out.copy(root.position);
      return api.weapon.muzzle.getWorldPosition(out);
    },
    kick(amount = 1) { recoil = Math.min(1.4, recoil + amount); },
    hit() { flash = 1; },
    hop() { hop = 1; },
    update(dt) {
      t += dt;
      const mode = api.mode;
      // 눈 깜빡임
      blinkT -= dt;
      const blink = blinkT < 0.12 && blinkT > 0 ? 0.12 : 1;
      if (blinkT < 0) blinkT = 1.8 + Math.random() * 3.5;
      for (const e of eyes) e.scale.y = blink;

      recoil = Math.max(0, recoil - dt * 9);
      if (flash > 0) {
        flash = Math.max(0, flash - dt * 4);
        const f = flash * 0.85;
        for (const m of mats) m.emissive.setRGB(f, f * 0.4, f * 0.4);
      }
      hop = Math.max(0, hop - dt * 1.6);

      // 기본값으로 되돌릴 목표 자세
      let legA = 0, bob = 0, lean = 0.05, sway = 0, headX = 0, headY = 0, headZ = 0, armX = -1.25, armZ = 0.38, tailAmp = 0.18, tailSpd = 2.2, earFlap = 0;
      if (mode === 'run') {
        const ph = t * 12;
        legA = Math.sin(ph) * 0.95;
        bob = Math.abs(Math.sin(ph)) * 0.1;
        lean = 0.16 + Math.sin(ph * 2) * 0.03;
        sway = Math.sin(ph) * 0.06;
        headX = -0.1 - Math.sin(ph * 2) * 0.05; headZ = -Math.sin(ph) * 0.05;
        armX = -1.32 + Math.sin(ph * 2) * 0.05;
        tailAmp = 0.32; tailSpd = 6; earFlap = Math.sin(ph * 2) * 0.08;
      } else if (mode === 'idle' || mode === 'menu') {
        bob = 0; lean = 0.02 + Math.sin(t * 2.2) * 0.015;
        headY = Math.sin(t * 0.8) * 0.28; headX = Math.sin(t * 1.3) * 0.05; headZ = Math.sin(t * 0.6) * 0.08;
        armX = mode === 'menu' ? -0.95 : -1.2; armZ = 0.42;
        earFlap = Math.sin(t * 7) * (Math.sin(t * 0.9) > 0.85 ? 0.25 : 0);
      } else if (mode === 'win') {
        const ph = t * 8;
        bob = Math.abs(Math.sin(ph)) * 0.45; legA = Math.sin(ph) * 0.5;
        armX = -2.7 + Math.sin(ph) * 0.3; armZ = 0.15; headX = -0.2; tailAmp = 0.5; tailSpd = 9;
      }
      if (hop > 0) bob += Math.sin(hop * Math.PI) * 0.45;

      const k = Math.min(1, dt * 14);
      legs[0].rotation.x += (legA - legs[0].rotation.x) * k;
      legs[1].rotation.x += (-legA - legs[1].rotation.x) * k;
      rig.position.y += (bob - rig.position.y) * Math.min(1, dt * 20);
      torso.rotation.x += (lean - torso.rotation.x) * k;
      torso.rotation.z += (sway - torso.rotation.z) * k;
      head.rotation.x += (headX - head.rotation.x) * k;
      head.rotation.y += (headY - head.rotation.y) * Math.min(1, dt * 5);
      head.rotation.z += (headZ - head.rotation.z) * k;
      for (let i = 0; i < 2; i++) {
        const s = i === 0 ? -1 : 1;
        arms[i].rotation.x += (armX + recoil * 0.35 - arms[i].rotation.x) * Math.min(1, dt * 18);
        const az = mode === 'win' ? -s * armZ : (s < 0 ? -0.75 : 0.05);
        arms[i].rotation.z += (az - arms[i].rotation.z) * k;
        ears[i].rotation.x = -0.08 + earFlap;
      }
      gunAnchor.position.z = 0.34 - recoil * 0.1;
      gunAnchor.rotation.x = -recoil * 0.12;
      gunAnchor.visible = mode !== 'win';
      for (let i = 0; i < tail.length; i++) {
        tail[i].rotation.x = (i === 0 ? -0.9 : -0.18) + Math.sin(t * tailSpd * 0.5 - i * 0.7) * 0.05;
        tail[i].rotation.z = Math.sin(t * tailSpd - i * 0.55) * tailAmp * (0.4 + i * 0.12);
      }

      if (mode === 'dead') {
        deadT = Math.min(1, deadT + dt * 2.5);
        rig.rotation.x = -deadT * 1.45;
        rig.position.y = deadT * 0.25;
        for (const e of eyes) e.scale.y = 0.1;
      } else { deadT = 0; rig.rotation.x = 0; }
      if (mode === 'win') root.rotation.y += dt * 4;
    },
  };
  return api;
}
