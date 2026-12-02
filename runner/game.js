/* 쿵덕 대행진 — 숫자 게이트로 군단을 불려 청소기 대마왕을 물리치는 러너 게임 */
'use strict';
(() => {
  // ---------- 기본 설정 ----------
  const RW = 5;            // 도로 반폭 (월드 단위)
  const CAM_BACK = 12;     // 카메라가 군단 뒤에 있는 거리
  const FAR = 110;         // 그리는 최대 거리
  const RUN_SPEED = 9;
  const MAX_SHOWN = 320;   // 화면에 그리는 쿵덕이 최대 수
  const MAX_COUNT = 99999;
  const STAGE_T = [0, 15, 40, 100, 220]; // 대장 진화 기준 병력
  const FUSION_T = 450;
  const KUNG = ['솜쿵몬', '쿵냥몬', '갈기쿵몬', '사자쿵몬', '은하쿵몬'];
  const NODEOK = ['콩덕몬', '노덕몬', '묵직덕몬', '구름덕몬', '덕황몬'];
  const STAGE_NAME = ['유년기', '성장기', '성숙기', '완전체', '궁극체'];
  const LEADER_H = [1.2, 1.45, 1.8, 2.2, 2.6];
  const FUSION_H = 3.3;

  const $ = (id) => document.getElementById(id);
  const cvs = $('game');
  const ctx = cvs.getContext('2d');
  let W = 0, H = 0, DPR = 1, F = 1, HORIZON = 0, CAM_H = 1, NEAR = 1;

  function resize() {
    DPR = Math.min(2, window.devicePixelRatio || 1);
    const r = cvs.getBoundingClientRect();
    W = Math.max(1, r.width); H = Math.max(1, r.height);
    cvs.width = Math.round(W * DPR); cvs.height = Math.round(H * DPR);
    const vw = Math.min(W, H * 0.62);
    F = vw * 0.95 * CAM_BACK / (RW * 2);
    HORIZON = H * 0.15;
    const crowdY = H * 0.74;
    CAM_H = (crowdY - HORIZON) * CAM_BACK / F;
    NEAR = Math.max(0.6, CAM_H * F / (H - HORIZON) * 0.85);
  }
  window.addEventListener('resize', resize);

  // ---------- 저장 ----------
  const SAVE_KEY = 'kungdeok_runner_v1';
  let save = { level: 1, gold: 0, up: { start: 0, power: 0, income: 0 }, best: 0 };
  try {
    const s = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null');
    if (s && s.up) save = Object.assign(save, s, { up: Object.assign(save.up, s.up) });
  } catch (e) { /* 저장소를 못 쓰면 새로 시작 */ }
  function persist() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { /* 무시 */ } }

  const UPS = [
    { key: 'start', name: '시작 병력', desc: (l) => `${startCount(l)}마리` },
    { key: 'power', name: '공격력', desc: (l) => `×${(1 + 0.15 * l).toFixed(2)}` },
    { key: 'income', name: '츄르 수입', desc: (l) => `×${(1 + 0.2 * l).toFixed(1)}` },
  ];
  const upCost = (l) => Math.round(40 * Math.pow(1.55, l));
  function startCount(l = save.up.start) { return 5 + 3 * l; }
  const powerMult = () => 1 + 0.15 * save.up.power;
  const incomeMult = () => 1 + 0.2 * save.up.income;

  // ---------- 이미지 ----------
  const IMG = {};
  const names = ['kung_1', 'kung_2', 'kung_3', 'kung_4', 'kung_5', 'nodeok_1', 'nodeok_2', 'nodeok_3', 'nodeok_4', 'nodeok_5', 'fusion'];
  const toLoad = [];
  names.forEach((n) => toLoad.push([n + '_L', `assets/${n}_L.png`]));
  toLoad.push(['kung_1_S', 'assets/kung_1_S.png'], ['nodeok_1_S', 'assets/nodeok_1_S.png']);
  let loaded = 0;
  const ready = new Promise((resolve) => {
    toLoad.forEach(([k, src]) => {
      const im = new Image();
      im.onload = im.onerror = () => { if (++loaded === toLoad.length) resolve(); };
      im.src = src; IMG[k] = im;
    });
  });

  function flipped(img) {
    const c = document.createElement('canvas');
    c.width = img.width; c.height = img.height;
    const g = c.getContext('2d'); g.translate(c.width, 0); g.scale(-1, 1); g.drawImage(img, 0, 0);
    return c;
  }

  // 작은 해상도로 그린 뒤 크게 키워 도트 느낌을 내는 헬퍼
  function pixelSprite(w, h, scale, draw) {
    const s = document.createElement('canvas'); s.width = w; s.height = h;
    draw(s.getContext('2d'), w, h);
    const c = document.createElement('canvas'); c.width = w * scale; c.height = h * scale;
    const g = c.getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(s, 0, 0, c.width, c.height);
    return c;
  }
  const circ = (g, x, y, r, col) => { g.fillStyle = col; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); };
  const rrect = (g, x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };

  // 생쥐 군단 병사
  const MOUSE = pixelSprite(26, 26, 3, (g) => {
    g.strokeStyle = '#5a4a52'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(19, 20); g.quadraticCurveTo(26, 18, 23, 11); g.stroke();
    circ(g, 13, 19, 7, '#3d3a44'); circ(g, 13, 19, 6, '#8e8a99');
    circ(g, 13, 20, 3.4, '#c9c3d3');
    circ(g, 6.5, 6.5, 4.6, '#3d3a44'); circ(g, 19.5, 6.5, 4.6, '#3d3a44');
    circ(g, 6.5, 6.5, 3.8, '#8e8a99'); circ(g, 19.5, 6.5, 3.8, '#8e8a99');
    circ(g, 6.5, 6.8, 2.2, '#f39bb0'); circ(g, 19.5, 6.8, 2.2, '#f39bb0');
    circ(g, 13, 11, 6.6, '#3d3a44'); circ(g, 13, 11, 5.8, '#8e8a99');
    g.fillStyle = '#e0303a'; g.beginPath(); g.ellipse(13, 7.3, 6, 2.6, 0, Math.PI, 0); g.fill(); g.fillRect(7, 7, 12, 1.6);
    g.fillStyle = '#fff'; g.fillRect(9, 10, 3, 2.4); g.fillRect(14, 10, 3, 2.4);
    g.fillStyle = '#d4141e'; g.fillRect(10.4, 10.6, 1.6, 1.8); g.fillRect(14.2, 10.6, 1.6, 1.8);
    g.fillStyle = '#2a2530'; g.fillRect(8.6, 9, 3.4, 1); g.fillRect(14, 9, 3.4, 1);
    circ(g, 13, 14, 1.3, '#ff7d9a');
    g.fillStyle = '#fff'; g.fillRect(12, 15, 0.9, 1.4); g.fillRect(13.2, 15, 0.9, 1.4);
    g.fillStyle = '#3d3a44'; g.fillRect(8, 24, 3, 2); g.fillRect(15, 24, 3, 2);
  });

  // 청소기 대마왕
  const BOSS = pixelSprite(64, 84, 4, (g) => {
    g.fillStyle = '#2d2a3a'; rrect(g, 30, 2, 5, 30, 2); g.fill();
    g.fillStyle = '#ffcf33'; rrect(g, 24, 0, 17, 6, 3); g.fill();
    g.strokeStyle = '#2d2a3a'; g.lineWidth = 4; g.beginPath(); g.moveTo(14, 60); g.bezierCurveTo(-2, 40, 6, 18, 28, 20); g.stroke();
    g.strokeStyle = '#6b6680'; g.lineWidth = 2.4; g.beginPath(); g.moveTo(14, 60); g.bezierCurveTo(-2, 40, 6, 18, 28, 20); g.stroke();
    g.fillStyle = '#2d2a3a'; rrect(g, 11, 17, 42, 46, 10); g.fill();
    g.fillStyle = '#7b3fd1'; rrect(g, 13, 19, 38, 42, 9); g.fill();
    g.fillStyle = '#9b63ee'; rrect(g, 15, 21, 12, 30, 6); g.fill();
    g.fillStyle = 'rgba(210,235,255,.85)'; rrect(g, 21, 38, 22, 18, 5); g.fill();
    g.fillStyle = '#9a8f8a'; circ(g, 28, 50, 4, '#9a8f8a'); circ(g, 35, 47, 3, '#b3a8a0'); circ(g, 31, 44, 2.2, '#7d726c');
    g.fillStyle = '#fff'; g.fillRect(18, 26, 11, 7); g.fillRect(35, 26, 11, 7);
    g.fillStyle = '#ff2235'; g.fillRect(23, 28, 4, 4); g.fillRect(37, 28, 4, 4);
    g.fillStyle = '#2d2a3a'; g.beginPath(); g.moveTo(16, 21); g.lineTo(30, 26); g.lineTo(30, 23); g.lineTo(17, 19); g.fill();
    g.beginPath(); g.moveTo(48, 21); g.lineTo(34, 26); g.lineTo(34, 23); g.lineTo(47, 19); g.fill();
    g.fillStyle = '#2d2a3a'; rrect(g, 2, 60, 60, 20, 7); g.fill();
    g.fillStyle = '#ef3a4a'; rrect(g, 4, 62, 56, 16, 6); g.fill();
    g.fillStyle = '#1a1722'; rrect(g, 9, 68, 46, 8, 3); g.fill();
    g.fillStyle = '#fff';
    for (let i = 0; i < 9; i++) { g.beginPath(); g.moveTo(10 + i * 5, 68); g.lineTo(12.5 + i * 5, 72.5); g.lineTo(15 + i * 5, 68); g.fill(); }
    circ(g, 9, 80, 4, '#1a1722'); circ(g, 55, 80, 4, '#1a1722'); circ(g, 9, 80, 1.8, '#9993ad'); circ(g, 55, 80, 1.8, '#9993ad');
  });

  // 길가 장식
  const DECO = {
    box: pixelSprite(24, 22, 4, (g) => {
      g.fillStyle = '#7a4f24'; g.fillRect(1, 6, 22, 16);
      g.fillStyle = '#c98b4a'; g.fillRect(2, 7, 20, 14);
      g.fillStyle = '#b3773b'; g.fillRect(2, 7, 20, 3);
      g.fillStyle = '#e6c08a'; g.fillRect(10, 7, 4, 14);
      g.fillStyle = '#a0662e'; g.beginPath(); g.moveTo(1, 6); g.lineTo(6, 0); g.lineTo(9, 6); g.fill(); g.beginPath(); g.moveTo(23, 6); g.lineTo(18, 0); g.lineTo(15, 6); g.fill();
    }),
    yarn: pixelSprite(20, 20, 4, (g) => {
      circ(g, 10, 11, 8.5, '#8a1f4a'); circ(g, 10, 11, 7.5, '#e8508a');
      g.strokeStyle = '#ff9cc2'; g.lineWidth = 1;
      for (let i = -2; i <= 2; i++) { g.beginPath(); g.ellipse(10, 11, 7, 3 + Math.abs(i), i * 0.6, 0, Math.PI * 2); g.stroke(); }
      g.strokeStyle = '#e8508a'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(17, 15); g.quadraticCurveTo(20, 19, 15, 19); g.stroke();
    }),
    tower: pixelSprite(22, 40, 4, (g) => {
      g.fillStyle = '#d9c7a5'; g.fillRect(9, 4, 4, 34);
      g.fillStyle = '#b39a74'; for (let y = 6; y < 38; y += 3) g.fillRect(9, y, 4, 1);
      g.fillStyle = '#5b6ee1'; rrect(g, 1, 2, 20, 5, 2); g.fill(); rrect(g, 3, 19, 16, 4, 2); g.fill();
      g.fillStyle = '#3d4bb0'; g.fillRect(0, 36, 22, 4);
    }),
    fish: pixelSprite(22, 30, 4, (g) => {
      g.fillStyle = '#6a4a2a'; g.fillRect(10, 10, 2, 20);
      g.fillStyle = '#2d6fd6'; rrect(g, 0, 0, 22, 12, 3); g.fill();
      g.fillStyle = '#ffd23f'; g.beginPath(); g.ellipse(9, 6, 6, 3.4, 0, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.moveTo(14, 6); g.lineTo(19, 2.5); g.lineTo(19, 9.5); g.fill();
      circ(g, 6, 5.4, 1, '#1b2440');
    }),
  };
  const DECO_H = { box: 1.3, yarn: 1.0, tower: 3.2, fish: 2.4 };

  // ---------- 사운드 ----------
  let actx = null, muted = false, lastPop = 0;
  function initAudio() {
    if (actx) return;
    try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { actx = null; }
  }
  function tone(freq, dur, type = 'square', vol = 0.06, slide = 0, delay = 0) {
    if (!actx || muted) return;
    const t = actx.currentTime + delay;
    const o = actx.createOscillator(), gn = actx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * slide), t + dur);
    gn.gain.setValueAtTime(vol, t); gn.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(gn); gn.connect(actx.destination); o.start(t); o.stop(t + dur + 0.02);
  }
  const sfx = {
    good() { [523, 659, 784].forEach((f, i) => tone(f, 0.12, 'square', 0.05, 0, i * 0.06)); },
    bad() { tone(330, 0.25, 'sawtooth', 0.05, 0.5); },
    pop() { const n = performance.now(); if (n - lastPop < 45) return; lastPop = n; tone(500 + Math.random() * 500, 0.05, 'square', 0.025, 0.5); },
    hit() { tone(180, 0.08, 'triangle', 0.05, 0.6); },
    brk() { tone(140, 0.35, 'sawtooth', 0.08, 0.3); tone(90, 0.4, 'square', 0.05, 0.4, 0.05); },
    evolve() { [392, 523, 659, 784, 1047].forEach((f, i) => tone(f, 0.16, 'square', 0.05, 0, i * 0.07)); },
    win() { [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, 0.18, 'square', 0.06, 0, i * 0.11)); },
    lose() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.25, 'triangle', 0.07, 0, i * 0.16)); },
  };

  // ---------- 난수 ----------
  function mulberry32(a) {
    return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }

  // ---------- 상태 ----------
  let state = 'menu';   // menu | play | boss | bossdead | dead | result
  let ents = [], bullets = [], parts = [], popups = [], dusts = [];
  let count = 0, crowdZ = 0, cx = 0, targetX = 0, camX = 0, speed = 0;
  let L = 300, boss = null, fighting = false, fightAcc = 0, fireAcc = 0;
  let kStage = 0, nStage = 0, fused = false, shake = 0, endTimer = 0, flash = 0;
  let time = 0, hintTimer = 0, startedCount = 0, earned = 0;
  const units = [];
  let K_FLIP = null, N_FLIP = null;

  function applyOp(n, op, v) {
    if (op === '+') return n + v;
    if (op === '-') return n - v;
    if (op === '×') return n * v;
    return Math.ceil(n / v);
  }

  function genLevel(lv) {
    const rnd = mulberry32(lv * 9973 + 17);
    const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
    const out = [];
    let E = startCount();
    let z = 24;
    const len = Math.min(400, 210 + lv * 14);
    const plus = () => ({ op: '+', v: ri(4, 12) + Math.round(lv * 1.5) });
    const minus = () => ({ op: '-', v: Math.max(3, Math.round(E * (0.25 + rnd() * 0.3))) });
    const times = () => ({ op: '×', v: (rnd() < 0.8 || E > 150) ? 2 : 3 });
    const div = () => ({ op: '÷', v: 2 });
    const combos = [[plus, times], [plus, minus], [times, minus], [plus, plus], [times, div], [plus, div]];
    let last = '';
    while (z < len - 18) {
      const r = rnd();
      let type = r < 0.38 ? 'gate' : r < 0.58 ? 'shoot' : r < 0.82 ? 'mob' : 'barrier';
      if (z < 40) type = 'gate';
      if (type === last && type !== 'gate') type = 'gate';
      last = type;
      if (type === 'gate') {
        const c = combos[ri(0, combos.length - 1)];
        let a = c[0](), b = c[1]();
        if (rnd() < 0.5) [a, b] = [b, a];
        out.push({ type: 'gate', z, sides: [a, b], done: false });
        E = Math.max(1, Math.round(E + (Math.max(applyOp(E, a.op, a.v), applyOp(E, b.op, b.v)) - E) * 0.85));
      } else if (type === 'shoot') {
        const s = { op: '+', v: -(4 + lv * 2 + ri(0, 6)), shoot: true, prog: 0 };
        const o = rnd() < 0.5 ? minus() : (rnd() < 0.5 ? div() : { op: '+', v: ri(2, 6) });
        const sides = rnd() < 0.5 ? [s, o] : [o, s];
        out.push({ type: 'gate', z, sides, done: false });
        E = E + 8 + lv;
      } else if (type === 'mob') {
        const d = Math.min(1.2, 0.65 + lv * 0.06);
        const n = Math.max(3, Math.round(E * (0.25 + rnd() * 0.3) * d + lv * 1.5));
        out.push({ type: 'mob', z: z + 6, x: (rnd() * 2 - 1) * 2.2, n, acc: 0 });
        E = Math.max(3, Math.round(E - n * 0.55));
      } else {
        if (rnd() < 0.6) {
          const left = rnd() < 0.5;
          const hp = Math.round(E * (1.2 + rnd() * 1.4) + 10);
          out.push({ type: 'barrier', z, x0: left ? -RW : 0, x1: left ? 0 : RW, hp, max: hp });
          const g = minus();
          out.push({ type: 'gate', z, sides: left ? [null, g] : [g, null], done: false });
          E = Math.max(3, Math.round(E * 0.85));
        } else {
          const hp = Math.round(E * (0.8 + rnd() * 0.6) + 8);
          out.push({ type: 'barrier', z, x0: -RW, x1: RW, hp, max: hp });
          E = Math.max(3, Math.round(E * 0.9));
        }
      }
      z += 26 + rnd() * 8;
    }
    const bossHp = Math.round(E * 9 * Math.min(1.3, 0.55 + lv * 0.07)) + 30;
    const b = { type: 'boss', z: len + 18, x: 0, hp: bossHp, max: bossHp, power: 6 + lv * 1.5 + E * 0.08, acc: 0, wob: 0, atk: 2.5, E };
    out.push(b);
    for (let dz = 6; dz < len + 40; dz += 7 + rnd() * 6) {
      const kinds = ['box', 'yarn', 'tower', 'fish'];
      out.push({ type: 'deco', z: dz, x: -(RW + 1.6 + rnd() * 2.5), kind: kinds[ri(0, 3)] });
      out.push({ type: 'deco', z: dz + rnd() * 4, x: RW + 1.6 + rnd() * 2.5, kind: kinds[ri(0, 3)] });
    }
    return { ents: out, len, boss: b };
  }

  function resetRun(showMenu) {
    const lvData = genLevel(save.level);
    ents = lvData.ents; L = lvData.len; boss = lvData.boss;
    bullets = []; parts = []; popups = []; dusts = [];
    count = startCount(); startedCount = count;
    crowdZ = 0; cx = 0; targetX = 0; camX = 0; speed = 0;
    fighting = false; fightAcc = 0; fireAcc = 0; shake = 0; endTimer = 0; flash = 0;
    kStage = stageFor(count, 0); nStage = kStage; fused = false;
    units.length = 0; syncUnits(true);
    $('bossbar').hidden = true;
    $('hudStage').textContent = `STAGE ${save.level}`;
    $('hudGold').textContent = save.gold;
    if (showMenu) showMenuOverlay();
  }

  // ---------- 군단 ----------
  function slot(i) {
    const a = i * 2.39996, r = 0.34 * Math.sqrt(i + 0.6);
    return [Math.cos(a) * r, Math.sin(a) * r * 0.85];
  }
  const crowdR = () => 0.34 * Math.sqrt(Math.min(count, MAX_SHOWN) + 0.6) + 0.25;
  function syncUnits(instant) {
    const want = Math.max(0, Math.min(count, MAX_SHOWN));
    while (units.length < want) {
      const i = units.length, [tx, tz] = slot(i);
      const src = units.length ? units[(Math.random() * units.length) | 0] : null;
      units.push({ x: instant || !src ? tx : src.x, z: instant || !src ? tz : src.z, k: i % 2, ph: Math.random() * 6.28 });
    }
    while (units.length > want) {
      const u = units.pop();
      if (!instant) puff(cx + u.x, 0.3, crowdZ + u.z, u.k ? '#f2e2c4' : '#c8ccd4', 3);
    }
  }
  function setCount(n) {
    count = Math.max(0, Math.min(MAX_COUNT, Math.round(n)));
    syncUnits(false);
    updateLeaders();
  }
  function stageFor(n, cur) {
    let s = 0;
    for (let i = 0; i < STAGE_T.length; i++) if (n >= STAGE_T[i]) s = i;
    if (s < cur && n >= STAGE_T[cur] * 0.7) s = cur;
    return s;
  }
  function updateLeaders() {
    const ns = stageFor(count, kStage);
    if (ns > kStage) evolveFx(`${KUNG[ns]} · ${NODEOK[ns]}`, `${STAGE_NAME[ns]}로 진화!`);
    kStage = ns; nStage = ns;
    if (!fused && count >= FUSION_T) { fused = true; evolveFx('쿵덕몬', '합체 궁극체 등장!'); }
    else if (fused && count < FUSION_T * 0.65) fused = false;
  }
  function evolveFx(t1, t2) {
    flash = 1; sfx.evolve();
    const lz = crowdZ + crowdR() + 0.5;
    for (let i = 0; i < 30; i++) {
      const a = Math.random() * 6.28, sp = 2 + Math.random() * 4;
      parts.push({ x: cx, y: 1.2, z: lz, vx: Math.cos(a) * sp, vy: Math.random() * 5, vz: Math.sin(a) * sp, life: 0.9, max: 0.9, col: i % 2 ? '#ffd23f' : '#fff', size: 0.16, g: 4 });
    }
    toast(t1, t2);
  }
  let toastTimer = 0;
  function toast(a, b) {
    $('toast1').textContent = a; $('toast2').textContent = b;
    $('toast').classList.add('show'); toastTimer = 1.8;
  }

  // ---------- 이펙트 ----------
  function puff(x, y, z, col, n = 4) {
    for (let i = 0; i < n; i++) {
      parts.push({ x, y, z, vx: (Math.random() - 0.5) * 3, vy: 1 + Math.random() * 3, vz: (Math.random() - 0.5) * 3, life: 0.5, max: 0.5, col, size: 0.12, g: 9 });
    }
  }
  function popup(text, col, x, y, z, big) { popups.push({ text, col, x, y, z, life: 1.1, big: !!big }); }

  // ---------- 진행 ----------
  function dps() {
    const lead = fused ? 30 : (kStage + nStage + 2) * 1.5;
    return (count * 0.55 + lead) * powerMult();
  }

  function fire(dt) {
    if (count <= 0) return;
    const rate = Math.min(42, 5 + count * 0.5);
    fireAcc += dt * rate;
    const dmg = dps() / rate;
    while (fireAcc >= 1) {
      fireAcc -= 1;
      let x = cx, z = crowdZ;
      if (units.length && Math.random() < 0.85) { const u = units[(Math.random() * units.length) | 0]; x = cx + u.x; z = crowdZ + u.z; }
      x = Math.max(-RW + 0.2, Math.min(RW - 0.2, x));
      bullets.push({ x, y: 0.45, z: z + 0.3, dmg, d: 0 });
    }
  }

  function hitTest(b, z0, z1) {
    for (const e of ents) {
      if (e.type === 'gate') {
        if (e.done || e.z < z0 || e.z > z1) continue;
        for (let s = 0; s < 2; s++) {
          const side = e.sides[s];
          if (!side || !side.shoot) continue;
          const x0 = s === 0 ? -RW : 0, x1 = s === 0 ? 0 : RW;
          if (b.x >= x0 && b.x <= x1) {
            side.prog += b.dmg;
            const gain = Math.floor(side.prog * 0.35);
            if (gain > 0) { side.prog -= gain / 0.35; side.v = Math.min(99, side.v + gain); }
            return true;
          }
        }
      } else if (e.type === 'barrier') {
        if (e.hp <= 0 || e.z < z0 || e.z > z1 || b.x < e.x0 || b.x > e.x1) continue;
        e.hp -= b.dmg;
        if (e.hp <= 0) {
          e.hp = 0; sfx.brk(); shake = Math.max(shake, 0.4);
          for (let i = 0; i < 18; i++) parts.push({ x: e.x0 + Math.random() * (e.x1 - e.x0), y: Math.random() * 1.5, z: e.z, vx: (Math.random() - 0.5) * 6, vy: 2 + Math.random() * 5, vz: Math.random() * 4, life: 0.8, max: 0.8, col: i % 3 ? '#8b93a7' : '#ffcc2e', size: 0.22, g: 12 });
        }
        return true;
      } else if (e.type === 'mob') {
        if (e.n <= 0) continue;
        const r = mobR(e), front = e.z - r * 0.7;
        if (front < z0 || front > z1 || Math.abs(b.x - e.x) > r + 0.2) continue;
        e.acc += b.dmg;
        const k = Math.min(e.n, Math.floor(e.acc));
        if (k > 0) { e.acc -= k; e.n -= k; sfx.pop(); puff(b.x, 0.3, front, '#8e8a99', 2); }
        return true;
      } else if (e.type === 'boss') {
        if (e.hp <= 0 || state !== 'boss') continue;
        const front = e.z - 1.4;
        if (front < z0 || front > z1 || Math.abs(b.x - e.x) > 2.8) continue;
        e.hp -= b.dmg;
        if (Math.random() < 0.15) puff(b.x, 1 + Math.random() * 2, front, '#ffd23f', 1);
        return true;
      }
    }
    return false;
  }
  const mobR = (e) => 0.34 * Math.sqrt(Math.min(e.n, 260) + 0.6) + 0.25;

  function update(dt) {
    time += dt;
    if (toastTimer > 0 && (toastTimer -= dt) <= 0) $('toast').classList.remove('show');
    if (flash > 0) flash = Math.max(0, flash - dt * 2.5);
    if (shake > 0) shake = Math.max(0, shake - dt * 1.8);
    if (hintTimer > 0 && (hintTimer -= dt) <= 0) $('hint').hidden = true;

    // 키보드 이동
    if (keys.l) targetX -= 9 * dt;
    if (keys.r) targetX += 9 * dt;
    targetX = Math.max(-RW + 0.7, Math.min(RW - 0.7, targetX));

    const playing = state === 'play' || state === 'boss';
    if (playing) cx += (targetX - cx) * Math.min(1, dt * 12);
    camX += (cx * 0.35 - camX) * Math.min(1, dt * 6);

    // 군단 대형
    const shownR = crowdR();
    for (let i = 0; i < units.length; i++) {
      const u = units[i], [tx, tz] = slot(i);
      u.x += (tx - u.x) * Math.min(1, dt * 8);
      u.z += (tz - u.z) * Math.min(1, dt * 8);
      const wx = cx + u.x;
      if (wx < -RW + 0.25) u.x = -RW + 0.25 - cx;
      if (wx > RW - 0.25) u.x = RW - 0.25 - cx;
    }

    if (state === 'play') {
      speed += ((fighting ? 0 : RUN_SPEED) - speed) * Math.min(1, dt * 6);
      crowdZ += speed * dt;
      fire(dt);
      fighting = false;
      for (const e of ents) {
        if (e.type === 'gate' && !e.done && crowdZ >= e.z) {
          e.done = true;
          const s = cx < 0 ? 0 : 1, side = e.sides[s];
          e.pick = s; e.fade = 1;
          if (side) {
            const before = count, after = applyOp(count, side.op, side.v);
            const good = after >= before;
            const label = side.op === '+' && side.v < 0 ? `${side.v}` : `${side.op}${side.v}`;
            popup(label, good ? '#7fd0ff' : '#ff7a7a', cx, 2.2, crowdZ + 1, true);
            good ? sfx.good() : sfx.bad();
            if (!good) shake = Math.max(shake, 0.25);
            setCount(after);
          }
        } else if (e.type === 'barrier' && e.hp > 0 && crowdZ + shownR * 0.6 >= e.z && crowdZ < e.z + 1) {
          if (cx >= e.x0 - 0.3 && cx <= e.x1 + 0.3) {
            const loss = Math.ceil(e.hp / 3);
            popup(`-${loss}`, '#ff7a7a', cx, 2, e.z, true);
            e.hp = 0; sfx.brk(); shake = 0.6;
            for (let i = 0; i < 14; i++) parts.push({ x: cx + (Math.random() - 0.5) * 3, y: Math.random(), z: e.z, vx: (Math.random() - 0.5) * 6, vy: 2 + Math.random() * 5, vz: Math.random() * 4, life: 0.8, max: 0.8, col: '#8b93a7', size: 0.22, g: 12 });
            setCount(count - loss);
          }
        } else if (e.type === 'mob' && e.n > 0) {
          if (e.z - crowdZ < 42) e.z -= 2.6 * dt;
          const r = mobR(e);
          if (e.z - r * 0.7 - (crowdZ + shownR * 0.7) <= 0 && e.z > crowdZ - shownR && Math.abs(e.x - cx) < r + shownR) {
            fighting = true;
            fightAcc += dt * Math.max(24, (e.n + count) * 1.3);
            let k = Math.min(Math.floor(fightAcc), e.n, count);
            if (k > 0) {
              fightAcc -= k; e.n -= k;
              const mz = (e.z + crowdZ) / 2;
              puff(cx + (Math.random() - 0.5) * shownR, 0.3, mz, '#8e8a99', 2);
              sfx.pop();
              setCount(count - k);
              shake = Math.max(shake, 0.12);
            }
          }
        }
      }
      ents = ents.filter((e) => !(e.type === 'mob' && (e.n <= 0 || e.z < crowdZ - 6)) && !(e.z < crowdZ - CAM_BACK - 2 && e.type !== 'boss'));
      if (count <= 0) return die();
      if (crowdZ >= L) {
        state = 'boss'; speed = 0; $('bossbar').hidden = false; toast('청소기 대마왕!', '모두 발사!');
        // 군단이 아주 크면 보스도 그만큼 커진다
        const need = Math.round(count * 4.5);
        if (need > boss.hp) { boss.hp = boss.max = need; }
      }
    } else if (state === 'boss') {
      fire(dt);
      boss.x += (cx - boss.x) * Math.min(1, dt * 0.8);
      const front = boss.z - 1.4, cfront = crowdZ + shownR * 0.6;
      if (front > cfront) boss.z -= 1.3 * dt;
      else {
        boss.acc += dt * boss.power;
        const k = Math.min(count, Math.floor(boss.acc));
        if (k > 0) {
          boss.acc -= k; boss.hp -= k * 2.5; sfx.pop(); shake = Math.max(shake, 0.15);
          for (let i = 0; i < k && i < 4; i++) {
            const u = units[(Math.random() * units.length) | 0];
            if (u) parts.push({ x: cx + u.x, y: 0.4, z: crowdZ + u.z, vx: (boss.x - cx - u.x) * 2, vy: 3, vz: (boss.z - crowdZ) * 2, life: 0.45, max: 0.45, col: u.k ? '#f2e2c4' : '#c8ccd4', size: 0.15, g: 0 });
          }
          setCount(count - k);
        }
      }
      boss.wob += dt;
      // 먼지 덩어리 공격
      if ((boss.atk -= dt) <= 0 && count > 0) {
        boss.atk = Math.max(1.2, 2.6 - save.level * 0.08);
        dusts.push({ x0: boss.x, z0: boss.z - 1.5, x1: cx + (Math.random() - 0.5) * crowdR(), z1: crowdZ + (Math.random() - 0.3) * crowdR(), t: 0 });
        tone(220, 0.25, 'sawtooth', 0.04, 1.8);
      }
      for (const d of dusts) {
        d.t += dt / 0.9;
        if (d.t >= 1 && !d.hit) {
          d.hit = true;
          const k = Math.min(count, Math.max(1, Math.round(boss.power * 0.9 + count * 0.04)));
          for (let i = 0; i < 10; i++) puff(d.x1 + (Math.random() - 0.5), 0.2, d.z1 + (Math.random() - 0.5), '#9a8f8a', 1);
          popup(`-${k}`, '#ff7a7a', d.x1, 1.4, d.z1);
          shake = Math.max(shake, 0.35); sfx.hit();
          setCount(count - k);
        }
      }
      dusts = dusts.filter((d) => !d.hit);
      $('bossHp').style.width = `${Math.max(0, boss.hp / boss.max * 100)}%`;
      if (boss.hp <= 0) {
        state = 'bossdead'; endTimer = 1.6; sfx.win(); shake = 1; flash = 1;
        for (let i = 0; i < 60; i++) {
          const a = Math.random() * 6.28, sp = 2 + Math.random() * 8;
          parts.push({ x: boss.x, y: 2, z: boss.z, vx: Math.cos(a) * sp, vy: Math.random() * 9, vz: Math.sin(a) * sp, life: 1.2, max: 1.2, col: ['#7b3fd1', '#ef3a4a', '#ffd23f', '#fff'][i % 4], size: 0.3, g: 10 });
        }
      } else if (count <= 0) return die();
    } else if (state === 'bossdead' || state === 'dead') {
      if ((endTimer -= dt) <= 0) showResult(state === 'bossdead');
    }

    // 총알
    const bs = 40;
    for (const b of bullets) {
      const z0 = b.z; b.z += bs * dt; b.d += bs * dt;
      if (hitTest(b, z0, b.z)) b.d = 999;
    }
    bullets = bullets.filter((b) => b.d < 30);

    for (const p of parts) {
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vy -= p.g * dt; p.life -= dt;
      if (p.y < 0) { p.y = 0; p.vy *= -0.3; }
    }
    parts = parts.filter((p) => p.life > 0);
    for (const p of popups) { p.y += dt * 1.6; p.life -= dt; }
    popups = popups.filter((p) => p.life > 0);

    if (state === 'play' || state === 'boss') {
      $('hudProg').style.width = `${Math.min(100, crowdZ / L * 100)}%`;
    }
  }

  function die() {
    if (state === 'dead') return;
    state = 'dead'; endTimer = 1.2; sfx.lose();
  }

  // ---------- 그리기 ----------
  function proj(x, y, z) {
    const dz = z - (crowdZ - CAM_BACK);
    if (dz < NEAR) return null;
    const s = F / dz;
    return { x: W / 2 + (x - camX) * s, y: HORIZON + (CAM_H - y) * s, s, dz };
  }
  const fogA = (dz) => Math.max(0, Math.min(1, (FAR - dz) / 22));

  function quad(a, b, c, d, col) {
    ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c.x, c.y); ctx.lineTo(d.x, d.y); ctx.closePath(); ctx.fill();
  }

  function drawWorld() {
    // 하늘
    const sky = ctx.createLinearGradient(0, 0, 0, HORIZON);
    sky.addColorStop(0, '#6ec3ff'); sky.addColorStop(1, '#d6f0ff');
    ctx.fillStyle = sky; ctx.fillRect(-20, -20, W + 40, HORIZON + 22);
    // 먼 언덕
    ctx.fillStyle = '#9fd49a';
    ctx.beginPath(); ctx.moveTo(-20, HORIZON + 1);
    for (let i = 0; i <= 12; i++) { const x = (i / 12) * (W + 40) - 20; ctx.lineTo(x, HORIZON - 10 - Math.abs(Math.sin(i * 1.7 + 0.5)) * 22); }
    ctx.lineTo(W + 20, HORIZON + 1); ctx.fill();
    // 풀밭
    const gr = ctx.createLinearGradient(0, HORIZON, 0, H);
    gr.addColorStop(0, '#a6d98c'); gr.addColorStop(1, '#5fb455');
    ctx.fillStyle = gr; ctx.fillRect(-20, HORIZON, W + 40, H - HORIZON + 20);

    // 도로 띠
    const camZ = crowdZ - CAM_BACK;
    const step = 2;
    let z = Math.floor((camZ + NEAR) / step) * step;
    const zEnd = camZ + FAR;
    for (; z < zEnd; z += step) {
      const za = Math.max(z, camZ + NEAR), zb = z + step;
      const a = proj(-RW, 0, za), b = proj(RW, 0, za), c = proj(RW, 0, zb), d = proj(-RW, 0, zb);
      if (!a || !c) continue;
      const band = Math.floor(z / step);
      const finish = z >= L - 2 && z < L + 2;
      if (finish) {
        const n = 10;
        for (let i = 0; i < n; i++) {
          for (let j = 0; j < 2; j++) {
            const x0 = -RW + (i / n) * RW * 2, x1 = -RW + ((i + 1) / n) * RW * 2;
            const z0 = za + (zb - za) * j / 2, z1 = za + (zb - za) * (j + 1) / 2;
            const p1 = proj(x0, 0, z0), p2 = proj(x1, 0, z0), p3 = proj(x1, 0, z1), p4 = proj(x0, 0, z1);
            if (p1 && p3) quad(p1, p2, p3, p4, (i + j) % 2 ? '#222' : '#fff');
          }
        }
      } else {
        quad(a, b, c, d, band % 2 ? '#e9c48f' : '#dfb67d');
        // 나무 마루 결
        ctx.strokeStyle = 'rgba(150,100,50,.25)'; ctx.lineWidth = Math.max(0.5, a.s * 0.03);
        for (let k = -2; k <= 2; k++) {
          const xk = k * 2 + (band % 2 ? 1 : 0);
          const p1 = proj(xk, 0, za), p2 = proj(xk, 0, zb);
          if (p1 && p2) { ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke(); }
        }
      }
      // 난간
      const lc = band % 2 ? '#3b7bff' : '#f4f8ff', rc = band % 2 ? '#ffcc2e' : '#fffaf0';
      const la = proj(-RW - 0.45, 0, za), ld = proj(-RW - 0.45, 0, zb);
      const ra = proj(RW + 0.45, 0, za), rd = proj(RW + 0.45, 0, zb);
      if (la && ld) quad(la, a, d, ld, lc);
      if (ra && rd) quad(b, ra, rd, c, rc);
    }
    // 원근 안개
    const fog = ctx.createLinearGradient(0, HORIZON, 0, HORIZON + H * 0.12);
    fog.addColorStop(0, 'rgba(214,240,255,.85)'); fog.addColorStop(1, 'rgba(214,240,255,0)');
    ctx.fillStyle = fog; ctx.fillRect(-20, HORIZON, W + 40, H * 0.12);
  }

  function drawSprite(img, x, z, h, yOff = 0, alpha = 1) {
    const p = proj(x, yOff, z);
    if (!p) return null;
    const ph = h * p.s, pw = ph * (img.width / img.height);
    const a = alpha * fogA(p.dz);
    if (a <= 0) return p;
    ctx.globalAlpha = a;
    ctx.drawImage(img, p.x - pw / 2, p.y - ph, pw, ph);
    ctx.globalAlpha = 1;
    return p;
  }

  function shadow(x, z, r) {
    const p = proj(x, 0, z);
    if (!p) return;
    ctx.fillStyle = 'rgba(40,30,20,.22)';
    ctx.beginPath(); ctx.ellipse(p.x, p.y, r * p.s, r * p.s * 0.35, 0, 0, Math.PI * 2); ctx.fill();
  }

  function pill(x, y, text, bg, size) {
    ctx.font = `${size}px Jua, "Apple SD Gothic Neo", sans-serif`;
    const w = ctx.measureText(text).width + size * 0.9, h = size * 1.35;
    ctx.fillStyle = bg; rrect(ctx, x - w / 2, y - h / 2, w, h, h / 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y + size * 0.05);
  }

  function gateText(side) {
    if (side.op === '+' && side.v < 0) return `${side.v}`;
    return `${side.op}${side.v}`;
  }
  function isGood(side) { return (side.op === '+' && side.v >= 0) || side.op === '×'; }

  function drawGate(e) {
    for (let s = 0; s < 2; s++) {
      const side = e.sides[s];
      if (!side) continue;
      const x0 = (s === 0 ? -RW : 0) + 0.12, x1 = (s === 0 ? 0 : RW) - 0.12;
      const top = proj(x0, 2.4, e.z), bot = proj(x1, 0, e.z);
      if (!top || !bot) continue;
      let a = fogA(top.dz);
      if (e.done) { if (e.pick !== s) continue; a *= Math.max(0, e.fade -= 0.05); }
      if (a <= 0.01) continue;
      ctx.globalAlpha = a;
      const good = isGood(side);
      const w = bot.x - top.x, h = bot.y - top.y;
      ctx.fillStyle = good ? 'rgba(59,139,255,.55)' : 'rgba(255,77,77,.55)';
      ctx.fillRect(top.x, top.y, w, h);
      ctx.fillStyle = good ? 'rgba(160,210,255,.35)' : 'rgba(255,180,180,.3)';
      ctx.fillRect(top.x, top.y, w, h * 0.18);
      ctx.strokeStyle = good ? '#d8ecff' : '#ffd6d6'; ctx.lineWidth = Math.max(2, top.s * 0.08);
      ctx.strokeRect(top.x, top.y, w, h);
      // 기둥
      ctx.fillStyle = good ? '#1d4fb8' : '#b8261d';
      const pw = Math.max(3, top.s * 0.22);
      ctx.fillRect(top.x - pw / 2, top.y, pw, h); ctx.fillRect(bot.x - pw / 2, top.y, pw, h);
      if (side.shoot && !e.done) {
        ctx.fillStyle = '#ffd23f'; ctx.fillRect(top.x, top.y - top.s * 0.25, w, top.s * 0.22);
      }
      const fs = Math.max(10, top.s * 1.0);
      ctx.font = `${fs}px Jua, "Apple SD Gothic Neo", sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = Math.max(2, fs * 0.14); ctx.strokeStyle = good ? '#0f2f75' : '#6e1010';
      const t = gateText(side), tx = top.x + w / 2, ty = top.y + h * 0.5;
      ctx.strokeText(t, tx, ty); ctx.fillStyle = '#fff'; ctx.fillText(t, tx, ty);
      ctx.globalAlpha = 1;
    }
  }

  function drawBarrier(e) {
    if (e.hp <= 0) return;
    const top = proj(e.x0 + 0.1, 1.7, e.z), bot = proj(e.x1 - 0.1, 0, e.z);
    if (!top || !bot) return;
    ctx.globalAlpha = fogA(top.dz);
    const w = bot.x - top.x, h = bot.y - top.y;
    ctx.fillStyle = '#7d8598'; ctx.fillRect(top.x, top.y, w, h);
    ctx.fillStyle = '#9aa2b5'; ctx.fillRect(top.x, top.y + h * 0.22, w, h * 0.12);
    const bh = h * 0.18;
    ctx.save(); ctx.beginPath(); ctx.rect(top.x, top.y, w, bh); ctx.rect(top.x, bot.y - bh, w, bh); ctx.clip();
    ctx.fillStyle = '#ffcc2e'; ctx.fillRect(top.x, top.y, w, h);
    ctx.fillStyle = '#1e1e24';
    const sw = Math.max(6, top.s * 0.5);
    for (let x = top.x - h; x < bot.x + h; x += sw * 2) {
      ctx.beginPath(); ctx.moveTo(x, top.y + h); ctx.lineTo(x + sw, top.y + h); ctx.lineTo(x + sw + h, top.y); ctx.lineTo(x + h, top.y); ctx.fill();
    }
    ctx.restore();
    ctx.strokeStyle = '#3a3f4c'; ctx.lineWidth = Math.max(2, top.s * 0.07); ctx.strokeRect(top.x, top.y, w, h);
    const dmg = 1 - e.hp / e.max;
    if (dmg > 0.3) { ctx.strokeStyle = 'rgba(30,30,36,.6)'; ctx.beginPath(); ctx.moveTo(top.x + w * 0.3, top.y + bh); ctx.lineTo(top.x + w * 0.4, top.y + h * 0.5); ctx.lineTo(top.x + w * 0.33, bot.y - bh); ctx.stroke(); }
    if (dmg > 0.6) { ctx.beginPath(); ctx.moveTo(top.x + w * 0.7, top.y + bh); ctx.lineTo(top.x + w * 0.62, top.y + h * 0.55); ctx.lineTo(top.x + w * 0.72, bot.y - bh); ctx.stroke(); }
    const fs = Math.max(10, top.s * 0.85);
    ctx.font = `${fs}px Jua, "Apple SD Gothic Neo", sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = Math.max(2, fs * 0.15); ctx.strokeStyle = '#1e1e24';
    const t = String(Math.ceil(e.hp));
    ctx.strokeText(t, top.x + w / 2, top.y + h * 0.55); ctx.fillStyle = '#fff'; ctx.fillText(t, top.x + w / 2, top.y + h * 0.55);
    ctx.globalAlpha = 1;
  }

  function render() {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.imageSmoothingEnabled = true;
    if (shake > 0) ctx.translate((Math.random() - 0.5) * shake * 14, (Math.random() - 0.5) * shake * 10);
    drawWorld();

    const list = [];
    const camZ = crowdZ - CAM_BACK;
    for (const e of ents) {
      if (e.z < camZ + NEAR - 1 || e.z > camZ + FAR) continue;
      if (e.type === 'deco') list.push({ z: e.z, f: () => { shadow(e.x, e.z, DECO_H[e.kind] * 0.4); drawSprite(DECO[e.kind], e.x, e.z, DECO_H[e.kind]); } });
      else if (e.type === 'gate') list.push({ z: e.z, f: () => drawGate(e) });
      else if (e.type === 'barrier') list.push({ z: e.z + 0.01, f: () => drawBarrier(e) });
      else if (e.type === 'mob') {
        const r = mobR(e), n = Math.min(e.n, 260);
        for (let i = 0; i < n; i++) {
          const [ox, oz] = slot(i);
          const mx = Math.max(-RW + 0.2, Math.min(RW - 0.2, e.x + ox)), mz = e.z + oz;
          const hop = Math.abs(Math.sin(time * 12 + i)) * 0.1;
          list.push({ z: mz, f: () => drawSprite(MOUSE, mx, mz, 0.72, hop) });
        }
        list.push({ z: e.z - r - 0.01, f: () => {
          const p = proj(e.x, 1.2, e.z - r * 0.3);
          if (p) { ctx.globalAlpha = fogA(p.dz); pill(p.x, p.y, String(e.n), '#d8343a', Math.max(12, Math.min(26, p.s * 0.6))); ctx.globalAlpha = 1; }
        } });
      } else if (e.type === 'boss' && e.hp > 0) {
        list.push({ z: e.z, f: () => {
          shadow(e.x, e.z, 2.4);
          const wob = Math.sin(e.wob * 6) * 0.08;
          drawSprite(BOSS, e.x + wob, e.z, 5.2, Math.abs(Math.sin(time * 3)) * 0.15);
          if (state === 'boss' && e.z - 1.4 <= crowdZ + crowdR() * 0.6 + 0.05) {
            const p = proj(e.x, 0.4, e.z - 1.5);
            if (p) {
              ctx.strokeStyle = 'rgba(255,255,255,.6)'; ctx.lineWidth = 2;
              for (let i = 0; i < 4; i++) { const r = ((time * 3 + i / 4) % 1) * p.s * 2.5; ctx.beginPath(); ctx.ellipse(p.x, p.y, r, r * 0.35, 0, 0, Math.PI * 2); ctx.stroke(); }
            }
          }
        } });
      }
    }

    // 쿵덕 군단
    const flipT = Math.floor(time * 6) % 2;
    for (let i = 0; i < units.length; i++) {
      const u = units[i];
      const ux = cx + u.x, uz = crowdZ + u.z;
      const moving = state === 'play' && speed > 1;
      const hop = moving ? Math.abs(Math.sin(time * 13 + u.ph)) * 0.14 : Math.abs(Math.sin(time * 4 + u.ph)) * 0.05;
      const flip = moving && ((i + flipT) % 2);
      const img = u.k ? (flip ? N_FLIP : IMG.nodeok_1_S) : (flip ? K_FLIP : IMG.kung_1_S);
      list.push({ z: uz, f: () => drawSprite(img, ux, uz, 0.8, hop) });
    }
    // 대장
    if (count > 0) {
      const lz = crowdZ + crowdR() + 0.45;
      const hop = state === 'play' ? Math.abs(Math.sin(time * 9)) * 0.12 : 0;
      if (fused) list.push({ z: lz, f: () => { shadow(cx, lz, 0.8); drawSprite(IMG.fusion_L, cx, lz, FUSION_H, hop); } });
      else {
        list.push({ z: lz, f: () => { shadow(cx - 0.6, lz, 0.5); drawSprite(IMG[`kung_${kStage + 1}_L`], cx - 0.6, lz, LEADER_H[kStage], hop); } });
        list.push({ z: lz + 0.001, f: () => { shadow(cx + 0.6, lz, 0.5); drawSprite(IMG[`nodeok_${nStage + 1}_L`], cx + 0.6, lz, LEADER_H[nStage], hop); } });
      }
    }

    list.sort((a, b) => b.z - a.z);
    for (const d of list) d.f();

    // 보스 먼지 덩어리
    for (const d of dusts) {
      const t = Math.min(1, d.t);
      const x = d.x0 + (d.x1 - d.x0) * t, z = d.z0 + (d.z1 - d.z0) * t, y = 2.5 + Math.sin(t * Math.PI) * 3 - t * 2.3;
      const sh = proj(d.x1, 0, d.z1);
      if (sh) { ctx.fillStyle = `rgba(200,40,40,${0.15 + t * 0.35})`; ctx.beginPath(); ctx.ellipse(sh.x, sh.y, sh.s * 0.9, sh.s * 0.3, 0, 0, Math.PI * 2); ctx.fill(); }
      const q = proj(x, y, z);
      if (!q) continue;
      circ(ctx, q.x, q.y, q.s * 0.5, '#5e5650'); circ(ctx, q.x - q.s * 0.12, q.y - q.s * 0.1, q.s * 0.36, '#8a817a');
    }
    // 총알
    ctx.lineCap = 'round';
    for (const b of bullets) {
      const p1 = proj(b.x, b.y, b.z), p2 = proj(b.x, b.y, b.z + 0.9);
      if (!p1 || !p2) continue;
      ctx.strokeStyle = '#fff3a0'; ctx.lineWidth = Math.max(1.5, p1.s * 0.07);
      ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke();
    }
    // 파편
    for (const p of parts) {
      const q = proj(p.x, p.y, p.z);
      if (!q) continue;
      ctx.globalAlpha = Math.max(0, p.life / p.max);
      ctx.fillStyle = p.col;
      const r = Math.max(1.5, p.size * q.s);
      ctx.fillRect(q.x - r / 2, q.y - r / 2, r, r);
    }
    ctx.globalAlpha = 1;

    // 병력 숫자
    if (count > 0 && state !== 'menu') {
      const lh = fused ? FUSION_H : LEADER_H[kStage];
      const p = proj(cx, lh + 0.55, crowdZ + crowdR() + 0.45);
      if (p) pill(p.x, p.y, String(count), '#2a6df0', Math.max(16, Math.min(30, p.s * 0.55)));
    }
    for (const t of popups) {
      const p = proj(t.x, t.y, t.z);
      if (!p) continue;
      const fs = t.big ? 42 : 24;
      ctx.globalAlpha = Math.min(1, t.life * 2);
      ctx.font = `${fs}px Jua, "Apple SD Gothic Neo", sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 6; ctx.strokeStyle = '#1b2440'; ctx.strokeText(t.text, p.x, p.y);
      ctx.fillStyle = t.col; ctx.fillText(t.text, p.x, p.y);
    }
    ctx.globalAlpha = 1;

    if (flash > 0) { ctx.setTransform(DPR, 0, 0, DPR, 0, 0); ctx.fillStyle = `rgba(255,255,255,${flash * 0.7})`; ctx.fillRect(0, 0, W, H); }
  }

  // ---------- 입력 ----------
  const keys = { l: false, r: false };
  let drag = null;
  cvs.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, tx: targetX }; cvs.setPointerCapture?.(e.pointerId); });
  cvs.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const vw = Math.min(W, H * 0.62);
    targetX = drag.tx + (e.clientX - drag.x) / vw * RW * 2 * 1.15;
  });
  const endDrag = () => { drag = null; };
  cvs.addEventListener('pointerup', endDrag); cvs.addEventListener('pointercancel', endDrag);
  window.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keys.l = true;
    if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keys.r = true;
    if ((e.key === 'Enter' || e.key === ' ') && !$('menu').hidden && document.activeElement === document.body) $('startBtn').click();
  });
  window.addEventListener('keyup', (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keys.l = false;
    if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keys.r = false;
  });

  // ---------- 메뉴/결과 ----------
  const fishSvg = '<svg class="fish" viewBox="0 0 18 12" aria-hidden="true"><path d="M1 6c3-5 9-6 12-2l4-3v10l-4-3c-3 4-9 3-12-2z" fill="#ffd23f"/><circle cx="5" cy="5" r="1.2" fill="#1b2440"/></svg>';
  function renderUps() {
    const box = $('ups'); box.innerHTML = '';
    UPS.forEach((u) => {
      const l = save.up[u.key], cost = upCost(l);
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'up' + (save.gold < cost ? ' poor' : '');
      b.id = `up-${u.key}`;
      b.innerHTML = `<span class="n">${u.name}</span><span class="lv">Lv.${l + 1} · ${u.desc(l)}</span><span class="c">${fishSvg}${cost}</span>`;
      b.setAttribute('aria-label', `${u.name} 강화, 비용 ${cost} 츄르`);
      b.addEventListener('click', () => {
        initAudio();
        if (save.gold < cost) { sfx.bad(); return; }
        save.gold -= cost; save.up[u.key]++; persist(); sfx.good();
        if (u.key === 'start') resetRun(false);
        showMenuOverlay();
      });
      box.appendChild(b);
    });
  }
  function showMenuOverlay() {
    state = 'menu';
    $('menu').hidden = false; $('result').hidden = true; $('hud').hidden = true; $('hint').hidden = true;
    $('menuStage').textContent = `STAGE ${save.level}`;
    $('menuGold').textContent = save.gold;
    renderUps();
  }
  function startGame() {
    initAudio();
    if (actx && actx.state === 'suspended') actx.resume();
    resetRun(false);
    $('menu').hidden = true; $('result').hidden = true; $('hud').hidden = false;
    $('hint').hidden = false; hintTimer = 3;
    state = 'play'; time = 0;
  }
  function showResult(win) {
    state = 'result';
    const progress = Math.min(1, crowdZ / L);
    if (win) {
      earned = Math.round((25 + save.level * 12 + Math.sqrt(count) * 4) * incomeMult());
      $('resTitle').textContent = 'STAGE CLEAR!'; $('resTitle').className = 'res-title win';
      $('resSub').textContent = `${count}마리가 살아남았어요`;
      $('nextBtn').textContent = '다음 스테이지';
      save.best = Math.max(save.best, save.level);
      save.level++;
    } else {
      earned = Math.round((5 + progress * 25 + save.level * 3) * incomeMult());
      $('resTitle').textContent = '전멸했어요…'; $('resTitle').className = 'res-title lose';
      $('resSub').textContent = `${Math.round(progress * 100)}% 지점까지 갔어요. 강화하고 다시 도전!`;
      $('nextBtn').textContent = '다시 하기';
    }
    save.gold += earned; persist();
    $('resGold').textContent = earned;
    $('hudGold').textContent = save.gold;
    $('bossbar').hidden = true; $('hud').hidden = true;
    $('result').hidden = false;
    $('nextBtn').focus({ preventScroll: true });
  }
  $('startBtn').addEventListener('click', startGame);
  $('nextBtn').addEventListener('click', startGame);
  $('homeBtn').addEventListener('click', () => { resetRun(true); });
  $('muteBtn').addEventListener('click', () => {
    muted = !muted;
    $('muteBtn').textContent = muted ? '✕' : '♪';
    $('muteBtn').setAttribute('aria-label', muted ? '소리 켜기' : '소리 끄기');
  });

  // ---------- 루프 ----------
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.033, (now - last) / 1000); last = now;
    update(dt);
    render();
    requestAnimationFrame(frame);
  }

  // 테스트용 훅 (자동 플레이 검증에 사용)
  window.__kd = { update, get: () => ({ state, count, cx, crowdZ, L, ents, boss, kStage, fused }), setTarget: (x) => { targetX = x; }, start: () => startGame(), save: () => save };

  resize();
  ready.then(() => {
    K_FLIP = flipped(IMG.kung_1_S); N_FLIP = flipped(IMG.nodeok_1_S);
    resetRun(true);
    $('startBtn').disabled = false; $('startBtn').textContent = '출발!';
    requestAnimationFrame(frame);
  });
})();
