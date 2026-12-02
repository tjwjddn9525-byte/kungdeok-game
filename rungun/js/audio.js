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
  win() { [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, 0.18, 'square', 0.06, 1, i * 0.11)); },
  lose() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.25, 'triangle', 0.07, 1, i * 0.16)); },
};
