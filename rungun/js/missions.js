// 오늘의 미션(매일 3개)과 업적(단계별). 진행도는 이 기기(localStorage)에 저장한다
const KEY = 'kungdeok_rungun_missions_v1';

// 오늘의 미션 후보. max: 한 판 안에서의 최고 기록으로 센다
const DAILY = [
  { id: 'mouse', text: (n) => `생쥐 ${n.toLocaleString()}마리 쓰러뜨리기`, n: 600, coin: 80 },
  { id: 'boss', text: (n) => `보스 ${n}마리 처치`, n: 2, coin: 120 },
  { id: 'dist', text: (n) => `모두 합쳐 ${n.toLocaleString()}m 달리기`, n: 3000, coin: 80 },
  { id: 'crate', text: (n) => `무기 상자 ${n}개 부수기`, n: 8, coin: 70 },
  { id: 'gate', text: (n) => `좋은 게이트 ${n}개 지나가기`, n: 25, coin: 70 },
  { id: 'army', text: (n) => `한 판에 병사 ${n}마리 모으기`, n: 60, coin: 100, max: true },
  { id: 'fish', text: (n) => `생선 ${n}마리 먹기`, n: 4, coin: 60 },
  { id: 'ride', text: (n) => `탈것 ${n}번 타기`, n: 3, coin: 70 },
  { id: 'coin', text: (n) => `코인 ${n}개 줍기`, n: 80, coin: 60 },
  { id: 'score', text: (n) => `한 판에 ${n.toLocaleString()}점 넘기기`, n: 15000, coin: 100, max: true },
];

// 업적: 단계마다 목표와 보상
const ACH = [
  { id: 'hunter', name: '생쥐 사냥꾼', text: (n) => `생쥐 ${n.toLocaleString()}마리 쓰러뜨리기`, steps: [1000, 10000, 100000], coin: [100, 300, 1000], val: (s) => s.tot.mouse },
  { id: 'slayer', name: '보스 사냥꾼', text: (n) => `보스 ${n}마리 처치`, steps: [1, 10, 50], coin: [100, 300, 1000], val: (s) => s.tot.boss },
  { id: 'zoo', name: '보스 도감', text: (n) => `서로 다른 보스 ${n}종 처치`, steps: [2, 3], coin: [200, 500], val: (s) => s.bossKinds.length },
  { id: 'runner', name: '마라토너', text: (n) => `한 판에 ${n.toLocaleString()}m 달리기`, steps: [1000, 3000, 10000], coin: [100, 300, 1000], val: (s) => s.best.dist },
  { id: 'general', name: '대부대 장군', text: (n) => `병사 ${n}마리를 한꺼번에 거느리기`, steps: [50, 150, 300], coin: [100, 300, 800], val: (s) => s.best.army },
  { id: 'scorer', name: '점수왕', text: (n) => `한 판에 ${n.toLocaleString()}점`, steps: [20000, 100000, 1000000], coin: [100, 400, 1500], val: (s) => s.best.score },
  { id: 'rider', name: '탈것 수집가', text: (n) => `서로 다른 탈것 ${n}종 타 보기`, steps: [2, 3, 4], coin: [100, 300, 600], val: (s) => s.rides.length },
  { id: 'smith', name: '무기 장인', text: (n) => (n >= 8 ? '우주 츄르 캐논 손에 넣기' : n >= 5 ? '츄르 바주카 손에 넣기' : `무기 ${n}단계까지 올리기`), steps: [3, 5, 8], coin: [80, 250, 500], val: (s) => s.best.tier },
  { id: 'regular', name: '단골 손님', text: (n) => `${n}판 달리기`, steps: [10, 50, 200], coin: [100, 300, 1000], val: (s) => s.tot.runs },
];

const fresh = () => ({ day: '', daily: [], tot: { mouse: 0, boss: 0, runs: 0 }, best: { dist: 0, army: 0, score: 0, tier: 0 }, bossKinds: [], rides: [], ach: {}, seen: {} });
let s = fresh();
try {
  const o = JSON.parse(localStorage.getItem(KEY) || 'null');
  if (o && typeof o === 'object') s = { ...fresh(), ...o, tot: { ...fresh().tot, ...o.tot }, best: { ...fresh().best, ...o.best } };
} catch (e) { /* 저장소 없음 */ }

let onDone = () => {};
export function onMissionDone(cb) { onDone = cb; }
export function saveMissions() { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* 무시 */ } }

