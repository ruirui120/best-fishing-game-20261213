'use strict';
/* Sunspill Harbor — The Paper-Kite Fisher.
   A bright midday lagoon fishing game: aim and charge a cast, pick a bait,
   watch the bobber, hook on the bite, then fight the fish on a tension
   meter. Catches fill a species journal, orders pay bonuses, and the dock
   shop sells upgrades before the sun goes down. Keyboard + mouse, offline. */

const cv = document.getElementById('game');
const ctx = cv.getContext('2d');
const W = 1280, H = 720, SURFACE = 308;

// ---------- seeded rng (shot modes are deterministic) ----------
let seed = 1;
function rng() { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; }
function rr(a, b) { return a + rng() * (b - a); }
function pick(arr) { return arr[Math.floor(rng() * arr.length)]; }
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;

// ---------- species ----------
const BAITS = [
  { name: 'Crumb', icon: '●', color: '#e8b04b', desc: 'small fry love it' },
  { name: 'Shrimp', icon: '🦐', color: '#ff8a70', desc: 'mid-water hunters' },
  { name: 'Glow-Jig', icon: '✦', color: '#7fe7d2', desc: 'rare deep fish' },
];
const SPECIES = [
  { name: 'Ember Minnow',   body: '#ffb347', belly: '#ffe3b3', fin: '#ff7b54', pat: 'stripe', stars: 1, kg: [0.08, 0.4],  coins: 14,  bait: 0, depth: [350, 430], str: 0.25 },
  { name: 'Coral Perch',    body: '#ff7b6b', belly: '#ffd9c9', fin: '#e34a5e', pat: 'bars',   stars: 1, kg: [0.3, 1.1],   coins: 22,  bait: 0, depth: [370, 470], str: 0.4 },
  { name: 'Lemon Darter',   body: '#f7d154', belly: '#fff3b0', fin: '#e8a13a', pat: 'stripe', stars: 2, kg: [0.2, 0.8],   coins: 30,  bait: 0, depth: [350, 450], str: 0.55 },
  { name: 'Kelp Ribbon',    body: '#4fbf8f', belly: '#c9f2dc', fin: '#2e8f6e', pat: 'wave',   stars: 2, kg: [0.5, 1.6],   coins: 38,  bait: 1, depth: [440, 560], str: 0.6 },
  { name: 'Puffball Puffer',body: '#f2a65a', belly: '#ffe8c9', fin: '#d97b36', pat: 'spots',  stars: 2, kg: [0.6, 1.9],   coins: 44,  bait: 1, depth: [400, 520], str: 0.5, round: true },
  { name: 'Marigold Bream', body: '#ff9f43', belly: '#ffe0b3', fin: '#c75b39', pat: 'bars',   stars: 3, kg: [1.0, 2.8],   coins: 58,  bait: 1, depth: [420, 560], str: 0.8 },
  { name: 'Azure Kitefish', body: '#3fa7d6', belly: '#d6f0ff', fin: '#2277aa', pat: 'stripe', stars: 3, kg: [0.8, 2.4],   coins: 66,  bait: 1, depth: [360, 500], str: 0.95 },
  { name: 'Copper Eel',     body: '#b87333', belly: '#e8c39a', fin: '#8a5426', pat: 'wave',   stars: 3, kg: [1.2, 3.6],   coins: 74,  bait: 2, depth: [500, 620], str: 1.05, long: true },
  { name: 'Moonspot Ray',   body: '#7d8fc9', belly: '#e3e9ff', fin: '#5568a8', pat: 'spots',  stars: 4, kg: [2.0, 5.5],   coins: 110, bait: 2, depth: [480, 610], str: 1.2, flat: true },
  { name: 'Prism Trout',    body: '#b388eb', belly: '#f0e4ff', fin: '#7b4fc9', pat: 'spots',  stars: 4, kg: [1.6, 4.2],   coins: 128, bait: 2, depth: [430, 580], str: 1.3 },
  { name: 'Gilded Koi',     body: '#f6c453', belly: '#fff6d9', fin: '#e07b39', pat: 'spots',  stars: 5, kg: [2.5, 6.0],   coins: 190, bait: 2, depth: [400, 540], str: 1.45 },
  { name: 'Paper-Kite Fish',body: '#ff5d8f', belly: '#ffe0ec', fin: '#38b6a5', pat: 'bars',   stars: 5, kg: [3.0, 7.5],   coins: 260, bait: 2, depth: [380, 560], str: 1.65 },
];

// ---------- state ----------
const G = {
  state: 'title', t: 0, dayT: 0.18, dayLen: 300, // seconds of daylight
  fisherX: 215, aimX: 820, aimY: 300, power: 0, chargeDir: 1,
  bait: 1, baitStock: [99, 12, 6],
  lure: null, bobber: null, waitT: 0, biteT: 0, nibbleT: 0, hooked: null,
  tension: 0, strain: 0, fishDist: 0, fishStam: 1, lean: 0,
  catches: 0, totalKg: 0, coins: 60, earned: 0, creel: [],
  journal: SPECIES.map(() => ({ count: 0, best: 0 })),
  orders: [], shopOpen: false, journalOpen: false, paused: false, help: false,
  msg: '', msgT: 0, lastCatch: null, hookGrade: '', gust: 0, gustT: 8,
  upgrades: { rod: 0, line: 0, reel: 0, hat: 0 },
  fish: [], particles: [], ripples: [], keys: {}, mouse: { x: 820, y: 300, down: false },
  muted: false, combo: 0, shot: null,
};
const UPGRADES = [
  { key: 'rod',  name: 'Bamboo Rod+',  desc: 'longer casts',        base: 60 },
  { key: 'line', name: 'Silk Line+',   desc: 'higher tension cap',  base: 55 },
  { key: 'reel', name: 'Brass Reel+',  desc: 'faster reeling',      base: 65 },
  { key: 'hat',  name: 'Lucky Hat+',   desc: 'rarer fish bite',     base: 80 },
];

function newOrders() {
  G.orders = [
    { text: 'Catch 2× Coral Perch', need: 2, have: 0, reward: 45, test: c => c.species === 1 },
    { text: 'Any fish over 3 kg', need: 1, have: 0, reward: 70, test: c => c.kg > 3 },
    { text: 'Catch a ★★★+ fish', need: 1, have: 0, reward: 60, test: c => SPECIES[c.species].stars >= 3 },
  ];
}
function spawnFish(n) {
  G.fish = [];
  for (let i = 0; i < n; i++) {
    const sp = Math.floor(Math.pow(rng(), 1.6) * SPECIES.length);
    const s = SPECIES[sp];
    G.fish.push({
      sp, x: rr(380, 1220), y: rr(s.depth[0], s.depth[1]),
      dir: rng() < 0.5 ? -1 : 1, speed: rr(14, 34) * (0.7 + s.str * 0.4),
      phase: rr(0, 6.28), size: rr(0.75, 1.25), state: 'swim', tx: 0, ty: 0,
    });
  }
}
function say(m, t) { G.msg = m; G.msgT = t || 2.6; }

