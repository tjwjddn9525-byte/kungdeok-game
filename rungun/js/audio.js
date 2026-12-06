// 간단한 효과음 (WebAudio로 즉석 합성)
let ctx = null, master = null, noiseBuf = null;
export const audio = { muted: false };

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain(); master.gain.value = 0.55; master.connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  } catch (e) { ctx = null; }
}

function tone(freq, dur, type = 'square', vol = 0.06, slide = 1, delay = 0) {
  if (!ctx || audio.muted) return;
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide !== 1) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * slide), t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.02);
}
function noise(dur, vol = 0.1, freq = 1200, delay = 0) {
  if (!ctx || audio.muted) return;
  const t = ctx.currentTime + delay;
  const s = ctx.createBufferSource(); s.buffer = noiseBuf;
  const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(80, t + dur);
  const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f); f.connect(g); g.connect(master); s.start(t); s.stop(t + dur);
}

const last = {};
const gate = (k, ms) => { const n = performance.now(); if (last[k] && n - last[k] < ms) return false; last[k] = n; return true; };

export const sfx = {
  shoot(kind) {
    if (!gate('shoot', 55)) return;
    if (kind === 'water') tone(900, 0.06, 'sine', 0.035, 0.5);
    else if (kind === 'laser') tone(1500, 0.07, 'sawtooth', 0.02, 0.4);
    else if (kind === 'yarn') { tone(300, 0.04, 'square', 0.02, 0.7); noise(0.03, 0.03, 3000); }
    else if (kind === 'leaf') { noise(0.18, 0.12, 2500); tone(140, 0.12, 'triangle', 0.06, 0.5); }
    else if (kind === 'rail') { tone(2200, 0.12, 'sawtooth', 0.03, 0.25); tone(500, 0.1, 'square', 0.03, 0.5); }
    else if (kind === 'hmissile') { noise(0.2, 0.07, 1800); tone(400, 0.15, 'triangle', 0.04, 1.8); }
    else if (kind === 'plasma') { tone(180, 0.4, 'sawtooth', 0.06, 3); noise(0.3, 0.08, 1200); }
    else { noise(0.25, 0.1, 900); tone(120, 0.2, 'sine', 0.08, 0.5); }
  },
  hit() { if (gate('hit', 40)) tone(240 + Math.random() * 120, 0.04, 'square', 0.02, 0.6); },
  kill() { if (gate('kill', 50)) { tone(660, 0.06, 'square', 0.03, 1.5); noise(0.08, 0.04, 2000); } },
  boom() { noise(0.6, 0.22, 1400); tone(90, 0.5, 'sine', 0.12, 0.4); },
  good() { [523, 659, 784].forEach((f, i) => tone(f, 0.12, 'square', 0.045, 1, i * 0.06)); },
  bad() { tone(330, 0.25, 'sawtooth', 0.05, 0.5); },
  upgrade() { [392, 523, 659, 784, 1047].forEach((f, i) => tone(f, 0.15, 'square', 0.05, 1, i * 0.06)); },
  hurt() { tone(200, 0.2, 'sawtooth', 0.07, 0.45); noise(0.15, 0.08, 800); },
  coin() { if (gate('coin', 45)) { tone(988, 0.05, 'square', 0.03); tone(1319, 0.08, 'square', 0.03, 1, 0.05); } },
  heal() { [659, 784, 988].forEach((f, i) => tone(f, 0.12, 'sine', 0.06, 1, i * 0.07)); },
  throwDust() { tone(180, 0.35, 'sawtooth', 0.04, 2.2); },
  charge() { tone(300, 0.7, 'sawtooth', 0.035, 3); },
  laser() { if (gate('laser', 80)) { tone(1400, 0.35, 'sawtooth', 0.05, 0.2); noise(0.3, 0.08, 3000); } },
  summon() { [220, 262, 330].forEach((f, i) => tone(f, 0.16, 'square', 0.05, 0.8, i * 0.08)); },
  win() { [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, 0.18, 'square', 0.06, 1, i * 0.11)); },
  ride(kind) {
    if (!gate('ride', 70)) return;
    if (kind === 'yarn') tone(380, 0.05, 'square', 0.018, 0.7);
    else if (kind === 'shell') { noise(0.3, 0.12, 700); tone(90, 0.25, 'sine', 0.09, 0.5); }
    else if (kind === 'missile') { noise(0.16, 0.05, 2600); tone(480, 0.14, 'sawtooth', 0.018, 1.8); }
    else tone(1800, 0.06, 'sawtooth', 0.014, 0.5);
  },
  pop() { if (gate('pop', 60)) { noise(0.22, 0.07, 1100); tone(110, 0.18, 'sine', 0.05, 0.5); } },
  lose() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.25, 'triangle', 0.07, 1, i * 0.16)); },
};

// ---------- 배경 음악 (즉석 합성 칩튠 루프) ----------
// 일반: 밝은 장조 진행, 보스: 빠른 단조 진행
const SONGS = {
  run: { bpm: 132, chords: [[48, 52, 55], [45, 48, 52], [41, 45, 48], [43, 47, 50]], lead: [0, 2, 1, 2, 0, 2, 1, 3] },
  boss: { bpm: 152, chords: [[45, 48, 52], [41, 45, 48], [43, 46, 50], [40, 44, 47]], lead: [0, 1, 2, 1, 0, 2, 1, 2] },
};
const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);
let musicTimer = null, musicGain = null, song = null, step = 0, nextT = 0;
function note(freq, t, dur, type, vol) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(musicGain); o.start(t); o.stop(t + dur + 0.02);
}
function schedule() {
  if (!ctx || !song) return;
  const s16 = 60 / song.bpm / 4;
  while (nextT < ctx.currentTime + 0.25) {
    const bar = Math.floor(step / 16) % song.chords.length, i = step % 16, ch = song.chords[bar];
    if (i % 4 === 0) note(midi(ch[0] - 12), nextT, s16 * 3.5, 'triangle', 0.16);              // 베이스
    if (i % 4 === 2) note(midi(ch[0]), nextT, s16 * 1.5, 'triangle', 0.08);
    if (i % 2 === 0) note(midi(ch[song.lead[(i / 2) % 8] % 3] + 12 + (song.lead[(i / 2) % 8] === 3 ? 12 : 0)), nextT, s16 * 1.6, 'square', 0.035); // 멜로디
    if (i % 4 === 0 || (song === SONGS.boss && i % 2 === 0)) { // 북소리
      const n = ctx.createBufferSource(); n.buffer = noiseBuf;
      const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = i % 8 === 4 ? 1500 : 6000;
      const g = ctx.createGain(); g.gain.setValueAtTime(i % 8 === 4 ? 0.07 : 0.025, nextT); g.gain.exponentialRampToValueAtTime(0.0001, nextT + 0.08);
      n.connect(f); f.connect(g); g.connect(musicGain); n.start(nextT); n.stop(nextT + 0.1);
    }
    step++; nextT += s16;
  }
}
export const music = {
  play(name) {
    if (!ctx) return;
    if (!musicGain) { musicGain = ctx.createGain(); musicGain.connect(master); }
    musicGain.gain.value = audio.muted ? 0 : 0.6;
    if (song === SONGS[name] && musicTimer) return;
    song = SONGS[name]; step = 0; nextT = ctx.currentTime + 0.05;
    if (!musicTimer) musicTimer = setInterval(schedule, 90);
  },
  stop() { if (musicTimer) { clearInterval(musicTimer); musicTimer = null; } song = null; },
  setMuted(m) { if (musicGain) musicGain.gain.value = m ? 0 : 0.6; },
};