// 오늘 날짜(이 기기 시각)로 미션 3개를 고른다. 날짜가 바뀌면 새 미션
const today = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
function rollDay() {
  const day = today();
  if (s.day === day && s.daily.length) return;
  let h = 0; for (const ch of day) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const pool = DAILY.map((m) => m.id);
  const pick = [];
  while (pick.length < 3) { h = (h * 1103515245 + 12345) >>> 0; const i = h % pool.length; pick.push(pool.splice(i, 1)[0]); }
  s.day = day; s.daily = pick.map((id) => ({ id, prog: 0, claimed: false }));
  saveMissions();
}
rollDay();

const dailyDef = (id) => DAILY.find((m) => m.id === id);
function stepOf(a) { const v = a.val(s); let k = 0; while (k < a.steps.length && v >= a.steps[k]) k++; return k; }

// 새로 끝난 미션/업적이 있으면 알린다
function check() {
  for (const d of s.daily) {
    const m = dailyDef(d.id);
    const key = `d:${s.day}:${d.id}`;
    if (m && d.prog >= m.n && !s.seen[key]) { s.seen[key] = 1; onDone('미션 완료', m.text(m.n)); }
  }
  for (const a of ACH) {
    const k = stepOf(a), key = `a:${a.id}`;
    if (k > (s.seen[key] || 0)) { s.seen[key] = k; onDone('업적 달성', `${a.name} ${'★'.repeat(k)}`); }
  }
  // 지난 날짜 알림 기록은 지운다
  for (const key of Object.keys(s.seen)) if (key.startsWith('d:') && !key.startsWith(`d:${s.day}:`)) delete s.seen[key];
}

// 쌓이는 기록: mouse, boss, dist, crate, gate, fish, ride, coin, run
export function track(type, n = 1, extra) {
  if (s.day !== today()) rollDay();
  if (type === 'mouse') s.tot.mouse += n;
  else if (type === 'boss') { s.tot.boss += n; if (extra && !s.bossKinds.includes(extra)) s.bossKinds.push(extra); }
  else if (type === 'ride' && extra && !s.rides.includes(extra)) s.rides.push(extra);
  else if (type === 'run') s.tot.runs += n;
  for (const d of s.daily) { const m = dailyDef(d.id); if (m && !m.max && d.id === type) d.prog = Math.min(m.n, d.prog + n); }
  if (type !== 'dist' && type !== 'mouse' && type !== 'coin') check(); // 자주 오는 것은 아래 tick에서 모아 확인
}
// 한 판 최고 기록: dist, army, score, tier
export function trackMax(type, v) {
  if (v > (s.best[type] || 0)) s.best[type] = v;
  for (const d of s.daily) { const m = dailyDef(d.id); if (m && m.max && d.id === type) d.prog = Math.min(m.n, Math.max(d.prog, v)); }
  check();
}
let tickT = 0;
export function tickMissions(dt) { if ((tickT += dt) > 0.5) { tickT = 0; check(); } }

// 화면에 그릴 목록
export function dailyList() {
  if (s.day !== today()) rollDay();
  return s.daily.map((d, i) => { const m = dailyDef(d.id); return { i, text: m.text(m.n), prog: d.prog, n: m.n, coin: m.coin, done: d.prog >= m.n, claimed: d.claimed }; });
}
export function achList() {
  return ACH.map((a) => {
    const reached = stepOf(a), claimed = s.ach[a.id] || 0;
    const next = Math.min(claimed, a.steps.length - 1); // 보상을 받을 (또는 다음) 단계
    const all = claimed >= a.steps.length;
    const pendingCoins = a.coin.slice(claimed, reached).reduce((x, y) => x + y, 0);
    return { id: a.id, name: a.name, stars: claimed, total: a.steps.length, text: a.text(a.steps[next]), prog: Math.min(a.val(s), a.steps[next]), n: a.steps[next], coin: a.coin[next], done: reached > claimed, all, pendingCoins };
  });
}
export function claimable() {
  return dailyList().filter((d) => d.done && !d.claimed).length + achList().filter((a) => a.done).length;
}
// 보상 받기: 받은 코인 수를 돌려준다
export function claimDaily(i) {
  const d = s.daily[i], m = d && dailyDef(d.id);
  if (!m || d.claimed || d.prog < m.n) return 0;
  d.claimed = true; saveMissions(); return m.coin;
}
export function claimAch(id) {
  const a = ACH.find((x) => x.id === id);
  if (!a) return 0;
  const claimed = s.ach[id] || 0;
  if (stepOf(a) <= claimed) return 0;
  s.ach[id] = claimed + 1; saveMissions(); return a.coin[claimed];
}