// ---------- audio (tiny WebAudio plucks) ----------
let AC = null;
function beep(freq, dur, type, vol) {
  if (G.muted) return;
  try {
    if (!AC) AC = new (window.AudioContext || window.webkitAudioContext)();
    const o = AC.createOscillator(), g = AC.createGain();
    o.type = type || 'sine'; o.frequency.value = freq;
    g.gain.setValueAtTime(vol || 0.08, AC.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, AC.currentTime + (dur || 0.15));
    o.connect(g); g.connect(AC.destination); o.start(); o.stop(AC.currentTime + (dur || 0.15));
  } catch (e) { /* audio is decoration */ }
}
const sfx = {
  cast: () => beep(520, 0.18, 'sine', 0.05),
  splash: () => beep(220, 0.22, 'triangle', 0.09),
  nibble: () => beep(880, 0.07, 'sine', 0.05),
  bite: () => { beep(1180, 0.12, 'square', 0.06); setTimeout(() => beep(1560, 0.14, 'square', 0.06), 90); },
  hook: () => beep(740, 0.16, 'triangle', 0.1),
  snap: () => beep(160, 0.35, 'sawtooth', 0.08),
  coin: () => { beep(1320, 0.1, 'sine', 0.07); setTimeout(() => beep(1760, 0.16, 'sine', 0.07), 80); },
  catchJingle: () => [660, 880, 1100, 1320].forEach((f, i) => setTimeout(() => beep(f, 0.18, 'triangle', 0.08), i * 95)),
};

// ---------- particles / ripples ----------
function splash(x, y, n, color) {
  for (let i = 0; i < (n || 22); i++) {
    G.particles.push({ x, y, vx: rr(-90, 90), vy: rr(-210, -40), life: rr(0.35, 0.8), t: 0, r: rr(2, 5), color: color || '#eafcff' });
  }
  G.ripples.push({ x, y: SURFACE + 4, r: 6, t: 0 });
}
function sparkle(x, y, color) {
  for (let i = 0; i < 16; i++) G.particles.push({ x: x + rr(-40, 40), y: y + rr(-26, 26), vx: rr(-24, 24), vy: rr(-60, -14), life: rr(0.5, 1), t: 0, r: rr(2, 4), color: color || '#ffd94d' });
}

// ---------- drawing helpers ----------
function rr2(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function panel(x, y, w, h, fill) {
  ctx.fillStyle = 'rgba(62,39,20,0.25)'; rr2(x + 4, y + 6, w, h, 16); ctx.fill();
  ctx.fillStyle = fill || '#fff8e8'; rr2(x, y, w, h, 16); ctx.fill();
  ctx.strokeStyle = '#c98d4e'; ctx.lineWidth = 3; rr2(x, y, w, h, 16); ctx.stroke();
}
function text(str, x, y, size, color, align, bold) {
  ctx.font = (bold ? 'bold ' : '') + size + 'px Georgia, serif';
  ctx.textAlign = align || 'left'; ctx.textBaseline = 'middle';
  ctx.fillStyle = color || '#3a2a18'; ctx.fillText(str, x, y);
}

function drawFishShape(sp, x, y, scale, dir, wag, alpha) {
  const s = SPECIES[sp];
  const L = (s.long ? 92 : s.flat ? 78 : 66) * scale;
  const Hh = (s.round ? 46 : s.flat ? 26 : s.long ? 22 : 34) * scale;
  ctx.save(); ctx.translate(x, y); ctx.scale(dir, 1);
  if (alpha !== undefined) ctx.globalAlpha = alpha;
  const wagA = Math.sin(wag) * 0.35;
  // tail
  ctx.fillStyle = s.fin;
  ctx.beginPath();
  ctx.moveTo(-L * 0.42, 0);
  ctx.lineTo(-L * 0.72, -Hh * 0.62 + wagA * Hh * 0.4);
  ctx.lineTo(-L * 0.62, wagA * Hh * 0.3);
  ctx.lineTo(-L * 0.72, Hh * 0.62 + wagA * Hh * 0.4);
  ctx.closePath(); ctx.fill();
  // body
  const grad = ctx.createLinearGradient(0, -Hh / 2, 0, Hh / 2);
  grad.addColorStop(0, s.body); grad.addColorStop(0.62, s.body); grad.addColorStop(1, s.belly);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(-L * 0.48, 0);
  ctx.quadraticCurveTo(-L * 0.1, -Hh * 0.58, L * 0.28, -Hh * 0.34);
  ctx.quadraticCurveTo(L * 0.52, -Hh * 0.1, L * 0.52, 0);
  ctx.quadraticCurveTo(L * 0.52, Hh * 0.14, L * 0.26, Hh * 0.36);
  ctx.quadraticCurveTo(-L * 0.12, Hh * 0.58, -L * 0.48, 0);
  ctx.fill();
  // pattern (clipped to body)
  ctx.save(); ctx.clip();
  ctx.fillStyle = s.fin; ctx.globalAlpha *= 0.75;
  if (s.pat === 'bars') for (let i = 0; i < 4; i++) ctx.fillRect(-L * 0.34 + i * L * 0.2, -Hh / 2, L * 0.09, Hh);
  if (s.pat === 'stripe') { ctx.fillRect(-L / 2, -Hh * 0.1, L, Hh * 0.2); }
  if (s.pat === 'spots') for (let i = 0; i < 7; i++) { ctx.beginPath(); ctx.arc(-L * 0.3 + (i % 4) * L * 0.2, (i < 4 ? -1 : 1) * Hh * 0.2, Hh * 0.11, 0, 6.29); ctx.fill(); }
  if (s.pat === 'wave') { ctx.beginPath(); for (let px = -L / 2; px <= L / 2; px += 6) ctx.lineTo(px, Math.sin(px * 0.09 + wag) * Hh * 0.16); ctx.lineWidth = Hh * 0.16; ctx.strokeStyle = s.fin; ctx.stroke(); }
  ctx.restore();
  // dorsal + pectoral fins
  ctx.fillStyle = s.fin;
  ctx.beginPath(); ctx.moveTo(-L * 0.12, -Hh * 0.42); ctx.quadraticCurveTo(L * 0.05, -Hh * 0.85, L * 0.22, -Hh * 0.36); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(L * 0.08, Hh * 0.18); ctx.quadraticCurveTo(-L * 0.05, Hh * 0.62, -L * 0.2, Hh * 0.3); ctx.closePath(); ctx.fill();
  // gill + eye + mouth
  ctx.strokeStyle = 'rgba(0,0,0,0.22)'; ctx.lineWidth = 2.4 * scale;
  ctx.beginPath(); ctx.arc(L * 0.3, 0, Hh * 0.3, -1.1, 1.1); ctx.stroke();
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(L * 0.38, -Hh * 0.12, Hh * 0.13, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#22303a'; ctx.beginPath(); ctx.arc(L * 0.4, -Hh * 0.12, Hh * 0.07, 0, 6.29); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 2 * scale;
  ctx.beginPath(); ctx.arc(L * 0.5, Hh * 0.06, Hh * 0.09, 0.4, 2.2); ctx.stroke();
  ctx.restore();
}

function drawScene() {
  const day = G.dayT; // 0 dawn .. 1 dusk
  // sky
  const sky = ctx.createLinearGradient(0, 0, 0, SURFACE);
  sky.addColorStop(0, day > 0.8 ? '#7fb2e0' : '#8fd8f2');
  sky.addColorStop(0.7, day > 0.8 ? '#f6c99b' : '#d9f4ee');
  sky.addColorStop(1, '#fff3d6');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, SURFACE + 2);
  // sun on its arc
  const sunX = lerp(140, 1140, day), sunY = 235 - Math.sin(day * Math.PI) * 165;
  ctx.fillStyle = 'rgba(255,214,90,0.35)'; ctx.beginPath(); ctx.arc(sunX, sunY, 58, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#ffd94d'; ctx.beginPath(); ctx.arc(sunX, sunY, 36, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#ffedb0'; ctx.beginPath(); ctx.arc(sunX - 8, sunY - 8, 24, 0, 6.29); ctx.fill();
  // clouds (paper-cut)
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  for (let i = 0; i < 6; i++) {
    const cx = ((i * 263 + G.t * (6 + i * 2)) % 1450) - 90, cy = 66 + (i % 3) * 44, s = 0.8 + (i % 3) * 0.3;
    ctx.beginPath();
    ctx.arc(cx, cy, 30 * s, 0, 6.29); ctx.arc(cx + 34 * s, cy + 6 * s, 24 * s, 0, 6.29); ctx.arc(cx - 34 * s, cy + 8 * s, 22 * s, 0, 6.29);
    ctx.fill();
  }
  // gulls
  ctx.strokeStyle = 'rgba(58,84,104,0.75)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
  for (let i = 0; i < 5; i++) {
    const gx = ((i * 311 + G.t * 26) % 1400) - 60, gy = 92 + (i % 3) * 36 + Math.sin(G.t * 2 + i) * 6;
    const flap = Math.sin(G.t * 7 + i * 1.7) * 7;
    ctx.beginPath(); ctx.moveTo(gx - 15, gy + flap); ctx.quadraticCurveTo(gx - 4, gy - 6, gx, gy);
    ctx.quadraticCurveTo(gx + 4, gy - 6, gx + 15, gy + flap); ctx.stroke();
  }
  // distant islands + lighthouse
  ctx.fillStyle = '#6fc7a8';
  ctx.beginPath(); ctx.moveTo(560, SURFACE); ctx.quadraticCurveTo(700, 218, 850, SURFACE); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#4fae8f';
  ctx.beginPath(); ctx.moveTo(920, SURFACE); ctx.quadraticCurveTo(1060, 238, 1210, SURFACE); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#fff8e8'; ctx.fillRect(962, 196, 26, 74);
  ctx.fillStyle = '#ff6b5e'; ctx.fillRect(962, 212, 26, 14); ctx.fillRect(962, 240, 26, 14);
  ctx.beginPath(); ctx.moveTo(956, 196); ctx.lineTo(975, 172); ctx.lineTo(994, 196); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffd94d'; ctx.beginPath(); ctx.arc(975, 190, 6, 0, 6.29); ctx.fill();
  // sailboats
  for (const [bx, bs] of [[640, 1], [880, 0.72]]) {
    const bob = Math.sin(G.t * 1.4 + bx) * 3;
    ctx.fillStyle = '#c75b39'; ctx.beginPath();
    ctx.moveTo(bx - 34 * bs, SURFACE - 4 + bob); ctx.lineTo(bx + 34 * bs, SURFACE - 4 + bob);
    ctx.lineTo(bx + 22 * bs, SURFACE + 10 * bs + bob); ctx.lineTo(bx - 22 * bs, SURFACE + 10 * bs + bob); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#7a4a2b'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(bx, SURFACE - 4 + bob); ctx.lineTo(bx, SURFACE - 66 * bs + bob); ctx.stroke();
    ctx.fillStyle = '#ffffff'; ctx.beginPath();
    ctx.moveTo(bx + 3, SURFACE - 64 * bs + bob); ctx.lineTo(bx + 3, SURFACE - 8 + bob); ctx.lineTo(bx + 34 * bs, SURFACE - 8 + bob); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ff8a70'; ctx.beginPath();
    ctx.moveTo(bx - 3, SURFACE - 56 * bs + bob); ctx.lineTo(bx - 3, SURFACE - 8 + bob); ctx.lineTo(bx - 28 * bs, SURFACE - 8 + bob); ctx.closePath(); ctx.fill();
  }
  // water body
  const wat = ctx.createLinearGradient(0, SURFACE, 0, H);
  wat.addColorStop(0, '#2ec4b6'); wat.addColorStop(0.35, '#159bb5'); wat.addColorStop(1, '#0b6e8c');
  ctx.fillStyle = wat; ctx.fillRect(0, SURFACE, W, H - SURFACE);
  // light rays under water
  ctx.fillStyle = 'rgba(255,255,220,0.10)';
  for (let i = 0; i < 5; i++) {
    const rx = 420 + i * 190 + Math.sin(G.t * 0.5 + i) * 18;
    ctx.beginPath(); ctx.moveTo(rx, SURFACE); ctx.lineTo(rx + 54, SURFACE); ctx.lineTo(rx + 150, H); ctx.lineTo(rx + 40, H); ctx.closePath(); ctx.fill();
  }
  // sand, coral, kelp, rocks
  ctx.fillStyle = '#f2d492'; ctx.beginPath(); ctx.moveTo(0, H);
  for (let x = 0; x <= W; x += 80) ctx.lineTo(x, 676 + Math.sin(x * 0.011) * 14);
  ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
  for (let i = 0; i < 9; i++) {
    const kx = 370 + i * 104, sway = Math.sin(G.t * 1.3 + i * 1.9) * 12;
    ctx.strokeStyle = i % 2 ? '#2e9e6b' : '#3fbf8f'; ctx.lineWidth = 9; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(kx, 692); ctx.quadraticCurveTo(kx + sway, 620, kx + sway * 1.7, 556 - (i % 3) * 26); ctx.stroke();
    ctx.fillStyle = i % 2 ? '#ff8a70' : '#ff6b9d';
    ctx.beginPath(); ctx.arc(kx + 34, 684, 13, 0, 6.29); ctx.arc(kx + 52, 690, 9, 0, 6.29); ctx.fill();
  }
  ctx.fillStyle = '#8a7f72';
  for (const [rx, ry, rs] of [[430, 688, 30], [760, 696, 40], [1120, 690, 34]]) {
    ctx.beginPath(); ctx.ellipse(rx, ry, rs, rs * 0.55, 0, 0, 6.29); ctx.fill();
  }
  // bubbles
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  for (let i = 0; i < 26; i++) {
    const bx = (i * 173) % 1240 + 20, by = SURFACE + 30 + ((i * 97 + G.t * (14 + i % 5 * 4)) % 340);
    ctx.beginPath(); ctx.arc(bx, 660 - (by - SURFACE), 2 + (i % 3), 0, 6.29); ctx.fill();
  }
}

function drawSurfaceFoam() {
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  for (let x = -20; x < W + 40; x += 46) {
    const y = SURFACE + Math.sin(G.t * 2.2 + x * 0.03) * 3;
    ctx.beginPath(); ctx.ellipse(x + (Math.floor(x / 46) % 2) * 14, y, 26, 6, 0, 0, 6.29); ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.28)';
  for (let i = 0; i < 14; i++) {
    const y = SURFACE + 26 + i * 26, off = Math.sin(G.t * 1.1 + i * 2.1) * 22;
    ctx.beginPath(); ctx.ellipse(180 + (i * 211) % 1060 + off, y, 44, 4, 0, 0, 6.29); ctx.fill();
  }
  // ripples
  for (const r of G.ripples) {
    ctx.strokeStyle = 'rgba(255,255,255,' + (0.75 * (1 - r.t)) + ')'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(r.x, r.y, r.r, r.r * 0.28, 0, 0, 6.29); ctx.stroke();
  }
}

function drawPierAndFisher() {
  const deckY = 352;
  // posts
  ctx.fillStyle = '#8a5a33';
  for (const px of [36, 150, 264]) ctx.fillRect(px, deckY, 20, 300);
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  for (const px of [36, 150, 264]) ctx.fillRect(px + 13, deckY, 7, 300);
  // deck planks (cream + coral stripes)
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = i % 2 ? '#e8b04b' : '#f6d9a0';
    ctx.fillRect(i * 42, deckY - 16, 42, 18);
  }
  ctx.fillStyle = '#c75b39'; ctx.fillRect(0, deckY - 20, 336, 6);
  // crate, bucket, shop sign
  ctx.fillStyle = '#b97e46'; ctx.fillRect(24, deckY - 62, 52, 44);
  ctx.strokeStyle = '#8a5a33'; ctx.lineWidth = 3; ctx.strokeRect(24, deckY - 62, 52, 44);
  ctx.beginPath(); ctx.moveTo(24, deckY - 62); ctx.lineTo(76, deckY - 18); ctx.moveTo(76, deckY - 62); ctx.lineTo(24, deckY - 18); ctx.stroke();
  ctx.fillStyle = '#ff6b5e'; ctx.beginPath();
  ctx.moveTo(292, deckY - 48); ctx.lineTo(326, deckY - 48); ctx.lineTo(320, deckY - 16); ctx.lineTo(298, deckY - 16); ctx.closePath(); ctx.fill();
  drawFishShape(1, 309, deckY - 52, 0.42, 1, G.t * 6);
  // fisher
  const fx = G.fisherX, fy = deckY - 16;
  const lean = G.state === 'fight' ? G.lean * 10 : Math.sin(G.t * 1.6) * 2;
  ctx.save(); ctx.translate(fx, fy); ctx.rotate(lean * 0.004);
  ctx.strokeStyle = '#33566b'; ctx.lineWidth = 11; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(0, -52); ctx.lineTo(-13, 0); ctx.moveTo(0, -52); ctx.lineTo(15, 0); ctx.stroke(); // legs
  ctx.fillStyle = '#ff8a5c'; rr2(-17, -104, 36, 56, 12); ctx.fill(); // vest
  ctx.fillStyle = '#fff3d6'; rr2(-17, -104, 36, 16, 8); ctx.fill();
  ctx.fillStyle = '#f2c094'; ctx.beginPath(); ctx.arc(4, -122, 17, 0, 6.29); ctx.fill(); // head
  ctx.fillStyle = '#ffd94d'; ctx.beginPath(); ctx.ellipse(4, -134, 30, 9, -0.06, 0, 6.29); ctx.fill(); // hat brim
  ctx.beginPath(); ctx.arc(4, -136, 17, Math.PI, 0); ctx.fill();
  ctx.fillStyle = '#ff6b5e'; ctx.fillRect(-13, -140, 34, 7);
  ctx.fillStyle = '#22303a'; ctx.beginPath(); ctx.arc(13, -121, 2.6, 0, 6.29); ctx.fill();
  ctx.strokeStyle = '#b56a45'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.arc(12, -113, 6, 0.3, 2.2); ctx.stroke();
  // arms to rod grip
  ctx.strokeStyle = '#f2c094'; ctx.lineWidth = 10;
  ctx.beginPath(); ctx.moveTo(8, -92); ctx.lineTo(38, -76); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(6, -84); ctx.lineTo(30, -66); ctx.stroke();
  ctx.restore();
  // rod: grip -> bent tip
  const grip = { x: fx + 34, y: fy - 72 };
  const bend = G.state === 'fight' ? G.tension * 46 : G.state === 'charging' ? G.power * 30 : 8;
  const tip = { x: fx + 168 - bend * 0.5, y: fy - 196 + bend };
  ctx.strokeStyle = '#7a4a2b'; ctx.lineWidth = 6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(grip.x - 22, grip.y + 14);
  ctx.quadraticCurveTo(fx + 110, fy - 150 + bend * 0.5, tip.x, tip.y); ctx.stroke();
  ctx.fillStyle = '#c0c8ce'; ctx.beginPath(); ctx.arc(grip.x + 4, grip.y + 8, 9, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#7a8894'; ctx.beginPath(); ctx.arc(grip.x + 4, grip.y + 8, 4, 0, 6.29); ctx.fill();
  return tip;
}

// ---------- HUD & panels ----------
function drawHUD() {
  ctx.fillStyle = 'rgba(255,248,232,0.94)'; rr2(12, 10, 1256, 52, 14); ctx.fill();
  ctx.strokeStyle = '#c98d4e'; ctx.lineWidth = 3; rr2(12, 10, 1256, 52, 14); ctx.stroke();
  text('☀ SUNSPILL HARBOR', 30, 37, 25, '#b5502e', 'left', true);
  const left = Math.max(0, Math.ceil((1 - G.dayT) * G.dayLen));
  const mm = Math.floor(left / 60), ss = String(left % 60).padStart(2, '0');
  text('DAY ' + mm + ':' + ss, 392, 37, 24, '#33566b', 'left', true);
  // sun progress
  ctx.fillStyle = '#e8dcc0'; rr2(520, 28, 150, 16, 8); ctx.fill();
  ctx.fillStyle = '#ffb347'; rr2(520, 28, 150 * G.dayT, 16, 8); ctx.fill();
  text('🐟 CATCHES ' + G.catches, 700, 37, 24, '#0b6e8c', 'left', true);
  text(G.totalKg.toFixed(1) + ' kg', 892, 37, 23, '#33566b', 'left', true);
  text('◉ ' + G.coins + ' coins', 1010, 37, 24, '#b8860b', 'left', true);
  if (G.gust !== 0) text(G.gust > 0 ? 'wind →' : '← wind', 1188, 37, 20, '#7a8894', 'center', true);
  // orders
  panel(1006, 74, 262, 118);
  text('📋 TODAY’S ORDERS', 1022, 94, 19, '#b5502e', 'left', true);
  G.orders.forEach((o, i) => {
    const done = o.have >= o.need;
    text((done ? '✓ ' : '• ') + o.text, 1022, 122 + i * 26, 15, done ? '#2e9e6b' : '#3a2a18');
    text(o.have + '/' + o.need + '  ◉' + o.reward, 1252, 122 + i * 26, 16, '#b8860b', 'right', true);
  });
  // bait tray
  panel(16, 636, 356, 70);
  BAITS.forEach((b, i) => {
    const x = 28 + i * 116, sel = G.bait === i;
    ctx.fillStyle = sel ? '#ffe3b3' : '#fff8e8'; rr2(x, 646, 106, 50, 10); ctx.fill();
    ctx.strokeStyle = sel ? '#ff8a5c' : '#d9c9a8'; ctx.lineWidth = sel ? 4 : 2; rr2(x, 646, 106, 50, 10); ctx.stroke();
    text((i + 1) + ' ' + b.name, x + 53, 664, 17, '#3a2a18', 'center', true);
    text(i === 0 ? '∞' : '× ' + G.baitStock[i], x + 53, 686, 16, '#7a6a4d', 'center');
  });
  text('Tab shop · J journal · H help', 1258, 694, 17, 'rgba(255,248,232,0.95)', 'right', true);
  if (G.msgT > 0) {
    ctx.font = 'bold 30px Georgia, serif';
    const w = ctx.measureText(G.msg).width + 48;
    ctx.fillStyle = 'rgba(58,42,24,0.82)'; rr2(640 - w / 2, 78, w, 52, 16); ctx.fill();
    text(G.msg, 640, 105, 30, '#fff3d6', 'center', true);
  }
}

function drawPowerAndTension() {
  if ((G.state === 'charging' || G.state === 'aim') && !G.shopOpen) {
    const x = G.fisherX + 60, y = 470;
    panel(x, y, 210, 58);
    text('CAST POWER', x + 105, y + 17, 16, '#b5502e', 'center', true);
    ctx.fillStyle = '#e8dcc0'; rr2(x + 14, y + 30, 182, 16, 8); ctx.fill();
    const grad = ctx.createLinearGradient(x, 0, x + 210, 0);
    grad.addColorStop(0, '#4fbf8f'); grad.addColorStop(0.7, '#ffd94d'); grad.addColorStop(1, '#ff6b5e');
    ctx.fillStyle = grad; rr2(x + 14, y + 30, 182 * G.power, 16, 8); ctx.fill();
  }
  if (G.state === 'fight' && G.hooked) {
    const x = 390, y = 622, w = 560;
    panel(x, y, w, 84);
    text('TENSION', x + 22, y + 22, 19, '#b5502e', 'left', true);
    text('hold SPACE / mouse to reel · ← → lean', x + w - 22, y + 22, 16, '#7a6a4d', 'right');
    ctx.fillStyle = '#e8dcc0'; rr2(x + 22, y + 38, w - 44, 20, 10); ctx.fill();
    ctx.fillStyle = '#8fe3b0'; rr2(x + 22 + (w - 44) * 0.32, y + 38, (w - 44) * 0.42, 20, 6); ctx.fill();
    ctx.fillStyle = '#ffb3a7'; rr2(x + 22 + (w - 44) * 0.86, y + 38, (w - 44) * 0.14, 20, 6); ctx.fill();
    ctx.fillStyle = G.tension > 0.86 ? '#e34a3e' : '#ff8a5c';
    rr2(x + 22, y + 38, (w - 44) * clamp(G.tension, 0, 1), 20, 10); ctx.fill();
    text(SPECIES[G.hooked.sp].name + '  ·  ' + Math.max(0, G.fishDist).toFixed(0) + ' m out', x + 22, y + 72, 17, '#33566b', 'left', true);
    ctx.fillStyle = '#e8dcc0'; rr2(x + 300, y + 64, 170, 13, 7); ctx.fill();
    ctx.fillStyle = '#3fa7d6'; rr2(x + 300, y + 64, 170 * clamp(G.fishStam, 0, 1), 13, 7); ctx.fill();
    text('fish stamina', x + w - 22, y + 72, 15, '#7a6a4d', 'right');
  }
  if (G.state === 'waiting') {
    const label = G.biteT > 0 ? '!! BITE — press SPACE !!' : 'waiting… watch the bobber';
    ctx.font = 'bold 26px Georgia, serif';
    const w = ctx.measureText(label).width + 44;
    ctx.fillStyle = G.biteT > 0 ? 'rgba(227,74,62,0.92)' : 'rgba(58,42,24,0.75)';
    rr2(640 - w / 2, 556, w, 48, 14); ctx.fill();
    text(label, 640, 581, 26, '#fff8e8', 'center', true);
  }
}

function stars(n) { return '★'.repeat(n) + '☆'.repeat(5 - n); }

function drawCatchCard() {
  const c = G.lastCatch; if (!c) return;
  const s = SPECIES[c.species];
  panel(400, 150, 480, 360);
  text(G.hookGrade ? G.hookGrade + ' HOOK!' : 'CAUGHT!', 640, 188, 34, '#b5502e', 'center', true);
  // water disc behind fish
  ctx.fillStyle = '#bdeef2'; ctx.beginPath(); ctx.ellipse(640, 282, 190, 74, 0, 0, 6.29); ctx.fill();
  ctx.strokeStyle = '#2ec4b6'; ctx.lineWidth = 4; ctx.beginPath(); ctx.ellipse(640, 282, 190, 74, 0, 0, 6.29); ctx.stroke();
  drawFishShape(c.species, 640, 282, 2.5, 1, G.t * 7);
  text(s.name, 640, 382, 36, '#33566b', 'center', true);
  text(stars(s.stars), 640, 416, 26, '#e8a13a', 'center', true);
  text(c.kg.toFixed(2) + ' kg · ' + c.cm + ' cm · worth ◉ ' + c.value, 640, 450, 24, '#3a2a18', 'center', true);
  text('Catch #' + G.catches + ' today — SPACE to keep fishing', 640, 484, 19, '#7a6a4d', 'center');
}

function drawJournal(x, y, w) {
  panel(x, y, w, 300);
  text('📖 SPECIES JOURNAL  ' + G.journal.filter(j => j.count > 0).length + ' / 12', x + 20, y + 28, 21, '#b5502e', 'left', true);
  SPECIES.forEach((s, i) => {
    const col = i % 3, row = Math.floor(i / 3);
    const cx = x + 24 + col * ((w - 40) / 3), cy = y + 62 + row * 58;
    const j = G.journal[i];
    ctx.fillStyle = j.count ? '#eaf7ee' : '#f0e8d8'; rr2(cx, cy, (w - 56) / 3, 50, 10); ctx.fill();
    if (j.count) drawFishShape(i, cx + 34, cy + 25, 0.5, 1, G.t * 5 + i);
    else text('?', cx + 34, cy + 26, 26, '#b8a888', 'center', true);
    text(j.count ? s.name : '???', cx + 66, cy + 17, 13, '#3a2a18', 'left', true);
    text(j.count ? '×' + j.count + ' · ' + j.best.toFixed(1) + 'kg' : stars(s.stars), cx + 66, cy + 37, 12, '#7a6a4d');
  });
}

function drawShop() {
  panel(330, 120, 620, 470);
  text('⚓ DOCK SHOP', 640, 158, 36, '#b5502e', 'center', true);
  text('Today so far: ' + G.catches + ' catches · ' + G.totalKg.toFixed(1) + ' kg · ◉ ' + G.coins + ' in pocket · ◉ ' + G.earned + ' earned', 640, 196, 20, '#33566b', 'center', true);
  const creelValue = G.creel.reduce((a, c) => a + c.value, 0);
  // sell row
  ctx.fillStyle = '#eaf7ee'; rr2(366, 222, 548, 56, 12); ctx.fill();
  ctx.strokeStyle = '#4fbf8f'; ctx.lineWidth = 3; rr2(366, 222, 548, 56, 12); ctx.stroke();
  text('S  Sell creel (' + G.creel.length + ' fish)', 388, 251, 22, '#2e7d5b', 'left', true);
  text('+ ◉ ' + creelValue, 892, 251, 24, '#b8860b', 'right', true);
  UPGRADES.forEach((u, i) => {
    const y = 292 + i * 62, lvl = G.upgrades[u.key], price = Math.round(u.base * Math.pow(1.7, lvl));
    ctx.fillStyle = '#fff8e8'; rr2(366, y, 548, 52, 12); ctx.fill();
    ctx.strokeStyle = '#d9c9a8'; ctx.lineWidth = 2; rr2(366, y, 548, 52, 12); ctx.stroke();
    text((i + 4) + '  ' + u.name + '  Lv ' + lvl, 388, y + 27, 21, '#3a2a18', 'left', true);
    text(u.desc, 640, y + 27, 17, '#7a6a4d', 'center');
    text('◉ ' + price, 892, y + 27, 22, G.coins >= price ? '#b8860b' : '#c0b096', 'right', true);
  });
  text('B  Buy bait pack (6 shrimp + 3 glow-jig) ◉ 30      Tab / Esc to close', 640, 562, 18, '#7a6a4d', 'center');
}

function drawTitle() {
  ctx.fillStyle = 'rgba(255,248,232,0.88)'; rr2(290, 96, 700, 330, 24); ctx.fill();
  ctx.strokeStyle = '#c98d4e'; ctx.lineWidth = 4; rr2(290, 96, 700, 330, 24); ctx.stroke();
  text('SUNSPILL HARBOR', 640, 158, 58, '#b5502e', 'center', true);
  text('— The Paper-Kite Fisher —', 640, 204, 27, '#0b6e8c', 'center', true);
  const lines = [
    'Move A/D · aim with mouse · hold & release SPACE to cast',
    'Pick bait 1/2/3 · press SPACE the instant it bites!',
    'Hold to reel, ease off in the red — don’t snap the line',
    'Fill the journal, finish orders, shop before sundown',
  ];
  lines.forEach((l, i) => text(l, 640, 252 + i * 34, 22, '#3a2a18', 'center'));
  ctx.fillStyle = '#ff6b5e'; rr2(530, 392 - 30, 220, 54, 16); ctx.fill();
  text('▶  START FISHING', 640, 390, 25, '#ffffff', 'center', true);
}

function drawSummary() {
  panel(340, 110, 600, 480);
  text('🌅 DAY’S END', 640, 162, 42, '#b5502e', 'center', true);
  const rows = [
    ['Catches', String(G.catches)],
    ['Total weight', G.totalKg.toFixed(1) + ' kg'],
    ['Coins earned', '◉ ' + G.earned],
    ['Orders finished', G.orders.filter(o => o.have >= o.need).length + ' / 3'],
    ['Species in journal', G.journal.filter(j => j.count > 0).length + ' / 12'],
    ['Best catch', G.lastCatch ? SPECIES[G.lastCatch.species].name + ' ' + G.lastCatch.kg.toFixed(1) + ' kg' : '—'],
  ];
  rows.forEach((r, i) => {
    text(r[0], 420, 224 + i * 46, 24, '#7a6a4d');
    text(r[1], 860, 224 + i * 46, 26, '#33566b', 'right', true);
  });
  const rank = G.earned > 700 ? 'Harbor Legend' : G.earned > 420 ? 'Master Angler' : G.earned > 220 ? 'Lagoon Regular' : 'Sunny Beginner';
  text('Rank: ' + rank, 640, 516, 30, '#b8860b', 'center', true);
  text('Press R for a new day', 640, 556, 20, '#7a6a4d', 'center');
}

// ---------- gameplay ----------
function rodTipApprox() { return { x: G.fisherX + 160, y: 352 - 16 - 188 }; }

function startDay() {
  G.dayT = 0.06; G.catches = 0; G.totalKg = 0; G.earned = 0; G.creel = [];
  G.state = 'aim'; G.hooked = null; G.bobber = null; G.lure = null;
  newOrders(); spawnFish(15);
  say('A new day on the lagoon — cast away!', 3);
}

function castTarget() {
  const maxReach = 560 + G.upgrades.rod * 90;
  const dist = 180 + G.power * maxReach;
  return { x: clamp(G.fisherX + 150 + dist + G.gust * 46 * G.power, 380, 1240), y: SURFACE + 6 };
}

function releaseCast() {
  if (G.bait > 0 && G.baitStock[G.bait] <= 0) { say('Out of ' + BAITS[G.bait].name + '! Press B in the shop.'); G.state = 'aim'; return; }
  if (G.bait > 0) G.baitStock[G.bait]--;
  const tip = rodTipApprox(), tgt = castTarget();
  G.lure = { x: tip.x, y: tip.y, sx: tip.x, sy: tip.y, tx: tgt.x, ty: tgt.y, t: 0, dur: 0.55 + G.power * 0.5 };
  G.state = 'casting'; sfx.cast();
}

function landLure() {
  G.bobber = { x: G.lure.tx, y: SURFACE + 4, dip: 0 };
  G.lure = null; G.state = 'waiting';
  G.waitT = rr(1.6, 4.2); G.biteT = 0; G.nibbleT = rr(0.7, 1.4);
  splash(G.bobber.x, SURFACE, 26); sfx.splash();
  // nearest fish of matching bait gets interested
  let best = null, bd = 1e9;
  for (const f of G.fish) {
    const match = SPECIES[f.sp].bait === G.bait ? 0.45 : 1.25;
    const d = Math.abs(f.x - G.bobber.x) * match - G.upgrades.hat * 30 * SPECIES[f.sp].stars;
    if (d < bd) { bd = d; best = f; }
  }
  if (best) { best.state = 'approach'; best.tx = G.bobber.x; best.ty = SURFACE + 46; }
  G.interested = best;
}

function hookFish() {
  const f = G.interested;
  if (!f) { G.state = 'aim'; G.bobber = null; return; }
  const biteAge = 0.85 - G.biteT;
  G.hookGrade = biteAge < 0.28 ? 'PERFECT' : biteAge < 0.55 ? 'GREAT' : 'LATE';
  G.combo = G.hookGrade === 'PERFECT' ? G.combo + 1 : 0;
  G.hooked = f; f.state = 'hooked';
  G.fishDist = Math.max(8, (f.x - G.fisherX) / 26);
  G.fishStam = 1; G.tension = 0.35; G.strain = 0;
  G.state = 'fight'; G.bobber = null;
  splash(f.x, SURFACE, 34); sfx.hook();
  say(G.hookGrade + ' hook — ' + SPECIES[f.sp].name + ' on the line!', 2.2);
}

function landCatch() {
  const f = G.hooked, s = SPECIES[f.sp];
  const kg = rr(s.kg[0], s.kg[1]) * (0.85 + f.size * 0.3);
  const value = Math.round(s.coins * (0.6 + kg / s.kg[1]) * (1 + G.combo * 0.1));
  const c = { species: f.sp, kg, cm: Math.round(18 + kg * 13), value };
  G.lastCatch = c; G.creel.push(c); G.catches++; G.totalKg += kg;
  G.journal[f.sp].count++; G.journal[f.sp].best = Math.max(G.journal[f.sp].best, kg);
  for (const o of G.orders) {
    if (o.have < o.need && o.test(c)) {
      o.have++;
      if (o.have >= o.need) { G.coins += o.reward; G.earned += o.reward; setTimeout(() => say('Order done! +◉ ' + o.reward, 2.6), 600); sfx.coin(); }
    }
  }
  G.hooked = null; G.state = 'catchcard';
  sparkle(640, 270); sfx.catchJingle();
  spawnFish(15);
}

function snapLine() {
  say('The line snapped! It got away…', 2.6); sfx.snap();
  if (G.hooked) { G.hooked.state = 'swim'; G.hooked = null; }
  G.combo = 0; G.state = 'aim'; spawnFish(15);
}

function update(dt) {
  G.t += dt;
  if (G.msgT > 0) G.msgT -= dt;
  for (const p of G.particles) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 520 * dt; }
  G.particles = G.particles.filter(p => p.t < p.life);
  for (const r of G.ripples) { r.t += dt * 1.4; r.r += dt * 90; }
  G.ripples = G.ripples.filter(r => r.t < 1);
  if (G.paused || G.shopOpen || G.journalOpen) return;
  if (G.state !== 'title' && G.state !== 'summary') {
    G.dayT += dt / G.dayLen;
    if (G.dayT >= 1) { G.dayT = 1; G.state = 'summary'; return; }
  }
  // gusts
  G.gustT -= dt;
  if (G.gustT <= 0) { G.gustT = rr(7, 14); G.gust = pick([-1, 0, 0, 1]); if (G.gust) say(G.gust > 0 ? 'A gust pushes casts right →' : '← A gust pushes casts left', 1.8); }
  // fisher movement
  if (['aim', 'charging'].includes(G.state)) {
    if (G.keys['a'] || G.keys['arrowleft']) G.fisherX = clamp(G.fisherX - 190 * dt, 90, 300);
    if (G.keys['d'] || G.keys['arrowright']) G.fisherX = clamp(G.fisherX + 190 * dt, 90, 300);
  }
  // fish swimming
  for (const f of G.fish) {
    if (f.state === 'hooked') continue;
    if (f.state === 'approach' && G.bobber) {
      const dx = G.bobber.x - f.x, dy = (SURFACE + 52) - f.y;
      f.x += clamp(dx, -1, 1) * 95 * dt; f.y += clamp(dy, -1, 1) * 55 * dt;
      f.dir = dx >= 0 ? 1 : -1;
    } else {
      f.x += f.dir * f.speed * dt;
      f.y += Math.sin(G.t * 1.7 + f.phase) * 9 * dt;
      const s = SPECIES[f.sp];
      f.y = clamp(f.y, s.depth[0] - 18, s.depth[1] + 18);
      if (f.x < 360) f.dir = 1; if (f.x > 1230) f.dir = -1;
    }
  }
  if (G.state === 'charging') {
    G.power += G.chargeDir * dt * 0.85;
    if (G.power >= 1) { G.power = 1; G.chargeDir = -1; }
    if (G.power <= 0.04) { G.power = 0.04; G.chargeDir = 1; }
  }
  if (G.state === 'casting' && G.lure) {
    G.lure.t += dt / G.lure.dur;
    const t = Math.min(1, G.lure.t);
    G.lure.x = lerp(G.lure.sx, G.lure.tx, t);
    G.lure.y = lerp(G.lure.sy, G.lure.ty, t) - Math.sin(t * Math.PI) * 190;
    if (t >= 1) landLure();
  }
  if (G.state === 'waiting') {
    if (G.biteT > 0) {
      G.biteT -= dt;
      if (G.bobber) G.bobber.dip = 16;
      if (G.biteT <= 0) { say('Too slow — it stole the bait!'); if (G.interested) G.interested.state = 'swim'; G.bobber = null; G.state = 'aim'; }
    } else {
      G.waitT -= dt; G.nibbleT -= dt;
      if (G.bobber) G.bobber.dip = Math.max(0, (G.bobber.dip || 0) - dt * 30);
      if (G.nibbleT <= 0) { G.nibbleT = rr(0.8, 1.6); if (G.bobber) { G.bobber.dip = 7; G.ripples.push({ x: G.bobber.x, y: SURFACE + 4, r: 5, t: 0 }); } sfx.nibble(); }
      if (G.waitT <= 0) { G.biteT = 0.85; sfx.bite(); if (G.bobber) splash(G.bobber.x, SURFACE, 18); }
    }
  }
  if (G.state === 'fight' && G.hooked) {
    const f = G.hooked, s = SPECIES[f.sp];
    const reeling = G.keys[' '] || G.mouse.down;
    const runPhase = Math.sin(G.t * (1.1 + s.str * 0.5) + f.phase);
    const running = runPhase > 0.25;
    const lean = (G.keys['arrowleft'] || G.keys['a'] ? -1 : 0) + (G.keys['arrowright'] || G.keys['d'] ? 1 : 0);
    G.lean = lerp(G.lean, lean, dt * 6);
    if (reeling) {
      G.tension += dt * (0.34 + s.str * 0.3) * (running ? 1.65 : 0.8);
      G.fishDist -= dt * (2.6 + G.upgrades.reel * 0.9) * (running ? 0.25 : 1);
      G.fishStam -= dt * 0.075 * (G.tension > 0.3 && G.tension < 0.82 ? 1.5 : 0.7);
    } else {
      G.tension -= dt * 0.5;
      G.fishDist += dt * (running ? 1.5 * s.str : 0.25);
      G.fishStam -= dt * 0.012;
    }
    G.tension = clamp(G.tension - Math.abs(G.lean) * dt * 0.06, 0.04, 1.05);
    const cap = 0.92 + G.upgrades.line * 0.05;
    if (G.tension > cap) { G.strain += dt; if (G.strain > 0.55) { snapLine(); return; } }
    else G.strain = Math.max(0, G.strain - dt * 2);
    // fish position: thrash near surface, leap when running
    const targetX = G.fisherX + 150 + G.fishDist * 26;
    f.x = lerp(f.x, clamp(targetX, 380, 1220), dt * 3);
    const leap = running ? Math.abs(Math.sin(G.t * 3.4 + f.phase)) * 95 : 0;
    f.y = SURFACE + 42 - leap + Math.sin(G.t * 9) * 6;
    f.dir = running ? 1 : -1;
    if (leap > 70 && rng() < 0.3) splash(f.x, SURFACE, 3);
    if (G.fishDist <= 2.2 || G.fishStam <= 0) landCatch();
  }
}

// ---------- render ----------
function render() {
  drawScene();
  // underwater fish
  for (const f of G.fish) {
    if (f.state === 'hooked') continue;
    drawFishShape(f.sp, f.x, f.y, f.size, f.dir, G.t * 6 + f.phase, 0.92);
  }
  drawSurfaceFoam();
  const tip = drawPierAndFisher();
  // aim arc
  if (G.state === 'aim' || G.state === 'charging') {
    const tgt = castTarget();
    ctx.fillStyle = '#ff6b5e';
    for (let i = 1; i < 22; i++) {
      const t = i / 22;
      const x = lerp(tip.x, tgt.x, t), y = lerp(tip.y, tgt.y, t) - Math.sin(t * Math.PI) * 190;
      ctx.beginPath(); ctx.arc(x, y, i % 2 ? 4.2 : 2.8, 0, 6.29); ctx.fill();
    }
    ctx.strokeStyle = '#ff6b5e'; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.ellipse(tgt.x, SURFACE + 6, 30, 9, 0, 0, 6.29); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(tgt.x, SURFACE + 6, 15, 5, 0, 0, 6.29); ctx.stroke();
    // line from tip to held lure
    ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(tip.x, tip.y); ctx.quadraticCurveTo(tip.x + 26, tip.y + 66, tip.x + 8, tip.y + 104); ctx.stroke();
    ctx.fillStyle = BAITS[G.bait].color; ctx.beginPath(); ctx.arc(tip.x + 8, tip.y + 108, 7, 0, 6.29); ctx.fill();
    text('hold SPACE / mouse — release to cast', 640, 540, 22, 'rgba(255,248,232,0.95)', 'center', true);
  }
  // flying lure + line
  if (G.state === 'casting' && G.lure) {
    ctx.strokeStyle = 'rgba(255,255,255,0.92)'; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.moveTo(tip.x, tip.y);
    ctx.quadraticCurveTo((tip.x + G.lure.x) / 2, Math.min(tip.y, G.lure.y) - 40, G.lure.x, G.lure.y); ctx.stroke();
    ctx.fillStyle = '#ff6b5e'; ctx.beginPath(); ctx.arc(G.lure.x, G.lure.y, 8, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(G.lure.x, G.lure.y - 3, 4.5, 0, 6.29); ctx.fill();
  }
  // bobber + line
  if (G.bobber) {
    const by = SURFACE + 2 + Math.sin(G.t * 3) * 3 + (G.bobber.dip || 0);
    ctx.strokeStyle = 'rgba(255,255,255,0.92)'; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.moveTo(tip.x, tip.y);
    ctx.quadraticCurveTo((tip.x + G.bobber.x) / 2, Math.min(tip.y, by) + 56, G.bobber.x, by); ctx.stroke();
    ctx.fillStyle = '#ff6b5e'; ctx.beginPath(); ctx.arc(G.bobber.x, by, 11, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(G.bobber.x, by - 4, 7, Math.PI, 0); ctx.fill();
    if (G.biteT > 0) text('!', G.bobber.x, by - 52, 54, '#e34a3e', 'center', true);
  }
  // hooked fish + taut line
  if (G.state === 'fight' && G.hooked) {
    const f = G.hooked;
    ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.moveTo(tip.x, tip.y); ctx.lineTo(f.x + (f.dir > 0 ? 34 : -34) * f.size, f.y - 4); ctx.stroke();
    ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(Math.sin(G.t * 7) * 0.22); ctx.translate(-f.x, -f.y);
    drawFishShape(f.sp, f.x, f.y, f.size * 1.25, f.dir, G.t * 13);
    ctx.restore();
  }
  // particles
  for (const p of G.particles) {
    ctx.globalAlpha = 1 - p.t / p.life; ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.29); ctx.fill();
  }
  ctx.globalAlpha = 1;
  drawHUD();
  drawPowerAndTension();
  if (G.state === 'title') drawTitle();
  if (G.state === 'catchcard') { drawCatchCard(); drawJournal(806, 386, 458); }
  if (G.shopOpen) drawShop();
  if (G.journalOpen) drawJournal(300, 170, 680);
  if (G.state === 'summary') drawSummary();
  if (G.help) {
    panel(330, 170, 620, 360);
    text('HOW TO FISH', 640, 212, 34, '#b5502e', 'center', true);
    ['A/D move on the pier · mouse aims', 'Hold SPACE or mouse: charge · release: cast',
     'Bait 1 crumb · 2 shrimp · 3 glow-jig', 'SPACE the instant the bobber bites',
     'Hold to reel in the green tension zone', '←/→ lean against a running fish',
     'Tab shop · J journal · M mute · P pause'].forEach((l, i) =>
      text(l, 640, 262 + i * 36, 22, '#3a2a18', 'center'));
  }
  if (G.paused) text('⏸ PAUSED — P to resume', 640, 340, 40, '#fff8e8', 'center', true);
}

// ---------- input ----------
function pressAction() {
  if (G.state === 'title') { startDay(); return; }
  if (G.shopOpen || G.journalOpen || G.paused) return;
  if (G.state === 'aim') { G.state = 'charging'; G.power = 0.06; G.chargeDir = 1; }
  else if (G.state === 'waiting' && G.biteT > 0) hookFish();
  else if (G.state === 'catchcard') { G.state = 'aim'; G.power = 0; }
}
function releaseAction() {
  if (G.state === 'charging') releaseCast();
}
window.addEventListener('keydown', e => {
  const k = e.key.toLowerCase();
  if ([' ', 'arrowleft', 'arrowright', 'arrowup', 'arrowdown', 'tab'].includes(k)) e.preventDefault();
  if (e.repeat) return;
  G.keys[k] = true;
  if (k === 'tab') { G.shopOpen = !G.shopOpen; G.journalOpen = false; return; }
  if (k === 'j') { G.journalOpen = !G.journalOpen; G.shopOpen = false; return; }
  if (k === 'h') { G.help = !G.help; return; }
  if (k === 'm') { G.muted = !G.muted; say(G.muted ? 'Sound off' : 'Sound on', 1.2); return; }
  if (k === 'p' || k === 'escape') {
    if (G.shopOpen) { G.shopOpen = false; return; }
    if (G.journalOpen) { G.journalOpen = false; return; }
    G.paused = !G.paused; return;
  }
  if (k === 'r' && (G.state === 'summary' || G.state === 'title')) { startDay(); return; }
  if (['1', '2', '3'].includes(k) && !G.shopOpen) { G.bait = Number(k) - 1; say('Bait: ' + BAITS[G.bait].name + ' — ' + BAITS[G.bait].desc, 1.6); return; }
  if (G.shopOpen) {
    if (k === 's') {
      const v = G.creel.reduce((a, c) => a + c.value, 0);
      if (v > 0) { G.coins += v; G.earned += v; G.creel = []; sfx.coin(); say('Sold the creel for ◉ ' + v, 2); }
      return;
    }
    if (k === 'b' && G.coins >= 30) { G.coins -= 30; G.baitStock[1] += 6; G.baitStock[2] += 3; sfx.coin(); say('Bait pack bought', 1.6); return; }
    const idx = ['4', '5', '6', '7'].indexOf(k);
    if (idx >= 0) {
      const u = UPGRADES[idx], price = Math.round(u.base * Math.pow(1.7, G.upgrades[u.key]));
      if (G.coins >= price) { G.coins -= price; G.upgrades[u.key]++; sfx.coin(); say(u.name + ' now Lv ' + G.upgrades[u.key], 1.8); }
      else say('Not enough coins for ' + u.name, 1.6);
      return;
    }
    return;
  }
  if (k === ' ' || k === 'enter') pressAction();
});
window.addEventListener('keyup', e => {
  const k = e.key.toLowerCase();
  G.keys[k] = false;
  if (k === ' ') releaseAction();
});
function canvasPos(e) {
  const r = cv.getBoundingClientRect();
  return { x: (e.clientX - r.left) * W / r.width, y: (e.clientY - r.top) * H / r.height };
}
cv.addEventListener('mousemove', e => { const p = canvasPos(e); G.mouse.x = p.x; G.mouse.y = p.y; G.aimX = p.x; });
cv.addEventListener('mousedown', e => {
  const p = canvasPos(e); G.mouse.down = true;
  if (G.state === 'title') { startDay(); return; }
  if (G.shopOpen || G.journalOpen) return;
  if (p.y > 330 && p.x < 340 && G.state === 'aim') { G.fisherX = clamp(p.x, 90, 300); return; }
  pressAction();
});
window.addEventListener('mouseup', () => { G.mouse.down = false; releaseAction(); });

// ---------- shot modes (deterministic states for screenshots) ----------
function setupShot(name) {
  seed = 20261213; G.shot = name;
  newOrders(); spawnFish(15);
  G.dayT = 0.3; G.catches = 3; G.totalKg = 4.2; G.coins = 148; G.earned = 132;
  G.orders[0].have = 1; G.orders[2].have = 1;
  G.journal[1].count = 2; G.journal[1].best = 0.9;
  G.journal[5].count = 1; G.journal[5].best = 2.1;
  G.journal[6].count = 1; G.journal[6].best = 1.8;
  G.creel = [{ species: 1, kg: 0.9, cm: 30, value: 24 }, { species: 5, kg: 2.1, cm: 45, value: 71 }, { species: 6, kg: 1.2, cm: 34, value: 52 }];
  // arrange a photogenic school
  const spots = [[520, 420, 1, 2], [700, 500, -1, 5], [880, 400, 1, 6], [1040, 520, -1, 9], [620, 580, 1, 3], [1160, 430, -1, 0], [450, 540, 1, 4], [980, 600, 1, 7]];
  spots.forEach(([x, y, dir, sp], i) => { const f = G.fish[i]; f.x = x; f.y = y; f.dir = dir; f.sp = sp; f.size = 1.15; });
  if (name === 'cast') {
    G.state = 'charging'; G.power = 0.66; G.bait = 1;
    G.msg = 'A Paper-Kite Fish is circling…'; G.msgT = 99;
  } else if (name === 'fight') {
    G.state = 'fight'; G.bait = 2; G.catches = 3;
    const f = G.fish[0]; f.sp = 11; f.x = 830; f.y = SURFACE - 58; f.dir = 1; f.size = 1.5; f.state = 'hooked';
    G.hooked = f; G.tension = 0.58; G.fishDist = 18; G.fishStam = 0.62; G.lean = 0.4;
    for (let i = 0; i < 26; i++) G.particles.push({ x: 830 + rr(-70, 70), y: SURFACE - rr(0, 60), vx: rr(-40, 40), vy: rr(-90, -10), life: 9, t: rr(0, 0.4), r: rr(2, 5), color: '#eafcff' });
    G.msg = 'PERFECT hook — Paper-Kite Fish on the line!'; G.msgT = 99;
  } else if (name === 'catch') {
    G.state = 'catchcard'; G.catches = 4; G.totalKg = 8.0; G.hookGrade = 'PERFECT';
    G.lastCatch = { species: 9, kg: 3.84, cm: 68, value: 142 };
    G.journal[9].count = 1; G.journal[9].best = 3.84;
    G.orders[1].have = 1;
  } else if (name === 'shop') {
    G.state = 'aim'; G.shopOpen = true; G.power = 0;
    G.bobber = null;
  } else {
    G.state = 'title';
  }
}

// ---------- boot & loop ----------
const params = new URLSearchParams(location.search);
seed = Number(params.get('seed') || 987654);
newOrders(); spawnFish(15);
if (params.get('shot')) setupShot(params.get('shot'));
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (!G.shot) update(dt);
  else { G.t += dt; for (const p of G.particles) { p.x += p.vx * dt * 0.3; p.y += p.vy * dt * 0.3; } }
  render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
